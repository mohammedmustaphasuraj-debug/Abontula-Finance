import type { Timestamp } from 'firebase/firestore';

export const COMPANY_ID = 'abontula_enterprise' as const;
export const COMPANY_NAME = 'ABONTULA ENTERPRISE' as const;
export const SYSTEM_NAME = 'Abontula Enterprise Financial Management System (AEFMS)' as const;
export const DEFAULT_ADMIN_USERNAME = 'Mustapha' as const;
export const DEFAULT_ADMIN_INTERNAL_EMAIL = 'mustapha@abontula.local' as const;

export type UserRole = 'general_manager' | 'accountant';

export interface UserProfile {
  uid: string;
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type StreamGroup = 'commission' | 'sim_sales' | 'boutique_profit';

export type RevenueStreamId =
  | 'mtn_teller_daily_commissions'
  | 'mtn_momo_cash_in_commissions'
  | 'mtn_momo_cash_out_commissions'
  | 'telecel_super_agent_commissions'
  | 'telecel_agent_commissions'
  | 'telecel_teller_daily_commissions'
  | 'airtime_commissions'
  | 'ghana_pay_commissions'
  | 'fidelity_commissions'
  | 'access_commissions'
  | 'absa_commissions'
  | 'ecobank_commissions'
  | 'sim_registration_commissions'
  | 'sim_replacement_commissions'
  | 'sim_sales_revenue'
  | 'boutique_sales_profit';

export interface RevenueStreamDef {
  id: RevenueStreamId;
  order: number;
  label: string;
  group: StreamGroup;
}

export const REVENUE_STREAMS: readonly RevenueStreamDef[] = [
  { id: 'mtn_teller_daily_commissions', order: 1, label: 'MTN Teller Daily Commissions', group: 'commission' },
  { id: 'mtn_momo_cash_in_commissions', order: 2, label: 'MTN MOMO Cash In Commissions', group: 'commission' },
  { id: 'mtn_momo_cash_out_commissions', order: 3, label: 'MTN MOMO Cash Out Commissions', group: 'commission' },
  { id: 'telecel_super_agent_commissions', order: 4, label: 'Telecel Super Agent Commissions', group: 'commission' },
  { id: 'telecel_agent_commissions', order: 5, label: 'Telecel Agent Commissions', group: 'commission' },
  { id: 'telecel_teller_daily_commissions', order: 6, label: 'Telecel Teller Daily Commissions', group: 'commission' },
  { id: 'airtime_commissions', order: 7, label: 'Airtime Commissions', group: 'commission' },
  { id: 'ghana_pay_commissions', order: 8, label: 'Ghana Pay Commissions', group: 'commission' },
  { id: 'fidelity_commissions', order: 9, label: 'Fidelity Commissions', group: 'commission' },
  { id: 'access_commissions', order: 10, label: 'Access Commissions', group: 'commission' },
  { id: 'absa_commissions', order: 11, label: 'ABSA Commissions', group: 'commission' },
  { id: 'ecobank_commissions', order: 12, label: 'ECOBANK Commissions', group: 'commission' },
  { id: 'sim_registration_commissions', order: 13, label: 'SIM Registration Commissions', group: 'commission' },
  { id: 'sim_replacement_commissions', order: 14, label: 'SIM Replacement Commissions', group: 'commission' },
  { id: 'sim_sales_revenue', order: 15, label: 'SIM Sales Revenue', group: 'sim_sales' },
  { id: 'boutique_sales_profit', order: 16, label: 'Boutique Sales Profit', group: 'boutique_profit' },
] as const;

export const REVENUE_STREAM_MAP: Record<RevenueStreamId, RevenueStreamDef> = REVENUE_STREAMS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<RevenueStreamId, RevenueStreamDef>
);

export const DEFAULT_EXPENDITURE_CATEGORIES: readonly string[] = [
  'Salaries & Wages',
  'Rent & Utilities',
  'Transport & Fuel',
  'Office Supplies & Stationery',
  'Repairs & Maintenance',
  'Bank & Float Charges',
  'Security & Cleaning',
  'Miscellaneous',
] as const;

export type PaymentSource = 'allocated_cash' | 'bank_transfer' | 'momo_wallet' | 'other';

export const PAYMENT_SOURCES: readonly { id: PaymentSource; label: string }[] = [
  { id: 'allocated_cash', label: 'Allocated Cash Fund' },
  { id: 'bank_transfer', label: 'Company Bank Account' },
  { id: 'momo_wallet', label: 'Mobile Money Wallet' },
  { id: 'other', label: 'Other Company Funds' },
] as const;

export const PAYMENT_SOURCE_LABELS: Record<PaymentSource, string> = {
  allocated_cash: 'Allocated Cash Fund',
  bank_transfer: 'Company Bank Account',
  momo_wallet: 'Mobile Money Wallet',
  other: 'Other Company Funds',
};

export interface RevenueEntry {
  id: string;
  companyId: typeof COMPANY_ID;
  date: string;
  monthKey: string;
  streamId: RevenueStreamId;
  streamGroup: StreamGroup;
  amount: number;
  reference: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ExpenditureCategory {
  id: string;
  companyId: typeof COMPANY_ID;
  name: string;
  isDefault: boolean;
  isActive: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ExpenditureEntry {
  id: string;
  companyId: typeof COMPANY_ID;
  date: string;
  monthKey: string;
  categoryId: string;
  categoryName: string;
  description: string;
  amount: number;
  paymentSource: PaymentSource;
  notes: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SimCostEntry {
  id: string;
  companyId: typeof COMPANY_ID;
  date: string;
  monthKey: string;
  quantity: number | null;
  amount: number;
  notes: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CashAllocationEntry {
  id: string;
  companyId: typeof COMPANY_ID;
  date: string;
  monthKey: string;
  amount: number;
  sourcePerson: string;
  purpose: string;
  reference: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type BudgetStatus = 'draft' | 'approved';

export interface MonthlyBudget {
  id: string;
  companyId: typeof COMPANY_ID;
  monthKey: string;
  status: BudgetStatus;
  streamTargets: Record<string, number>;
  simCostTarget: number;
  categoryTargets: Record<string, number>;
  sourceHistoryMonths: string[];
  createdBy: string;
  approvedBy?: string | null;
  approvedByName?: string | null;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CompanySettings {
  companyId: typeof COMPANY_ID;
  initialCashOpeningBalance: number;
  initialCashStartMonth: string;
  categoriesInitialized: boolean;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export type AuditAction = 'create' | 'update' | 'delete' | 'approve_budget' | 'role_change' | 'settings_update';
export type AuditEntityType =
  | 'revenue'
  | 'expenditure'
  | 'category'
  | 'sim_cost'
  | 'cash_allocation'
  | 'budget'
  | 'settings'
  | 'team_access';

export interface AuditLogEntry {
  id: string;
  companyId: typeof COMPANY_ID;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  summary: string;
  timestamp?: Timestamp;
}

export type AppSection =
  | 'dashboard'
  | 'revenue'
  | 'expenditure'
  | 'sim_costs'
  | 'profit_loss'
  | 'budget_forecast'
  | 'cash_allocation'
  | 'remarks'
  | 'reports'
  | 'admin';
