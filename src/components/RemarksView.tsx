import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  MessageSquareText,
} from 'lucide-react';
import {
  CashAllocationEntry,
  COMPANY_NAME,
  CompanySettings,
  ExpenditureCategory,
  ExpenditureEntry,
  MonthlyBudget,
  RevenueEntry,
  SimCostEntry,
} from '../types/finance';
import {
  FinancialRemarkItem,
  generateFinancialCommentary,
} from '../utils/calculations';
import {
  ExportTablePayload,
  exportReportToCSV,
  exportReportToExcel,
  exportReportToPDF,
} from '../utils/exporters';
import { formatGHS, formatMonthLabel, formatShortMonthLabel } from '../utils/format';

interface RemarksViewProps {
  selectedMonthKey: string;
  revenues: RevenueEntry[];
  expenditures: ExpenditureEntry[];
  categories: ExpenditureCategory[];
  simCosts: SimCostEntry[];
  cashAllocations: CashAllocationEntry[];
  budgets: MonthlyBudget[];
  settings: CompanySettings | null;
}

function RemarkCard({ remark }: { remark: FinancialRemarkItem }) {
  const toneStyles = {
    positive: {
      bg: 'bg-emerald-50/60 border-emerald-200',
      icon: CheckCircle2,
      iconColor: 'text-emerald-700',
    },
    negative: {
      bg: 'bg-red-50/70 border-red-200',
      icon: AlertTriangle,
      iconColor: 'text-red-600',
    },
    attention: {
      bg: 'bg-amber-50/70 border-amber-200',
      icon: AlertTriangle,
      iconColor: 'text-amber-600',
    },
    neutral: {
      bg: 'bg-slate-50 border-slate-200',
      icon: Info,
      iconColor: 'text-blue-700',
    },
  }[remark.tone];

  const Icon = toneStyles.icon;

  return (
    <div className={`p-4 rounded-lg border ${toneStyles.bg} flex items-start gap-3`}>
      <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${toneStyles.iconColor}`} />
      <div className="min-w-0">
        <div className="text-xs font-semibold text-slate-900">{remark.title}</div>
        <p className="mt-1 text-sm text-slate-700 leading-relaxed">{remark.text}</p>
      </div>
    </div>
  );
}

export function RemarksView({
  selectedMonthKey,
  revenues,
  expenditures,
  categories,
  simCosts,
  cashAllocations,
  budgets,
  settings,
}: RemarksViewProps) {
  const commentary = useMemo(
    () =>
      generateFinancialCommentary(
        selectedMonthKey,
        revenues,
        simCosts,
        expenditures,
        cashAllocations,
        budgets,
        settings,
        categories
      ),
    [
      selectedMonthKey,
      revenues,
      simCosts,
      expenditures,
      cashAllocations,
      budgets,
      settings,
      categories,
    ]
  );

  function buildExportPayload(): ExportTablePayload {
    const allRemarks = [
      ...commentary.executiveRemarks.map((r) => ['Executive Summary', r.title, r.text]),
      ...commentary.revenueRemarks.map((r) => ['Revenue', r.title, r.text]),
      ...commentary.expenditureRemarks.map((r) => ['Expenditure & Cash', r.title, r.text]),
      ...commentary.profitLossRemarks.map((r) => ['Profit & Loss / Budget', r.title, r.text]),
    ];

    const comparisonRows = commentary.comparisonMetrics.map((m) => [
      'MoM Comparison',
      m.label,
      `${formatMonthLabel(commentary.selectedMonthKey)}: ${formatGHS(m.current)} | ${formatMonthLabel(commentary.previousMonthKey)}: ${formatGHS(m.previous)} | Change: ${formatGHS(m.delta)}${m.deltaPct !== null ? ` (${m.deltaPct >= 0 ? '+' : ''}${m.deltaPct.toFixed(1)}%)` : ''}`,
    ]);

    return {
      title: `Automated Financial Remarks & Previous-Month Comparison`,
      subtitle: `${COMPANY_NAME} · ${formatMonthLabel(commentary.selectedMonthKey)} vs ${formatMonthLabel(commentary.previousMonthKey)}`,
      filenameBase: `aefms_remarks_${commentary.selectedMonthKey}`,
      columns: [
        { header: 'Section', align: 'left' },
        { header: 'Topic / Line Item', align: 'left' },
        { header: 'Automated Remark / Comparison', align: 'left' },
      ],
      rows: [...allRemarks, ...comparisonRows],
      summaryLines: [
        {
          label: `${formatShortMonthLabel(commentary.selectedMonthKey)} Net Profit/Loss`,
          value: formatGHS(commentary.currentPnl.netProfitOrLoss),
        },
        {
          label: `${formatShortMonthLabel(commentary.previousMonthKey)} Net Profit/Loss`,
          value: formatGHS(commentary.previousPnl.netProfitOrLoss),
        },
      ],
    };
  }

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <MessageSquareText className="w-5 h-5 text-blue-800 mt-0.5 shrink-0" />
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Automated Financial Remarks &amp; Month-over-Month Analysis
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Comparing {formatMonthLabel(commentary.selectedMonthKey)} against{' '}
              {formatMonthLabel(commentary.previousMonthKey)} across revenues, expenditures, and
              net profit or loss.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
      </section>

      {/* Executive Overview Remarks */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h3 className="font-display text-base font-semibold text-slate-900">
          Executive Summary Remarks
        </h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {commentary.executiveRemarks.map((remark, idx) => (
            <RemarkCard key={idx} remark={remark} />
          ))}
        </div>
      </section>

      {/* Revenue, Expenditure, and Profit/Loss Automated Comments */}
      {commentary.hasCurrentData && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-base font-semibold text-slate-900 pb-2 border-b border-slate-100">
              Revenue Comments
            </h3>
            <div className="space-y-3">
              {commentary.revenueRemarks.map((remark, idx) => (
                <RemarkCard key={idx} remark={remark} />
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-base font-semibold text-slate-900 pb-2 border-b border-slate-100">
              Expenditure &amp; Cash Comments
            </h3>
            <div className="space-y-3">
              {commentary.expenditureRemarks.map((remark, idx) => (
                <RemarkCard key={idx} remark={remark} />
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-base font-semibold text-slate-900 pb-2 border-b border-slate-100">
              Profit / Loss &amp; Budget Comments
            </h3>
            <div className="space-y-3">
              {commentary.profitLossRemarks.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  Additional profit trajectory and budget variance remarks will appear once prior
                  month data or a monthly budget is available.
                </p>
              ) : (
                commentary.profitLossRemarks.map((remark, idx) => (
                  <RemarkCard key={idx} remark={remark} />
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* Side-by-Side Previous Month Financial Comparison */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="pb-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Month-over-Month P&amp;L Figure Comparison
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatMonthLabel(commentary.selectedMonthKey)} compared with{' '}
              {formatMonthLabel(commentary.previousMonthKey)}
            </p>
          </div>
          {!commentary.hasPreviousData && (
            <span className="text-xs font-medium text-amber-700">
              No records in {formatShortMonthLabel(commentary.previousMonthKey)}
            </span>
          )}
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-2.5 px-3 text-left">P&amp;L Line Item</th>
                <th className="py-2.5 px-3 text-right">
                  {formatShortMonthLabel(commentary.selectedMonthKey)}
                </th>
                <th className="py-2.5 px-3 text-right">
                  {formatShortMonthLabel(commentary.previousMonthKey)}
                </th>
                <th className="py-2.5 px-3 text-right">Change (GHS)</th>
                <th className="py-2.5 px-3 text-right">Change (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {commentary.comparisonMetrics.map((m) => {
                const isFavorable =
                  m.delta === 0
                    ? null
                    : m.favorableDirection === 'up'
                      ? m.delta > 0
                      : m.delta < 0;
                const isSummary = m.key === 'total_income' || m.key === 'net_pl';

                return (
                  <tr key={m.key} className={isSummary ? 'bg-slate-50 font-semibold' : 'hover:bg-slate-50'}>
                    <td className="py-2.5 px-3 text-slate-900">{m.label}</td>
                    <td className="py-2.5 px-3 text-right font-num text-slate-900">
                      {formatGHS(m.current)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num text-slate-600">
                      {formatGHS(m.previous)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-num ${
                        isFavorable === null
                          ? 'text-slate-500'
                          : isFavorable
                            ? 'text-emerald-700'
                            : 'text-red-600'
                      }`}
                    >
                      <span className="inline-flex items-center justify-end gap-1">
                        {m.delta > 0 && <ArrowUpRight className="w-3.5 h-3.5" />}
                        {m.delta < 0 && <ArrowDownRight className="w-3.5 h-3.5" />}
                        {formatGHS(m.delta)}
                      </span>
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-num text-xs ${
                        isFavorable === null || m.deltaPct === null
                          ? 'text-slate-400'
                          : isFavorable
                            ? 'text-emerald-700'
                            : 'text-red-600'
                      }`}
                    >
                      {m.deltaPct !== null
                        ? `${m.deltaPct >= 0 ? '+' : ''}${m.deltaPct.toFixed(1)}%`
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Stream & Category MoM Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="font-display text-base font-semibold text-slate-900 pb-3 border-b border-slate-100">
            Revenue Stream Comparison ({formatShortMonthLabel(commentary.selectedMonthKey)} vs{' '}
            {formatShortMonthLabel(commentary.previousMonthKey)})
          </h3>
          <div className="mt-4 overflow-x-auto max-h-96">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 text-left font-semibold">Stream</th>
                  <th className="py-2 text-right font-semibold">Current</th>
                  <th className="py-2 text-right font-semibold">Previous</th>
                  <th className="py-2 text-right font-semibold">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {commentary.streamMovements.map((s) => (
                  <tr key={s.streamId} className="hover:bg-slate-50">
                    <td className="py-2 pr-2 font-medium text-slate-800">{s.label}</td>
                    <td className="py-2 text-right font-num text-slate-900">
                      {formatGHS(s.current)}
                    </td>
                    <td className="py-2 text-right font-num text-slate-500">
                      {formatGHS(s.previous)}
                    </td>
                    <td
                      className={`py-2 text-right font-num font-semibold ${
                        s.delta > 0
                          ? 'text-emerald-700'
                          : s.delta < 0
                            ? 'text-red-600'
                            : 'text-slate-400'
                      }`}
                    >
                      {formatGHS(s.delta)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="font-display text-base font-semibold text-slate-900 pb-3 border-b border-slate-100">
            Expenditure Category Comparison ({formatShortMonthLabel(commentary.selectedMonthKey)} vs{' '}
            {formatShortMonthLabel(commentary.previousMonthKey)})
          </h3>
          <div className="mt-4 overflow-x-auto max-h-96">
            {commentary.categoryMovements.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No operating expenditures recorded in either month.
              </div>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 text-left font-semibold">Category</th>
                    <th className="py-2 text-right font-semibold">Current</th>
                    <th className="py-2 text-right font-semibold">Previous</th>
                    <th className="py-2 text-right font-semibold">Change</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {commentary.categoryMovements.map((c) => (
                    <tr key={c.categoryId} className="hover:bg-slate-50">
                      <td className="py-2 pr-2 font-medium text-slate-800">{c.categoryName}</td>
                      <td className="py-2 text-right font-num text-slate-900">
                        {formatGHS(c.current)}
                      </td>
                      <td className="py-2 text-right font-num text-slate-500">
                        {formatGHS(c.previous)}
                      </td>
                      <td
                        className={`py-2 text-right font-num font-semibold ${
                          c.delta > 0
                            ? 'text-red-600'
                            : c.delta < 0
                              ? 'text-emerald-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {formatGHS(c.delta)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
