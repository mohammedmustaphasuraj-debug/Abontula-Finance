import React, { useMemo, useState } from 'react';
import { CheckCircle2, Edit3, FolderPlus, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import {
  ExpenditureCategory,
  ExpenditureEntry,
  PAYMENT_SOURCE_LABELS,
  PAYMENT_SOURCES,
  PaymentSource,
  UserProfile,
} from '../types/finance';
import {
  createExpenditureCategory,
  createExpenditureEntry,
  deleteExpenditureEntry,
  updateExpenditureCategory,
  updateExpenditureEntry,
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

interface ExpenditureViewProps {
  selectedMonthKey: string;
  expenditures: ExpenditureEntry[];
  categories: ExpenditureCategory[];
  user: UserProfile;
  onNotify: (msg: string) => void;
}

export function ExpenditureView({
  selectedMonthKey,
  expenditures,
  categories,
  user,
  onNotify,
}: ExpenditureViewProps) {
  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [categories]
  );

  const [date, setDate] = useState<string>(() => getTodayDateStr());
  const [categoryId, setCategoryId] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [amountStr, setAmountStr] = useState<string>('');
  const [paymentSource, setPaymentSource] = useState<PaymentSource>('allocated_cash');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [catError, setCatError] = useState<string | null>(null);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');

  const [periodScope, setPeriodScope] = useState<'selected_month' | 'all_history'>('selected_month');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [editingEntry, setEditingEntry] = useState<ExpenditureEntry | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editPaymentSource, setEditPaymentSource] = useState<PaymentSource>('allocated_cash');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ExpenditureEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const effectiveCategoryId = categoryId || activeCategories[0]?.id || '';

  const filteredExpenditures = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return expenditures
      .filter((e) => (periodScope === 'selected_month' ? e.monthKey === selectedMonthKey : true))
      .filter((e) => (categoryFilter === 'all' ? true : e.categoryId === categoryFilter))
      .filter((e) => (sourceFilter === 'all' ? true : e.paymentSource === sourceFilter))
      .filter((e) => {
        if (!q) return true;
        return (
          e.description.toLowerCase().includes(q) ||
          e.categoryName.toLowerCase().includes(q) ||
          e.notes.toLowerCase().includes(q) ||
          e.date.includes(q)
        );
      })
      .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.id.localeCompare(a.id)));
  }, [expenditures, periodScope, selectedMonthKey, categoryFilter, sourceFilter, searchTerm]);

  const totalFiltered = useMemo(
    () => roundPesewa(filteredExpenditures.reduce((sum, e) => sum + e.amount, 0)),
    [filteredExpenditures]
  );

  async function handleAddExpenditure(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!isValidDateString(date)) {
      setFormError('Enter a valid date (YYYY-MM-DD).');
      return;
    }
    const chosenCat = categories.find((c) => c.id === effectiveCategoryId);
    if (!chosenCat) {
      setFormError('Select or create an expenditure category first.');
      return;
    }
    if (description.trim().length < 2) {
      setFormError('Description or purpose must be at least 2 characters.');
      return;
    }
    const parsedAmount = Number(amountStr);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Amount must be greater than GHS 0.00.');
      return;
    }

    setSubmitting(true);
    try {
      await createExpenditureEntry(user, {
        date,
        categoryId: chosenCat.id,
        categoryName: chosenCat.name,
        description,
        amount: parsedAmount,
        paymentSource,
        notes,
      });
      setDescription('');
      setAmountStr('');
      setNotes('');
      onNotify(`Recorded ${chosenCat.name} expense (${formatGHS(parsedAmount)})`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save expenditure.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setCatError(null);
    const trimmed = newCategoryName.trim();
    if (trimmed.length < 2) {
      setCatError('Category name must be at least 2 characters.');
      return;
    }
    if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      setCatError('A category with this name already exists.');
      return;
    }
    try {
      await createExpenditureCategory(user, trimmed);
      setNewCategoryName('');
      onNotify(`Created expenditure category "${trimmed}".`);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to create category.');
    }
  }

  async function handleToggleCategory(cat: ExpenditureCategory) {
    await updateExpenditureCategory(user, cat.id, {
      name: cat.name,
      isActive: !cat.isActive,
    });
    onNotify(`Category "${cat.name}" ${!cat.isActive ? 'activated' : 'archived'}.`);
  }

  async function handleRenameCategory(cat: ExpenditureCategory) {
    const trimmed = editingCatName.trim();
    if (trimmed.length < 2) return;
    await updateExpenditureCategory(user, cat.id, {
      name: trimmed,
      isActive: cat.isActive,
    });
    setEditingCatId(null);
    onNotify(`Category renamed to "${trimmed}".`);
  }

  function startEdit(entry: ExpenditureEntry) {
    setEditingEntry(entry);
    setEditDate(entry.date);
    setEditCategoryId(entry.categoryId);
    setEditDescription(entry.description);
    setEditAmount(String(entry.amount));
    setEditPaymentSource(entry.paymentSource);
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
    const chosenCat = categories.find((c) => c.id === editCategoryId);
    if (!chosenCat) {
      setEditError('Please choose a valid category.');
      return;
    }
    const parsedAmount = Number(editAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setEditError('Amount must be greater than GHS 0.00.');
      return;
    }

    setSubmitting(true);
    try {
      await updateExpenditureEntry(user, editingEntry.id, {
        date: editDate,
        categoryId: chosenCat.id,
        categoryName: chosenCat.name,
        description: editDescription,
        amount: parsedAmount,
        paymentSource: editPaymentSource,
        notes: editNotes,
      });
      setEditingEntry(null);
      onNotify('Expenditure entry updated.');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update expenditure.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteExpenditureEntry(
        user,
        deleteTarget.id,
        `${deleteTarget.categoryName} - ${deleteTarget.description} (${formatGHS(deleteTarget.amount)})`
      );
      setDeleteTarget(null);
      onNotify('Expenditure entry deleted.');
    } finally {
      setDeleting(false);
    }
  }

  const canDeleteEntry = (entry: ExpenditureEntry) =>
    user.role === 'general_manager' || entry.createdBy === user.uid;

  return (
    <div className="space-y-6">
      {/* Entry Form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Record Operating Expenditure
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Selecting <span className="font-medium text-slate-700">Allocated Cash Fund</span> as
              payment source automatically deducts from Cash Allocation without double entry.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCategoryManager((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Tag className="w-3.5 h-3.5" />
            {showCategoryManager ? 'Hide Categories' : 'Manage Categories'}
          </button>
        </div>

        {showCategoryManager && (
          <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-4">
            <form onSubmit={handleCreateCategory} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                maxLength={80}
                placeholder="New expenditure category name..."
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="flex-1 min-w-[200px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg whitespace-nowrap shrink-0"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Add Category
              </button>
            </form>
            {catError && <p className="text-xs text-red-600 font-medium">{catError}</p>}

            <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  {editingCatId === cat.id ? (
                    <div className="flex items-center gap-2 flex-1">
                      <input
                        type="text"
                        value={editingCatName}
                        onChange={(e) => setEditingCatName(e.target.value)}
                        className="px-2.5 py-1 text-sm border border-slate-300 rounded"
                      />
                      <button
                        type="button"
                        onClick={() => handleRenameCategory(cat)}
                        className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 rounded"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCatId(null)}
                        className="px-2.5 py-1 text-xs text-slate-600"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-medium ${
                            cat.isActive ? 'text-slate-900' : 'text-slate-400 line-through'
                          }`}
                        >
                          {cat.name}
                        </span>
                        <span className="text-xs text-slate-400">
                          {cat.isActive ? 'Active' : 'Archived'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(cat.id);
                            setEditingCatName(cat.name);
                          }}
                          className="text-xs text-blue-700 hover:underline"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleCategory(cat)}
                          className="text-xs text-slate-600 hover:text-slate-900"
                        >
                          {cat.isActive ? 'Archive' : 'Restore'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleAddExpenditure} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="exp-date" className="block text-xs font-medium text-slate-700 mb-1.5">
              Date
            </label>
            <input
              id="exp-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-num focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="exp-cat" className="block text-xs font-medium text-slate-700 mb-1.5">
              Expenditure Category
            </label>
            <select
              id="exp-cat"
              value={effectiveCategoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
            >
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label htmlFor="exp-desc" className="block text-xs font-medium text-slate-700 mb-1.5">
              Description or Purpose
            </label>
            <input
              id="exp-desc"
              type="text"
              maxLength={200}
              placeholder="e.g., Monthly office electricity bill"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="exp-amount" className="block text-xs font-medium text-slate-700 mb-1.5">
              Amount (GHS)
            </label>
            <input
              id="exp-amount"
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
            <label htmlFor="exp-source" className="block text-xs font-medium text-slate-700 mb-1.5">
              Payment Source
            </label>
            <select
              id="exp-source"
              value={paymentSource}
              onChange={(e) => setPaymentSource(e.target.value as PaymentSource)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
            >
              {PAYMENT_SOURCES.map((ps) => (
                <option key={ps.id} value={ps.id}>
                  {ps.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-8">
            <label htmlFor="exp-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
              Reference or Additional Notes (Optional)
            </label>
            <div className="flex gap-2">
              <input
                id="exp-notes"
                type="text"
                maxLength={240}
                placeholder="Receipt number, vendor, or remarks"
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
                {submitting ? 'Saving...' : 'Save Expense'}
              </button>
            </div>
          </div>
        </form>

        {formError && <p className="mt-3 text-xs font-medium text-red-600">{formError}</p>}
      </section>

      {/* Expenditure Ledger */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Expenditure Ledger
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {periodScope === 'selected_month' ? formatMonthLabel(selectedMonthKey) : 'All Recorded History'} ·{' '}
              {filteredExpenditures.length} entries · Total:{' '}
              <span className="font-num font-semibold text-slate-900">
                {formatGHS(totalFiltered)}
              </span>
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

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search description, category, or notes..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">All Payment Sources</option>
            {PAYMENT_SOURCES.map((ps) => (
              <option key={ps.id} value={ps.id}>
                {ps.label}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-5 overflow-x-auto">
          {filteredExpenditures.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No expenditure entries found for this filter.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 px-3 text-left">Date</th>
                  <th className="py-2.5 px-3 text-left">Category</th>
                  <th className="py-2.5 px-3 text-left">Description</th>
                  <th className="py-2.5 px-3 text-left">Payment Source</th>
                  <th className="py-2.5 px-3 text-left">Notes</th>
                  <th className="py-2.5 px-3 text-right">Amount (GHS)</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExpenditures.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-num text-xs text-slate-700 whitespace-nowrap">
                      {formatDateDisplay(entry.date)}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                      {entry.categoryName}
                    </td>
                    <td className="py-2.5 px-3 text-slate-800">{entry.description}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                      {PAYMENT_SOURCE_LABELS[entry.paymentSource]}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 max-w-xs truncate">
                      {entry.notes || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num font-semibold text-slate-900 whitespace-nowrap">
                      {formatGHS(entry.amount)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(entry)}
                          className="p-1.5 text-slate-400 hover:text-blue-700 rounded"
                          title="Edit expenditure"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {canDeleteEntry(entry) && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(entry)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                            title="Delete expenditure"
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
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Edit Expenditure Entry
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Source
                  </label>
                  <select
                    value={editPaymentSource}
                    onChange={(e) => setEditPaymentSource(e.target.value as PaymentSource)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {PAYMENT_SOURCES.map((ps) => (
                      <option key={ps.id} value={ps.id}>
                        {ps.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  maxLength={200}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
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
        title="Delete Expenditure Entry"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.description}" (${formatGHS(deleteTarget.amount)}) from ${deleteTarget.categoryName}? This immediately recalculates your P&L and Cash Allocation balance.`
            : ''
        }
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
