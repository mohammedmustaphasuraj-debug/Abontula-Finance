import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import {
  CashAllocationEntry,
  CompanySettings,
  ExpenditureCategory,
  ExpenditureEntry,
  MonthlyBudget,
  PAYMENT_SOURCE_LABELS,
  REVENUE_STREAM_MAP,
  REVENUE_STREAMS,
  RevenueEntry,
  SimCostEntry,
} from '../types/finance';
import {
  computeBudgetVsActual,
  computeCashAllocationSummary,
  computeProfitAndLossForMonths,
  computeThreeMonthForecast,
  getPeriodMonthKeys,
} from '../utils/calculations';
import {
  ExportTablePayload,
  exportReportToCSV,
  exportReportToExcel,
  exportReportToPDF,
} from '../utils/exporters';
import {
  formatDateDisplay,
  formatGHS,
  formatMonthLabel,
  formatShortMonthLabel,
  parseMonthKey,
  roundPesewa,
} from '../utils/format';

interface ReportsViewProps {
  selectedMonthKey: string;
  revenues: RevenueEntry[];
  expenditures: ExpenditureEntry[];
  categories: ExpenditureCategory[];
  simCosts: SimCostEntry[];
  cashAllocations: CashAllocationEntry[];
  budgets: MonthlyBudget[];
  settings: CompanySettings | null;
}

type ReportId =
  | 'monthly_revenue'
  | 'monthly_expenditure'
  | 'monthly_sim_cost'
  | 'monthly_pnl'
  | 'annual_pnl'
  | 'budget_vs_actual'
  | 'financial_forecast'
  | 'cash_allocation'
  | 'stream_performance';

const REPORT_LIST: { id: ReportId; title: string; description: string }[] = [
  { id: 'monthly_revenue', title: '1. Monthly Revenue Report', description: 'All revenue entries & totals' },
  { id: 'monthly_expenditure', title: '2. Monthly Expenditure Report', description: 'Operating expenses by category' },
  { id: 'monthly_sim_cost', title: '3. Monthly Cost of SIMs Sold', description: 'SIM units & cost of sales' },
  { id: 'monthly_pnl', title: '4. Monthly Profit & Loss Report', description: 'Sections A–G monthly statement' },
  { id: 'annual_pnl', title: '5. Annual Profit & Loss Report', description: 'Full-year A–G performance' },
  { id: 'budget_vs_actual', title: '6. Monthly Budget vs Actual', description: 'Variance against targets' },
  { id: 'financial_forecast', title: '7. Monthly Financial Forecast', description: '3-month rolling projections' },
  { id: 'cash_allocation', title: '8. Cash Allocation Statement', description: 'Opening, received, spent & balance' },
  { id: 'stream_performance', title: '9. Revenue Performance by Stream', description: '16-stream share & ranking' },
];

export function ReportsView({
  selectedMonthKey,
  revenues,
  expenditures,
  categories,
  simCosts,
  cashAllocations,
  budgets,
  settings,
}: ReportsViewProps) {
  const [activeReport, setActiveReport] = useState<ReportId>('monthly_revenue');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const { year } = parseMonthKey(selectedMonthKey);

  const dateMatches = (d: string) => {
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
  };

  const payload: ExportTablePayload = useMemo(() => {
    const useDateFilter = Boolean(startDate || endDate);
    const periodTag = useDateFilter
      ? `${startDate || 'Start'} to ${endDate || 'Present'}`
      : formatMonthLabel(selectedMonthKey);

    switch (activeReport) {
      case 'monthly_revenue': {
        const list = revenues
          .filter((r) => (useDateFilter ? dateMatches(r.date) : r.monthKey === selectedMonthKey))
          .sort((a, b) => a.date.localeCompare(b.date));
        const total = roundPesewa(list.reduce((s, r) => s + r.amount, 0));
        return {
          title: 'Monthly Revenue Report',
          subtitle: `Period: ${periodTag}`,
          filenameBase: `aefms_revenue_report_${selectedMonthKey}`,
          columns: [
            { header: 'Date', align: 'left' },
            { header: 'Revenue Stream', align: 'left' },
            { header: 'Reference', align: 'left' },
            { header: 'Recorded By', align: 'left' },
            { header: 'Amount (GHS)', align: 'right' },
          ],
          rows: list.map((r) => [
            formatDateDisplay(r.date),
            REVENUE_STREAM_MAP[r.streamId]?.label ?? r.streamId,
            r.reference || '—',
            r.createdByName,
            formatGHS(r.amount),
          ]),
          summaryLines: [
            { label: 'Total Entries', value: String(list.length) },
            { label: 'Total Revenue', value: formatGHS(total) },
          ],
        };
      }

      case 'monthly_expenditure': {
        const list = expenditures
          .filter((e) => (useDateFilter ? dateMatches(e.date) : e.monthKey === selectedMonthKey))
          .sort((a, b) => a.date.localeCompare(b.date));
        const total = roundPesewa(list.reduce((s, e) => s + e.amount, 0));
        return {
          title: 'Monthly Expenditure Report',
          subtitle: `Period: ${periodTag}`,
          filenameBase: `aefms_expenditure_report_${selectedMonthKey}`,
          columns: [
            { header: 'Date', align: 'left' },
            { header: 'Category', align: 'left' },
            { header: 'Description', align: 'left' },
            { header: 'Payment Source', align: 'left' },
            { header: 'Amount (GHS)', align: 'right' },
          ],
          rows: list.map((e) => [
            formatDateDisplay(e.date),
            e.categoryName,
            e.description,
            PAYMENT_SOURCE_LABELS[e.paymentSource],
            formatGHS(e.amount),
          ]),
          summaryLines: [
            { label: 'Total Entries', value: String(list.length) },
            { label: 'Total Operating Expenditure', value: formatGHS(total) },
          ],
        };
      }

      case 'monthly_sim_cost': {
        const list = simCosts
          .filter((s) => (useDateFilter ? dateMatches(s.date) : s.monthKey === selectedMonthKey))
          .sort((a, b) => a.date.localeCompare(b.date));
        const total = roundPesewa(list.reduce((s, x) => s + x.amount, 0));
        const units = list.reduce((s, x) => s + (x.quantity ?? 0), 0);
        return {
          title: 'Monthly Cost of SIMs Sold Report',
          subtitle: `Period: ${periodTag}`,
          filenameBase: `aefms_sim_cost_report_${selectedMonthKey}`,
          columns: [
            { header: 'Date', align: 'left' },
            { header: 'Quantity of SIMs', align: 'right' },
            { header: 'Notes', align: 'left' },
            { header: 'Recorded By', align: 'left' },
            { header: 'Cost (GHS)', align: 'right' },
          ],
          rows: list.map((s) => [
            formatDateDisplay(s.date),
            s.quantity !== null ? s.quantity.toLocaleString() : '—',
            s.notes || '—',
            s.createdByName,
            formatGHS(s.amount),
          ]),
          summaryLines: [
            { label: 'Total SIM Units Recorded', value: units.toLocaleString() },
            { label: 'Total Cost of SIMs Sold', value: formatGHS(total) },
          ],
        };
      }

      case 'monthly_pnl':
      case 'annual_pnl': {
        const isAnnual = activeReport === 'annual_pnl';
        const spec = getPeriodMonthKeys(isAnnual ? 'annual' : 'monthly', year, parseMonthKey(selectedMonthKey).month, 1);
        const pnl = computeProfitAndLossForMonths(
          spec.monthKeys,
          spec.label,
          revenues,
          simCosts,
          expenditures
        );
        return {
          title: isAnnual ? `Annual Profit & Loss Report (FY ${year})` : `Monthly Profit & Loss Report (${formatMonthLabel(selectedMonthKey)})`,
          subtitle: `Currency: Ghana Cedis (GHS)`,
          filenameBase: isAnnual ? `aefms_annual_pnl_${year}` : `aefms_monthly_pnl_${selectedMonthKey}`,
          columns: [
            { header: 'Section / Line Item', align: 'left' },
            { header: 'Sub-Total (GHS)', align: 'right' },
            { header: 'Total (GHS)', align: 'right' },
          ],
          rows: [
            ...pnl.commissionBreakdown.map((c) => [`A. ${c.label}`, formatGHS(c.amount), '']),
            ['A. Total Commissions', '', formatGHS(pnl.totalCommissions)],
            ['B. SIM Sales Revenue', formatGHS(pnl.simSalesRevenue), ''],
            ['B. Boutique Sales Profit (Net)', formatGHS(pnl.boutiqueSalesProfit), ''],
            ['B. Total Other Income', '', formatGHS(pnl.totalOtherIncome)],
            ['C. Total Income (A + B)', '', formatGHS(pnl.totalIncome)],
            ['D. Less: Cost of SIMs Sold', '', `(${formatGHS(pnl.costOfSimsSold)})`],
            ['E. Income After SIM Cost of Sales (C - D)', '', formatGHS(pnl.incomeAfterSimCost)],
            ...pnl.expenditureBreakdown.map((e) => [`F. ${e.categoryName}`, formatGHS(e.amount), '']),
            ['F. Total Operating Expenditure', '', `(${formatGHS(pnl.totalOperatingExpenditure)})`],
            ['G. Net Profit or Loss (E - F)', '', formatGHS(pnl.netProfitOrLoss)],
          ],
          summaryLines: [
            { label: 'Total Income (C)', value: formatGHS(pnl.totalIncome) },
            { label: 'Net Profit / Loss (G)', value: formatGHS(pnl.netProfitOrLoss) },
          ],
        };
      }

      case 'budget_vs_actual': {
        const fc = computeThreeMonthForecast(selectedMonthKey, revenues, simCosts, expenditures, categories);
        const saved = budgets.find((b) => b.monthKey === selectedMonthKey);
        const bva = computeBudgetVsActual(
          selectedMonthKey,
          saved,
          fc,
          revenues,
          simCosts,
          expenditures,
          categories
        );
        return {
          title: `Monthly Budget vs Actual Report (${formatMonthLabel(selectedMonthKey)})`,
          subtitle: `Budget Status: ${bva.budgetStatus.toUpperCase()}`,
          filenameBase: `aefms_budget_vs_actual_${selectedMonthKey}`,
          columns: [
            { header: 'Line Item', align: 'left' },
            { header: 'Category', align: 'left' },
            { header: 'Budget (GHS)', align: 'right' },
            { header: 'Actual (GHS)', align: 'right' },
            { header: 'Variance (GHS)', align: 'right' },
          ],
          rows: bva.rows.map((r) => [
            r.label,
            r.group.replace('_', ' '),
            formatGHS(r.budgeted),
            formatGHS(r.actual),
            formatGHS(r.variance),
          ]),
          summaryLines: [
            { label: 'Budgeted Net Profit', value: formatGHS(bva.budgetNetProfit) },
            { label: 'Actual Net Profit', value: formatGHS(bva.actualNetProfit) },
            { label: 'Net Profit Variance', value: formatGHS(bva.netProfitVariance) },
          ],
        };
      }

      case 'financial_forecast': {
        const fc = computeThreeMonthForecast(selectedMonthKey, revenues, simCosts, expenditures, categories);
        const catMap = new Map(categories.map((c) => [c.id, c.name]));
        return {
          title: `Monthly Financial Forecast Report (${formatMonthLabel(selectedMonthKey)})`,
          subtitle: fc.hasAnyData
            ? `Based on ${fc.monthsUsed.map(formatShortMonthLabel).join(', ')}`
            : 'Insufficient historical data',
          filenameBase: `aefms_forecast_${selectedMonthKey}`,
          columns: [
            { header: 'Forecast Item', align: 'left' },
            { header: 'Type', align: 'left' },
            { header: 'Projected Amount (GHS)', align: 'right' },
          ],
          rows: [
            ...REVENUE_STREAMS.map((s) => [
              s.label,
              s.group === 'commission' ? 'Commission Stream' : 'Other Income',
              formatGHS(fc.streamTargets[s.id] ?? 0),
            ]),
            ['Projected Total Income', 'Summary', formatGHS(fc.expectedTotalIncome)],
            ['Expected Cost of SIMs Sold', 'Cost of Sales', formatGHS(fc.expectedSimCost)],
            ...Object.entries(fc.categoryTargets).map(([cid, val]) => [
              catMap.get(cid) ?? cid,
              'Operating Expenditure',
              formatGHS(val),
            ]),
            ['Projected Total Operating Expenditure', 'Summary', formatGHS(fc.expectedTotalExpenditure)],
            ['Projected Net Profit / Loss', 'Net Result', formatGHS(fc.projectedNetProfitOrLoss)],
          ],
          summaryLines: [
            { label: 'Projected Total Income', value: formatGHS(fc.expectedTotalIncome) },
            { label: 'Projected Net Profit / Loss', value: formatGHS(fc.projectedNetProfitOrLoss) },
          ],
        };
      }

      case 'cash_allocation': {
        const cash = computeCashAllocationSummary(cashAllocations, expenditures, settings, selectedMonthKey);
        return {
          title: 'Cash Allocation & Expenditure Statement',
          subtitle: `Selected Month: ${formatMonthLabel(selectedMonthKey)} · Chronological Continuity`,
          filenameBase: `aefms_cash_allocation_${selectedMonthKey}`,
          columns: [
            { header: 'Month', align: 'left' },
            { header: 'Opening Balance', align: 'right' },
            { header: 'Cash Received', align: 'right' },
            { header: 'Cash Spent', align: 'right' },
            { header: 'Closing Balance', align: 'right' },
            { header: 'Shortfall', align: 'right' },
          ],
          rows: cash.chronologicalHistory.map((h) => [
            formatShortMonthLabel(h.monthKey),
            formatGHS(h.openingBalance),
            formatGHS(h.totalReceived),
            formatGHS(h.totalSpent),
            formatGHS(h.closingBalance),
            h.shortfall > 0 ? formatGHS(h.shortfall) : '—',
          ]),
          summaryLines: [
            { label: `${formatMonthLabel(selectedMonthKey)} Closing Balance`, value: formatGHS(cash.selectedMonth.closingBalance) },
            { label: 'Cumulative All-Time Available Balance', value: formatGHS(cash.currentAvailableBalance) },
          ],
        };
      }

      case 'stream_performance': {
        const list = revenues.filter((r) =>
          useDateFilter ? dateMatches(r.date) : r.monthKey === selectedMonthKey
        );
        const totalRev = roundPesewa(list.reduce((s, r) => s + r.amount, 0));
        const streamRows = REVENUE_STREAMS.map((s) => {
          const entries = list.filter((r) => r.streamId === s.id);
          const amt = roundPesewa(entries.reduce((sum, r) => sum + r.amount, 0));
          const share = totalRev > 0 ? roundPesewa((amt / totalRev) * 100) : 0;
          return {
            label: s.label,
            group: s.group,
            count: entries.length,
            amount: amt,
            share,
          };
        }).sort((a, b) => b.amount - a.amount);

        return {
          title: 'Revenue Performance by Revenue Stream',
          subtitle: `Period: ${periodTag}`,
          filenameBase: `aefms_stream_performance_${selectedMonthKey}`,
          columns: [
            { header: 'Revenue Stream', align: 'left' },
            { header: 'Classification', align: 'left' },
            { header: 'Entries', align: 'right' },
            { header: 'Share (%)', align: 'right' },
            { header: 'Total Revenue (GHS)', align: 'right' },
          ],
          rows: streamRows.map((r) => [
            r.label,
            r.group === 'commission' ? 'Commission' : r.group === 'sim_sales' ? 'SIM Sales' : 'Boutique Profit',
            String(r.count),
            `${r.share.toFixed(1)}%`,
            formatGHS(r.amount),
          ]),
          summaryLines: [{ label: 'Total Revenue Across All Streams', value: formatGHS(totalRev) }],
        };
      }
    }
  }, [
    activeReport,
    selectedMonthKey,
    startDate,
    endDate,
    revenues,
    expenditures,
    categories,
    simCosts,
    cashAllocations,
    budgets,
    settings,
    year,
  ]);

  const supportsDateRange =
    activeReport === 'monthly_revenue' ||
    activeReport === 'monthly_expenditure' ||
    activeReport === 'monthly_sim_cost' ||
    activeReport === 'stream_performance';

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Report Selector List */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-xl p-3 space-y-1 self-start">
          <div className="px-3 py-2 text-xs font-semibold text-slate-500">
            Select Financial Report
          </div>
          {REPORT_LIST.map((rep) => {
            const active = activeReport === rep.id;
            return (
              <button
                key={rep.id}
                type="button"
                onClick={() => setActiveReport(rep.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors ${
                  active
                    ? 'bg-blue-800 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <div className="text-xs font-semibold">{rep.title}</div>
                <div className={`text-[11px] mt-0.5 ${active ? 'text-blue-100' : 'text-slate-500'}`}>
                  {rep.description}
                </div>
              </button>
            );
          })}
        </aside>

        {/* Active Report Preview & Exports */}
        <section className="lg:col-span-8 xl:col-span-9 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">{payload.title}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{payload.subtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportReportToPDF(payload)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => exportReportToExcel(payload)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Excel
              </button>
              <button
                type="button"
                onClick={() => exportReportToCSV(payload)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
            </div>
          </div>

          {supportsDateRange && (
            <div className="flex flex-wrap items-end gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Filter Start Date (Optional)
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white font-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Filter End Date (Optional)
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white font-num"
                />
              </div>
              {(startDate || endDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setStartDate('');
                    setEndDate('');
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
                >
                  Reset to Selected Month
                </button>
              )}
            </div>
          )}

          <div className="overflow-x-auto">
            {payload.rows.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No records found for this report criteria.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    {payload.columns.map((col, idx) => (
                      <th
                        key={idx}
                        className={`py-2.5 px-3 ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                      >
                        {col.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payload.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50">
                      {row.map((cell, cIdx) => {
                        const isRight = payload.columns[cIdx]?.align === 'right';
                        return (
                          <td
                            key={cIdx}
                            className={`py-2.5 px-3 ${
                              isRight ? 'text-right font-num font-medium text-slate-900 whitespace-nowrap' : 'text-slate-700'
                            }`}
                          >
                            {cell}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {payload.summaryLines && payload.summaryLines.length > 0 && (
            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-6">
              {payload.summaryLines.map((s, idx) => (
                <div key={idx} className="text-right">
                  <div className="text-xs text-slate-500">{s.label}</div>
                  <div className="font-num text-base font-bold text-slate-900">{s.value}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
