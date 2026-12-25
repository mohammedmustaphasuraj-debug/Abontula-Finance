import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { AlertTriangle, CheckCircle2, ExternalLink, RefreshCw } from 'lucide-react';
import {
  auth,
  FIRESTORE_PRICING_URL,
  FIRESTORE_UPGRADE_URL,
  formatFirestoreErrorMessage,
  isQuotaExceededError,
} from './firebase';
import {
  AppSection,
  AuditLogEntry,
  CashAllocationEntry,
  CompanySettings,
  ExpenditureCategory,
  ExpenditureEntry,
  MonthlyBudget,
  RevenueEntry,
  SimCostEntry,
  UserProfile,
} from './types/finance';
import {
  clearProfileCache,
  DataScope,
  ensureDefaultCategoriesAndSettings,
  fetchAuditLogs,
  fetchBudgets,
  fetchCashAllocations,
  fetchCompanySettings,
  fetchExpenditureCategories,
  fetchExpenditures,
  fetchRevenues,
  fetchSimCosts,
  fetchTeamUsers,
  loadOrBootstrapUserProfile,
  onDataMutation,
  signInWithUsernamePassword,
} from './services/firestoreService';
import { getCurrentMonthKey } from './utils/format';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DashboardView } from './components/DashboardView';
import { RevenueView } from './components/RevenueView';
import { ExpenditureView } from './components/ExpenditureView';
import { SimCostView } from './components/SimCostView';
import { ProfitLossView } from './components/ProfitLossView';
import { BudgetForecastView } from './components/BudgetForecastView';
import { CashAllocationView } from './components/CashAllocationView';
import { RemarksView } from './components/RemarksView';
import { ReportsView } from './components/ReportsView';
import { AdminAuditView } from './components/AdminAuditView';

function AefmsWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [providerDisabledError, setProviderDisabledError] = useState(false);
  const [authQuotaError, setAuthQuotaError] = useState(false);

  const [activeSection, setActiveSection] = useState<AppSection>('dashboard');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() => getCurrentMonthKey());
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [revenues, setRevenues] = useState<RevenueEntry[]>([]);
  const [expenditures, setExpenditures] = useState<ExpenditureEntry[]>([]);
  const [categories, setCategories] = useState<ExpenditureCategory[]>([]);
  const [simCosts, setSimCosts] = useState<SimCostEntry[]>([]);
  const [cashAllocations, setCashAllocations] = useState<CashAllocationEntry[]>([]);
  const [budgets, setBudgets] = useState<MonthlyBudget[]>([]);
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoaded, setAuditLoaded] = useState(false);
  const [teamUsers, setTeamUsers] = useState<UserProfile[]>([]);
  const [teamLoaded, setTeamLoaded] = useState(false);

  const [dataLoading, setDataLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [quotaError, setQuotaError] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const initAttemptedForUidRef = useRef<string | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        clearProfileCache();
        setUserProfile(null);
        setAuthReady(true);
        return;
      }

      try {
        const profile = await loadOrBootstrapUserProfile(firebaseUser.uid, firebaseUser.email);
        if (!profile) {
          await signOut(auth);
          setUserProfile(null);
          setAuthQuotaError(false);
          setAuthError('This account has been deactivated or is not authorized.');
        } else {
          setUserProfile(profile);
          setAuthQuotaError(false);
          setAuthError(null);
        }
      } catch (err) {
        setAuthQuotaError(isQuotaExceededError(err));
        setAuthError(formatFirestoreErrorMessage(err));
        setUserProfile(null);
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  const uid = userProfile?.uid;
  const userRole = userProfile?.role;

  const handleLoadFailure = useCallback((err: unknown) => {
    if (isQuotaExceededError(err)) {
      setQuotaError(formatFirestoreErrorMessage(err));
      return true;
    }
    setFatalError(err instanceof Error ? err : new Error(String(err)));
    return false;
  }, []);

  const loadCoreData = useCallback(
    async (isManualRefresh = false) => {
      if (!uid) return;
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setDataLoading(true);
      }
      setQuotaError(null);

      try {
        // Fetch settings/company first (1 read) so quota exhaustion short-circuits immediately
        const loadedSettings = await fetchCompanySettings();
        setSettings(loadedSettings);
        setSettingsLoaded(true);

        const [
          loadedCategories,
          loadedRevenues,
          loadedExpenditures,
          loadedSimCosts,
          loadedCash,
          loadedBudgets,
        ] = await Promise.all([
          fetchExpenditureCategories(),
          fetchRevenues(),
          fetchExpenditures(),
          fetchSimCosts(),
          fetchCashAllocations(),
          fetchBudgets(),
        ]);

        setCategories(loadedCategories);
        setCategoriesLoaded(true);
        setRevenues(loadedRevenues);
        setExpenditures(loadedExpenditures);
        setSimCosts(loadedSimCosts);
        setCashAllocations(loadedCash);
        setBudgets(loadedBudgets);
      } catch (err) {
        handleLoadFailure(err);
      } finally {
        setDataLoading(false);
        setRefreshing(false);
      }
    },
    [uid, handleLoadFailure]
  );

  const loadAdminData = useCallback(async () => {
    if (!uid) return;
    try {
      const logs = await fetchAuditLogs();
      setAuditLogs(logs);
      setAuditLoaded(true);

      if (userRole === 'general_manager') {
        const usersList = await fetchTeamUsers();
        setTeamUsers(usersList);
        setTeamLoaded(true);
      } else {
        setTeamUsers([]);
        setTeamLoaded(true);
      }
    } catch (err) {
      handleLoadFailure(err);
    }
  }, [uid, userRole, handleLoadFailure]);

  // Load core financial data once on authenticated session start
  useEffect(() => {
    if (!authReady || !uid) {
      setDataLoading(false);
      setRevenues([]);
      setExpenditures([]);
      setCategories([]);
      setSimCosts([]);
      setCashAllocations([]);
      setBudgets([]);
      setSettings(null);
      setSettingsLoaded(false);
      setCategoriesLoaded(false);
      setAuditLogs([]);
      setAuditLoaded(false);
      setTeamUsers([]);
      setTeamLoaded(false);
      setQuotaError(null);
      initAttemptedForUidRef.current = null;
      return;
    }

    void loadCoreData(false);
  }, [authReady, uid, loadCoreData]);

  // Lazy-load Admin Audit & Team Users ONLY when the user opens the admin section
  useEffect(() => {
    if (!authReady || !uid || activeSection !== 'admin' || quotaError) return;
    if (!auditLoaded || (userRole === 'general_manager' && !teamLoaded)) {
      void loadAdminData();
    }
  }, [authReady, uid, activeSection, auditLoaded, teamLoaded, userRole, quotaError, loadAdminData]);

  // Refresh only the mutated collection after any create/update/delete operation
  useEffect(() => {
    if (!uid) return;
    return onDataMutation((scope: DataScope) => {
      // Any mutation also writes an audit log; mark audit cache stale so it refreshes if Admin is opened
      setAuditLoaded(false);

      const refreshScope = async () => {
        try {
          switch (scope) {
            case 'revenues':
              setRevenues(await fetchRevenues());
              break;
            case 'expenditures':
              setExpenditures(await fetchExpenditures());
              break;
            case 'categories':
              setCategories(await fetchExpenditureCategories());
              setCategoriesLoaded(true);
              break;
            case 'sim_costs':
              setSimCosts(await fetchSimCosts());
              break;
            case 'cash_allocations':
              setCashAllocations(await fetchCashAllocations());
              break;
            case 'budgets':
              setBudgets(await fetchBudgets());
              break;
            case 'settings':
              setSettings(await fetchCompanySettings());
              setSettingsLoaded(true);
              break;
            case 'team_users':
              if (userRole === 'general_manager') {
                setTeamUsers(await fetchTeamUsers());
                setTeamLoaded(true);
              }
              break;
          }
          if (activeSection === 'admin') {
            setAuditLogs(await fetchAuditLogs());
            setAuditLoaded(true);
          }
        } catch (err) {
          handleLoadFailure(err);
        }
      };

      void refreshScope();
    });
  }, [uid, userRole, activeSection, handleLoadFailure]);

  // Initialize default expenditure categories once per session if uninitialized
  useEffect(() => {
    if (!userProfile || !settingsLoaded || !categoriesLoaded || quotaError) return;
    if (settings?.categoriesInitialized) return;
    if (initAttemptedForUidRef.current === userProfile.uid) return;

    initAttemptedForUidRef.current = userProfile.uid;
    void ensureDefaultCategoriesAndSettings(userProfile, categories, settings).catch((err) => {
      handleLoadFailure(err);
    });
  }, [userProfile, settingsLoaded, categoriesLoaded, categories, settings, quotaError, handleLoadFailure]);

  async function handleSignIn(username: string, password: string) {
    setAuthError(null);
    setProviderDisabledError(false);
    setAuthQuotaError(false);
    setAuthSubmitting(true);
    try {
      const profile = await signInWithUsernamePassword(username, password);
      setUserProfile(profile);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/operation-not-allowed') {
        setProviderDisabledError(true);
        setAuthError(
          'Email/Password sign-in is not yet enabled in your Firebase project.'
        );
      } else {
        setAuthQuotaError(isQuotaExceededError(err));
        setAuthError(formatFirestoreErrorMessage(err));
      }
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleSignOut() {
    setAuthError(null);
    setProviderDisabledError(false);
    setAuthQuotaError(false);
    setQuotaError(null);
    clearProfileCache();
    await signOut(auth);
  }

  async function handleManualRefresh() {
    await loadCoreData(true);
    if (activeSection === 'admin') {
      await loadAdminData();
    }
  }

  if (!authReady || !userProfile) {
    return (
      <AuthGate
        loading={!authReady}
        submitting={authSubmitting}
        authError={authError}
        providerDisabledError={providerDisabledError}
        quotaExceededError={authQuotaError}
        onSignIn={handleSignIn}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        userRole={userProfile.role}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeSection={activeSection}
          selectedMonthKey={selectedMonthKey}
          onChangeMonthKey={setSelectedMonthKey}
          user={userProfile}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRefresh={handleManualRefresh}
          refreshing={refreshing}
          onSignOut={handleSignOut}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          {quotaError && (
            <div
              role="alert"
              className="bg-amber-50 border border-amber-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start gap-3 no-print"
            >
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0 text-xs sm:text-sm text-amber-950 space-y-1.5">
                <div className="font-semibold">
                  Daily Firestore Free-Tier Read Quota Reached
                </div>
                <p className="text-amber-900">
                  {quotaError} Cached records remain viewable where available. Limits reset the next
                  day at <strong>midnight Pacific</strong>; detailed limits are under the{' '}
                  <strong>Spark</strong> plan column in the{' '}
                  <a
                    href={FIRESTORE_PRICING_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-medium"
                  >
                    Enterprise edition Firestore pricing page
                  </a>
                  .
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-4">
                  <a
                    href={FIRESTORE_UPGRADE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800 hover:underline"
                  >
                    Open Firestore Database Upgrade Dialog
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={handleManualRefresh}
                    disabled={refreshing}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-950 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    {refreshing ? 'Retrying...' : 'Retry Sync'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'dashboard' && (
            <DashboardView
              selectedMonthKey={selectedMonthKey}
              revenues={revenues}
              expenditures={expenditures}
              categories={categories}
              simCosts={simCosts}
              cashAllocations={cashAllocations}
              budgets={budgets}
              settings={settings}
              loading={dataLoading}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'revenue' && (
            <RevenueView
              selectedMonthKey={selectedMonthKey}
              revenues={revenues}
              user={userProfile}
              onNotify={showToast}
            />
          )}

          {activeSection === 'expenditure' && (
            <ExpenditureView
              selectedMonthKey={selectedMonthKey}
              expenditures={expenditures}
              categories={categories}
              user={userProfile}
              onNotify={showToast}
            />
          )}

          {activeSection === 'sim_costs' && (
            <SimCostView
              selectedMonthKey={selectedMonthKey}
              simCosts={simCosts}
              revenues={revenues}
              user={userProfile}
              onNotify={showToast}
            />
          )}

          {activeSection === 'profit_loss' && (
            <ProfitLossView
              selectedMonthKey={selectedMonthKey}
              revenues={revenues}
              expenditures={expenditures}
              simCosts={simCosts}
            />
          )}

          {activeSection === 'budget_forecast' && (
            <BudgetForecastView
              selectedMonthKey={selectedMonthKey}
              revenues={revenues}
              expenditures={expenditures}
              categories={categories}
              simCosts={simCosts}
              budgets={budgets}
              user={userProfile}
              onNotify={showToast}
            />
          )}

          {activeSection === 'cash_allocation' && (
            <CashAllocationView
              selectedMonthKey={selectedMonthKey}
              cashAllocations={cashAllocations}
              expenditures={expenditures}
              settings={settings}
              user={userProfile}
              onNotify={showToast}
            />
          )}

          {activeSection === 'remarks' && (
            <RemarksView
              selectedMonthKey={selectedMonthKey}
              revenues={revenues}
              expenditures={expenditures}
              categories={categories}
              simCosts={simCosts}
              cashAllocations={cashAllocations}
              budgets={budgets}
              settings={settings}
            />
          )}

          {activeSection === 'reports' && (
            <ReportsView
              selectedMonthKey={selectedMonthKey}
              revenues={revenues}
              expenditures={expenditures}
              categories={categories}
              simCosts={simCosts}
              cashAllocations={cashAllocations}
              budgets={budgets}
              settings={settings}
            />
          )}

          {activeSection === 'admin' && (
            <AdminAuditView
              user={userProfile}
              teamUsers={teamUsers}
              auditLogs={auditLogs}
              onNotify={showToast}
            />
          )}
        </main>
      </div>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-3 rounded-lg shadow-lg flex items-center gap-2 no-print"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AefmsWorkspace />
    </ErrorBoundary>
  );
}
