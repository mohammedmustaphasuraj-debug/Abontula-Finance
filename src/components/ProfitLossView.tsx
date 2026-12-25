import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, FileSpreadsheet, FileText } from 'lucide-react';
import {
  COMPANY_NAME,
  ExpenditureEntry,
  RevenueEntry,
  SimCostEntry,
} from '../types/finance';
import { computeProfitAndLossForMonths, getPeriodMonthKeys } from '../utils/calculations';
import {
  ExportTablePayload,
  exportReportToCSV,
  exportReportToExcel,
  exportReportToPDF,
} from '../utils/exporters';
import { formatGHS, formatMonthLabel, getQuarterForMonth, parseMonthKey } from '../utils/format';
import { CompanyLogoMark } from './CompanyLogo';

interface ProfitLossViewProps {
  selectedMonthKey: string;
  revenues: RevenueEntry[];
  expenditures: ExpenditureEntry[];
  simCosts: SimCostEntry[];
}

export function ProfitLossView({
  selectedMonthKey,
  revenues,
  expenditures,
  simCosts,
}: ProfitLossViewProps) {
  const { year, month } = parseMonthKey(selectedMonthKey);
  const [periodMode, setPeriodMode] = useState<'monthly' | 'quarterly' | 'annual'>('monthly');
  const [selectedQuarter, setSelectedQuarter] = useState<1 | 2 | 3 | 4>(() =>
    getQuarterForMonth(month)
  );
  const [expandCommissions, setExpandCommissions] = useState(true);
  const [expandExpenses, setExpandExpenses] = useState(true);

  const periodSpec = useMemo(
    () => getPeriodMonthKeys(periodMode, year, month, selectedQuarter),
    [periodMode, year, month, selectedQuarter]
  );

  const pnl = useMemo(
    () =>
      computeProfitAndLossForMonths(
        periodSpec.monthKeys,
        periodSpec.label,
        revenues,
        simCosts,
        expenditures
      ),
    [periodSpec, revenues, simCosts, expenditures]
  );

  const displayPeriodTitle =
    periodMode === 'monthly'
      ? formatMonthLabel(selectedMonthKey)
      : periodMode === 'quarterly'
        ? `Quarter ${selectedQuarter}, ${year}`
        : `Full Year ${year}`;

  function buildExportPayload(): ExportTablePayload {
    const rows: (string | number)[][] = [
      ['A. TOTAL COMMISSIONS', '', ''],
      ...pnl.commissionBreakdown.map((c) => [`   ${c.label}`, `${c.count} entries`, formatGHS(c.amount)]),
      ['Total Commissions (A)', '', formatGHS(pnl.totalCommissions)],
      ['', '', ''],
      ['B. OTHER INCOME', '', ''],
      ['   SIM Sales Revenue', '', formatGHS(pnl.simSalesRevenue)],
      ['   Boutique Sales Profit (Net Profit Entered)', '', formatGHS(pnl.boutiqueSalesProfit)],
      ['Total Other Income (B)', '', formatGHS(pnl.totalOtherIncome)],
      ['', '', ''],
      ['C. TOTAL INCOME (A + B)', '', formatGHS(pnl.totalIncome)],
      ['D. LESS: COST OF SIMs SOLD', `${pnl.simUnitsSold} SIMs`, formatGHS(pnl.costOfSimsSold)],
      ['E. INCOME AFTER SIM COST OF SALES (C - D)', '', formatGHS(pnl.incomeAfterSimCost)],
      ['', '', ''],
      ['F. LESS: OPERATING EXPENDITURE', '', ''],
      ...pnl.expenditureBreakdown.map((e) => [
        `   ${e.categoryName}`,
        `${e.count} entries`,
        formatGHS(e.amount),
      ]),
      ['Total Operating Expenditure (F)', '', formatGHS(pnl.totalOperatingExpenditure)],
      ['', '', ''],
      ['G. NET PROFIT OR LOSS (E - F)', '', formatGHS(pnl.netProfitOrLoss)],
    ];

    return {
      title: 'Statement of Profit and Loss',
      subtitle: `Period: ${displayPeriodTitle} · Currency: Ghana Cedis (GHS)`,
      filenameBase: `abontula_pnl_${periodSpec.label}`,
      columns: [
        { header: 'Accounting Line Item', align: 'left' },
        { header: 'Volume / Notes', align: 'left' },
        { header: 'Amount (GHS)', align: 'right' },
      ],
      rows,
      summaryLines: [
        { label: 'Total Income (C)', value: formatGHS(pnl.totalIncome) },
        { label: 'Income After SIM Cost of Sales (E)', value: formatGHS(pnl.incomeAfterSimCost) },
        {
          label: pnl.netProfitOrLoss >= 0 ? 'Net Profit (G)' : 'Net Loss (G)',
          value: formatGHS(pnl.netProfitOrLoss),
        },
      ],
    };
  }

  const isProfit = pnl.netProfitOrLoss >= 0;

  return (
    <div className="space-y-6">
      {/* Controls & Export Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {COMPANY_NAME} · Automatic Accounting Statement
          </p>
          <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
            Profit and Loss Account — {displayPeriodTitle}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['monthly', 'quarterly', 'annual'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPeriodMode(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                  periodMode === m
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {periodMode === 'quarterly' && (
            <select
              value={selectedQuarter}
              onChange={(e) => setSelectedQuarter(Number(e.target.value) as 1 | 2 | 3 | 4)}
              className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
            >
              <option value={1}>Q1 (Jan – Mar)</option>
              <option value={2}>Q2 (Apr – Jun)</option>
              <option value={3}>Q3 (Jul – Sep)</option>
              <option value={4}>Q4 (Oct – Dec)</option>
            </select>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportReportToPDF(buildExportPayload())}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              Export PDF
            </button>
            <button
              type="button"
              onClick={() => exportReportToExcel(buildExportPayload())}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => exportReportToCSV(buildExportPayload())}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        </div>
      </section>

      {/* Formal Accounting P&L Statement */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0">
              <CompanyLogoMark className="w-full h-full" />
            </div>
            <div>
              <div className="font-display text-sm font-bold text-slate-900">
                {COMPANY_NAME} — Statement of Comprehensive Income
              </div>
              <div className="text-xs text-slate-500">
                For the period: {displayPeriodTitle} · All figures in Ghana Cedis (GHS)
              </div>
            </div>
          </div>
          <div className="text-xs text-slate-500">
            Boutique Sales Profit entered net of boutique COGS · Cash Allocations excluded
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-white">
                <th className="py-3 px-6 text-left">Line Item</th>
                <th className="py-3 px-4 text-right">Sub-Total (GHS)</th>
                <th className="py-3 px-6 text-right">Total (GHS)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {/* Section A: Total Commissions */}
              <tr className="bg-slate-50/70">
                <td colSpan={3} className="py-2.5 px-6">
                  <button
                    type="button"
                    onClick={() => setExpandCommissions((v) => !v)}
                    className="inline-flex items-center gap-1.5 font-display text-xs font-bold text-blue-900 tracking-wide"
                  >
                    {expandCommissions ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                    A. Commission Revenue Streams
                  </button>
                </td>
              </tr>

              {expandCommissions &&
                pnl.commissionBreakdown.map((item) => (
                  <tr key={item.streamId} className="hover:bg-slate-50">
                    <td className="py-2 px-6 pl-12 text-slate-700">{item.label}</td>
                    <td className="py-2 px-4 text-right font-num text-slate-700">
                      {formatGHS(item.amount)}
                    </td>
                    <td className="py-2 px-6 text-right font-num text-slate-400">—</td>
                  </tr>
                ))}

              <tr className="font-semibold bg-white">
                <td className="py-3 px-6 text-slate-900">A. Total Commissions</td>
                <td className="py-3 px-4 text-right font-num text-slate-400">—</td>
                <td className="py-3 px-6 text-right font-num text-slate-900">
                  {formatGHS(pnl.totalCommissions)}
                </td>
              </tr>

              {/* Section B: Other Income */}
              <tr className="bg-slate-50/70">
                <td colSpan={3} className="py-2.5 px-6 font-display text-xs font-bold text-blue-900">
                  B. Other Income
                </td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="py-2 px-6 pl-12 text-slate-700">SIM Sales Revenue</td>
                <td className="py-2 px-4 text-right font-num text-slate-700">
                  {formatGHS(pnl.simSalesRevenue)}
                </td>
                <td className="py-2 px-6 text-right font-num text-slate-400">—</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="py-2 px-6 pl-12 text-slate-700">
                  Boutique Sales Profit (Already-Calculated Profit)
                </td>
                <td className="py-2 px-4 text-right font-num text-slate-700">
                  {formatGHS(pnl.boutiqueSalesProfit)}
                </td>
                <td className="py-2 px-6 text-right font-num text-slate-400">—</td>
              </tr>
              <tr className="font-semibold">
                <td className="py-3 px-6 text-slate-900">B. Total Other Income</td>
                <td className="py-3 px-4 text-right font-num text-slate-400">—</td>
                <td className="py-3 px-6 text-right font-num text-slate-900">
                  {formatGHS(pnl.totalOtherIncome)}
                </td>
              </tr>

              {/* Section C: Total Income */}
              <tr className="bg-blue-50/60 font-bold border-y border-blue-100">
                <td className="py-3.5 px-6 text-slate-900">C. Total Income (A + B)</td>
                <td className="py-3.5 px-4 text-right font-num text-slate-400">—</td>
                <td className="py-3.5 px-6 text-right font-num text-blue-900">
                  {formatGHS(pnl.totalIncome)}
                </td>
              </tr>

              {/* Section D: Less Cost of SIMs Sold */}
              <tr className="hover:bg-slate-50">
                <td className="py-3 px-6 font-medium text-slate-800">
                  D. Less: Cost of SIMs Sold
                  {pnl.simUnitsSold > 0 && (
                    <span className="ml-2 text-xs text-slate-500">
                      ({pnl.simUnitsSold.toLocaleString()} SIMs)
                    </span>
                  )}
                </td>
                <td className="py-3 px-4 text-right font-num text-slate-400">—</td>
                <td className="py-3 px-6 text-right font-num font-semibold text-red-600">
                  ({formatGHS(pnl.costOfSimsSold)})
                </td>
              </tr>

              {/* Section E: Income After SIM Cost of Sales */}
              <tr className="bg-slate-50 font-bold border-y border-slate-200">
                <td className="py-3.5 px-6 text-slate-900">
                  E. Income After SIM Cost of Sales (C - D)
                </td>
                <td className="py-3.5 px-4 text-right font-num text-slate-400">—</td>
                <td
                  className={`py-3.5 px-6 text-right font-num ${
                    pnl.incomeAfterSimCost >= 0 ? 'text-slate-900' : 'text-red-600'
                  }`}
                >
                  {formatGHS(pnl.incomeAfterSimCost)}
                </td>
              </tr>

              {/* Section F: Operating Expenditure */}
              <tr className="bg-slate-50/70">
                <td colSpan={3} className="py-2.5 px-6">
                  <button
                    type="button"
                    onClick={() => setExpandExpenses((v) => !v)}
                    className="inline-flex items-center gap-1.5 font-display text-xs font-bold text-blue-900 tracking-wide"
                  >
                    {expandExpenses ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                    F. Less: Operating Expenditure
                  </button>
                </td>
              </tr>

              {expandExpenses &&
                (pnl.expenditureBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-2.5 px-6 pl-12 text-xs text-slate-500">
                      No operating expenditure recorded for this period.
                    </td>
                  </tr>
                ) : (
                  pnl.expenditureBreakdown.map((cat) => (
                    <tr key={cat.categoryId} className="hover:bg-slate-50">
                      <td className="py-2 px-6 pl-12 text-slate-700">{cat.categoryName}</td>
                      <td className="py-2 px-4 text-right font-num text-slate-700">
                        {formatGHS(cat.amount)}
                      </td>
                      <td className="py-2 px-6 text-right font-num text-slate-400">—</td>
                    </tr>
                  ))
                ))}

              <tr className="font-semibold">
                <td className="py-3 px-6 text-slate-900">F. Total Operating Expenditure</td>
                <td className="py-3 px-4 text-right font-num text-slate-400">—</td>
                <td className="py-3 px-6 text-right font-num text-red-600">
                  ({formatGHS(pnl.totalOperatingExpenditure)})
                </td>
              </tr>

              {/* Section G: Net Profit or Loss */}
              <tr
                className={`border-t-2 border-slate-300 font-bold text-base ${
                  isProfit ? 'bg-emerald-50/70' : 'bg-red-50/70'
                }`}
              >
                <td className="py-4 px-6 text-slate-900">
                  G. {isProfit ? 'Net Profit' : 'Net Loss'} (E - F)
                </td>
                <td className="py-4 px-4 text-right font-num text-slate-400">—</td>
                <td
                  className={`py-4 px-6 text-right font-num text-lg ${
                    isProfit ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {formatGHS(pnl.netProfitOrLoss)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
