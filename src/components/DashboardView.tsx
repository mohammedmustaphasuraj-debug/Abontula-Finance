import {
  ArrowRight,
  BarChart3,
  Calculator,
  Cpu,
  MessageSquareText,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  AppSection,
  CashAllocationEntry,
  CompanySettings,
  ExpenditureCategory,
  ExpenditureEntry,
  MonthlyBudget,
  RevenueEntry,
  SimCostEntry,
} from '../types/finance';
import {
  computeBudgetVsActual,
  computeCashAllocationSummary,
  computeMonthlyTrends,
  computeProfitAndLossForMonths,
  computeThreeMonthForecast,
  generateFinancialCommentary,
} from '../utils/calculations';
import { formatGHS, formatMonthLabel, formatShortMonthLabel, shiftMonthKey } from '../utils/format';

interface DashboardViewProps {
  selectedMonthKey: string;
  revenues: RevenueEntry[];
  expenditures: ExpenditureEntry[];
  categories: ExpenditureCategory[];
  simCosts: SimCostEntry[];
  cashAllocations: CashAllocationEntry[];
  budgets: MonthlyBudget[];
  settings: CompanySettings | null;
  loading: boolean;
  onNavigate: (section: AppSection) => void;
}

export function DashboardView({
  selectedMonthKey,
  revenues,
  expenditures,
  categories,
  simCosts,
  cashAllocations,
  budgets,
  settings,
  loading,
  onNavigate,
}: DashboardViewProps) {
  const pnl = computeProfitAndLossForMonths(
    [selectedMonthKey],
    selectedMonthKey,
    revenues,
    simCosts,
    expenditures
  );

  const cashSummary = computeCashAllocationSummary(
    cashAllocations,
    expenditures,
    settings,
    selectedMonthKey
  );

  const currentForecast = computeThreeMonthForecast(
    selectedMonthKey,
    revenues,
    simCosts,
    expenditures,
    categories
  );

  const savedCurrentBudget = budgets.find((b) => b.monthKey === selectedMonthKey);
  const budgetVsActual = computeBudgetVsActual(
    selectedMonthKey,
    savedCurrentBudget,
    currentForecast,
    revenues,
    simCosts,
    expenditures,
    categories
  );

  const nextMonthKey = shiftMonthKey(selectedMonthKey, 1);
  const nextMonthForecast = computeThreeMonthForecast(
    nextMonthKey,
    revenues,
    simCosts,
    expenditures,
    categories
  );
  const savedNextBudget = budgets.find((b) => b.monthKey === nextMonthKey);
  const nextMonthExpectedRevenue = savedNextBudget
    ? Object.values(savedNextBudget.streamTargets).reduce((s, v) => s + v, 0)
    : nextMonthForecast.expectedTotalIncome;
  const nextMonthExpectedExpenditure = savedNextBudget
    ? Object.values(savedNextBudget.categoryTargets).reduce((s, v) => s + v, 0)
    : nextMonthForecast.expectedTotalExpenditure;
  const nextMonthExpectedSimCost = savedNextBudget
    ? savedNextBudget.simCostTarget
    : nextMonthForecast.expectedSimCost;
  const nextMonthExpectedNet =
    nextMonthExpectedRevenue - nextMonthExpectedSimCost - nextMonthExpectedExpenditure;

  const trends = computeMonthlyTrends(selectedMonthKey, 6, revenues, simCosts, expenditures);
  const maxTrendValue = Math.max(
    1,
    ...trends.flatMap((t) => [t.totalIncome, t.operatingExpenditure + t.costOfSimsSold])
  );

  const commentary = generateFinancialCommentary(
    selectedMonthKey,
    revenues,
    simCosts,
    expenditures,
    cashAllocations,
    budgets,
    settings,
    categories
  );
  const previewRemarks = [
    ...commentary.executiveRemarks,
    ...commentary.revenueRemarks.slice(0, 1),
    ...commentary.expenditureRemarks.slice(0, 1),
  ].slice(0, 3);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 h-28 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 h-72 animate-pulse" />
          <div className="bg-white border border-slate-200 rounded-xl p-5 h-72 animate-pulse" />
        </div>
      </div>
    );
  }

  const isProfit = pnl.netProfitOrLoss >= 0;
  const isCashNegative = cashSummary.selectedMonth.closingBalance < 0;

  return (
    <div className="space-y-6">
      {/* Period context bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Financial Period · {formatMonthLabel(selectedMonthKey)}
          </p>
          <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
            Monthly Performance Overview
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('revenue')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Record Revenue
          </button>
          <button
            type="button"
            onClick={() => onNavigate('expenditure')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Receipt className="w-3.5 h-3.5" />
            Record Expense
          </button>
          <button
            type="button"
            onClick={() => onNavigate('cash_allocation')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Wallet className="w-3.5 h-3.5" />
            Cash Allocation
          </button>
        </div>
      </div>

      {/* Primary P&L KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Revenue</span>
            <TrendingUp className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-2 font-num text-2xl font-bold text-slate-900">
            {formatGHS(pnl.totalIncome)}
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center gap-1.5">
            <span>Commissions {formatGHS(pnl.totalCommissions)}</span>
            <span aria-hidden="true">·</span>
            <span>Other {formatGHS(pnl.totalOtherIncome)}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Operating Expenditure</span>
            <Receipt className="w-4 h-4 text-blue-700" />
          </div>
          <div className="mt-2 font-num text-2xl font-bold text-slate-900">
            {formatGHS(pnl.totalOperatingExpenditure)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {pnl.expenditureBreakdown.length} active expense{' '}
            {pnl.expenditureBreakdown.length === 1 ? 'category' : 'categories'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Cost of SIMs Sold</span>
            <Cpu className="w-4 h-4 text-slate-500" />
          </div>
          <div className="mt-2 font-num text-2xl font-bold text-slate-900">
            {formatGHS(pnl.costOfSimsSold)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Deducted from SIM Sales Revenue ({formatGHS(pnl.simSalesRevenue)})
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Net Profit / Loss</span>
            {isProfit ? (
              <TrendingUp className="w-4 h-4 text-emerald-700" />
            ) : (
              <TrendingDown className="w-4 h-4 text-red-600" />
            )}
          </div>
          <div
            className={`mt-2 font-num text-2xl font-bold ${
              isProfit ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {formatGHS(pnl.netProfitOrLoss)}
          </div>
          <div className="mt-2 text-xs text-slate-600">
            {isProfit ? 'Net Surplus for Period' : 'Net Deficit / Loss for Period'}
          </div>
        </div>
      </div>

      {/* Cash Allocation Control Strip (Strictly Segregated from Business Revenue) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Cash Allocation &amp; Expenditure Control ({formatMonthLabel(selectedMonthKey)})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tracked separately from P&amp;L revenue · Opening balance carried forward:{' '}
              <span className="font-num font-medium text-slate-700">
                {formatGHS(cashSummary.selectedMonth.openingBalance)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('cash_allocation')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800 hover:text-blue-900"
          >
            Open Allocation Ledger
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
          <div>
            <div className="text-xs font-medium text-slate-500">
              Total Cash Allocated ({formatShortMonthLabel(selectedMonthKey)})
            </div>
            <div className="mt-1 font-num text-xl font-bold text-slate-900">
              {formatGHS(cashSummary.selectedMonth.totalReceived)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Funding received for spending (excluded from revenue)
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500">
              Cash Spent from Allocated Funds
            </div>
            <div className="mt-1 font-num text-xl font-bold text-slate-900">
              {formatGHS(cashSummary.selectedMonth.totalSpent)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Linked from expenditures marked Allocated Cash Fund
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500">
              Available Cash Allocation Balance
            </div>
            <div
              className={`mt-1 font-num text-xl font-bold ${
                isCashNegative ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              {formatGHS(cashSummary.selectedMonth.closingBalance)}
            </div>
            <div className="mt-1 text-xs">
              {isCashNegative ? (
                <span className="font-medium text-red-600">
                  Funding Shortfall: {formatGHS(cashSummary.selectedMonth.shortfall)}
                </span>
              ) : (
                <span className="text-slate-500">
                  All-time running balance: {formatGHS(cashSummary.currentAvailableBalance)}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Trends Chart + Budget vs Actual & Next Month Forecast */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Revenue & Expenditure Trend Chart */}
        <section className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Revenue &amp; Expenditure Trends (6-Month Window)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Monthly Total Income compared against Operating Expenditure &amp; SIM Cost of Sales
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-emerald-600 inline-block" />
                Total Income
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-blue-800 inline-block" />
                OpEx + SIM Cost
              </span>
            </div>
          </div>

          <div className="pt-6">
            <div className="grid grid-cols-6 gap-3 items-end h-52 border-b border-slate-200 pb-3">
              {trends.map((pt) => {
                const totalOutflow = pt.operatingExpenditure + pt.costOfSimsSold;
                const incomeHeight = Math.round((pt.totalIncome / maxTrendValue) * 100);
                const outflowHeight = Math.round((totalOutflow / maxTrendValue) * 100);
                const isSelected = pt.monthKey === selectedMonthKey;

                return (
                  <div key={pt.monthKey} className="flex flex-col items-center h-full justify-end">
                    <div className="w-full flex items-end justify-center gap-1.5 h-40">
                      <div
                        className="w-5 sm:w-7 bg-emerald-600 rounded-t transition-all"
                        style={{ height: `${pt.totalIncome > 0 ? Math.max(4, incomeHeight) : 0}%` }}
                        title={`${formatShortMonthLabel(pt.monthKey)} Income: ${formatGHS(pt.totalIncome)}`}
                      />
                      <div
                        className="w-5 sm:w-7 bg-blue-800 rounded-t transition-all"
                        style={{ height: `${totalOutflow > 0 ? Math.max(4, outflowHeight) : 0}%` }}
                        title={`${formatShortMonthLabel(pt.monthKey)} OpEx + SIM Cost: ${formatGHS(totalOutflow)}`}
                      />
                    </div>
                    <div
                      className={`mt-2 text-[11px] font-medium text-center ${
                        isSelected ? 'text-blue-800 font-bold' : 'text-slate-500'
                      }`}
                    >
                      {formatShortMonthLabel(pt.monthKey)}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-100">
                    <th className="py-1.5 text-left font-medium">Month</th>
                    <th className="py-1.5 text-right font-medium">Total Income</th>
                    <th className="py-1.5 text-right font-medium">OpEx</th>
                    <th className="py-1.5 text-right font-medium">SIM Cost</th>
                    <th className="py-1.5 text-right font-medium">Net P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {trends.map((pt) => (
                    <tr key={pt.monthKey} className="hover:bg-slate-50">
                      <td className="py-1.5 font-medium text-slate-800">
                        {formatShortMonthLabel(pt.monthKey)}
                      </td>
                      <td className="py-1.5 text-right font-num text-slate-700">
                        {formatGHS(pt.totalIncome)}
                      </td>
                      <td className="py-1.5 text-right font-num text-slate-700">
                        {formatGHS(pt.operatingExpenditure)}
                      </td>
                      <td className="py-1.5 text-right font-num text-slate-700">
                        {formatGHS(pt.costOfSimsSold)}
                      </td>
                      <td
                        className={`py-1.5 text-right font-num font-semibold ${
                          pt.netProfitOrLoss >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {formatGHS(pt.netProfitOrLoss)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Budget vs Actual + Next Month Forecast */}
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-800" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Budget vs Actual
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                {budgetVsActual.budgetStatus === 'approved'
                  ? 'Approved'
                  : budgetVsActual.budgetStatus === 'draft'
                    ? 'Draft'
                    : 'Auto-Proposed'}
              </span>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Budgeted Income</span>
                <span className="font-num font-semibold text-slate-900">
                  {formatGHS(budgetVsActual.budgetTotalIncome)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Actual Income</span>
                <span className="font-num font-semibold text-emerald-700">
                  {formatGHS(budgetVsActual.actualTotalIncome)}
                </span>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="text-slate-600">Budgeted OpEx</span>
                <span className="font-num font-semibold text-slate-900">
                  {formatGHS(budgetVsActual.budgetTotalExpenditure)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Actual OpEx</span>
                <span className="font-num font-semibold text-slate-900">
                  {formatGHS(budgetVsActual.actualTotalExpenditure)}
                </span>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="font-medium text-slate-800">Net Profit Variance</span>
                <span
                  className={`font-num font-bold ${
                    budgetVsActual.netProfitVariance >= 0 ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {formatGHS(budgetVsActual.netProfitVariance)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('budget_forecast')}
              className="mt-4 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
            >
              Manage Budget &amp; Forecast
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-emerald-700" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Next Month Forecast
                </h3>
              </div>
              <span className="text-xs text-slate-500">{formatShortMonthLabel(nextMonthKey)}</span>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Forecast Revenue</span>
                <span className="font-num font-semibold text-slate-900">
                  {formatGHS(nextMonthExpectedRevenue)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Forecast Expenditure</span>
                <span className="font-num font-semibold text-slate-900">
                  {formatGHS(nextMonthExpectedExpenditure)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Forecast SIM Cost</span>
                <span className="font-num font-semibold text-slate-900">
                  {formatGHS(nextMonthExpectedSimCost)}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="font-medium text-slate-800">Projected Net Profit</span>
                <span
                  className={`font-num font-bold ${
                    nextMonthExpectedNet >= 0 ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {formatGHS(nextMonthExpectedNet)}
                </span>
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-500">
              {nextMonthForecast.hasAnyData
                ? `Based on ${nextMonthForecast.monthsUsed.length} historical ${
                    nextMonthForecast.monthsUsed.length === 1 ? 'month' : 'months'
                  } (${nextMonthForecast.monthsUsed.map(formatShortMonthLabel).join(', ')}).`
                : 'No completed historical months recorded yet for forecasting.'}
            </p>
          </section>
        </div>
      </div>

      {/* Automated Financial Remarks Preview */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <MessageSquareText className="w-4 h-4 text-blue-800" />
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Automated Financial Remarks ({formatMonthLabel(selectedMonthKey)} vs{' '}
                {formatShortMonthLabel(commentary.previousMonthKey)})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Auto-generated commentary on revenue, expenditure, net profit/loss, and prior-month
                comparisons
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('remarks')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800 hover:text-blue-900 whitespace-nowrap"
          >
            View Full Remarks &amp; MoM Comparison
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 lg:grid-cols-3 gap-4">
          {previewRemarks.map((remark, idx) => (
            <div
              key={idx}
              className={`p-4 rounded-lg border ${
                remark.tone === 'positive'
                  ? 'bg-emerald-50/60 border-emerald-200'
                  : remark.tone === 'negative'
                    ? 'bg-red-50/70 border-red-200'
                    : remark.tone === 'attention'
                      ? 'bg-amber-50/70 border-amber-200'
                      : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="text-xs font-semibold text-slate-900">{remark.title}</div>
              <p className="mt-1 text-xs text-slate-700 leading-relaxed">{remark.text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
