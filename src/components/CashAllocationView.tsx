import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Plus,
  Settings,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  CashAllocationEntry,
  CompanySettings,
  ExpenditureEntry,
  UserProfile,
} from '../types/finance';
import {
  createCashAllocationEntry,
  deleteCashAllocationEntry,
  updateCashAllocationEntry,
  updateInitialCashSettings,
} from '../services/firestoreService';
import { computeCashAllocationSummary } from '../utils/calculations';
import {
  formatDateDisplay,
  formatGHS,
  formatMonthLabel,
  formatShortMonthLabel,
  getTodayDateStr,
  isValidDateString,
} from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface CashAllocationViewProps {
  selectedMonthKey: string;
  cashAllocations: CashAllocationEntry[];
  expenditures: ExpenditureEntry[];
  settings: CompanySettings | null;
  user: UserProfile;
  onNotify: (msg: string) => void;
}

export function CashAllocationView({
  selectedMonthKey,
  cashAllocations,
  expenditures,
  settings,
  user,
  onNotify,
}: CashAllocationViewProps) {
  const [date, setDate] = useState<string>(() => getTodayDateStr());
  const [amountStr, setAmountStr] = useState('');
  const [sourcePerson, setSourcePerson] = useState('');
  const [purpose, setPurpose] = useState('');
  const [reference, setReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [showOpeningEditor, setShowOpeningEditor] = useState(false);
  const [openingBalanceInput, setOpeningBalanceInput] = useState(() =>
    String(settings?.initialCashOpeningBalance ?? 0)
  );
  const [openingStartMonthInput, setOpeningStartMonthInput] = useState(
    () => settings?.initialCashStartMonth || selectedMonthKey
  );

  const [editingEntry, setEditingEntry] = useState<CashAllocationEntry | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editSourcePerson, setEditSourcePerson] = useState('');
  const [editPurpose, setEditPurpose] = useState('');
  const [editReference, setEditReference] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<CashAllocationEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const summary = useMemo(
    () =>
      computeCashAllocationSummary(
        cashAllocations,
        expenditures,
        settings,
        selectedMonthKey
      ),
    [cashAllocations, expenditures, settings, selectedMonthKey]
  );

  const monthReceipts = useMemo(
    () =>
      cashAllocations
        .filter((a) => a.monthKey === selectedMonthKey)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [cashAllocations, selectedMonthKey]
  );

  const monthAllocatedSpendings = useMemo(
    () =>
      expenditures
        .filter((e) => e.monthKey === selectedMonthKey && e.paymentSource === 'allocated_cash')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [expenditures, selectedMonthKey]
  );

  async function handleAddAllocation(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!isValidDateString(date)) {
      setFormError('Enter a valid date received (YYYY-MM-DD).');
      return;
    }
    const parsedAmount = Number(amountStr);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Amount received must be greater than GHS 0.00.');
      return;
    }
    if (sourcePerson.trim().length < 2) {
      setFormError('Please specify the source or person providing the funds.');
      return;
    }
    if (purpose.trim().length < 2) {
      setFormError('Please specify the purpose or description.');
      return;
    }

    setSubmitting(true);
    try {
      await createCashAllocationEntry(user, {
        date,
        amount: parsedAmount,
        sourcePerson,
        purpose,
        reference,
      });
      setAmountStr('');
      setSourcePerson('');
      setPurpose('');
      setReference('');
      onNotify(`Recorded Cash Allocation (${formatGHS(parsedAmount)})`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save cash allocation.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveOpeningSettings(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(openingBalanceInput);
    if (!Number.isFinite(val)) return;
    await updateInitialCashSettings(user, {
      initialCashOpeningBalance: val,
      initialCashStartMonth: openingStartMonthInput,
      categoriesInitialized: settings?.categoriesInitialized ?? true,
      existsInDb: Boolean(settings),
    });
    setShowOpeningEditor(false);
    onNotify('Updated starting opening cash balance.');
  }

  function startEdit(entry: CashAllocationEntry) {
    setEditingEntry(entry);
    setEditDate(entry.date);
    setEditAmount(String(entry.amount));
    setEditSourcePerson(entry.sourcePerson);
    setEditPurpose(entry.purpose);
    setEditReference(entry.reference);
    setEditError(null);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingEntry) return;
    setEditError(null);

    if (!isValidDateString(editDate)) {
      setEditError('Enter a valid date (YYYY-MM-DD).');
      return;
    }
    const parsed = Number(editAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setEditError('Amount must be greater than GHS 0.00.');
      return;
    }

    setSubmitting(true);
    try {
      await updateCashAllocationEntry(user, editingEntry.id, {
        date: editDate,
        amount: parsed,
        sourcePerson: editSourcePerson,
        purpose: editPurpose,
        reference: editReference,
      });
      setEditingEntry(null);
      onNotify('Cash allocation entry updated.');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update cash allocation.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCashAllocationEntry(
        user,
        deleteTarget.id,
        `${formatGHS(deleteTarget.amount)} from ${deleteTarget.sourcePerson}`
      );
      setDeleteTarget(null);
      onNotify('Cash allocation record deleted.');
    } finally {
      setDeleting(false);
    }
  }

  const isNegativeClosing = summary.selectedMonth.closingBalance < 0;
  const canDeleteEntry = (entry: CashAllocationEntry) =>
    user.role === 'general_manager' || entry.createdBy === user.uid;

  return (
    <div className="space-y-6">
      {/* Segregation Notice & Opening Balance Config */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Wallet className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Cash Allocation &amp; Expenditure Control — {formatMonthLabel(selectedMonthKey)}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Operates independently from business revenue and is excluded from Profit &amp; Loss.
              Closing Balance = Opening Balance + Cash Received - Cash Spent.
            </p>
          </div>
        </div>

        {user.role === 'general_manager' && (
          <button
            type="button"
            onClick={() => {
              setOpeningBalanceInput(String(settings?.initialCashOpeningBalance ?? 0));
              setOpeningStartMonthInput(settings?.initialCashStartMonth || selectedMonthKey);
              setShowOpeningEditor((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap shrink-0"
          >
            <Settings className="w-3.5 h-3.5" />
            Configure Starting Balance
          </button>
        )}
      </div>

      {showOpeningEditor && user.role === 'general_manager' && (
        <form
          onSubmit={handleSaveOpeningSettings}
          className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-end gap-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Initial Starting Opening Balance (GHS)
            </label>
            <input
              type="number"
              step="0.01"
              value={openingBalanceInput}
              onChange={(e) => setOpeningBalanceInput(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-num w-48"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Starting Month (YYYY-MM)
            </label>
            <input
              type="month"
              value={openingStartMonthInput}
              onChange={(e) => setOpeningStartMonthInput(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-num"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg"
            >
              Save Starting Balance
            </button>
            <button
              type="button"
              onClick={() => setShowOpeningEditor(false)}
              className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* 4-Card Monthly Cash Balance Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Opening Balance</div>
          <div
            className={`mt-2 font-num text-2xl font-bold ${
              summary.selectedMonth.openingBalance < 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {formatGHS(summary.selectedMonth.openingBalance)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Carried forward from prior month</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Total Cash Received</div>
          <div className="mt-2 font-num text-2xl font-bold text-emerald-700">
            {formatGHS(summary.selectedMonth.totalReceived)}
          </div>
          <div className="mt-1 text-xs text-slate-500">{monthReceipts.length} funding entries</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Total Cash Spent</div>
          <div className="mt-2 font-num text-2xl font-bold text-slate-900">
            {formatGHS(summary.selectedMonth.totalSpent)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {monthAllocatedSpendings.length} linked allocated-cash expenses
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Closing Cash Allocation Balance</div>
          <div
            className={`mt-2 font-num text-2xl font-bold ${
              isNegativeClosing ? 'text-red-600' : 'text-emerald-700'
            }`}
          >
            {formatGHS(summary.selectedMonth.closingBalance)}
          </div>
          <div className="mt-1 text-xs">
            {isNegativeClosing ? (
              <span className="font-semibold text-red-600">
                Funding Shortfall: {formatGHS(summary.selectedMonth.shortfall)}
              </span>
            ) : (
              <span className="text-slate-500">
                Current cumulative balance: {formatGHS(summary.currentAvailableBalance)}
              </span>
            )}
          </div>
        </div>
      </div>

      {isNegativeClosing && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="text-sm text-red-900">
            <span className="font-semibold">Funding Shortfall Detected:</span> Allocated cash
            spending in {formatMonthLabel(selectedMonthKey)} exceeded available funds by{' '}
            <span className="font-num font-bold">
              {formatGHS(summary.selectedMonth.shortfall)}
            </span>{' '}
            (Closing Balance:{' '}
            <span className="font-num font-bold">
              {formatGHS(summary.selectedMonth.closingBalance)}
            </span>
            ). Expenditures remain recorded without restriction.
          </div>
        </div>
      )}

      {/* A. Record Cash Received / Allocated */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="font-display text-base font-semibold text-slate-900 pb-4 border-b border-slate-100">
          Record Cash Received / Allocated for Spending
        </h3>

        <form onSubmit={handleAddAllocation} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="cash-date" className="block text-xs font-medium text-slate-700 mb-1.5">
              Date Received
            </label>
            <input
              id="cash-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-num"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="cash-amount" className="block text-xs font-medium text-slate-700 mb-1.5">
              Amount (GHS)
            </label>
            <input
              id="cash-amount"
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-num"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="cash-source" className="block text-xs font-medium text-slate-700 mb-1.5">
              Source / Person Providing Funds
            </label>
            <input
              id="cash-source"
              type="text"
              maxLength={120}
              placeholder="e.g., Managing Director / Imprest"
              value={sourcePerson}
              onChange={(e) => setSourcePerson(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="cash-purpose" className="block text-xs font-medium text-slate-700 mb-1.5">
              Purpose or Description
            </label>
            <input
              id="cash-purpose"
              type="text"
              maxLength={200}
              placeholder="e.g., Weekly operations imprest"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="cash-ref" className="block text-xs font-medium text-slate-700 mb-1.5">
              Reference
            </label>
            <div className="flex gap-2">
              <input
                id="cash-ref"
                type="text"
                maxLength={240}
                placeholder="Optional"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1 px-3 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>
          </div>
        </form>

        {formError && <p className="mt-3 text-xs text-red-600 font-medium">{formError}</p>}
      </section>

      {/* Two-Column Breakdown: Receipts vs Linked Allocated Cash Expenditures */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Cash Received ({formatMonthLabel(selectedMonthKey)})
            </h3>
            <span className="font-num text-sm font-bold text-emerald-700">
              {formatGHS(summary.selectedMonth.totalReceived)}
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            {monthReceipts.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                No cash allocations recorded in {formatMonthLabel(selectedMonthKey)}.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-2 text-left">Date</th>
                    <th className="py-2 text-left">Source &amp; Purpose</th>
                    <th className="py-2 text-right">Amount</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthReceipts.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-2.5 font-num text-xs text-slate-600 whitespace-nowrap">
                        {formatDateDisplay(item.date)}
                      </td>
                      <td className="py-2.5 pr-2">
                        <div className="font-medium text-slate-900">{item.sourcePerson}</div>
                        <div className="text-xs text-slate-500">{item.purpose}</div>
                      </td>
                      <td className="py-2.5 text-right font-num font-semibold text-emerald-700 whitespace-nowrap">
                        {formatGHS(item.amount)}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="p-1 text-slate-400 hover:text-blue-700"
                          title="Edit allocation"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {canDeleteEntry(item) && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="p-1 text-slate-400 hover:text-red-600"
                            title="Delete allocation"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Cash Spent from Allocated Funds
              </h3>
              <p className="text-xs text-slate-500">
                Automatically synced from Expenditure records marked Allocated Cash Fund
              </p>
            </div>
            <span className="font-num text-sm font-bold text-slate-900">
              {formatGHS(summary.selectedMonth.totalSpent)}
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            {monthAllocatedSpendings.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                No expenditures paid from Allocated Cash Fund in {formatMonthLabel(selectedMonthKey)}.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-2 text-left">Date</th>
                    <th className="py-2 text-left">Category &amp; Description</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthAllocatedSpendings.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50">
                      <td className="py-2.5 font-num text-xs text-slate-600 whitespace-nowrap">
                        {formatDateDisplay(exp.date)}
                      </td>
                      <td className="py-2.5 pr-2">
                        <div className="font-medium text-slate-900">{exp.categoryName}</div>
                        <div className="text-xs text-slate-500">{exp.description}</div>
                      </td>
                      <td className="py-2.5 text-right font-num font-semibold text-red-600 whitespace-nowrap">
                        -{formatGHS(exp.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

      {/* Monthly Cash Allocation Carry-Forward Statement */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="font-display text-base font-semibold text-slate-900 pb-4 border-b border-slate-100">
          Monthly Cash Allocation Statement (Carry-Forward Continuity)
        </h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-2.5 px-3 text-left">Month</th>
                <th className="py-2.5 px-3 text-right">Opening Balance</th>
                <th className="py-2.5 px-3 text-right">Cash Received</th>
                <th className="py-2.5 px-3 text-right">Cash Spent</th>
                <th className="py-2.5 px-3 text-right">Closing Balance</th>
                <th className="py-2.5 px-3 text-right">Funding Shortfall</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summary.chronologicalHistory.map((row) => (
                <tr
                  key={row.monthKey}
                  className={row.monthKey === selectedMonthKey ? 'bg-blue-50/50 font-medium' : 'hover:bg-slate-50'}
                >
                  <td className="py-2.5 px-3 text-slate-900">
                    {formatShortMonthLabel(row.monthKey)}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-num ${
                      row.openingBalance < 0 ? 'text-red-600' : 'text-slate-700'
                    }`}
                  >
                    {formatGHS(row.openingBalance)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-num text-emerald-700">
                    {formatGHS(row.totalReceived)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-num text-slate-800">
                    {formatGHS(row.totalSpent)}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-num font-bold ${
                      row.closingBalance < 0 ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {formatGHS(row.closingBalance)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-num text-red-600">
                    {row.shortfall > 0 ? formatGHS(row.shortfall) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit Modal */}
      {editingEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Edit Cash Allocation
              </h3>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Amount (GHS)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Source / Person
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={editSourcePerson}
                  onChange={(e) => setEditSourcePerson(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Purpose</label>
                <input
                  type="text"
                  maxLength={200}
                  value={editPurpose}
                  onChange={(e) => setEditPurpose(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Reference</label>
                <input
                  type="text"
                  maxLength={240}
                  value={editReference}
                  onChange={(e) => setEditReference(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              {editError && <p className="text-xs text-red-600 font-medium">{editError}</p>}
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Cash Allocation Record"
        description={
          deleteTarget
            ? `Are you sure you want to delete the allocation of ${formatGHS(deleteTarget.amount)} from ${deleteTarget.sourcePerson}?`
            : ''
        }
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
