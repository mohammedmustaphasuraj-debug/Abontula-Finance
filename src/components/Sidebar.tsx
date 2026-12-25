import {
  BarChart3,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileSpreadsheet,
  LayoutDashboard,
  MessageSquareText,
  Receipt,
  ShieldCheck,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { AppSection, COMPANY_NAME, UserRole } from '../types/finance';
import { CompanyLogoMark } from './CompanyLogo';

interface SidebarProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  userRole: UserRole;
}

const NAV_ITEMS: {
  id: AppSection;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'revenue', label: 'Revenue Entry', icon: TrendingUp },
  { id: 'expenditure', label: 'Expenditure', icon: Receipt },
  { id: 'sim_costs', label: 'Cost of SIMs Sold', icon: Cpu },
  { id: 'profit_loss', label: 'Profit & Loss', icon: Calculator },
  { id: 'budget_forecast', label: 'Budget & Forecast', icon: BarChart3 },
  { id: 'cash_allocation', label: 'Cash Allocation', icon: Wallet },
  { id: 'remarks', label: 'Remarks & Comments', icon: MessageSquareText },
  { id: 'reports', label: 'Reports & Export', icon: FileSpreadsheet },
  { id: 'admin', label: 'Access & Audit Trail', icon: ShieldCheck },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  userRole,
}: SidebarProps) {
  const renderNavContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-16 px-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-1 shrink-0">
            <CompanyLogoMark className="w-full h-full" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-slate-900 truncate">
                {COMPANY_NAME}
              </div>
              <div className="text-[11px] font-medium text-emerald-700 truncate">
                AEFMS · GHS Ledger
              </div>
            </div>
          )}
        </div>

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:inline-flex p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                if (isMobile) onCloseMobile();
              }}
              title={collapsed && !isMobile ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-800 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              } ${collapsed && !isMobile ? 'justify-center px-2' : ''}`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-500'}`} />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {(!collapsed || isMobile) && (
        <div className="p-4 border-t border-slate-200 text-xs text-slate-500">
          <div className="font-medium text-slate-700">
            Role: {userRole === 'general_manager' ? 'General Manager' : 'Accountant'}
          </div>
          <div className="mt-0.5 text-slate-500">Currency: Ghana Cedis (GHS)</div>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 no-print ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{renderNavContent(true)}</div>
        </div>
      )}
    </>
  );
}
