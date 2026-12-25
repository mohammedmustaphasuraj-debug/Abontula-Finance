import React, { useState } from 'react';
import { ExternalLink, Eye, EyeOff, Lock, LogIn, ShieldAlert, User } from 'lucide-react';
import { FIRESTORE_PRICING_URL, FIRESTORE_UPGRADE_URL } from '../firebase';
import { COMPANY_NAME, SYSTEM_NAME } from '../types/finance';
import { CompanyLogoFull, CompanyLogoMark } from './CompanyLogo';

interface AuthGateProps {
  loading: boolean;
  submitting: boolean;
  authError: string | null;
  providerDisabledError: boolean;
  quotaExceededError: boolean;
  onSignIn: (username: string, password: string) => void;
}

export function AuthGate({
  loading,
  submitting,
  authError,
  providerDisabledError,
  quotaExceededError,
  onSignIn,
}: AuthGateProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) return;
    onSignIn(username.trim(), password);
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-1 shrink-0">
              <CompanyLogoMark className="w-full h-full" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              {COMPANY_NAME}
            </span>
          </div>
          <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
            Ghana Cedis (GHS) Ledger
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
          <div className="h-1.5 w-16 rounded-full bg-gradient-to-r from-blue-800 to-emerald-600 mb-6" />

          {loading ? (
            <div className="space-y-4">
              <div className="h-7 w-3/4 bg-slate-100 rounded animate-pulse" />
              <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
              <div className="h-11 w-full bg-slate-100 rounded-lg animate-pulse mt-6" />
            </div>
          ) : (
            <div>
              <div className="flex justify-center mb-4">
                <CompanyLogoFull className="w-44 h-auto" />
              </div>
              <h1 className="font-display text-xl font-bold text-slate-900 tracking-tight text-center">
                {SYSTEM_NAME}
              </h1>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed text-center">
                Sign in with your assigned username and password to access Abontula Enterprise
                financial records, reports, budgets, and cash allocations.
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Username
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      required
                      placeholder="Enter your username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {authError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{authError}</span>
                  </div>
                )}

                {providerDisabledError && (
                  <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                    <div className="font-semibold">
                      One-Time Firebase Setup Required: Enable Email/Password Sign-In
                    </div>
                    <ol className="list-decimal pl-4 space-y-1">
                      <li>Open the Firebase Console for project <strong>mms-pos-60f27</strong>.</li>
                      <li>Go to <strong>Authentication &rarr; Sign-in method</strong>.</li>
                      <li>Click <strong>Email/Password</strong>, toggle <strong>Enable</strong>, and save.</li>
                      <li>Return here and sign in with your username and password.</li>
                    </ol>
                  </div>
                )}

                {quotaExceededError && (
                  <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                    <div className="font-semibold">
                      Firestore Daily Quota Limit Reached
                    </div>
                    <p>
                      Free-tier daily read units reset the next day at{' '}
                      <strong>midnight Pacific</strong>. View limits under the{' '}
                      <strong>Spark</strong> plan column in the{' '}
                      <a
                        href={FIRESTORE_PRICING_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-medium"
                      >
                        Enterprise edition Firestore pricing page
                      </a>
                      .
                    </p>
                    <a
                      href={FIRESTORE_UPGRADE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-blue-800 hover:underline"
                    >
                      Open Firestore Database Upgrade Dialog
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-4 h-4" />
                  {submitting ? 'Signing In...' : 'Sign In'}
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>Role-Based Access</span>
                <span aria-hidden="true">·</span>
                <span>Multi-Device Sync</span>
                <span aria-hidden="true">·</span>
                <span>Audit Trail</span>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="py-4 px-6 text-center text-xs text-slate-500">
        {COMPANY_NAME} · Internal Financial Management Portal
      </footer>
    </div>
  );
}
