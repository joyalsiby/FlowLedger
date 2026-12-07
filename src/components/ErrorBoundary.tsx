import React from "react";
import { AlertTriangle, RotateCcw, RefreshCw } from "lucide-react";

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const msg =
      error instanceof Error ? error.message : String(error || "Unknown error");
    return { hasError: true, errorMessage: msg };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error("[FlowLedger ErrorBoundary]", error, info.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetUiCache = () => {
    try {
      localStorage.removeItem("flowledger_ui_prefs_v3");
      localStorage.removeItem("flowledger_offline_snapshot_v3");
    } catch {}
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[var(--app-bg)] text-[var(--app-text)] p-6">
        <div className="w-full max-w-md rounded-[12px] border border-[var(--app-border)] bg-[var(--app-surface)] p-6 shadow-2xl space-y-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-[10px] bg-rose-500/[0.12] text-rose-500 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[15px] font-semibold tracking-tight">
                FlowLedger encountered an unexpected error
              </h1>
              <p className="text-[12px] text-[var(--app-text-muted)] mt-1 leading-relaxed">
                Your SQLite vault on disk is safe. You can reload the workspace
                or reset the local browser UI cache below.
              </p>
            </div>
          </div>

          {this.state.errorMessage && (
            <div className="rounded-[8px] border border-rose-500/25 bg-rose-500/[0.08] px-3 py-2 text-[11px] font-mono text-rose-500 dark:text-rose-300 break-words">
              {this.state.errorMessage}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleResetUiCache}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[7px] border border-[var(--app-border)] bg-[var(--app-surface-2)] text-[12px] font-medium hover:bg-[var(--app-hover)] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset UI Cache
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-[7px] bg-indigo-600 hover:bg-indigo-500 text-white text-[12px] font-medium transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reload Workspace
            </button>
          </div>
        </div>
      </div>
    );
  }
}
