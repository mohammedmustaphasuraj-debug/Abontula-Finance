import { Calendar, LogOut, Menu, RefreshCw } from 'lucide-react';
import { AppSection, UserProfile } from '../types/finance';
import { buildMonthKey, formatRoleLabel, MONTH_NAMES, parseMonthKey } from '../utils/format';

interface TopBarProps {
  activeSection: AppSection;
  selectedMonthKey: string;
  onChangeMonthKey: (monthKey: string) => void;
  user: UserProfile;
  onOpenMobileMenu: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  onSignOut: () => void;
}

const SECTION_TITLES: Record<AppSection, string> = {
  dashboard: 'Executive Financial Dashboard',
  revenue: 'Revenue Management',
  expenditure: 'Expenditure Management',
  sim_costs: 'Cost of SIMs Sold',
  profit_loss: 'Profit and Loss Account',
  budget_forecast: 'Monthly Budgeting & Financial Forecasting',
  cash_allocation: 'Cash Allocation & Expenditure Control',
  remarks: 'Financial Remarks & Month-over-Month Comparison',
  reports: 'Reports & Analytics',
  admin: 'User Accounts, Access Control & Audit Trail',
};

export function TopBar({
  activeSection,
  selectedMonthKey,
  onChangeMonthKey,
  user,
  onOpenMobileMenu,
  onRefresh,
  refreshing = false,
  onSignOut,
}: TopBarProps) {
  const { year, month } = parseMonthKey(selectedMonthKey);
  const currentYear = new Date().getFullYear();
  const years: number[] = [];
  for (let y = currentYear - 5; y <= currentYear + 2; y++) {
    years.push(y);
  }

  return (
    <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <h1 className="font-display text-base sm:text-lg font-semibold text-slate-900 truncate">
          {SECTION_TITLES[activeSection]}
        </h1>
      </div>

      <div className="flex items-center gap-3 sm:gap-4 shrink-0">
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            title="Sync latest records from database"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{refreshing ? 'Syncing...' : 'Sync'}</span>
          </button>
        )}

        <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
          <Calendar className="w-4 h-4 text-blue-700 shrink-0 hidden sm:block" />
          <label htmlFor="global-month-select" className="sr-only">
            Select Month
          </label>
          <select
            id="global-month-select"
            value={month}
            onChange={(e) => onChangeMonthKey(buildMonthKey(year, Number(e.target.value)))}
            className="bg-transparent text-xs sm:text-sm font-medium text-slate-800 focus:outline-none cursor-pointer"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>
          <span className="text-slate-300" aria-hidden="true">
            /
          </span>
          <label htmlFor="global-year-select" className="sr-only">
            Select Year
          </label>
          <select
            id="global-year-select"
            value={year}
            onChange={(e) => onChangeMonthKey(buildMonthKey(Number(e.target.value), month))}
            className="bg-transparent text-xs sm:text-sm font-num font-medium text-slate-800 focus:outline-none cursor-pointer"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3 pl-2 border-l border-slate-200">
          <div className="hidden md:block text-right leading-tight">
            <div className="text-xs font-semibold text-slate-900 truncate max-w-[160px]">
              {user.displayName}
            </div>
            <div className="text-[11px] text-slate-500">
              @{user.username} · {formatRoleLabel(user.role)}
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            title="Sign out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
