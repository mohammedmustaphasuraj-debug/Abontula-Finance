import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  getSecondaryAuth,
  handleFirestoreError,
  OperationType,
  usernameToInternalEmail,
} from '../firebase';
import {
  AuditAction,
  AuditEntityType,
  AuditLogEntry,
  CashAllocationEntry,
  COMPANY_ID,
  CompanySettings,
  DEFAULT_ADMIN_INTERNAL_EMAIL,
  DEFAULT_ADMIN_USERNAME,
  DEFAULT_EXPENDITURE_CATEGORIES,
  ExpenditureCategory,
  ExpenditureEntry,
  MonthlyBudget,
  PaymentSource,
  REVENUE_STREAM_MAP,
  RevenueEntry,
  RevenueStreamId,
  SimCostEntry,
  UserProfile,
  UserRole,
} from '../types/finance';
import { getCurrentMonthKey, roundPesewa } from '../utils/format';

export type DataScope =
  | 'revenues'
  | 'expenditures'
  | 'categories'
  | 'sim_costs'
  | 'cash_allocations'
  | 'budgets'
  | 'settings'
  | 'team_users';

type MutationListener = (scope: DataScope) => void;
const mutationListeners = new Set<MutationListener>();

export function onDataMutation(listener: MutationListener): () => void {
  mutationListeners.add(listener);
  return () => {
    mutationListeners.delete(listener);
  };
}

function emitDataMutation(scope: DataScope) {
  for (const listener of mutationListeners) {
    listener(scope);
  }
}

const cachedProfiles = new Map<string, UserProfile>();

export function clearProfileCache(uid?: string) {
  if (uid) {
    cachedProfiles.delete(uid);
  } else {
    cachedProfiles.clear();
  }
}

function createClientId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

function clampStr(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

function appendAuditToBatch(
  batch: ReturnType<typeof writeBatch>,
  actor: UserProfile,
  action: AuditAction,
  entityType: AuditEntityType,
  entityId: string,
  summary: string
) {
  const logId = createClientId('log');
  const logRef = doc(db, 'audit_logs', logId);
  batch.set(logRef, {
    companyId: COMPANY_ID,
    actorUid: actor.uid,
    actorName: clampStr(actor.displayName, 120),
    actorRole: actor.role,
    action,
    entityType,
    entityId,
    summary: clampStr(summary, 360),
    timestamp: serverTimestamp(),
  });
}

export async function signInWithUsernamePassword(
  username: string,
  password: string
): Promise<UserProfile> {
  const trimmedUsername = username.trim();
  const internalEmail = usernameToInternalEmail(trimmedUsername);
  const isDefaultAdminAttempt =
    internalEmail === DEFAULT_ADMIN_INTERNAL_EMAIL && password === '136912';

  let firebaseUid: string;
  try {
    const cred = await signInWithEmailAndPassword(auth, internalEmail, password);
    firebaseUid = cred.user.uid;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      isDefaultAdminAttempt &&
      (code === 'auth/user-not-found' || code === 'auth/invalid-credential')
    ) {
      try {
        const created = await createUserWithEmailAndPassword(
          auth,
          DEFAULT_ADMIN_INTERNAL_EMAIL,
          '136912'
        );
        firebaseUid = created.user.uid;
      } catch (createErr: unknown) {
        const createCode = (createErr as { code?: string })?.code ?? '';
        if (createCode === 'auth/email-already-in-use') {
          throw new Error('Invalid username or password.');
        }
        throw createErr;
      }
    } else if (
      code === 'auth/user-not-found' ||
      code === 'auth/wrong-password' ||
      code === 'auth/invalid-credential'
    ) {
      throw new Error('Invalid username or password.');
    } else {
      throw err;
    }
  }

  const profile = await loadOrBootstrapUserProfile(firebaseUid, internalEmail);
  if (!profile) {
    await signOut(auth);
    throw new Error('This account has been deactivated or lacks authorization.');
  }
  return profile;
}

const inFlightProfileLoads = new Map<string, Promise<UserProfile | null>>();

export function loadOrBootstrapUserProfile(
  uid: string,
  email: string | null
): Promise<UserProfile | null> {
  const cached = cachedProfiles.get(uid);
  if (cached) {
    return Promise.resolve(cached.active ? cached : null);
  }

  const existing = inFlightProfileLoads.get(uid);
  if (existing) return existing;

  const promise = loadOrBootstrapUserProfileInternal(uid, email).finally(() => {
    inFlightProfileLoads.delete(uid);
  });
  inFlightProfileLoads.set(uid, promise);
  return promise;
}

async function loadOrBootstrapUserProfileInternal(
  uid: string,
  email: string | null
): Promise<UserProfile | null> {
  const normalizedEmail = (email ?? '').trim().toLowerCase();
  const userRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  if (snap.exists()) {
    const data = snap.data() as UserProfile;
    if (!data.active) return null;
    cachedProfiles.set(uid, data);
    return data;
  }

  // One-time atomic bootstrap for default Admin (Mustapha)
  if (normalizedEmail === DEFAULT_ADMIN_INTERNAL_EMAIL) {
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'settings', 'bootstrap'), {
        companyId: COMPANY_ID,
        adminUid: uid,
        locked: true,
        createdAt: serverTimestamp(),
      });
      batch.set(userRef, {
        uid,
        username: DEFAULT_ADMIN_USERNAME,
        email: DEFAULT_ADMIN_INTERNAL_EMAIL,
        displayName: 'Mustapha (General Manager)',
        role: 'general_manager',
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      const adminProfile: UserProfile = {
        uid,
        username: DEFAULT_ADMIN_USERNAME,
        email: DEFAULT_ADMIN_INTERNAL_EMAIL,
        displayName: 'Mustapha (General Manager)',
        role: 'general_manager',
        active: true,
      };
      cachedProfiles.set(uid, adminProfile);
      return adminProfile;
    } catch (error) {
      // If another session just completed bootstrap, verify if profile now exists
      try {
        const retrySnap = await getDoc(userRef);
        if (retrySnap.exists()) {
          const data = retrySnap.data() as UserProfile;
          return data.active ? data : null;
        }
      } catch {
        // Fall through to structured error handler
      }
      handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
    }
  }

  return null;
}

export async function provisionTeamAccount(
  actor: UserProfile,
  input: {
    username: string;
    displayName: string;
    role: UserRole;
    password: string;
  }
): Promise<void> {
  const cleanUsername = input.username.trim();
  if (!/^[a-zA-Z0-9._-]{2,60}$/.test(cleanUsername)) {
    throw new Error('Username must be 2–60 characters using letters, numbers, dots, underscores, or hyphens.');
  }
  if (input.password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  const internalEmail = usernameToInternalEmail(cleanUsername);
  const secondaryAuth = getSecondaryAuth();
  let newUid: string;

  try {
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      internalEmail,
      input.password
    );
    newUid = cred.user.uid;
    await signOut(secondaryAuth);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/email-already-in-use') {
      throw new Error(`Username "${cleanUsername}" is already registered.`);
    }
    throw err;
  }

  const cleanDisplayName = clampStr(input.displayName, 120);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', newUid), {
      uid: newUid,
      username: cleanUsername,
      email: internalEmail,
      displayName: cleanDisplayName,
      role: input.role,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    appendAuditToBatch(
      batch,
      actor,
      'role_change',
      'team_access',
      newUid,
      `Created ${input.role === 'general_manager' ? 'General Manager' : 'Accountant'} account "${cleanUsername}" (${cleanDisplayName})`
    );
    await batch.commit();
    emitDataMutation('team_users');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${newUid}`);
  }
}

export async function updateTeamAccount(
  actor: UserProfile,
  targetUid: string,
  input: {
    username: string;
    displayName: string;
    role: UserRole;
    active: boolean;
  }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUid), {
      displayName: clampStr(input.displayName, 120),
      role: input.role,
      active: input.active,
      updatedAt: serverTimestamp(),
    });
    appendAuditToBatch(
      batch,
      actor,
      'role_change',
      'team_access',
      targetUid,
      `Updated user "${input.username}" to ${input.role} (${input.active ? 'Active' : 'Deactivated'})`
    );
    await batch.commit();
    cachedProfiles.delete(targetUid);
    emitDataMutation('team_users');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function removeTeamAccount(
  actor: UserProfile,
  targetUid: string,
  username: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', targetUid));
    appendAuditToBatch(
      batch,
      actor,
      'role_change',
      'team_access',
      targetUid,
      `Removed access for user "${username}"`
    );
    await batch.commit();
    cachedProfiles.delete(targetUid);
    emitDataMutation('team_users');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${targetUid}`);
  }
}

export async function changeCurrentUserPassword(newPassword: string): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('No active user session.');
  }
  if (newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }
  await updatePassword(auth.currentUser, newPassword);
}

export async function ensureDefaultCategoriesAndSettings(
  actor: UserProfile,
  existingCategories: ExpenditureCategory[],
  existingSettings: CompanySettings | null
): Promise<void> {
  if (existingSettings?.categoriesInitialized) return;
  if (existingCategories.length > 0 && existingSettings) return;

  try {
    const batch = writeBatch(db);
    if (existingCategories.length === 0) {
      DEFAULT_EXPENDITURE_CATEGORIES.forEach((catName, idx) => {
        const catId = `cat_default_${idx + 1}`;
        batch.set(doc(db, 'expenditure_categories', catId), {
          companyId: COMPANY_ID,
          name: catName,
          isDefault: true,
          isActive: true,
          createdBy: actor.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }

    if (!existingSettings) {
      batch.set(doc(db, 'settings', 'company'), {
        companyId: COMPANY_ID,
        initialCashOpeningBalance: 0,
        initialCashStartMonth: getCurrentMonthKey(),
        categoriesInitialized: true,
        updatedBy: actor.uid,
        updatedAt: serverTimestamp(),
      });
    } else if (!existingSettings.categoriesInitialized) {
      batch.update(doc(db, 'settings', 'company'), {
        categoriesInitialized: true,
        updatedBy: actor.uid,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    emitDataMutation('categories');
    emitDataMutation('settings');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/company');
  }
}

export async function createRevenueEntry(
  actor: UserProfile,
  input: { date: string; streamId: RevenueStreamId; amount: number; reference: string }
): Promise<void> {
  const id = createClientId('rev');
  const stream = REVENUE_STREAM_MAP[input.streamId];
  const monthKey = input.date.slice(0, 7);
  const amount = roundPesewa(input.amount);
  const reference = clampStr(input.reference, 240);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'revenues', id), {
      companyId: COMPANY_ID,
      date: input.date,
      monthKey,
      streamId: input.streamId,
      streamGroup: stream.group,
      amount,
      reference,
      createdBy: actor.uid,
      createdByName: clampStr(actor.displayName, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    appendAuditToBatch(
      batch,
      actor,
      'create',
      'revenue',
      id,
      `Recorded ${stream.label}: GHS ${amount.toFixed(2)} on ${input.date}`
    );
    await batch.commit();
    emitDataMutation('revenues');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `revenues/${id}`);
  }
}

export async function updateRevenueEntry(
  actor: UserProfile,
  id: string,
  input: { date: string; streamId: RevenueStreamId; amount: number; reference: string }
): Promise<void> {
  const stream = REVENUE_STREAM_MAP[input.streamId];
  const monthKey = input.date.slice(0, 7);
  const amount = roundPesewa(input.amount);
  const reference = clampStr(input.reference, 240);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'revenues', id), {
      date: input.date,
      monthKey,
      streamId: input.streamId,
      streamGroup: stream.group,
      amount,
      reference,
      updatedAt: serverTimestamp(),
    });
    appendAuditToBatch(
      batch,
      actor,
      'update',
      'revenue',
      id,
      `Updated revenue (${stream.label}) to GHS ${amount.toFixed(2)} on ${input.date}`
    );
    await batch.commit();
    emitDataMutation('revenues');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `revenues/${id}`);
  }
}

export async function deleteRevenueEntry(
  actor: UserProfile,
  id: string,
  description: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'revenues', id));
    appendAuditToBatch(batch, actor, 'delete', 'revenue', id, `Deleted revenue entry: ${description}`);
    await batch.commit();
    emitDataMutation('revenues');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `revenues/${id}`);
  }
}

export async function createExpenditureCategory(actor: UserProfile, name: string): Promise<void> {
  const id = createClientId('cat');
  const cleanName = clampStr(name, 80);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'expenditure_categories', id), {
      companyId: COMPANY_ID,
      name: cleanName,
      isDefault: false,
      isActive: true,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    appendAuditToBatch(batch, actor, 'create', 'category', id, `Created expenditure category "${cleanName}"`);
    await batch.commit();
    emitDataMutation('categories');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenditure_categories/${id}`);
  }
}

export async function updateExpenditureCategory(
  actor: UserProfile,
  id: string,
  input: { name: string; isActive: boolean }
): Promise<void> {
  const cleanName = clampStr(input.name, 80);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'expenditure_categories', id), {
      name: cleanName,
      isActive: input.isActive,
      updatedAt: serverTimestamp(),
    });
    appendAuditToBatch(
      batch,
      actor,
      'update',
      'category',
      id,
      `Updated category "${cleanName}" (${input.isActive ? 'Active' : 'Archived'})`
    );
    await batch.commit();
    emitDataMutation('categories');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `expenditure_categories/${id}`);
  }
}

export async function createExpenditureEntry(
  actor: UserProfile,
  input: {
    date: string;
    categoryId: string;
    categoryName: string;
    description: string;
    amount: number;
    paymentSource: PaymentSource;
    notes: string;
  }
): Promise<void> {
  const id = createClientId('exp');
  const monthKey = input.date.slice(0, 7);
  const amount = roundPesewa(input.amount);
  const description = clampStr(input.description, 200);
  const categoryName = clampStr(input.categoryName, 80);
  const notes = clampStr(input.notes, 240);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'expenditures', id), {
      companyId: COMPANY_ID,
      date: input.date,
      monthKey,
      categoryId: input.categoryId,
      categoryName,
      description,
      amount,
      paymentSource: input.paymentSource,
      notes,
      createdBy: actor.uid,
      createdByName: clampStr(actor.displayName, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    appendAuditToBatch(
      batch,
      actor,
      'create',
      'expenditure',
      id,
      `Recorded ${categoryName} expense (${description}): GHS ${amount.toFixed(2)} via ${input.paymentSource}`
    );
    await batch.commit();
    emitDataMutation('expenditures');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenditures/${id}`);
  }
}

export async function updateExpenditureEntry(
  actor: UserProfile,
  id: string,
  input: {
    date: string;
    categoryId: string;
    categoryName: string;
    description: string;
    amount: number;
    paymentSource: PaymentSource;
    notes: string;
  }
): Promise<void> {
  const monthKey = input.date.slice(0, 7);
  const amount = roundPesewa(input.amount);
  const description = clampStr(input.description, 200);
  const categoryName = clampStr(input.categoryName, 80);
  const notes = clampStr(input.notes, 240);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'expenditures', id), {
      date: input.date,
      monthKey,
      categoryId: input.categoryId,
      categoryName,
      description,
      amount,
      paymentSource: input.paymentSource,
      notes,
      updatedAt: serverTimestamp(),
    });
    appendAuditToBatch(
      batch,
      actor,
      'update',
      'expenditure',
      id,
      `Updated ${categoryName} expense (${description}) to GHS ${amount.toFixed(2)}`
    );
    await batch.commit();
    emitDataMutation('expenditures');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `expenditures/${id}`);
  }
}

export async function deleteExpenditureEntry(
  actor: UserProfile,
  id: string,
  description: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'expenditures', id));
    appendAuditToBatch(batch, actor, 'delete', 'expenditure', id, `Deleted expenditure: ${description}`);
    await batch.commit();
    emitDataMutation('expenditures');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `expenditures/${id}`);
  }
}

export async function createSimCostEntry(
  actor: UserProfile,
  input: { date: string; quantity: number | null; amount: number; notes: string }
): Promise<void> {
  const id = createClientId('sim');
  const monthKey = input.date.slice(0, 7);
  const amount = roundPesewa(input.amount);
  const notes = clampStr(input.notes, 240);
  const quantity = input.quantity !== null && Number.isFinite(input.quantity) ? Math.round(input.quantity) : null;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'sim_costs', id), {
      companyId: COMPANY_ID,
      date: input.date,
      monthKey,
      quantity,
      amount,
      notes,
      createdBy: actor.uid,
      createdByName: clampStr(actor.displayName, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    appendAuditToBatch(
      batch,
      actor,
      'create',
      'sim_cost',
      id,
      `Recorded Cost of SIMs Sold: GHS ${amount.toFixed(2)} on ${input.date}`
    );
    await batch.commit();
    emitDataMutation('sim_costs');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `sim_costs/${id}`);
  }
}

export async function updateSimCostEntry(
  actor: UserProfile,
  id: string,
  input: { date: string; quantity: number | null; amount: number; notes: string }
): Promise<void> {
  const monthKey = input.date.slice(0, 7);
  const amount = roundPesewa(input.amount);
  const notes = clampStr(input.notes, 240);
  const quantity = input.quantity !== null && Number.isFinite(input.quantity) ? Math.round(input.quantity) : null;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'sim_costs', id), {
      date: input.date,
      monthKey,
      quantity,
      amount,
      notes,
      updatedAt: serverTimestamp(),
    });
    appendAuditToBatch(
      batch,
      actor,
      'update',
      'sim_cost',
      id,
      `Updated Cost of SIMs Sold to GHS ${amount.toFixed(2)} on ${input.date}`
    );
    await batch.commit();
    emitDataMutation('sim_costs');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sim_costs/${id}`);
  }
}

export async function deleteSimCostEntry(
  actor: UserProfile,
  id: string,
  description: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'sim_costs', id));
    appendAuditToBatch(batch, actor, 'delete', 'sim_cost', id, `Deleted SIM cost record: ${description}`);
    await batch.commit();
    emitDataMutation('sim_costs');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `sim_costs/${id}`);
  }
}

export async function createCashAllocationEntry(
  actor: UserProfile,
  input: { date: string; amount: number; sourcePerson: string; purpose: string; reference: string }
): Promise<void> {
  const id = createClientId('cash');
  const monthKey = input.date.slice(0, 7);
  const amount = roundPesewa(input.amount);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'cash_allocations', id), {
      companyId: COMPANY_ID,
      date: input.date,
      monthKey,
      amount,
      sourcePerson: clampStr(input.sourcePerson, 120),
      purpose: clampStr(input.purpose, 200),
      reference: clampStr(input.reference, 240),
      createdBy: actor.uid,
      createdByName: clampStr(actor.displayName, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    appendAuditToBatch(
      batch,
      actor,
      'create',
      'cash_allocation',
      id,
      `Received Cash Allocation GHS ${amount.toFixed(2)} from ${input.sourcePerson}`
    );
    await batch.commit();
    emitDataMutation('cash_allocations');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `cash_allocations/${id}`);
  }
}

export async function updateCashAllocationEntry(
  actor: UserProfile,
  id: string,
  input: { date: string; amount: number; sourcePerson: string; purpose: string; reference: string }
): Promise<void> {
  const monthKey = input.date.slice(0, 7);
  const amount = roundPesewa(input.amount);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'cash_allocations', id), {
      date: input.date,
      monthKey,
      amount,
      sourcePerson: clampStr(input.sourcePerson, 120),
      purpose: clampStr(input.purpose, 200),
      reference: clampStr(input.reference, 240),
      updatedAt: serverTimestamp(),
    });
    appendAuditToBatch(
      batch,
      actor,
      'update',
      'cash_allocation',
      id,
      `Updated Cash Allocation to GHS ${amount.toFixed(2)} (${input.sourcePerson})`
    );
    await batch.commit();
    emitDataMutation('cash_allocations');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `cash_allocations/${id}`);
  }
}

export async function deleteCashAllocationEntry(
  actor: UserProfile,
  id: string,
  description: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'cash_allocations', id));
    appendAuditToBatch(batch, actor, 'delete', 'cash_allocation', id, `Deleted cash allocation: ${description}`);
    await batch.commit();
    emitDataMutation('cash_allocations');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `cash_allocations/${id}`);
  }
}

export async function saveMonthlyBudget(
  actor: UserProfile,
  input: {
    monthKey: string;
    status: 'draft' | 'approved';
    streamTargets: Record<string, number>;
    simCostTarget: number;
    categoryTargets: Record<string, number>;
    sourceHistoryMonths: string[];
    existsInDb: boolean;
  }
): Promise<void> {
  const budgetRef = doc(db, 'budgets', input.monthKey);
  const isApproving = input.status === 'approved';
  const cleanStreams: Record<string, number> = {};
  for (const [k, v] of Object.entries(input.streamTargets)) {
    cleanStreams[k] = roundPesewa(Math.max(0, Number(v) || 0));
  }
  const cleanCats: Record<string, number> = {};
  for (const [k, v] of Object.entries(input.categoryTargets)) {
    cleanCats[k] = roundPesewa(Math.max(0, Number(v) || 0));
  }

  try {
    const batch = writeBatch(db);
    if (!input.existsInDb) {
      batch.set(budgetRef, {
        companyId: COMPANY_ID,
        monthKey: input.monthKey,
        status: input.status,
        streamTargets: cleanStreams,
        simCostTarget: roundPesewa(Math.max(0, input.simCostTarget)),
        categoryTargets: cleanCats,
        sourceHistoryMonths: input.sourceHistoryMonths.slice(0, 3),
        createdBy: actor.uid,
        approvedBy: isApproving ? actor.uid : null,
        approvedByName: isApproving ? clampStr(actor.displayName, 120) : null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(budgetRef, {
        status: input.status,
        streamTargets: cleanStreams,
        simCostTarget: roundPesewa(Math.max(0, input.simCostTarget)),
        categoryTargets: cleanCats,
        sourceHistoryMonths: input.sourceHistoryMonths.slice(0, 3),
        ...(isApproving
          ? {
              approvedBy: actor.uid,
              approvedByName: clampStr(actor.displayName, 120),
            }
          : {}),
        updatedAt: serverTimestamp(),
      });
    }

    appendAuditToBatch(
      batch,
      actor,
      isApproving ? 'approve_budget' : 'update',
      'budget',
      input.monthKey,
      `${isApproving ? 'Approved' : 'Saved draft'} budget for ${input.monthKey}`
    );
    await batch.commit();
    emitDataMutation('budgets');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `budgets/${input.monthKey}`);
  }
}

export async function updateInitialCashSettings(
  actor: UserProfile,
  input: {
    initialCashOpeningBalance: number;
    initialCashStartMonth: string;
    categoriesInitialized: boolean;
    existsInDb: boolean;
  }
): Promise<void> {
  const ref = doc(db, 'settings', 'company');
  const balance = roundPesewa(input.initialCashOpeningBalance);

  try {
    const batch = writeBatch(db);
    if (!input.existsInDb) {
      batch.set(ref, {
        companyId: COMPANY_ID,
        initialCashOpeningBalance: balance,
        initialCashStartMonth: input.initialCashStartMonth,
        categoriesInitialized: input.categoriesInitialized,
        updatedBy: actor.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(ref, {
        initialCashOpeningBalance: balance,
        initialCashStartMonth: input.initialCashStartMonth,
        updatedBy: actor.uid,
        updatedAt: serverTimestamp(),
      });
    }

    appendAuditToBatch(
      batch,
      actor,
      'settings_update',
      'settings',
      'company',
      `Set initial Cash Allocation opening balance to GHS ${balance.toFixed(2)} starting ${input.initialCashStartMonth}`
    );
    await batch.commit();
    emitDataMutation('settings');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/company');
  }
}

export async function fetchRevenues(): Promise<RevenueEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'revenues'), where('companyId', '==', COMPANY_ID), limit(500))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RevenueEntry, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'revenues');
  }
}

export async function fetchExpenditures(): Promise<ExpenditureEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'expenditures'), where('companyId', '==', COMPANY_ID), limit(500))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExpenditureEntry, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'expenditures');
  }
}

export async function fetchExpenditureCategories(): Promise<ExpenditureCategory[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'expenditure_categories'),
        where('companyId', '==', COMPANY_ID),
        limit(100)
      )
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ExpenditureCategory, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'expenditure_categories');
  }
}

export async function fetchSimCosts(): Promise<SimCostEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'sim_costs'), where('companyId', '==', COMPANY_ID), limit(500))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SimCostEntry, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'sim_costs');
  }
}

export async function fetchCashAllocations(): Promise<CashAllocationEntry[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'cash_allocations'),
        where('companyId', '==', COMPANY_ID),
        limit(500)
      )
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CashAllocationEntry, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cash_allocations');
  }
}

export async function fetchBudgets(): Promise<MonthlyBudget[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'budgets'), where('companyId', '==', COMPANY_ID), limit(60))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MonthlyBudget, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'budgets');
  }
}

export async function fetchCompanySettings(): Promise<CompanySettings | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'company'));
    return snap.exists() ? (snap.data() as CompanySettings) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/company');
  }
}

export async function fetchAuditLogs(): Promise<AuditLogEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'audit_logs'), where('companyId', '==', COMPANY_ID), limit(100))
    );
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AuditLogEntry, 'id'>),
    }));
    list.sort((a, b) => {
      const ta = a.timestamp?.toMillis?.() ?? 0;
      const tb = b.timestamp?.toMillis?.() ?? 0;
      return tb - ta;
    });
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'audit_logs');
  }
}

export async function fetchTeamUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'users'), where('active', 'in', [true, false]), limit(50))
    );
    const list = snap.docs.map((d) => d.data() as UserProfile);
    list.sort((a, b) => a.username.localeCompare(b.username));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

