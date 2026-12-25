import React, { useMemo, useState } from 'react';
import { CheckCircle2, Cpu, Edit3, Plus, Trash2, X } from 'lucide-react';
import { RevenueEntry, SimCostEntry, UserProfile } from '../types/finance';
import {
  createSimCostEntry,
  deleteSimCostEntry,
  updateSimCostEntry,
} from '../services/firestoreService';
import {
  formatDateDisplay,
  formatGHS,
  formatMonthLabel,
  getTodayDateStr,
  isValidDateString,
  roundPesewa,
} from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface SimCostViewProps {
  selectedMonthKey: string;
  simCosts: SimCostEntry[];
  revenues: RevenueEntry[];
  user: UserProfile;
  onNotify: (msg: string) => void;
}

export function SimCostView({
  selectedMonthKey,
  simCosts,
  revenues,
  user,
  onNotify,
}: SimCostViewProps) {
  const [date, setDate] = useState<string>(() => getTodayDateStr());
  const [quantityStr, setQuantityStr] = useState<string>('');
  const [amountStr, setAmountStr] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [periodScope, setPeriodScope] = useState<'selected_month' | 'all_history'>('selected_month');
  const [editingEntry, setEditingEntry] = useState<SimCostEntry | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editQuantity, setEditQuantity] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<SimCostEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredSimCosts = useMemo(() => {
    return simCosts
      .filter((s) => (periodScope === 'selected_month' ? s.monthKey === selectedMonthKey : true))
      .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.id.localeCompare(a.id)));
  }, [simCosts, periodScope, selectedMonthKey]);

  const monthSimSalesRevenue = useMemo(
    () =>
      roundPesewa(
        revenues
          .filter((r) => r.monthKey === selectedMonthKey && r.streamId === 'sim_sales_revenue')
          .reduce((sum, r) => sum + r.amount, 0)
      ),
    [revenues, selectedMonthKey]
  );

  const monthSimCost = useMemo(
    () =>
      roundPesewa(
        simCosts
          .filter((s) => s.monthKey === selectedMonthKey)
          .reduce((sum, s) => sum + s.amount, 0)
      ),
    [simCosts, selectedMonthKey]
  );

  const monthSimMargin = roundPesewa(monthSimSalesRevenue - monthSimCost);

  async function handleAddSimCost(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!isValidDateString(date)) {
      setFormError('Enter a valid date (YYYY-MM-DD).');
      return;
    }
    const parsedAmount = Number(amountStr);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Cost of SIMs sold must be greater than GHS 0.00.');
      return;
    }
    let parsedQty: number | null = null;
    if (quantityStr.trim() !== '') {
      const q = Number(quantityStr);
      if (!Number.isInteger(q) || q < 0) {
        setFormError('Quantity of SIMs must be a whole number (0 or greater).');
        return;
      }
      parsedQty = q;
    }

    setSubmitting(true);
    try {
      await createSimCostEntry(user, {
        date,
        quantity: parsedQty,
        amount: parsedAmount,
        notes,
      });
      setQuantityStr('');
      setAmountStr('');
      setNotes('');
      onNotify(`Recorded Cost of SIMs Sold (${formatGHS(parsedAmount)})`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save SIM cost.');
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(entry: SimCostEntry) {
    setEditingEntry(entry);
    setEditDate(entry.date);
    setEditQuantity(entry.quantity !== null ? String(entry.quantity) : '');
    setEditAmount(String(entry.amount));
    setEditNotes(entry.notes);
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
    const parsedAmount = Number(editAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setEditError('Cost of SIMs sold must be greater than GHS 0.00.');
      return;
    }
    let parsedQty: number | null = null;
    if (editQuantity.trim() !== '') {
      const q = Number(editQuantity);
      if (!Number.isInteger(q) || q < 0) {
        setEditError('Quantity of SIMs must be a whole number.');
        return;
      }
      parsedQty = q;
    }

    setSubmitting(true);
    try {
      await updateSimCostEntry(user, editingEntry.id, {
        date: editDate,
        quantity: parsedQty,
        amount: parsedAmount,
        notes: editNotes,
      });
      setEditingEntry(null);
      onNotify('SIM cost entry updated.');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update SIM cost entry.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSimCostEntry(
        user,
        deleteTarget.id,
        `${formatGHS(deleteTarget.amount)} on ${deleteTarget.date}`
      );
      setDeleteTarget(null);
      onNotify('Cost of SIMs Sold record deleted.');
    } finally {
      setDeleting(false);
    }
  }

  const canDeleteEntry = (entry: SimCostEntry) =>
    user.role === 'general_manager' || entry.createdBy === user.uid;

  return (
    <div className="space-y-6">
      {/* SIM Sales vs Cost Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            SIM Sales Revenue ({formatMonthLabel(selectedMonthKey)})
          </div>
          <div className="mt-2 font-num text-2xl font-bold text-slate-900">
            {formatGHS(monthSimSalesRevenue)}
          </div>
          <div className="mt-1 text-xs text-slate-500">From Revenue Stream #15</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Less: Cost of SIMs Sold ({formatMonthLabel(selectedMonthKey)})
          </div>
          <div className="mt-2 font-num text-2xl font-bold text-slate-900">
            {formatGHS(monthSimCost)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Segregated Cost of Sales (not Operating Expenditure)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Net SIM Sales Margin</div>
          <div
            className={`mt-2 font-num text-2xl font-bold ${
              monthSimMargin >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {formatGHS(monthSimMargin)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            SIM Sales Revenue minus Cost of SIMs Sold
          </div>
        </div>
      </div>

      {/* Entry Form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-start gap-3 pb-4 border-b border-slate-100">
          <Cpu className="w-5 h-5 text-blue-800 mt-0.5 shrink-0" />
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Record Cost of SIMs Sold
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically deducted in Section D of the Profit &amp; Loss Account. It is never
              treated as ordinary operating expenditure or deducted twice.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddSimCost} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-3">
            <label htmlFor="sim-date" className="block text-xs font-medium text-slate-700 mb-1.5">
              Date
            </label>
            <input
              id="sim-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-num focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="sim-qty" className="block text-xs font-medium text-slate-700 mb-1.5">
              Quantity (Optional)
            </label>
            <input
              id="sim-qty"
              type="number"
              min="0"
              step="1"
              placeholder="e.g., 50"
              value={quantityStr}
              onChange={(e) => setQuantityStr(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-num focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="sim-cost" className="block text-xs font-medium text-slate-700 mb-1.5">
              Cost of SIMs Sold (GHS)
            </label>
            <input
              id="sim-cost"
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-num focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div className="md:col-span-4">
            <label htmlFor="sim-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
              Description or Notes
            </label>
            <div className="flex gap-2">
              <input
                id="sim-notes"
                type="text"
                maxLength={240}
                placeholder="Batch / supplier note"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                {submitting ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </form>

        {formError && <p className="mt-3 text-xs font-medium text-red-600">{formError}</p>}
      </section>

      {/* Historical Ledger */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Cost of SIMs Sold History
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {periodScope === 'selected_month' ? formatMonthLabel(selectedMonthKey) : 'All Recorded History'} ·{' '}
              {filteredSimCosts.length} records
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setPeriodScope('selected_month')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                periodScope === 'selected_month'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Selected Month
            </button>
            <button
              type="button"
              onClick={() => setPeriodScope('all_history')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                periodScope === 'all_history'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All History
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          {filteredSimCosts.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No Cost of SIMs Sold entries recorded for this period.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 px-3 text-left">Date</th>
                  <th className="py-2.5 px-3 text-right">Quantity</th>
                  <th className="py-2.5 px-3 text-left">Description / Notes</th>
                  <th className="py-2.5 px-3 text-left">Recorded By</th>
                  <th className="py-2.5 px-3 text-right">Cost (GHS)</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSimCosts.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-num text-xs text-slate-700 whitespace-nowrap">
                      {formatDateDisplay(entry.date)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num text-slate-700">
                      {entry.quantity !== null ? entry.quantity.toLocaleString() : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{entry.notes || '—'}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-500">{entry.createdByName}</td>
                    <td className="py-2.5 px-3 text-right font-num font-semibold text-slate-900 whitespace-nowrap">
                      {formatGHS(entry.amount)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(entry)}
                          className="p-1.5 text-slate-400 hover:text-blue-700 rounded"
                          title="Edit record"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {canDeleteEntry(entry) && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(entry)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                            title="Delete record"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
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
                Edit Cost of SIMs Sold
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Quantity (Optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={editQuantity}
                    onChange={(e) => setEditQuantity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Cost of SIMs Sold (GHS)
                </label>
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
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  maxLength={240}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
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
        title="Delete Cost of SIMs Sold Record"
        description={
          deleteTarget
            ? `Are you sure you want to delete this SIM cost record of ${formatGHS(deleteTarget.amount)} on ${formatDateDisplay(deleteTarget.date)}?`
            : ''
        }
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
