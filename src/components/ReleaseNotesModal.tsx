import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  History,
  RefreshCw,
  Tag,
  X,
} from "lucide-react";
import {
  APP_VERSION,
  GITHUB_RELEASES_URL,
  GithubReleaseAsset,
  LOCAL_RELEASES,
  UpdateCheckState,
  UpdateInstallState,
  formatBytes,
  openExternalUrl,
} from "../utils/releaseNotes";
import {
  ActionButton,
  FlowLedgerLogo,
  IconActionButton,
  SegmentedMeter,
  SegmentedTabs,
  StatusPill,
} from "./ui/OrvenUI";

interface ReleaseNotesModalProps {
  open: boolean;
  onClose: () => void;
  updateState: UpdateCheckState;
  updateInstallState: UpdateInstallState;
  onDownloadAndInstallUpdate: (
    asset: GithubReleaseAsset,
    version: string
  ) => Promise<void>;
  onInstallReadyUpdate: (
    installerPath: string,
    version: string | null
  ) => Promise<void>;
  onCheckForUpdates: () => Promise<void>;
}

/**
 * Lightweight inline Markdown renderer for release notes (supports bold,
 * inline code, italic, and https links with zero external dependencies).
 */
function renderInlineMarkdown(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex =
    /(\*\*[^*]+\*\*|`[^`]+`|\[([^\]]+)\]\((https:\/\/[^)]+)\)|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong
          key={`b-${key++}`}
          className="font-semibold text-slate-900 dark:text-white"
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={`c-${key++}`}
          className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-white/[0.08] font-mono text-[0.6875rem] text-emerald-700 dark:text-emerald-300"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("[") && match[2] && match[3]) {
      const linkUrl = match[3];
      const linkLabel = match[2];
      nodes.push(
        <button
          key={`a-${key++}`}
          type="button"
          onClick={() => openExternalUrl(linkUrl)}
          className="inline-flex items-center gap-0.5 font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
        >
          {linkLabel}
        </button>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={`i-${key++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

const ReleaseMarkdownBody: React.FC<{ markdown: string }> = ({ markdown }) => {
  const lines = useMemo(() => markdown.split(/\r?\n/), [markdown]);

  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
      {lines.map((rawLine, idx) => {
        const trimmed = rawLine.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (/^---+$/.test(trimmed)) {
          return (
            <div
              key={idx}
              className="my-2.5 h-px bg-slate-200/80 dark:bg-white/[0.07]"
            />
          );
        }
        if (trimmed.startsWith("### ")) {
          return (
            <h4
              key={idx}
              className="pt-2 pb-0.5 text-[0.8125rem] font-semibold tracking-tight text-slate-900 dark:text-white"
            >
              {renderInlineMarkdown(trimmed.slice(4))}
            </h4>
          );
        }
        if (trimmed.startsWith("## ")) {
          return (
            <h3
              key={idx}
              className="pt-2 pb-0.5 text-sm font-semibold tracking-tight text-slate-900 dark:text-white"
            >
              {renderInlineMarkdown(trimmed.slice(3))}
            </h3>
          );
        }

        const bulletMatch = rawLine.match(/^(\s*)[-*]\s+(.*)$/);
        if (bulletMatch) {
          const indentLevel = Math.min(
            2,
            Math.floor(bulletMatch[1].length / 2)
          );
          return (
            <div
              key={idx}
              className="flex items-start gap-2"
              style={{ paddingLeft: `${indentLevel * 0.875}rem` }}
            >
              <span
                className={`mt-1.5 rounded-full shrink-0 ${
                  indentLevel === 0
                    ? "w-1.5 h-1.5 bg-emerald-500/80 dark:bg-emerald-400/80"
                    : "w-1 h-1 bg-slate-400 dark:bg-zinc-500"
                }`}
              />
              <span className="min-w-0 flex-1 break-words">
                {renderInlineMarkdown(bulletMatch[2])}
              </span>
            </div>
          );
        }

        const numMatch = rawLine.match(/^(\s*)\d+\.\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500/80 dark:bg-emerald-400/80 shrink-0" />
              <span className="min-w-0 flex-1 break-words">
                {renderInlineMarkdown(numMatch[2])}
              </span>
            </div>
          );
        }

        return (
          <p key={idx} className="break-words">
            {renderInlineMarkdown(trimmed)}
          </p>
        );
      })}
    </div>
  );
};

export const ReleaseNotesModal: React.FC<ReleaseNotesModalProps> = ({
  open,
  onClose,
  updateState,
  updateInstallState,
  onDownloadAndInstallUpdate,
  onInstallReadyUpdate,
  onCheckForUpdates,
}) => {
  const [activeView, setActiveView] = useState<"whats-new" | "history">(
    "whats-new"
  );
  const [selectedHistoryVersion, setSelectedHistoryVersion] = useState<string>(
    LOCAL_RELEASES[0]?.version || APP_VERSION
  );
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const dialogEl = dialogRef.current;
    const focusTimer = setTimeout(() => {
      const firstFocusable = dialogEl?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      firstFocusable?.focus();
    }, 10);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogEl) {
        const focusables = Array.from(
          dialogEl.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      prevFocus?.focus?.();
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const currentLocalRelease =
    LOCAL_RELEASES.find((r) => r.version === APP_VERSION) || LOCAL_RELEASES[0];
  const selectedHistoryRelease =
    LOCAL_RELEASES.find((r) => r.version === selectedHistoryVersion) ||
    LOCAL_RELEASES[0];

  const latest = updateState.latestRelease;
  const hasUpdate =
    updateState.status === "update-available" && Boolean(latest);

  const publishedDateFormatted = latest?.publishedAt
    ? new Date(latest.publishedAt).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9995] flex items-center justify-center p-2.5 sm:p-4 bg-black/55 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="FlowLedger Release Notes & Updates"
        className="w-full max-w-2xl max-h-[88vh] sm:max-h-[84vh] flex flex-col rounded-2xl bg-white dark:bg-[#11141b] border border-slate-200/90 dark:border-white/[0.09] shadow-[0_24px_64px_-16px_rgba(0,0,0,0.65)] overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-3.5 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200/80 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <FlowLedgerLogo size={32} className="shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h2 className="text-[0.9375rem] font-semibold tracking-tight text-slate-900 dark:text-white">
                  Release Notes & Updates
                </h2>
                <StatusPill tone="neutral">v{APP_VERSION}</StatusPill>
                {updateState.status === "update-available" && latest && (
                  <StatusPill tone="emerald" dot>
                    v{latest.version} Available
                  </StatusPill>
                )}
                {updateState.status === "up-to-date" && (
                  <StatusPill tone="emerald">Up to date</StatusPill>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                Offline changelog synced with GitHub Releases
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ActionButton
              variant="glass"
              size="sm"
              onClick={onCheckForUpdates}
              disabled={updateState.status === "checking"}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  updateState.status === "checking" ? "animate-spin" : ""
                }`}
              />
              <span className="hidden sm:inline">
                {updateState.status === "checking"
                  ? "Checking..."
                  : "Check Updates"}
              </span>
            </ActionButton>
            <IconActionButton
              size="md"
              onClick={onClose}
              title="Close (Esc)"
              aria-label="Close release notes"
            >
              <X className="w-4 h-4" />
            </IconActionButton>
          </div>
        </div>

        {/* Subheader Tabs */}
        <div className="px-3.5 sm:px-5 py-2.5 border-b border-slate-200/70 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-white/[0.015]">
          <SegmentedTabs
            size="sm"
            scrollable
            value={activeView}
            onChange={(val) => setActiveView(val as "whats-new" | "history")}
            options={[
              {
                value: "whats-new",
                label: hasUpdate ? "Update & What's New" : "What's New",
              },
              {
                value: "history",
                label: "Version History",
                badge: LOCAL_RELEASES.length,
              },
            ]}
          />

          <button
            type="button"
            onClick={() => openExternalUrl(GITHUB_RELEASES_URL)}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <span>GitHub Releases</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-5 py-3.5 sm:py-4 space-y-4">
          {activeView === "whats-new" ? (
            <>
              {/* Live GitHub Update Card (when newer release is available) */}
              {hasUpdate && latest && (
                <div className="rounded-xl p-4 bg-emerald-500/[0.08] dark:bg-emerald-400/[0.07] space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {latest.name}
                        </span>
                        {publishedDateFormatted && (
                          <span className="text-[0.6875rem] text-slate-500 dark:text-zinc-400">
                            · {publishedDateFormatted}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-zinc-300">
                        A newer FlowLedger desktop build is available on GitHub.
                        Install over your current version without losing your
                        SQLite vault.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {latest.setupExeAsset && (
                      <ActionButton
                        variant="pearl"
                        size="sm"
                        disabled={
                          updateInstallState.phase === "downloading" ||
                          updateInstallState.phase === "verifying" ||
                          updateInstallState.phase === "installing"
                        }
                        onClick={() => {
                          if (
                            updateInstallState.phase === "ready" &&
                            updateInstallState.installerPath
                          ) {
                            onInstallReadyUpdate(
                              updateInstallState.installerPath,
                              latest.version
                            );
                          } else {
                            onDownloadAndInstallUpdate(
                              latest.setupExeAsset!,
                              latest.version
                            );
                          }
                        }}
                      >
                        {updateInstallState.phase === "downloading" ||
                        updateInstallState.phase === "verifying" ||
                        updateInstallState.phase === "installing" ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {updateInstallState.phase === "downloading"
                            ? `Downloading ${updateInstallState.percent}%...`
                            : updateInstallState.phase === "verifying"
                            ? "Verifying SHA-256..."
                            : updateInstallState.phase === "installing"
                            ? "Installing..."
                            : updateInstallState.phase === "ready"
                            ? `Install v${latest.version}`
                            : `Update Now (.exe)${
                                latest.setupExeAsset.size
                                  ? ` · ${formatBytes(latest.setupExeAsset.size)}`
                                  : ""
                              }`}
                        </span>
                      </ActionButton>
                    )}
                    {latest.msiAsset && (
                      <ActionButton
                        variant="glass"
                        size="sm"
                        disabled={
                          updateInstallState.phase === "downloading" ||
                          updateInstallState.phase === "verifying" ||
                          updateInstallState.phase === "installing"
                        }
                        onClick={() =>
                          onDownloadAndInstallUpdate(
                            latest.msiAsset!,
                            latest.version
                          )
                        }
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          Install MSI
                          {latest.msiAsset.size
                            ? ` · ${formatBytes(latest.msiAsset.size)}`
                            : ""}
                        </span>
                      </ActionButton>
                    )}
                    <ActionButton
                      variant="glass"
                      size="sm"
                      onClick={() => openExternalUrl(latest.htmlUrl)}
                    >
                      <span>View Release</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </ActionButton>
                  </div>

                  {updateInstallState.phase !== "idle" && (
                    <div className="p-2.5 rounded-lg bg-white/70 dark:bg-black/25 space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-slate-800 dark:text-zinc-200">
                          {updateInstallState.phase === "downloading"
                            ? `Downloading ${updateInstallState.assetName || "update"}...`
                            : updateInstallState.phase === "verifying"
                            ? "Verifying SHA-256 checksum against SHA256SUMS.txt..."
                            : updateInstallState.phase === "installing"
                            ? "Launching installer — FlowLedger will close to finish updating..."
                            : updateInstallState.phase === "ready"
                            ? "Checksum verified. Ready to install."
                            : updateInstallState.errorMessage ||
                              "Update download failed."}
                        </span>
                        {updateInstallState.phase === "downloading" &&
                          updateInstallState.totalBytes > 0 && (
                            <span className="tabular-nums text-slate-500 dark:text-zinc-400">
                              {formatBytes(updateInstallState.downloadedBytes)}{" "}
                              / {formatBytes(updateInstallState.totalBytes)}
                            </span>
                          )}
                      </div>
                      {(updateInstallState.phase === "downloading" ||
                        updateInstallState.phase === "verifying" ||
                        updateInstallState.phase === "ready" ||
                        updateInstallState.phase === "installing") && (
                        <SegmentedMeter
                          percent={updateInstallState.percent}
                          segments={24}
                          tone="emerald"
                          label={`${updateInstallState.percent}%`}
                        />
                      )}
                    </div>
                  )}

                  {latest.body.trim() && (
                    <div className="pt-2 border-t border-emerald-500/15">
                      <ReleaseMarkdownBody markdown={latest.body} />
                    </div>
                  )}
                </div>
              )}

              {/* Up-to-date or Offline Status Strip */}
              {!hasUpdate && updateState.status !== "idle" && (
                <div className="px-3.5 py-2.5 rounded-xl bg-slate-100/80 dark:bg-white/[0.03] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-600 dark:text-zinc-300">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        updateState.status === "up-to-date"
                          ? "text-emerald-500 dark:text-emerald-400"
                          : "text-slate-400 dark:text-zinc-500"
                      }`}
                    />
                    <span>
                      {updateState.status === "checking"
                        ? "Checking GitHub Releases for updates..."
                        : updateState.status === "up-to-date"
                        ? `You're on the latest version (v${APP_VERSION}).`
                        : updateState.errorMessage ||
                          "Unable to reach GitHub Releases — showing local release notes."}
                    </span>
                  </div>
                  {latest && (
                    <button
                      type="button"
                      onClick={() => openExternalUrl(latest.htmlUrl)}
                      className="text-[0.6875rem] font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Open {latest.tagName}
                    </button>
                  )}
                </div>
              )}

              {/* Current Installed Version Release Notes */}
              {currentLocalRelease && (
                <div className="rounded-xl p-4 bg-slate-100/75 dark:bg-white/[0.025] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70 dark:border-white/[0.06]">
                    <div className="flex items-center gap-2 min-w-0">
                      <Tag className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400 shrink-0" />
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        v{currentLocalRelease.version} —{" "}
                        {currentLocalRelease.title}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[0.6875rem] font-mono text-slate-500 dark:text-zinc-400 shrink-0">
                      <Calendar className="w-3 h-3" />
                      {currentLocalRelease.date}
                    </span>
                  </div>
                  <ReleaseMarkdownBody
                    markdown={currentLocalRelease.bodyMarkdown}
                  />
                </div>
              )}
            </>
          ) : (
            /* Full Offline Version History */
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                {LOCAL_RELEASES.map((entry) => {
                  const active =
                    entry.version === selectedHistoryRelease?.version;
                  return (
                    <button
                      key={entry.version}
                      type="button"
                      onClick={() => setSelectedHistoryVersion(entry.version)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-colors cursor-pointer ${
                        active
                          ? "bg-slate-900 text-white dark:bg-white/[0.12] dark:text-white font-semibold"
                          : "bg-slate-100 dark:bg-white/[0.03] text-slate-600 dark:text-zinc-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.07]"
                      }`}
                    >
                      v{entry.version}
                    </button>
                  );
                })}
              </div>

              {selectedHistoryRelease && (
                <div className="rounded-xl p-4 bg-slate-100/75 dark:bg-white/[0.025] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70 dark:border-white/[0.06]">
                    <div className="flex items-center gap-2 min-w-0">
                      <History className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        v{selectedHistoryRelease.version} —{" "}
                        {selectedHistoryRelease.title}
                      </span>
                    </div>
                    <span className="text-[0.6875rem] font-mono text-slate-500 dark:text-zinc-400 shrink-0">
                      {selectedHistoryRelease.date}
                    </span>
                  </div>
                  <ReleaseMarkdownBody
                    markdown={selectedHistoryRelease.bodyMarkdown}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-3.5 sm:px-5 py-3 border-t border-slate-200/80 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-[0.6875rem] text-slate-500 dark:text-zinc-400 shrink-0">
          <span>
            Installed: <strong className="font-mono">v{APP_VERSION}</strong> ·
            SQLite WAL · Tauri v2 + React
          </span>
          <ActionButton variant="glass" size="sm" onClick={onClose}>
            Done
          </ActionButton>
        </div>
      </div>
    </div>,
    document.body
  );
};
