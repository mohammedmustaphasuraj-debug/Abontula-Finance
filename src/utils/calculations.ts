import {
  CashAllocationEntry,
  CompanySettings,
  ExpenditureCategory,
  ExpenditureEntry,
  MonthlyBudget,
  REVENUE_STREAMS,
  RevenueEntry,
  RevenueStreamId,
  SimCostEntry,
} from '../types/finance';
import {
  buildMonthKey,
  getCurrentMonthKey,
  getQuarterMonthKeys,
  listMonthKeysRange,
  roundPesewa,
  shiftMonthKey,
} from './format';

export interface StreamTotal {
  streamId: RevenueStreamId;
  label: string;
  group: 'commission' | 'sim_sales' | 'boutique_profit';
  amount: number;
  count: number;
}

export interface CategoryTotal {
  categoryId: string;
  categoryName: string;
  amount: number;
  count: number;
}

export interface ProfitAndLossReport {
  periodLabel: string;
  monthKeys: string[];
  commissionBreakdown: StreamTotal[];
  totalCommissions: number;
  simSalesRevenue: number;
  boutiqueSalesProfit: number;
  totalOtherIncome: number;
  totalIncome: number;
  costOfSimsSold: number;
  simUnitsSold: number;
  incomeAfterSimCost: number;
  expenditureBreakdown: CategoryTotal[];
  totalOperatingExpenditure: number;
  netProfitOrLoss: number;
  streamTotalsMap: Record<string, number>;
  categoryTotalsMap: Record<string, number>;
}

export function computeProfitAndLossForMonths(
  monthKeys: string[],
  periodLabel: string,
  revenues: RevenueEntry[],
  simCosts: SimCostEntry[],
  expenditures: ExpenditureEntry[]
): ProfitAndLossReport {
  const monthSet = new Set(monthKeys);

  const streamTotalsMap: Record<string, number> = {};
  const streamCountsMap: Record<string, number> = {};
  for (const stream of REVENUE_STREAMS) {
    streamTotalsMap[stream.id] = 0;
    streamCountsMap[stream.id] = 0;
  }

  for (const rev of revenues) {
    if (!monthSet.has(rev.monthKey)) continue;
    streamTotalsMap[rev.streamId] = roundPesewa((streamTotalsMap[rev.streamId] ?? 0) + rev.amount);
    streamCountsMap[rev.streamId] = (streamCountsMap[rev.streamId] ?? 0) + 1;
  }

  const commissionBreakdown: StreamTotal[] = [];
  let totalCommissions = 0;
  for (const stream of REVENUE_STREAMS) {
    if (stream.group === 'commission') {
      const amount = roundPesewa(streamTotalsMap[stream.id] ?? 0);
      totalCommissions = roundPesewa(totalCommissions + amount);
      commissionBreakdown.push({
        streamId: stream.id,
        label: stream.label,
        group: stream.group,
        amount,
        count: streamCountsMap[stream.id] ?? 0,
      });
    }
  }

  const simSalesRevenue = roundPesewa(streamTotalsMap.sim_sales_revenue ?? 0);
  const boutiqueSalesProfit = roundPesewa(streamTotalsMap.boutique_sales_profit ?? 0);
  const totalOtherIncome = roundPesewa(simSalesRevenue + boutiqueSalesProfit);
  const totalIncome = roundPesewa(totalCommissions + totalOtherIncome);

  let costOfSimsSold = 0;
  let simUnitsSold = 0;
  for (const sim of simCosts) {
    if (!monthSet.has(sim.monthKey)) continue;
    costOfSimsSold = roundPesewa(costOfSimsSold + sim.amount);
    if (typeof sim.quantity === 'number') {
      simUnitsSold += sim.quantity;
    }
  }

  const incomeAfterSimCost = roundPesewa(totalIncome - costOfSimsSold);

  const categoryTotalsMap: Record<string, number> = {};
  const categoryNameMap: Record<string, string> = {};
  const categoryCountsMap: Record<string, number> = {};
  let totalOperatingExpenditure = 0;

  for (const exp of expenditures) {
    if (!monthSet.has(exp.monthKey)) continue;
    totalOperatingExpenditure = roundPesewa(totalOperatingExpenditure + exp.amount);
    categoryTotalsMap[exp.categoryId] = roundPesewa(
      (categoryTotalsMap[exp.categoryId] ?? 0) + exp.amount
    );
    categoryNameMap[exp.categoryId] = exp.categoryName;
    categoryCountsMap[exp.categoryId] = (categoryCountsMap[exp.categoryId] ?? 0) + 1;
  }

  const expenditureBreakdown: CategoryTotal[] = Object.keys(categoryTotalsMap)
    .map((categoryId) => ({
      categoryId,
      categoryName: categoryNameMap[categoryId] ?? 'Uncategorized',
      amount: categoryTotalsMap[categoryId],
      count: categoryCountsMap[categoryId] ?? 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const netProfitOrLoss = roundPesewa(incomeAfterSimCost - totalOperatingExpenditure);

  return {
    periodLabel,
    monthKeys,
    commissionBreakdown,
    totalCommissions,
    simSalesRevenue,
    boutiqueSalesProfit,
    totalOtherIncome,
    totalIncome,
    costOfSimsSold,
    simUnitsSold,
    incomeAfterSimCost,
    expenditureBreakdown,
    totalOperatingExpenditure,
    netProfitOrLoss,
    streamTotalsMap,
    categoryTotalsMap,
  };
}

export function getPeriodMonthKeys(
  mode: 'monthly' | 'quarterly' | 'annual',
  year: number,
  month: number,
  quarter: 1 | 2 | 3 | 4
): { monthKeys: string[]; label: string } {
  if (mode === 'monthly') {
    const mk = buildMonthKey(year, month);
    return { monthKeys: [mk], label: mk };
  }
  if (mode === 'quarterly') {
    return {
      monthKeys: getQuarterMonthKeys(year, quarter),
      label: `Q${quarter} ${year}`,
    };
  }
  const monthKeys = Array.from({ length: 12 }, (_, idx) => buildMonthKey(year, idx + 1));
  return { monthKeys, label: `FY ${year}` };
}

export interface MonthlyCashStatement {
  monthKey: string;
  openingBalance: number;
  totalReceived: number;
  totalSpent: number;
  closingBalance: number;
  shortfall: number;
}

export interface CashAllocationSummary {
  selectedMonth: MonthlyCashStatement;
  chronologicalHistory: MonthlyCashStatement[];
  allTimeReceived: number;
  allTimeSpent: number;
  currentAvailableBalance: number;
  currentShortfall: number;
  initialOpeningBalance: number;
  initialStartMonth: string;
}

export function computeCashAllocationSummary(
  allocations: CashAllocationEntry[],
  expenditures: ExpenditureEntry[],
  settings: CompanySettings | null,
  selectedMonthKey: string
): CashAllocationSummary {
  const allocatedSpendings = expenditures.filter((e) => e.paymentSource === 'allocated_cash');

  const receivedByMonth: Record<string, number> = {};
  const spentByMonth: Record<string, number> = {};

  let earliestDataMonth = selectedMonthKey;
  let latestDataMonth = selectedMonthKey;

  for (const a of allocations) {
    receivedByMonth[a.monthKey] = roundPesewa((receivedByMonth[a.monthKey] ?? 0) + a.amount);
    if (a.monthKey < earliestDataMonth) earliestDataMonth = a.monthKey;
    if (a.monthKey > latestDataMonth) latestDataMonth = a.monthKey;
  }

  for (const s of allocatedSpendings) {
    spentByMonth[s.monthKey] = roundPesewa((spentByMonth[s.monthKey] ?? 0) + s.amount);
    if (s.monthKey < earliestDataMonth) earliestDataMonth = s.monthKey;
    if (s.monthKey > latestDataMonth) latestDataMonth = s.monthKey;
  }

  const initialOpeningBalance = roundPesewa(settings?.initialCashOpeningBalance ?? 0);
  const initialStartMonth = settings?.initialCashStartMonth || earliestDataMonth;
  const effectiveStartMonth = initialStartMonth < earliestDataMonth ? initialStartMonth : earliestDataMonth;
  const currentMonth = getCurrentMonthKey();
  const effectiveEndMonth = [selectedMonthKey, latestDataMonth, currentMonth].sort().pop() ?? selectedMonthKey;

  const months = listMonthKeysRange(effectiveStartMonth, effectiveEndMonth);
  const history: MonthlyCashStatement[] = [];
  let runningBalance = initialOpeningBalance;

  for (const mk of months) {
    const opening = roundPesewa(runningBalance);
    const received = roundPesewa(receivedByMonth[mk] ?? 0);
    const spent = roundPesewa(spentByMonth[mk] ?? 0);
    const closing = roundPesewa(opening + received - spent);
    history.push({
      monthKey: mk,
      openingBalance: opening,
      totalReceived: received,
      totalSpent: spent,
      closingBalance: closing,
      shortfall: closing < 0 ? roundPesewa(Math.abs(closing)) : 0,
    });
    runningBalance = closing;
  }

  const selectedStatement =
    history.find((h) => h.monthKey === selectedMonthKey) ?? {
      monthKey: selectedMonthKey,
      openingBalance: initialOpeningBalance,
      totalReceived: 0,
      totalSpent: 0,
      closingBalance: initialOpeningBalance,
      shortfall: initialOpeningBalance < 0 ? Math.abs(initialOpeningBalance) : 0,
    };

  const allTimeReceived = roundPesewa(allocations.reduce((sum, a) => sum + a.amount, 0));
  const allTimeSpent = roundPesewa(allocatedSpendings.reduce((sum, e) => sum + e.amount, 0));
  const currentAvailableBalance = roundPesewa(initialOpeningBalance + allTimeReceived - allTimeSpent);

  return {
    selectedMonth: selectedStatement,
    chronologicalHistory: history,
    allTimeReceived,
    allTimeSpent,
    currentAvailableBalance,
    currentShortfall: currentAvailableBalance < 0 ? roundPesewa(Math.abs(currentAvailableBalance)) : 0,
    initialOpeningBalance,
    initialStartMonth: effectiveStartMonth,
  };
}

export interface ForecastHistoricalMonthRow {
  monthKey: string;
  totalCommissions: number;
  simSalesRevenue: number;
  boutiqueSalesProfit: number;
  totalIncome: number;
  costOfSimsSold: number;
  totalOperatingExpenditure: number;
  netProfitOrLoss: number;
  streamTotals: Record<string, number>;
  categoryTotals: Record<string, number>;
}

export interface FinancialForecastResult {
  targetMonthKey: string;
  monthsUsed: string[];
  hasInsufficientData: boolean;
  hasAnyData: boolean;
  excludedEmptyMonthCount: number;
  historicalBreakdown: ForecastHistoricalMonthRow[];
  streamTargets: Record<string, number>;
  expectedTotalCommissions: number;
  expectedSimSalesRevenue: number;
  expectedBoutiqueSalesProfit: number;
  expectedTotalIncome: number;
  expectedSimCost: number;
  categoryTargets: Record<string, number>;
  expectedTotalExpenditure: number;
  projectedNetProfitOrLoss: number;
}

export function computeThreeMonthForecast(
  targetMonthKey: string,
  revenues: RevenueEntry[],
  simCosts: SimCostEntry[],
  expenditures: ExpenditureEntry[],
  categories: ExpenditureCategory[]
): FinancialForecastResult {
  // Identify all completed months strictly before targetMonthKey that have at least one recorded entry.
  // Months with missing records are NEVER treated as confirmed zero-value months.
  const recordedMonthsSet = new Set<string>();
  for (const r of revenues) {
    if (r.monthKey < targetMonthKey) recordedMonthsSet.add(r.monthKey);
  }
  for (const s of simCosts) {
    if (s.monthKey < targetMonthKey) recordedMonthsSet.add(s.monthKey);
  }
  for (const e of expenditures) {
    if (e.monthKey < targetMonthKey) recordedMonthsSet.add(e.monthKey);
  }

  const sortedRecordedMonths = Array.from(recordedMonthsSet).sort();
  const monthsUsed = sortedRecordedMonths.slice(-3);

  // Check if there were calendar gaps inside the trailing 3-month window before targetMonthKey
  const trailing3Calendar = [
    shiftMonthKey(targetMonthKey, -3),
    shiftMonthKey(targetMonthKey, -2),
    shiftMonthKey(targetMonthKey, -1),
  ];
  const excludedEmptyMonthCount = trailing3Calendar.filter((m) => !recordedMonthsSet.has(m)).length;

  const historicalBreakdown: ForecastHistoricalMonthRow[] = monthsUsed.map((mk) => {
    const pnl = computeProfitAndLossForMonths([mk], mk, revenues, simCosts, expenditures);
    return {
      monthKey: mk,
      totalCommissions: pnl.totalCommissions,
      simSalesRevenue: pnl.simSalesRevenue,
      boutiqueSalesProfit: pnl.boutiqueSalesProfit,
      totalIncome: pnl.totalIncome,
      costOfSimsSold: pnl.costOfSimsSold,
      totalOperatingExpenditure: pnl.totalOperatingExpenditure,
      netProfitOrLoss: pnl.netProfitOrLoss,
      streamTotals: pnl.streamTotalsMap,
      categoryTotals: pnl.categoryTotalsMap,
    };
  });

  const divisor = monthsUsed.length || 1;
  const streamTargets: Record<string, number> = {};
  for (const stream of REVENUE_STREAMS) {
    const sum = historicalBreakdown.reduce((acc, row) => acc + (row.streamTotals[stream.id] ?? 0), 0);
    streamTargets[stream.id] = monthsUsed.length > 0 ? roundPesewa(sum / divisor) : 0;
  }

  const expectedTotalCommissions = roundPesewa(
    REVENUE_STREAMS.filter((s) => s.group === 'commission').reduce(
      (acc, s) => acc + (streamTargets[s.id] ?? 0),
      0
    )
  );
  const expectedSimSalesRevenue = roundPesewa(streamTargets.sim_sales_revenue ?? 0);
  const expectedBoutiqueSalesProfit = roundPesewa(streamTargets.boutique_sales_profit ?? 0);
  const expectedTotalIncome = roundPesewa(
    expectedTotalCommissions + expectedSimSalesRevenue + expectedBoutiqueSalesProfit
  );

  const simCostSum = historicalBreakdown.reduce((acc, row) => acc + row.costOfSimsSold, 0);
  const expectedSimCost = monthsUsed.length > 0 ? roundPesewa(simCostSum / divisor) : 0;

  const allCategoryIds = new Set<string>(categories.map((c) => c.id));
  for (const row of historicalBreakdown) {
    for (const cid of Object.keys(row.categoryTotals)) {
      allCategoryIds.add(cid);
    }
  }

  const categoryTargets: Record<string, number> = {};
  let expectedTotalExpenditure = 0;
  for (const cid of allCategoryIds) {
    const sum = historicalBreakdown.reduce((acc, row) => acc + (row.categoryTotals[cid] ?? 0), 0);
    const avg = monthsUsed.length > 0 ? roundPesewa(sum / divisor) : 0;
    categoryTargets[cid] = avg;
    expectedTotalExpenditure = roundPesewa(expectedTotalExpenditure + avg);
  }

  const projectedNetProfitOrLoss = roundPesewa(
    expectedTotalIncome - expectedSimCost - expectedTotalExpenditure
  );

  return {
    targetMonthKey,
    monthsUsed,
    hasInsufficientData: monthsUsed.length < 3,
    hasAnyData: monthsUsed.length > 0,
    excludedEmptyMonthCount,
    historicalBreakdown,
    streamTargets,
    expectedTotalCommissions,
    expectedSimSalesRevenue,
    expectedBoutiqueSalesProfit,
    expectedTotalIncome,
    expectedSimCost,
    categoryTargets,
    expectedTotalExpenditure,
    projectedNetProfitOrLoss,
  };
}

export interface BudgetComparisonRow {
  key: string;
  label: string;
  group: 'commission' | 'other_income' | 'sim_cost' | 'expenditure';
  budgeted: number;
  actual: number;
  variance: number;
  variancePct: number | null;
}

export interface BudgetVsActualReport {
  monthKey: string;
  hasSavedBudget: boolean;
  budgetStatus: 'approved' | 'draft' | 'proposed_unposted';
  budgetTotalIncome: number;
  actualTotalIncome: number;
  budgetSimCost: number;
  actualSimCost: number;
  budgetTotalExpenditure: number;
  actualTotalExpenditure: number;
  budgetNetProfit: number;
  actualNetProfit: number;
  netProfitVariance: number;
  hasActualRecords: boolean;
  rows: BudgetComparisonRow[];
}

export function computeBudgetVsActual(
  monthKey: string,
  savedBudget: MonthlyBudget | undefined,
  fallbackForecast: FinancialForecastResult,
  revenues: RevenueEntry[],
  simCosts: SimCostEntry[],
  expenditures: ExpenditureEntry[],
  categories: ExpenditureCategory[]
): BudgetVsActualReport {
  const actualPnl = computeProfitAndLossForMonths([monthKey], monthKey, revenues, simCosts, expenditures);
  const streamTargets = savedBudget ? savedBudget.streamTargets : fallbackForecast.streamTargets;
  const simCostTarget = savedBudget ? savedBudget.simCostTarget : fallbackForecast.expectedSimCost;
  const categoryTargets = savedBudget ? savedBudget.categoryTargets : fallbackForecast.categoryTargets;

  const hasActualRecords =
    revenues.some((r) => r.monthKey === monthKey) ||
    simCosts.some((s) => s.monthKey === monthKey) ||
    expenditures.some((e) => e.monthKey === monthKey);

  const rows: BudgetComparisonRow[] = [];
  let budgetTotalIncome = 0;

  for (const stream of REVENUE_STREAMS) {
    const budgeted = roundPesewa(streamTargets[stream.id] ?? 0);
    const actual = roundPesewa(actualPnl.streamTotalsMap[stream.id] ?? 0);
    budgetTotalIncome = roundPesewa(budgetTotalIncome + budgeted);
    const variance = roundPesewa(actual - budgeted);
    rows.push({
      key: stream.id,
      label: stream.label,
      group: stream.group === 'commission' ? 'commission' : 'other_income',
      budgeted,
      actual,
      variance,
      variancePct: budgeted > 0 ? roundPesewa((variance / budgeted) * 100) : null,
    });
  }

  const budgetSimCost = roundPesewa(simCostTarget);
  const simVariance = roundPesewa(budgetSimCost - actualPnl.costOfSimsSold); // positive means spent less than budgeted
  rows.push({
    key: 'cost_of_sims_sold',
    label: 'Cost of SIMs Sold',
    group: 'sim_cost',
    budgeted: budgetSimCost,
    actual: actualPnl.costOfSimsSold,
    variance: simVariance,
    variancePct: budgetSimCost > 0 ? roundPesewa((simVariance / budgetSimCost) * 100) : null,
  });

  const catNameById = new Map<string, string>();
  for (const c of categories) catNameById.set(c.id, c.name);
  for (const e of expenditures) {
    if (!catNameById.has(e.categoryId)) catNameById.set(e.categoryId, e.categoryName);
  }

  const allCategoryIds = new Set<string>([
    ...Object.keys(categoryTargets),
    ...Object.keys(actualPnl.categoryTotalsMap),
  ]);

  let budgetTotalExpenditure = 0;
  for (const cid of allCategoryIds) {
    const budgeted = roundPesewa(categoryTargets[cid] ?? 0);
    const actual = roundPesewa(actualPnl.categoryTotalsMap[cid] ?? 0);
    if (budgeted === 0 && actual === 0) continue;
    budgetTotalExpenditure = roundPesewa(budgetTotalExpenditure + budgeted);
    const variance = roundPesewa(budgeted - actual); // favorable when actual <= budgeted
    rows.push({
      key: cid,
      label: catNameById.get(cid) ?? 'Category',
      group: 'expenditure',
      budgeted,
      actual,
      variance,
      variancePct: budgeted > 0 ? roundPesewa((variance / budgeted) * 100) : null,
    });
  }

  const budgetNetProfit = roundPesewa(budgetTotalIncome - budgetSimCost - budgetTotalExpenditure);
  const netProfitVariance = roundPesewa(actualPnl.netProfitOrLoss - budgetNetProfit);

  return {
    monthKey,
    hasSavedBudget: Boolean(savedBudget),
    budgetStatus: savedBudget ? savedBudget.status : 'proposed_unposted',
    budgetTotalIncome,
    actualTotalIncome: actualPnl.totalIncome,
    budgetSimCost,
    actualSimCost: actualPnl.costOfSimsSold,
    budgetTotalExpenditure,
    actualTotalExpenditure: actualPnl.totalOperatingExpenditure,
    budgetNetProfit,
    actualNetProfit: actualPnl.netProfitOrLoss,
    netProfitVariance,
    hasActualRecords,
    rows,
  };
}

export interface MonthlyTrendPoint {
  monthKey: string;
  totalIncome: number;
  operatingExpenditure: number;
  costOfSimsSold: number;
  netProfitOrLoss: number;
}

export function computeMonthlyTrends(
  endMonthKey: string,
  count: number,
  revenues: RevenueEntry[],
  simCosts: SimCostEntry[],
  expenditures: ExpenditureEntry[]
): MonthlyTrendPoint[] {
  const points: MonthlyTrendPoint[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const mk = shiftMonthKey(endMonthKey, -i);
    const pnl = computeProfitAndLossForMonths([mk], mk, revenues, simCosts, expenditures);
    points.push({
      monthKey: mk,
      totalIncome: pnl.totalIncome,
      operatingExpenditure: pnl.totalOperatingExpenditure,
      costOfSimsSold: pnl.costOfSimsSold,
      netProfitOrLoss: pnl.netProfitOrLoss,
    });
  }
  return points;
}

export interface MonthComparisonMetric {
  key: string;
  label: string;
  current: number;
  previous: number;
  delta: number;
  deltaPct: number | null;
  favorableDirection: 'up' | 'down';
}

export interface StreamMovementRow {
  streamId: RevenueStreamId;
  label: string;
  current: number;
  previous: number;
  delta: number;
  deltaPct: number | null;
  sharePct: number;
}

export interface CategoryMovementRow {
  categoryId: string;
  categoryName: string;
  current: number;
  previous: number;
  delta: number;
  deltaPct: number | null;
  sharePct: number;
}

export interface FinancialRemarkItem {
  title: string;
  tone: 'positive' | 'negative' | 'neutral' | 'attention';
  text: string;
}

export interface FinancialCommentaryResult {
  selectedMonthKey: string;
  previousMonthKey: string;
  hasCurrentData: boolean;
  hasPreviousData: boolean;
  currentPnl: ProfitAndLossReport;
  previousPnl: ProfitAndLossReport;
  comparisonMetrics: MonthComparisonMetric[];
  streamMovements: StreamMovementRow[];
  categoryMovements: CategoryMovementRow[];
  executiveRemarks: FinancialRemarkItem[];
  revenueRemarks: FinancialRemarkItem[];
  expenditureRemarks: FinancialRemarkItem[];
  profitLossRemarks: FinancialRemarkItem[];
}

function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return roundPesewa(((current - previous) / Math.abs(previous)) * 100);
}

function fmtGHSPlain(amount: number): string {
  const rounded = roundPesewa(amount || 0);
  const abs = Math.abs(rounded).toLocaleString('en-GH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return rounded < 0 ? `-GHS ${abs}` : `GHS ${abs}`;
}

export function generateFinancialCommentary(
  selectedMonthKey: string,
  revenues: RevenueEntry[],
  simCosts: SimCostEntry[],
  expenditures: ExpenditureEntry[],
  cashAllocations: CashAllocationEntry[],
  budgets: MonthlyBudget[],
  settings: CompanySettings | null,
  categories: ExpenditureCategory[]
): FinancialCommentaryResult {
  const previousMonthKey = shiftMonthKey(selectedMonthKey, -1);

  const hasCurrentData =
    revenues.some((r) => r.monthKey === selectedMonthKey) ||
    simCosts.some((s) => s.monthKey === selectedMonthKey) ||
    expenditures.some((e) => e.monthKey === selectedMonthKey);

  const hasPreviousData =
    revenues.some((r) => r.monthKey === previousMonthKey) ||
    simCosts.some((s) => s.monthKey === previousMonthKey) ||
    expenditures.some((e) => e.monthKey === previousMonthKey);

  const currentPnl = computeProfitAndLossForMonths(
    [selectedMonthKey],
    selectedMonthKey,
    revenues,
    simCosts,
    expenditures
  );
  const previousPnl = computeProfitAndLossForMonths(
    [previousMonthKey],
    previousMonthKey,
    revenues,
    simCosts,
    expenditures
  );

  const makeMetric = (
    key: string,
    label: string,
    current: number,
    previous: number,
    favorableDirection: 'up' | 'down'
  ): MonthComparisonMetric => ({
    key,
    label,
    current: roundPesewa(current),
    previous: roundPesewa(previous),
    delta: roundPesewa(current - previous),
    deltaPct: hasPreviousData ? pctChange(current, previous) : null,
    favorableDirection,
  });

  const comparisonMetrics: MonthComparisonMetric[] = [
    makeMetric('commissions', 'A. Total Commissions', currentPnl.totalCommissions, previousPnl.totalCommissions, 'up'),
    makeMetric('sim_sales', 'B1. SIM Sales Revenue', currentPnl.simSalesRevenue, previousPnl.simSalesRevenue, 'up'),
    makeMetric('boutique', 'B2. Boutique Sales Profit', currentPnl.boutiqueSalesProfit, previousPnl.boutiqueSalesProfit, 'up'),
    makeMetric('total_income', 'C. Total Income', currentPnl.totalIncome, previousPnl.totalIncome, 'up'),
    makeMetric('sim_cost', 'D. Cost of SIMs Sold', currentPnl.costOfSimsSold, previousPnl.costOfSimsSold, 'down'),
    makeMetric('after_sim', 'E. Income After SIM Cost of Sales', currentPnl.incomeAfterSimCost, previousPnl.incomeAfterSimCost, 'up'),
    makeMetric('opex', 'F. Operating Expenditure', currentPnl.totalOperatingExpenditure, previousPnl.totalOperatingExpenditure, 'down'),
    makeMetric('net_pl', 'G. Net Profit or Loss', currentPnl.netProfitOrLoss, previousPnl.netProfitOrLoss, 'up'),
  ];

  const streamMovements: StreamMovementRow[] = REVENUE_STREAMS.map((s) => {
    const cur = roundPesewa(currentPnl.streamTotalsMap[s.id] ?? 0);
    const prev = roundPesewa(previousPnl.streamTotalsMap[s.id] ?? 0);
    return {
      streamId: s.id,
      label: s.label,
      current: cur,
      previous: prev,
      delta: roundPesewa(cur - prev),
      deltaPct: hasPreviousData ? pctChange(cur, prev) : null,
      sharePct: currentPnl.totalIncome > 0 ? roundPesewa((cur / currentPnl.totalIncome) * 100) : 0,
    };
  }).sort((a, b) => b.current - a.current || Math.abs(b.delta) - Math.abs(a.delta));

  const catNameMap = new Map<string, string>();
  for (const c of categories) catNameMap.set(c.id, c.name);
  for (const e of expenditures) {
    if (!catNameMap.has(e.categoryId)) catNameMap.set(e.categoryId, e.categoryName);
  }

  const allCatIds = new Set<string>([
    ...Object.keys(currentPnl.categoryTotalsMap),
    ...Object.keys(previousPnl.categoryTotalsMap),
  ]);

  const categoryMovements: CategoryMovementRow[] = Array.from(allCatIds)
    .map((cid) => {
      const cur = roundPesewa(currentPnl.categoryTotalsMap[cid] ?? 0);
      const prev = roundPesewa(previousPnl.categoryTotalsMap[cid] ?? 0);
      return {
        categoryId: cid,
        categoryName: catNameMap.get(cid) ?? 'Category',
        current: cur,
        previous: prev,
        delta: roundPesewa(cur - prev),
        deltaPct: hasPreviousData ? pctChange(cur, prev) : null,
        sharePct:
          currentPnl.totalOperatingExpenditure > 0
            ? roundPesewa((cur / currentPnl.totalOperatingExpenditure) * 100)
            : 0,
      };
    })
    .sort((a, b) => b.current - a.current || Math.abs(b.delta) - Math.abs(a.delta));

  const executiveRemarks: FinancialRemarkItem[] = [];
  const revenueRemarks: FinancialRemarkItem[] = [];
  const expenditureRemarks: FinancialRemarkItem[] = [];
  const profitLossRemarks: FinancialRemarkItem[] = [];

  if (!hasCurrentData) {
    executiveRemarks.push({
      title: 'No Entries Recorded for Selected Period',
      tone: 'neutral',
      text: `No revenue, SIM cost, or expenditure transactions have been recorded for ${selectedMonthKey}. Record transactions in Revenue Entry, Expenditure, or Cost of SIMs Sold to generate automated commentary.`,
    });
    return {
      selectedMonthKey,
      previousMonthKey,
      hasCurrentData,
      hasPreviousData,
      currentPnl,
      previousPnl,
      comparisonMetrics,
      streamMovements,
      categoryMovements,
      executiveRemarks,
      revenueRemarks,
      expenditureRemarks,
      profitLossRemarks,
    };
  }

  // --- Executive Summary Remarks ---
  const netMarginPct =
    currentPnl.totalIncome > 0
      ? roundPesewa((currentPnl.netProfitOrLoss / currentPnl.totalIncome) * 100)
      : 0;

  if (currentPnl.netProfitOrLoss >= 0) {
    executiveRemarks.push({
      title: 'Profitable Operating Period',
      tone: 'positive',
      text: `Abontula Enterprise closed ${selectedMonthKey} with a Net Profit of ${fmtGHSPlain(currentPnl.netProfitOrLoss)} (${netMarginPct.toFixed(1)}% net margin) on Total Income of ${fmtGHSPlain(currentPnl.totalIncome)}.`,
    });
  } else {
    executiveRemarks.push({
      title: 'Operating Loss Recorded',
      tone: 'negative',
      text: `Abontula Enterprise recorded a Net Loss of ${fmtGHSPlain(currentPnl.netProfitOrLoss)} in ${selectedMonthKey}, as total SIM Cost of Sales (${fmtGHSPlain(currentPnl.costOfSimsSold)}) and Operating Expenditure (${fmtGHSPlain(currentPnl.totalOperatingExpenditure)}) exceeded Total Income (${fmtGHSPlain(currentPnl.totalIncome)}).`,
    });
  }

  if (hasPreviousData) {
    const revDelta = roundPesewa(currentPnl.totalIncome - previousPnl.totalIncome);
    const revPct = pctChange(currentPnl.totalIncome, previousPnl.totalIncome);
    const expDelta = roundPesewa(
      currentPnl.totalOperatingExpenditure - previousPnl.totalOperatingExpenditure
    );
    const expPct = pctChange(
      currentPnl.totalOperatingExpenditure,
      previousPnl.totalOperatingExpenditure
    );

    executiveRemarks.push({
      title: `Month-over-Month Shift vs ${previousMonthKey}`,
      tone: revDelta >= 0 && expDelta <= 0 ? 'positive' : revDelta < 0 ? 'attention' : 'neutral',
      text: `Compared to ${previousMonthKey}, Total Income ${revDelta >= 0 ? 'increased' : 'decreased'} by ${fmtGHSPlain(Math.abs(revDelta))}${revPct !== null ? ` (${revPct >= 0 ? '+' : ''}${revPct.toFixed(1)}%)` : ''}, while Operating Expenditure ${expDelta >= 0 ? 'rose' : 'fell'} by ${fmtGHSPlain(Math.abs(expDelta))}${expPct !== null ? ` (${expPct >= 0 ? '+' : ''}${expPct.toFixed(1)}%)` : ''}.`,
    });
  } else {
    executiveRemarks.push({
      title: 'Previous Month Comparison Unavailable',
      tone: 'neutral',
      text: `No financial transactions exist for ${previousMonthKey}, so month-over-month percentage variances are omitted until prior-month data is available.`,
    });
  }

  // --- Revenue Remarks ---
  const activeStreams = streamMovements.filter((s) => s.current > 0);
  if (activeStreams.length > 0) {
    const topStream = activeStreams[0];
    revenueRemarks.push({
      title: 'Leading Revenue Stream',
      tone: 'positive',
      text: `${topStream.label} was the highest-earning stream at ${fmtGHSPlain(topStream.current)}, accounting for ${topStream.sharePct.toFixed(1)}% of Total Income.`,
    });
  }

  const commissionShare =
    currentPnl.totalIncome > 0
      ? roundPesewa((currentPnl.totalCommissions / currentPnl.totalIncome) * 100)
      : 0;
  revenueRemarks.push({
    title: 'Revenue Composition',
    tone: 'neutral',
    text: `Commissions generated ${fmtGHSPlain(currentPnl.totalCommissions)} (${commissionShare.toFixed(1)}% of Total Income), SIM Sales Revenue contributed ${fmtGHSPlain(currentPnl.simSalesRevenue)}, and Boutique Sales Profit added ${fmtGHSPlain(currentPnl.boutiqueSalesProfit)}.`,
  });

  if (hasPreviousData) {
    const sortedByGain = [...streamMovements].sort((a, b) => b.delta - a.delta);
    const biggestGain = sortedByGain[0];
    const biggestDrop = sortedByGain[sortedByGain.length - 1];

    if (biggestGain && biggestGain.delta > 0) {
      revenueRemarks.push({
        title: 'Strongest Revenue Growth',
        tone: 'positive',
        text: `${biggestGain.label} posted the largest growth vs ${previousMonthKey}, rising by ${fmtGHSPlain(biggestGain.delta)}${biggestGain.deltaPct !== null ? ` (+${biggestGain.deltaPct.toFixed(1)}%)` : ''}.`,
      });
    }
    if (biggestDrop && biggestDrop.delta < 0) {
      revenueRemarks.push({
        title: 'Notable Revenue Decline',
        tone: 'attention',
        text: `${biggestDrop.label} experienced the largest decline vs ${previousMonthKey}, dropping by ${fmtGHSPlain(Math.abs(biggestDrop.delta))}${biggestDrop.deltaPct !== null ? ` (${biggestDrop.deltaPct.toFixed(1)}%)` : ''}.`,
      });
    }
  }

  if (currentPnl.simSalesRevenue > 0 || currentPnl.costOfSimsSold > 0) {
    const simMargin = roundPesewa(currentPnl.simSalesRevenue - currentPnl.costOfSimsSold);
    revenueRemarks.push({
      title: 'SIM Sales Margin Check',
      tone: simMargin >= 0 ? 'positive' : 'negative',
      text:
        simMargin >= 0
          ? `SIM Sales generated a net margin of ${fmtGHSPlain(simMargin)} after deducting ${fmtGHSPlain(currentPnl.costOfSimsSold)} in Cost of SIMs Sold.`
          : `Cost of SIMs Sold (${fmtGHSPlain(currentPnl.costOfSimsSold)}) exceeded SIM Sales Revenue (${fmtGHSPlain(currentPnl.simSalesRevenue)}) by ${fmtGHSPlain(Math.abs(simMargin))}.`,
    });
  }

  // --- Expenditure & Cash Control Remarks ---
  const expenseToIncome =
    currentPnl.totalIncome > 0
      ? roundPesewa((currentPnl.totalOperatingExpenditure / currentPnl.totalIncome) * 100)
      : 0;

  if (currentPnl.totalOperatingExpenditure > 0 && categoryMovements.length > 0) {
    const topCat = categoryMovements[0];
    expenditureRemarks.push({
      title: 'Primary Cost Driver',
      tone: expenseToIncome > 80 ? 'attention' : 'neutral',
      text: `${topCat.categoryName} was the largest operating expense at ${fmtGHSPlain(topCat.current)} (${topCat.sharePct.toFixed(1)}% of Operating Expenditure). Total Operating Expenditure consumed ${expenseToIncome.toFixed(1)}% of Total Income.`,
    });
  } else {
    expenditureRemarks.push({
      title: 'Zero Operating Expenditure Logged',
      tone: 'neutral',
      text: `No operating expenditures were recorded during ${selectedMonthKey}.`,
    });
  }

  if (hasPreviousData) {
    const spikedCats = categoryMovements
      .filter((c) => c.delta > 0 && (c.deltaPct === null || c.deltaPct >= 15))
      .sort((a, b) => b.delta - a.delta);

    if (spikedCats.length > 0) {
      const topSpike = spikedCats[0];
      expenditureRemarks.push({
        title: 'Expenditure Increase Alert',
        tone: 'attention',
        text: `${topSpike.categoryName} increased by ${fmtGHSPlain(topSpike.delta)}${topSpike.deltaPct !== null ? ` (+${topSpike.deltaPct.toFixed(1)}%)` : ''} compared to ${previousMonthKey}. Review supporting vouchers to confirm budget alignment.`,
      });
    } else if (currentPnl.totalOperatingExpenditure < previousPnl.totalOperatingExpenditure) {
      const savings = roundPesewa(
        previousPnl.totalOperatingExpenditure - currentPnl.totalOperatingExpenditure
      );
      expenditureRemarks.push({
        title: 'Improved Expense Discipline',
        tone: 'positive',
        text: `Operating Expenditure declined by ${fmtGHSPlain(savings)} compared to ${previousMonthKey}, supporting stronger net profitability.`,
      });
    }
  }

  const cashSummary = computeCashAllocationSummary(
    cashAllocations,
    expenditures,
    settings,
    selectedMonthKey
  );
  if (cashSummary.selectedMonth.closingBalance < 0) {
    expenditureRemarks.push({
      title: 'Cash Allocation Shortfall',
      tone: 'negative',
      text: `Spending from the Allocated Cash Fund (${fmtGHSPlain(cashSummary.selectedMonth.totalSpent)}) exceeded opening balance plus cash received, creating a closing shortfall of ${fmtGHSPlain(cashSummary.selectedMonth.shortfall)}.`,
    });
  } else if (
    cashSummary.selectedMonth.totalReceived > 0 ||
    cashSummary.selectedMonth.totalSpent > 0
  ) {
    expenditureRemarks.push({
      title: 'Cash Allocation Within Available Funds',
      tone: 'positive',
      text: `Allocated cash spending of ${fmtGHSPlain(cashSummary.selectedMonth.totalSpent)} remained within available funds, leaving a closing balance of ${fmtGHSPlain(cashSummary.selectedMonth.closingBalance)}.`,
    });
  }

  // --- Profit/Loss & Budget Variance Remarks ---
  if (hasPreviousData) {
    const netDelta = roundPesewa(currentPnl.netProfitOrLoss - previousPnl.netProfitOrLoss);
    const netPct = pctChange(currentPnl.netProfitOrLoss, previousPnl.netProfitOrLoss);
    profitLossRemarks.push({
      title: 'Net Profit / Loss Trajectory',
      tone: netDelta >= 0 ? 'positive' : 'negative',
      text: `Net Profit / Loss ${netDelta >= 0 ? 'improved' : 'declined'} by ${fmtGHSPlain(Math.abs(netDelta))}${netPct !== null ? ` (${netPct >= 0 ? '+' : ''}${netPct.toFixed(1)}%)` : ''} compared to ${previousMonthKey} (${fmtGHSPlain(previousPnl.netProfitOrLoss)}).`,
    });
  }

  const savedBudget = budgets.find((b) => b.monthKey === selectedMonthKey);
  const fallbackForecast = computeThreeMonthForecast(
    selectedMonthKey,
    revenues,
    simCosts,
    expenditures,
    categories
  );
  if (savedBudget || fallbackForecast.hasAnyData) {
    const bva = computeBudgetVsActual(
      selectedMonthKey,
      savedBudget,
      fallbackForecast,
      revenues,
      simCosts,
      expenditures,
      categories
    );
    const budgetLabel = savedBudget
      ? savedBudget.status === 'approved'
        ? 'approved budget'
        : 'draft budget'
      : '3-month rolling target';
    profitLossRemarks.push({
      title: 'Budget Performance Remark',
      tone: bva.netProfitVariance >= 0 ? 'positive' : 'attention',
      text: `Against the ${budgetLabel} net target of ${fmtGHSPlain(bva.budgetNetProfit)}, actual Net Profit / Loss (${fmtGHSPlain(bva.actualNetProfit)}) reflects a ${bva.netProfitVariance >= 0 ? 'favorable' : 'unfavorable'} variance of ${fmtGHSPlain(bva.netProfitVariance)}.`,
    });
  }

  return {
    selectedMonthKey,
    previousMonthKey,
    hasCurrentData,
    hasPreviousData,
    currentPnl,
    previousPnl,
    comparisonMetrics,
    streamMovements,
    categoryMovements,
    executiveRemarks,
    revenueRemarks,
    expenditureRemarks,
    profitLossRemarks,
  };
}

