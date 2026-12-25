import React from 'react';
import { AlertTriangle, ExternalLink, RotateCcw } from 'lucide-react';
import {
  FIRESTORE_PRICING_URL,
  FIRESTORE_UPGRADE_URL,
  formatFirestoreErrorMessage,
  isQuotaExceededError,
} from '../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('AEFMS ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      const isQuota = isQuotaExceededError(this.state.message);
      const friendlyDetail = formatFirestoreErrorMessage(this.state.message);

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold text-slate-900">
                  {isQuota
                    ? 'Daily Database Quota Limit Reached'
                    : 'Unable to complete financial operation'}
                </h2>
                <p className="mt-1 text-sm text-slate-600 break-words">{friendlyDetail}</p>

                {isQuota && (
                  <div className="mt-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                    <p>
                      Free-tier daily Firestore read/write limits reset the next day at{' '}
                      <strong>midnight Pacific</strong>. Detailed quota limits are listed under the{' '}
                      <strong>Spark</strong> plan column in the{' '}
                      <a
                        href={FIRESTORE_PRICING_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-medium hover:text-amber-950"
                      >
                        Enterprise edition Firestore pricing table
                      </a>
                      .
                    </p>
                    <a
                      href={FIRESTORE_UPGRADE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-blue-800 hover:underline"
                    >
                      Open Firestore Database Upgrade Options
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}

                <div className="mt-5 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Reload Workspace
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
