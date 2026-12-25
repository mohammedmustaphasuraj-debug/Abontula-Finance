import React, { useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  History,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  AuditLogEntry,
  UserProfile,
  UserRole,
} from '../types/finance';
import {
  changeCurrentUserPassword,
  provisionTeamAccount,
  removeTeamAccount,
  updateTeamAccount,
} from '../services/firestoreService';
import { formatRoleLabel } from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface AdminAuditViewProps {
  user: UserProfile;
  teamUsers: UserProfile[];
  auditLogs: AuditLogEntry[];
  onNotify: (msg: string) => void;
}

export function AdminAuditView({
  user,
  teamUsers,
  auditLogs,
  onNotify,
}: AdminAuditViewProps) {
  const [usernameInput, setUsernameInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [roleInput, setRoleInput] = useState<UserRole>('accountant');
  const [passwordInput, setPasswordInput] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);

  const [auditSearch, setAuditSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('all');

  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs
      .filter((log) => (entityFilter === 'all' ? true : log.entityType === entityFilter))
      .filter((log) => {
        if (!q) return true;
        return (
          log.summary.toLowerCase().includes(q) ||
          log.actorName.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q)
        );
      });
  }, [auditLogs, entityFilter, auditSearch]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (nameInput.trim().length < 2) {
      setFormError('Enter the staff member full name.');
      return;
    }
    if (passwordInput.length < 6) {
      setFormError('Initial password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await provisionTeamAccount(user, {
        username: usernameInput,
        displayName: nameInput,
        role: roleInput,
        password: passwordInput,
      });
      onNotify(
        `Created ${formatRoleLabel(roleInput)} account "${usernameInput.trim()}".`
      );
      setUsernameInput('');
      setNameInput('');
      setPasswordInput('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create user account.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleRole(member: UserProfile) {
    const nextRole: UserRole =
      member.role === 'general_manager' ? 'accountant' : 'general_manager';
    await updateTeamAccount(user, member.uid, {
      username: member.username,
      displayName: member.displayName,
      role: nextRole,
      active: member.active,
    });
    onNotify(`Updated ${member.username} role to ${formatRoleLabel(nextRole)}.`);
  }

  async function handleToggleActive(member: UserProfile) {
    await updateTeamAccount(user, member.uid, {
      username: member.username,
      displayName: member.displayName,
      role: member.role,
      active: !member.active,
    });
    onNotify(`${member.username} is now ${!member.active ? 'Active' : 'Deactivated'}.`);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await removeTeamAccount(user, deleteTarget.uid, deleteTarget.username);
      setDeleteTarget(null);
      onNotify(`Removed access for ${deleteTarget.username}.`);
    } finally {
      setDeleting(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    if (newPassword.length < 6) {
      setPwError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('Passwords do not match.');
      return;
    }
    setPwSaving(true);
    try {
      await changeCurrentUserPassword(newPassword);
      setNewPassword('');
      setConfirmNewPassword('');
      onNotify('Your password has been updated.');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Unable to update password. Please sign in again and retry.');
    } finally {
      setPwSaving(false);
    }
  }

  function formatAuditTime(ts: AuditLogEntry['timestamp']): string {
    if (!ts || typeof ts.toDate !== 'function') return 'Just now';
    return ts.toDate().toLocaleString('en-GH', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  return (
    <div className="space-y-6">
      {/* Create & Manage Accountant and General Manager Accounts */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-start gap-3 pb-4 border-b border-slate-100">
          <ShieldCheck className="w-5 h-5 text-blue-800 mt-0.5 shrink-0" />
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Create &amp; Manage Team Access (Accountant &amp; General Manager)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              General Manager creates username and password credentials for Accountants and
              additional General Managers directly inside the application.
            </p>
          </div>
        </div>

        {user.role === 'general_manager' ? (
          <>
            <form onSubmit={handleCreateUser} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Username
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  placeholder="e.g., kwame.acc"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  placeholder="Staff full name"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Role
                </label>
                <select
                  value={roleInput}
                  onChange={(e) => setRoleInput(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="accountant">Accountant</option>
                  <option value="general_manager">General Manager</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Password (min 6 chars)
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <input
                      type={showCreatePassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="••••••"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      className="w-full pl-3 pr-8 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCreatePassword((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label="Toggle password visibility"
                    >
                      {showCreatePassword ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1 px-3.5 py-2 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    {submitting ? 'Creating...' : 'Create'}
                  </button>
                </div>
              </div>
            </form>
            {formError && <p className="mt-2.5 text-xs text-red-600 font-medium">{formError}</p>}

            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 px-3 text-left">Username</th>
                    <th className="py-2.5 px-3 text-left">Full Name</th>
                    <th className="py-2.5 px-3 text-left">Role</th>
                    <th className="py-2.5 px-3 text-left">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {teamUsers.map((m) => {
                    const isSelf = m.uid === user.uid;
                    return (
                      <tr key={m.uid} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-num text-xs font-semibold text-slate-900">
                          @{m.username}
                          {isSelf && <span className="ml-1.5 text-slate-400">(You)</span>}
                        </td>
                        <td className="py-2.5 px-3 text-slate-800">{m.displayName}</td>
                        <td className="py-2.5 px-3 text-xs font-medium text-blue-800">
                          {formatRoleLabel(m.role)}
                        </td>
                        <td className="py-2.5 px-3 text-xs font-medium">
                          <span className={m.active ? 'text-emerald-700' : 'text-red-600'}>
                            {m.active ? 'Active' : 'Deactivated'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right space-x-3 whitespace-nowrap">
                          {!isSelf && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleRole(m)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-blue-800"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                Switch Role
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleActive(m)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-900"
                              >
                                <UserX className="w-3.5 h-3.5" />
                                {m.active ? 'Deactivate' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(m)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-800"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Remove
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="mt-4 text-xs text-slate-500">
            Signed in as <strong>@{user.username}</strong> ({formatRoleLabel(user.role)}). Only a
            General Manager can create or manage staff access.
          </p>
        )}
      </section>

      {/* Change Own Password */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-start gap-3 pb-4 border-b border-slate-100">
          <KeyRound className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Update Your Password (@{user.username})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Update your sign-in password anytime (minimum 6 characters).
            </p>
          </div>
        </div>

        <form onSubmit={handleChangePassword} className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">New Password</label>
            <input
              type="password"
              minLength={6}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Confirm New Password
            </label>
            <input
              type="password"
              minLength={6}
              required
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={pwSaving}
              className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
            >
              {pwSaving ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
        {pwError && <p className="mt-2 text-xs text-red-600 font-medium">{pwError}</p>}
      </section>

      {/* Immutable Audit Trail */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-emerald-700" />
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Financial Audit Trail
              </h3>
              <p className="text-xs text-slate-500">
                Immutable chronological log of financial creations, edits, deletions, and approvals
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search audit log..."
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="all">All Modules</option>
              <option value="revenue">Revenue</option>
              <option value="expenditure">Expenditure</option>
              <option value="category">Categories</option>
              <option value="sim_cost">Cost of SIMs Sold</option>
              <option value="cash_allocation">Cash Allocation</option>
              <option value="budget">Budgets</option>
              <option value="settings">Settings</option>
              <option value="team_access">Team Access</option>
            </select>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          {filteredLogs.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No audit events recorded yet.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 px-3 text-left">Timestamp</th>
                  <th className="py-2.5 px-3 text-left">User &amp; Role</th>
                  <th className="py-2.5 px-3 text-left">Action</th>
                  <th className="py-2.5 px-3 text-left">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-num text-xs text-slate-500 whitespace-nowrap">
                      {formatAuditTime(log.timestamp)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="font-medium text-slate-900">{log.actorName}</span>
                      <span className="ml-1.5 text-xs text-slate-500">
                        · {formatRoleLabel(log.actorRole)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-xs font-medium text-slate-700 capitalize whitespace-nowrap">
                      {log.action.replace('_', ' ')} ({log.entityType.replace('_', ' ')})
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove Team Account"
        description={
          deleteTarget
            ? `Are you sure you want to remove AEFMS access for @${deleteTarget.username} (${deleteTarget.displayName})?`
            : ''
        }
        confirmLabel="Remove Access"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
