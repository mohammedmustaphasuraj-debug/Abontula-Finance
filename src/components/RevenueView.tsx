import React, { useMemo, useState } from 'react';
import { CheckCircle2, Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import {
  REVENUE_STREAM_MAP,
  REVENUE_STREAMS,
  RevenueEntry,
  RevenueStreamId,
  UserProfile,
} from '../types/finance';
import {
  createRevenueEntry,
  deleteRevenueEntry,
  updateRevenueEntry,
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

interface RevenueViewProps {
  selectedMonthKey: string;
  revenues: RevenueEntry[];
  user: UserProfile;
  onNotify: (msg: string) => void;
}

type GroupingMode = 'stream' | 'day' | 'ledger';

export function RevenueView({
  selectedMonthKey,
  revenues,
  user,
  onNotify,
}: RevenueViewProps) {
  const [date, setDate] = useState<string>(() => getTodayDateStr());
  const [streamId, setStreamId] = useState<RevenueStreamId>(REVENUE_STREAMS[0].id);
  const [amountStr, setAmountStr] = useState<string>('');
  const [reference, setReference] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<GroupingMode>('stream');
  const [periodScope, setPeriodScope] = useState<'selected_month' | 'all_history'>('selected_month');
  const [streamFilter, setStreamFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [editingEntry, setEditingEntry] = useState<RevenueEntry | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editStreamId, setEditStreamId] = useState<RevenueStreamId>(REVENUE_STREAMS[0].id);
  const [editAmount, setEditAmount] = useState('');
  const [editReference, setEditReference] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<RevenueEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return revenues
      .filter((r) => (periodScope === 'selected_month' ? r.monthKey === selectedMonthKey : true))
      .filter((r) => (streamFilter === 'all' ? true : r.streamId === streamFilter))
      .filter((r) => {
        if (!q) return true;
        const label = REVENUE_STREAM_MAP[r.streamId]?.label.toLowerCase() ?? '';
        return (
          label.includes(q) ||
          r.reference.toLowerCase().includes(q) ||
          r.date.includes(q)
        );
      })
      .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.id.localeCompare(a.id)));
  }, [revenues, periodScope, selectedMonthKey, streamFilter, searchTerm]);

  const totalFilteredAmount = useMemo(
    () => roundPesewa(filteredEntries.reduce((sum, r) => sum + r.amount, 0)),
    [filteredEntries]
  );

  const groupedByStream = useMemo(() => {
    const map = new Map<RevenueStreamId, { total: number; entries: RevenueEntry[] }>();
    for (const s of REVENUE_STREAMS) {
      map.set(s.id, { total: 0, entries: [] });
    }
    for (const r of filteredEntries) {
      const bucket = map.get(r.streamId);
      if (bucket) {
        bucket.total = roundPesewa(bucket.total + r.amount);
        bucket.entries.push(r);
      }
    }
    return REVENUE_STREAMS.map((s) => ({
      stream: s,
      total: map.get(s.id)?.total ?? 0,
      entries: map.get(s.id)?.entries ?? [],
    })).filter((g) => streamFilter === 'all' || g.stream.id === streamFilter);
  }, [filteredEntries, streamFilter]);

  const groupedByDay = useMemo(() => {
    const dayMap = new Map<string, { total: number; entries: RevenueEntry[] }>();
    for (const r of filteredEntries) {
      const existing = dayMap.get(r.date) ?? { total: 0, entries: [] };
      existing.total = roundPesewa(existing.total + r.amount);
      existing.entries.push(r);
      dayMap.set(r.date, existing);
    }
    return Array.from(dayMap.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([day, data]) => ({ day, ...data }));
  }, [filteredEntries]);

  async function handleAddRevenue(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!isValidDateString(date)) {
      setFormError('Enter a valid transaction date (YYYY-MM-DD).');
      return;
    }
    const parsedAmount = Number(amountStr);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Amount must be greater than GHS 0.00.');
      return;
    }

    setSubmitting(true);
    try {
      await createRevenueEntry(user, {
        date,
        streamId,
        amount: parsedAmount,
        reference,
      });
      setAmountStr('');
      setReference('');
      onNotify(`Recorded ${REVENUE_STREAM_MAP[streamId].label} (${formatGHS(parsedAmount)})`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save revenue entry.');
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(entry: RevenueEntry) {
    setEditingEntry(entry);
    setEditDate(entry.date);
    setEditStreamId(entry.streamId);
    setEditAmount(String(entry.amount));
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
      await updateRevenueEntry(user, editingEntry.id, {
        date: editDate,
        streamId: editStreamId,
        amount: parsed,
        reference: editReference,
      });
      setEditingEntry(null);
      onNotify('Revenue entry updated.');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update revenue entry.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const label = REVENUE_STREAM_MAP[deleteTarget.streamId]?.label ?? deleteTarget.streamId;
      await deleteRevenueEntry(
        user,
        deleteTarget.id,
        `${label} (${formatGHS(deleteTarget.amount)} on ${deleteTarget.date})`
      );
      setDeleteTarget(null);
      onNotify('Revenue entry deleted.');
    } finally {
      setDeleting(false);
    }
  }

  const canDeleteEntry = (entry: RevenueEntry) =>
    user.role === 'general_manager' || entry.createdBy === user.uid;

  return (
    <div className="space-y-6">
      {/* Manual Revenue Entry Form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Record Revenue Entry
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Multiple entries under the same stream and same day are permitted and automatically grouped.
              Note: Boutique Sales Profit must be entered as net profit.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddRevenue} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="rev-date" className="block text-xs font-medium text-slate-700 mb-1.5">
              Date
            </label>
            <input
              id="rev-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 font-num"
            />
          </div>

          <div className="md:col-span-4">
            <label htmlFor="rev-stream" className="block text-xs font-medium text-slate-700 mb-1.5">
              Revenue Stream
            </label>
            <select
              id="rev-stream"
              value={streamId}
              onChange={(e) => setStreamId(e.target.value as RevenueStreamId)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 bg-white"
            >
              {REVENUE_STREAMS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.order}. {s.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="rev-amount" className="block text-xs font-medium text-slate-700 mb-1.5">
              Amount (GHS)
            </label>
            <input
              id="rev-amount"
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 font-num"
            />
          </div>

          <div className="md:col-span-4">
            <label htmlFor="rev-ref" className="block text-xs font-medium text-slate-700 mb-1.5">
              Description or Reference (Optional)
            </label>
            <div className="flex gap-2">
              <input
                id="rev-ref"
                type="text"
                maxLength={240}
                placeholder="Batch no., teller ID, or note"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                {submitting ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </form>

        {formError && (
          <p className="mt-3 text-xs font-medium text-red-600">{formError}</p>
        )}
      </section>

      {/* Revenue Analysis & Historical Review */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Revenue Summary &amp; Historical Records
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {periodScope === 'selected_month' ? formatMonthLabel(selectedMonthKey) : 'All Recorded History'} ·{' '}
              {filteredEntries.length} entries · Total:{' '}
              <span className="font-num font-semibold text-emerald-700">
                {formatGHS(totalFilteredAmount)}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('stream')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'stream' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                By Stream
              </button>
              <button
                type="button"
                onClick={() => setViewMode('day')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'day' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                By Day
              </button>
              <button
                type="button"
                onClick={() => setViewMode('ledger')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'ledger' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Full Ledger
              </button>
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
        </div>

        {/* Filter bar */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search stream, date, or reference..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>
          <select
            value={streamFilter}
            onChange={(e) => setStreamFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
          >
            <option value="all">All 16 Revenue Streams</option>
            {REVENUE_STREAMS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.order}. {s.label}
              </option>
            ))}
          </select>
        </div>

        {/* Grouped Views */}
        {viewMode === 'stream' && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 px-3 text-left">#</th>
                  <th className="py-2.5 px-3 text-left">Revenue Stream</th>
                  <th className="py-2.5 px-3 text-left">Classification</th>
                  <th className="py-2.5 px-3 text-right">Entries</th>
                  <th className="py-2.5 px-3 text-right">Total (GHS)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {groupedByStream.map(({ stream, total, entries }) => (
                  <tr key={stream.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-num text-xs text-slate-500">{stream.order}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">{stream.label}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-500">
                      {stream.group === 'commission'
                        ? 'Commission'
                        : stream.group === 'sim_sales'
                          ? 'SIM Sales Revenue'
                          : 'Boutique Net Profit'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num text-slate-600">{entries.length}</td>
                    <td
                      className={`py-2.5 px-3 text-right font-num font-semibold ${
                        total > 0 ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {formatGHS(total)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
                  <td colSpan={3} className="py-3 px-3 text-slate-900">
                    Total Grouped Revenue
                  </td>
                  <td className="py-3 px-3 text-right font-num text-slate-700">
                    {filteredEntries.length}
                  </td>
                  <td className="py-3 px-3 text-right font-num text-emerald-700">
                    {formatGHS(totalFilteredAmount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {viewMode === 'day' && (
          <div className="mt-5 space-y-4">
            {groupedByDay.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No revenue entries recorded for this selection. Use the form above to record your first entry.
              </div>
            ) : (
              groupedByDay.map((group) => (
                <div key={group.day} className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                    <span className="font-display text-sm font-semibold text-slate-900">
                      {formatDateDisplay(group.day)} ({group.entries.length}{' '}
                      {group.entries.length === 1 ? 'entry' : 'entries'})
                    </span>
                    <span className="font-num text-sm font-bold text-emerald-700">
                      {formatGHS(group.total)}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {group.entries.map((entry) => (
                      <div
                        key={entry.id}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900">
                            {REVENUE_STREAM_MAP[entry.streamId]?.label}
                          </div>
                          {entry.reference && (
                            <div className="text-xs text-slate-500 truncate">{entry.reference}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-num font-semibold text-emerald-700">
                            {formatGHS(entry.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => startEdit(entry)}
                            className="p-1.5 text-slate-400 hover:text-blue-700 rounded"
                            title="Edit entry"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {canDeleteEntry(entry) && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(entry)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                              title="Delete entry"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {viewMode === 'ledger' && (
          <div className="mt-5 overflow-x-auto">
            {filteredEntries.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No historical revenue records match your filter.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 px-3 text-left">Date</th>
                    <th className="py-2.5 px-3 text-left">Revenue Stream</th>
                    <th className="py-2.5 px-3 text-left">Reference / Notes</th>
                    <th className="py-2.5 px-3 text-left">Recorded By</th>
                    <th className="py-2.5 px-3 text-right">Amount (GHS)</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEntries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-num text-xs text-slate-700 whitespace-nowrap">
                        {formatDateDisplay(entry.date)}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        {REVENUE_STREAM_MAP[entry.streamId]?.label}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 max-w-xs truncate">
                        {entry.reference || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-500">{entry.createdByName}</td>
                      <td className="py-2.5 px-3 text-right font-num font-semibold text-emerald-700 whitespace-nowrap">
                        {formatGHS(entry.amount)}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(entry)}
                            className="p-1.5 text-slate-400 hover:text-blue-700 rounded"
                            title="Edit entry"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {canDeleteEntry(entry) && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(entry)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                              title="Delete entry"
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
        )}
      </section>

      {/* Edit Revenue Modal */}
      {editingEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Edit Revenue Entry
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                  Revenue Stream
                </label>
                <select
                  value={editStreamId}
                  onChange={(e) => setEditStreamId(e.target.value as RevenueStreamId)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {REVENUE_STREAMS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.order}. {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Description / Reference
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={editReference}
                  onChange={(e) => setEditReference(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {editError && <p className="text-xs text-red-600 font-medium">{editError}</p>}

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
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
        title="Delete Revenue Entry"
        description={
          deleteTarget
            ? `Are you sure you want to delete ${REVENUE_STREAM_MAP[deleteTarget.streamId]?.label} of ${formatGHS(deleteTarget.amount)} recorded on ${formatDateDisplay(deleteTarget.date)}? This action updates all P&L reports and is logged in the audit trail.`
            : ''
        }
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
