import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Lock, RotateCcw, Save } from 'lucide-react';
import {
  ExpenditureCategory,
  ExpenditureEntry,
  MonthlyBudget,
  REVENUE_STREAMS,
  RevenueEntry,
  SimCostEntry,
  UserProfile,
} from '../types/finance';
import { saveMonthlyBudget } from '../services/firestoreService';
import {
  computeBudgetVsActual,
  computeThreeMonthForecast,
} from '../utils/calculations';
import {
  formatGHS,
  formatMonthLabel,
  formatShortMonthLabel,
  roundPesewa,
  shiftMonthKey,
} from '../utils/format';

interface BudgetForecastViewProps {
  selectedMonthKey: string;
  revenues: RevenueEntry[];
  expenditures: ExpenditureEntry[];
  categories: ExpenditureCategory[];
  simCosts: SimCostEntry[];
  budgets: MonthlyBudget[];
  user: UserProfile;
  onNotify: (msg: string) => void;
}

export function BudgetForecastView({
  selectedMonthKey,
  revenues,
  expenditures,
  categories,
  simCosts,
  budgets,
  user,
  onNotify,
}: BudgetForecastViewProps) {
  const prevMonthKey = shiftMonthKey(selectedMonthKey, -1);
  const nextMonthKey = shiftMonthKey(selectedMonthKey, 1);

  // Target month for editing/approving proposed budget (defaults to Next Month relative to selectedMonthKey)
  const [planningTarget, setPlanningTarget] = useState<'next' | 'current'>('next');
  const activePlanMonthKey = planningTarget === 'next' ? nextMonthKey : selectedMonthKey;

  const forecast = useMemo(
    () =>
      computeThreeMonthForecast(
        activePlanMonthKey,
        revenues,
        simCosts,
        expenditures,
        categories
      ),
    [activePlanMonthKey, revenues, simCosts, expenditures, categories]
  );

  const savedPlanBudget = useMemo(
    () => budgets.find((b) => b.monthKey === activePlanMonthKey),
    [budgets, activePlanMonthKey]
  );

  const [draftStreams, setDraftStreams] = useState<Record<string, number>>({});
  const [draftSimCost, setDraftSimCost] = useState<number>(0);
  const [draftCategories, setDraftCategories] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);

  // Hydrate editable targets from saved budget if exists, otherwise from 3-month rolling forecast
  useEffect(() => {
    if (savedPlanBudget) {
      setDraftStreams({ ...savedPlanBudget.streamTargets });
      setDraftSimCost(savedPlanBudget.simCostTarget);
      setDraftCategories({ ...savedPlanBudget.categoryTargets });
    } else {
      setDraftStreams({ ...forecast.streamTargets });
      setDraftSimCost(forecast.expectedSimCost);
      setDraftCategories({ ...forecast.categoryTargets });
    }
  }, [savedPlanBudget, forecast, activePlanMonthKey]);

  const draftTotalCommissions = useMemo(
    () =>
      roundPesewa(
        REVENUE_STREAMS.filter((s) => s.group === 'commission').reduce(
          (sum, s) => sum + (Number(draftStreams[s.id]) || 0),
          0
        )
      ),
    [draftStreams]
  );

  const draftSimSales = roundPesewa(Number(draftStreams.sim_sales_revenue) || 0);
  const draftBoutiqueProfit = roundPesewa(Number(draftStreams.boutique_sales_profit) || 0);
  const draftTotalIncome = roundPesewa(
    draftTotalCommissions + draftSimSales + draftBoutiqueProfit
  );

  const activeCategoryList = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.id, c.name);
    for (const cid of Object.keys(draftCategories)) {
      if (!map.has(cid)) map.set(cid, cid);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [categories, draftCategories]);

  const draftTotalExpenditure = useMemo(
    () =>
      roundPesewa(
        activeCategoryList.reduce((sum, c) => sum + (Number(draftCategories[c.id]) || 0), 0)
      ),
    [activeCategoryList, draftCategories]
  );

  const draftProjectedNet = roundPesewa(
    draftTotalIncome - (Number(draftSimCost) || 0) - draftTotalExpenditure
  );

  const isLockedForAccountant =
    user.role === 'accountant' && savedPlanBudget?.status === 'approved';

  async function handleSaveBudget(targetStatus: 'draft' | 'approved') {
    setSaving(true);
    try {
      await saveMonthlyBudget(user, {
        monthKey: activePlanMonthKey,
        status: targetStatus,
        streamTargets: draftStreams,
        simCostTarget: draftSimCost,
        categoryTargets: draftCategories,
        sourceHistoryMonths: forecast.monthsUsed,
        existsInDb: Boolean(savedPlanBudget),
      });
      onNotify(
        targetStatus === 'approved'
          ? `Budget for ${formatMonthLabel(activePlanMonthKey)} approved by General Manager.`
          : `Proposed budget draft saved for ${formatMonthLabel(activePlanMonthKey)}.`
      );
    } finally {
      setSaving(false);
    }
  }

  function handleResetToForecast() {
    setDraftStreams({ ...forecast.streamTargets });
    setDraftSimCost(forecast.expectedSimCost);
    setDraftCategories({ ...forecast.categoryTargets });
  }

  // Three-month Budget vs Actual comparisons: Previous, Current, Next
  const comparisonPeriods = useMemo(() => {
    return [prevMonthKey, selectedMonthKey, nextMonthKey].map((mk) => {
      const fc = computeThreeMonthForecast(mk, revenues, simCosts, expenditures, categories);
      const saved = budgets.find((b) => b.monthKey === mk);
      return {
        label:
          mk === prevMonthKey
            ? 'Previous Month'
            : mk === selectedMonthKey
              ? 'Current Selected Month'
              : 'Next Month Proposed',
        report: computeBudgetVsActual(
          mk,
          saved,
          fc,
          revenues,
          simCosts,
          expenditures,
          categories
        ),
      };
    });
  }, [prevMonthKey, selectedMonthKey, nextMonthKey, revenues, simCosts, expenditures, categories, budgets]);

  return (
    <div className="space-y-6">
      {/* Target Month Selector & Methodology Provenance */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Proposed Budget &amp; Financial Forecast — {formatMonthLabel(activePlanMonthKey)}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Calculated from the average actual results of up to 3 completed historical months.
              Months without recorded data are never treated as zero-value months.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setPlanningTarget('next')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                planningTarget === 'next'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Next Month ({formatShortMonthLabel(nextMonthKey)})
            </button>
            <button
              type="button"
              onClick={() => setPlanningTarget('current')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                planningTarget === 'current'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Current ({formatShortMonthLabel(selectedMonthKey)})
            </button>
          </div>
        </div>

        {/* Historical Data Provenance Banner */}
        <div className="mt-4 p-4 rounded-lg border border-slate-200 bg-slate-50">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  forecast.hasInsufficientData ? 'text-amber-600' : 'text-emerald-700'
                }`}
              />
              <div className="text-xs text-slate-700 leading-relaxed">
                {forecast.monthsUsed.length === 0 ? (
                  <span>
                    <strong className="text-slate-900">Insufficient Historical Data:</strong> No
                    completed months prior to {formatMonthLabel(activePlanMonthKey)} contain recorded
                    transactions yet. Enter historical records or enter budget targets manually below.
                  </span>
                ) : forecast.hasInsufficientData ? (
                  <span>
                    <strong className="text-slate-900">
                      Partial Historical Data ({forecast.monthsUsed.length} of 3 months available):
                    </strong>{' '}
                    Averaging recorded results from{' '}
                    <span className="font-medium text-slate-900">
                      {forecast.monthsUsed.map(formatShortMonthLabel).join(', ')}
                    </span>
                    .
                    {forecast.excludedEmptyMonthCount > 0 &&
                      ` ${forecast.excludedEmptyMonthCount} unrecorded calendar month(s) excluded rather than counted as zero.`}
                  </span>
                ) : (
                  <span>
                    <strong className="text-slate-900">3-Month Rolling Average Active:</strong>{' '}
                    Calculated from{' '}
                    <span className="font-medium text-slate-900">
                      {forecast.monthsUsed.map(formatShortMonthLabel).join(', ')}
                    </span>
                    .
                  </span>
                )}
              </div>
            </div>

            <div className="text-xs font-medium text-slate-600">
              Status:{' '}
              <span
                className={
                  savedPlanBudget?.status === 'approved'
                    ? 'text-emerald-700 font-semibold'
                    : 'text-blue-800 font-semibold'
                }
              >
                {savedPlanBudget?.status === 'approved'
                  ? `Approved (${savedPlanBudget.approvedByName || 'General Manager'})`
                  : savedPlanBudget?.status === 'draft'
                    ? 'Saved Draft (Pending GM Approval)'
                    : 'Auto-Generated Proposal (Unsaved)'}
              </span>
            </div>
          </div>

          {forecast.historicalBreakdown.length > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-200 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-200">
                    <th className="py-1.5 text-left font-medium">Historical Period Used</th>
                    <th className="py-1.5 text-right font-medium">Commissions</th>
                    <th className="py-1.5 text-right font-medium">SIM Sales</th>
                    <th className="py-1.5 text-right font-medium">Boutique Profit</th>
                    <th className="py-1.5 text-right font-medium">SIM Cost</th>
                    <th className="py-1.5 text-right font-medium">Operating Exp.</th>
                    <th className="py-1.5 text-right font-medium">Net P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {forecast.historicalBreakdown.map((row) => (
                    <tr key={row.monthKey}>
                      <td className="py-1.5 font-medium text-slate-900">
                        {formatShortMonthLabel(row.monthKey)}
                      </td>
                      <td className="py-1.5 text-right font-num">{formatGHS(row.totalCommissions)}</td>
                      <td className="py-1.5 text-right font-num">{formatGHS(row.simSalesRevenue)}</td>
                      <td className="py-1.5 text-right font-num">
                        {formatGHS(row.boutiqueSalesProfit)}
                      </td>
                      <td className="py-1.5 text-right font-num">{formatGHS(row.costOfSimsSold)}</td>
                      <td className="py-1.5 text-right font-num">
                        {formatGHS(row.totalOperatingExpenditure)}
                      </td>
                      <td
                        className={`py-1.5 text-right font-num font-semibold ${
                          row.netProfitOrLoss >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {formatGHS(row.netProfitOrLoss)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Forecast Summary Totals */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 border border-slate-200 rounded-lg">
            <div className="text-xs text-slate-500">Projected Total Income</div>
            <div className="mt-1 font-num text-xl font-bold text-slate-900">
              {formatGHS(draftTotalIncome)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Commissions: {formatGHS(draftTotalCommissions)}
            </div>
          </div>
          <div className="p-4 border border-slate-200 rounded-lg">
            <div className="text-xs text-slate-500">Expected Cost of SIMs Sold</div>
            <div className="mt-1 font-num text-xl font-bold text-slate-900">
              {formatGHS(draftSimCost)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              SIM Sales Target: {formatGHS(draftSimSales)}
            </div>
          </div>
          <div className="p-4 border border-slate-200 rounded-lg">
            <div className="text-xs text-slate-500">Expected Operating Expenditure</div>
            <div className="mt-1 font-num text-xl font-bold text-slate-900">
              {formatGHS(draftTotalExpenditure)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Boutique Profit Target: {formatGHS(draftBoutiqueProfit)}
            </div>
          </div>
          <div className="p-4 border border-slate-200 rounded-lg">
            <div className="text-xs text-slate-500">Projected Net Profit / Loss</div>
            <div
              className={`mt-1 font-num text-xl font-bold ${
                draftProjectedNet >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {formatGHS(draftProjectedNet)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {draftProjectedNet >= 0 ? 'Projected Surplus' : 'Projected Deficit'}
            </div>
          </div>
        </div>

        {/* Editable Stream & Category Targets */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Revenue Stream Forecast &amp; Targets (GHS)
              </h3>
              <span className="text-xs text-slate-500">16 Streams</span>
            </div>
            <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
              {REVENUE_STREAMS.map((stream) => (
                <div
                  key={stream.id}
                  className="px-4 py-2 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="text-slate-800 truncate">{stream.label}</div>
                    <div className="text-[11px] text-slate-400 font-num">
                      3-mo avg: {formatGHS(forecast.streamTargets[stream.id] ?? 0)}
                    </div>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={isLockedForAccountant}
                    value={draftStreams[stream.id] ?? 0}
                    onChange={(e) =>
                      setDraftStreams((prev) => ({
                        ...prev,
                        [stream.id]: Number(e.target.value),
                      }))
                    }
                    className="w-36 px-2.5 py-1.5 text-right text-sm font-num border border-slate-300 rounded-md disabled:bg-slate-100"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden flex flex-col">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                SIM Cost &amp; Category Expenditure Targets (GHS)
              </h3>
              <span className="text-xs text-slate-500">{activeCategoryList.length} Categories</span>
            </div>
            <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto flex-1">
              <div className="px-4 py-2.5 bg-blue-50/40 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="font-medium text-blue-900">Expected Cost of SIMs Sold</div>
                  <div className="text-[11px] text-slate-500 font-num">
                    3-mo avg: {formatGHS(forecast.expectedSimCost)}
                  </div>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={isLockedForAccountant}
                  value={draftSimCost}
                  onChange={(e) => setDraftSimCost(Number(e.target.value))}
                  className="w-36 px-2.5 py-1.5 text-right text-sm font-num border border-slate-300 rounded-md disabled:bg-slate-100 bg-white"
                />
              </div>

              {activeCategoryList.map((cat) => (
                <div
                  key={cat.id}
                  className="px-4 py-2 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="text-slate-800 truncate">{cat.name}</div>
                    <div className="text-[11px] text-slate-400 font-num">
                      3-mo avg: {formatGHS(forecast.categoryTargets[cat.id] ?? 0)}
                    </div>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={isLockedForAccountant}
                    value={draftCategories[cat.id] ?? 0}
                    onChange={(e) =>
                      setDraftCategories((prev) => ({
                        ...prev,
                        [cat.id]: Number(e.target.value),
                      }))
                    }
                    className="w-36 px-2.5 py-1.5 text-right text-sm font-num border border-slate-300 rounded-md disabled:bg-slate-100"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Action Bar */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          {isLockedForAccountant ? (
            <div className="inline-flex items-center gap-2 text-xs text-slate-600">
              <Lock className="w-4 h-4 text-emerald-700" />
              This budget is approved by the General Manager. Only the General Manager can modify approved figures.
            </div>
          ) : (
            <button
              type="button"
              onClick={handleResetToForecast}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to 3-Month Average
            </button>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {!isLockedForAccountant && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveBudget('draft')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg"
              >
                <Save className="w-3.5 h-3.5" />
                Save Draft Budget
              </button>
            )}
            {user.role === 'general_manager' && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveBudget('approved')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approve Budget
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Previous / Current / Next Month Budget vs Actual Comparisons */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="pb-4 border-b border-slate-100">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Budget versus Actual Performance Comparison
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Side-by-side comparison across Previous Month, Current Selected Month, and Next Month Proposed Budget
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-3 gap-4">
          {comparisonPeriods.map(({ label, report }) => (
            <div key={report.monthKey} className="border border-slate-200 rounded-lg p-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <div className="text-xs text-slate-500">{label}</div>
                  <div className="font-display text-sm font-bold text-slate-900">
                    {formatMonthLabel(report.monthKey)}
                  </div>
                </div>
                <span className="text-[11px] font-medium text-slate-500">
                  {report.budgetStatus === 'approved'
                    ? 'Approved'
                    : report.budgetStatus === 'draft'
                      ? 'Draft'
                      : 'Auto-Proposed'}
                </span>
              </div>

              <div className="mt-3 space-y-2.5 text-xs">
                <div className="grid grid-cols-3 font-semibold text-slate-500 pb-1 border-b border-slate-100">
                  <span>Metric</span>
                  <span className="text-right">Budget</span>
                  <span className="text-right">Actual</span>
                </div>
                <div className="grid grid-cols-3">
                  <span className="text-slate-700">Total Income</span>
                  <span className="text-right font-num">{formatGHS(report.budgetTotalIncome)}</span>
                  <span className="text-right font-num font-semibold text-slate-900">
                    {report.hasActualRecords ? formatGHS(report.actualTotalIncome) : 'Pending'}
                  </span>
                </div>
                <div className="grid grid-cols-3">
                  <span className="text-slate-700">SIM Cost</span>
                  <span className="text-right font-num">{formatGHS(report.budgetSimCost)}</span>
                  <span className="text-right font-num font-semibold text-slate-900">
                    {report.hasActualRecords ? formatGHS(report.actualSimCost) : 'Pending'}
                  </span>
                </div>
                <div className="grid grid-cols-3">
                  <span className="text-slate-700">Operating Exp.</span>
                  <span className="text-right font-num">
                    {formatGHS(report.budgetTotalExpenditure)}
                  </span>
                  <span className="text-right font-num font-semibold text-slate-900">
                    {report.hasActualRecords ? formatGHS(report.actualTotalExpenditure) : 'Pending'}
                  </span>
                </div>
                <div className="grid grid-cols-3 pt-2 border-t border-slate-100 font-semibold">
                  <span className="text-slate-900">Net Profit/Loss</span>
                  <span className="text-right font-num">{formatGHS(report.budgetNetProfit)}</span>
                  <span
                    className={`text-right font-num ${
                      !report.hasActualRecords
                        ? 'text-slate-400'
                        : report.actualNetProfit >= 0
                          ? 'text-emerald-700'
                          : 'text-red-600'
                    }`}
                  >
                    {report.hasActualRecords ? formatGHS(report.actualNetProfit) : 'Pending'}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
