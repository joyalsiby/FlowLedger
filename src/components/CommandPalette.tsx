import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BarChart3,
  Bot,
  CalendarRange,
  CornerDownLeft,
  CreditCard,
  Download,
  FileText,
  FolderGit2,
  LayoutDashboard,
  Moon,
  PanelLeft,
  Plus,
  Power,
  RefreshCw,
  Repeat,
  Rows3,
  Search,
  Settings,
  Sun,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  CardDueSummary,
  DateRangePreset,
  NavTab,
  PaymentMethod,
  SaveTransactionInput,
  Source,
} from "../types";
import { formatCurrency, getNowIsoLocal } from "../utils/formatters";
import { evaluateInlineMath } from "../utils/mathEval";

interface CommandItem {
  id: string;
  group: "Quick Log" | "Navigate" | "Cards & Dues" | "Window" | "Workspace";
  label: string;
  sublabel?: string;
  shortcut?: string;
  icon: React.ReactNode;
  keywords: string;
  onRun: () => void | Promise<void>;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  sources: Source[];
  paymentMethods: PaymentMethod[];
  cardDues: CardDueSummary[];
  currency: string;
  theme: "dark" | "light" | "system";
  density: "comfortable" | "compact";
  uiScale: number;
  bridgeRunning: boolean;
  onNavigate: (tab: NavTab) => void;
  onQuickLog: (input: SaveTransactionInput) => Promise<void>;
  onQuickSettleCard: (due: CardDueSummary) => void;
  onFocusQuickAdd: () => void;
  onFocusSearch: () => void;
  onChangeDatePreset: (preset: DateRangePreset) => void;
  onToggleSidebar: () => void;
  onToggleDensity: () => void;
  onToggleTheme: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetUiScale: () => void;
  onToggleBridge: () => void;
  onExportCsv: () => void;
  onSyncNow: () => void;
  onOpenReleaseNotes: () => void;
  onCheckForUpdates: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  sources,
  paymentMethods,
  cardDues,
  currency,
  theme,
  density,
  uiScale,
  bridgeRunning,
  onNavigate,
  onQuickLog,
  onQuickSettleCard,
  onFocusQuickAdd,
  onFocusSearch,
  onChangeDatePreset,
  onToggleSidebar,
  onToggleDensity,
  onToggleTheme,
  onZoomIn,
  onZoomOut,
  onResetUiScale,
  onToggleBridge,
  onExportCsv,
  onSyncNow,
  onOpenReleaseNotes,
  onCheckForUpdates,
}) => {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    setQuery("");
    setActiveIdx(0);
    const t = setTimeout(() => inputRef.current?.focus(), 15);
    return () => {
      clearTimeout(t);
      prevFocus?.focus?.();
    };
  }, [open]);

  // Parse inline quick-log syntax like "340 coffee upi" or "> 250 + 50 coffee"
  const quickLogDraft = useMemo(() => {
    const cleaned = query.trim().replace(/^>\s*/, "");
    if (!cleaned) return null;

    // Match leading math expression or number followed by source/method text
    const m = cleaned.match(/^([\d.,+\-*/()\s]+?)(?:\s+(.+))?$/);
    if (!m) return null;

    const exprRaw = m[1].trim();
    if (!/\d/.test(exprRaw)) return null;
    const evalRes = evaluateInlineMath(exprRaw);
    if (!evalRes.isValid || evalRes.value <= 0) return null;

    let rest = (m[2] || "").trim();
    if (!rest) return null;

    // Detect payment method from trailing/matching tokens
    const activePms = paymentMethods.filter((p) => p.isActive);
    let matchedPm: PaymentMethod | undefined;
    const restLower = rest.toLowerCase();
    for (const pm of activePms) {
      const pmNameLower = pm.name.toLowerCase();
      if (restLower.includes(pmNameLower)) {
        matchedPm = pm;
        rest = rest.replace(new RegExp(pm.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), "").trim();
        break;
      }
      const tokens = pmNameLower.split(/\s+/).filter((t) => t.length >= 3);
      for (const tok of tokens) {
        const re = new RegExp(`(?:\\bvia\\s+)?\\b${tok}\\b`, "i");
        if (re.test(rest)) {
          matchedPm = pm;
          rest = rest.replace(re, "").trim();
          break;
        }
      }
      if (matchedPm) break;
    }

    rest = rest.replace(/^(?:on|at|for|to|via)\s+/i, "").replace(/\s+(?:via|on|by)$/i, "").trim();
    if (!rest) return null;

    const matchedSource = sources.find(
      (s) => !s.isArchived && s.name.toLowerCase() === rest.toLowerCase()
    );
    const finalSource = matchedSource ? matchedSource.name : rest;
    const finalPm =
      matchedPm ||
      activePms.find((p) => p.id === matchedSource?.lastPaymentMethodId) ||
      activePms.find((p) => p.id === "pm-upi") ||
      activePms[0];

    const categoryId = matchedSource?.defaultCategoryId || "cat-food";

    return {
      amount: evalRes.value,
      rawExpression: evalRes.hasOperators ? evalRes.normalizedExpr : null,
      sourceName: finalSource,
      categoryId,
      paymentMethodId: finalPm?.id || "pm-upi",
      paymentMethodName: finalPm?.name || "UPI",
    };
  }, [query, paymentMethods, sources]);

  const commands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];

    if (quickLogDraft) {
      items.push({
        id: "cmd-quick-log",
        group: "Quick Log",
        label: `Log ${formatCurrency(quickLogDraft.amount, currency)} · ${
          quickLogDraft.sourceName
        }`,
        sublabel: quickLogDraft.paymentMethodName,
        shortcut: "Enter",
        icon: <Plus className="w-4 h-4 text-emerald-500" />,
        keywords: query,
        onRun: async () => {
          await onQuickLog({
            timestamp: getNowIsoLocal(),
            amount: quickLogDraft.amount,
            rawExpression: quickLogDraft.rawExpression,
            currency,
            txType: "Expense",
            sourceName: quickLogDraft.sourceName,
            categoryId: quickLogDraft.categoryId,
            paymentMethodId: quickLogDraft.paymentMethodId,
            notes: "",
            createdBy: "user",
          });
        },
      });
    }

    // Unsettled card quick settlements
    for (const due of cardDues) {
      if (due.outstandingDue <= 0) continue;
      items.push({
        id: `cmd-settle-${due.paymentMethodId}`,
        group: "Cards & Dues",
        label: `Settle ${due.paymentMethodName}`,
        sublabel: formatCurrency(due.outstandingDue, currency),
        icon: <CreditCard className="w-4 h-4 text-amber-500" />,
        keywords: `settle pay bill card due ${due.paymentMethodName}`,
        onRun: () => onQuickSettleCard(due),
      });
    }

    // Navigation
    const navList: {
      tab: NavTab;
      label: string;
      icon: React.ReactNode;
      keywords: string;
    }[] = [
      {
        tab: "dashboard",
        label: "Go to Dashboard & Ledger",
        icon: <LayoutDashboard className="w-4 h-4" />,
        keywords: "home ledger transactions expenses",
      },
      {
        tab: "analytics",
        label: "Go to Analytics & Budgets",
        icon: <BarChart3 className="w-4 h-4" />,
        keywords: "charts health score graphs budgets burn",
      },
      {
        tab: "subscriptions",
        label: "Go to Subscriptions",
        icon: <Repeat className="w-4 h-4" />,
        keywords: "recurring bills autopay",
      },
      {
        tab: "sources",
        label: "Go to Sources & Categories",
        icon: <FolderGit2 className="w-4 h-4" />,
        keywords: "merchants payees tags merge",
      },
      {
        tab: "export",
        label: "Go to Import, Export & Backup",
        icon: <Download className="w-4 h-4" />,
        keywords: "csv excel xlsx pdf json restore",
      },
      {
        tab: "agents",
        label: "Go to AI & Agents",
        icon: <Bot className="w-4 h-4" />,
        keywords: "mcp bridge antigravity claude hermes api",
      },
      {
        tab: "settings",
        label: "Go to Settings",
        icon: <Settings className="w-4 h-4" />,
        keywords: "storage folder currency cards preferences about",
      },
    ];

    for (const nav of navList) {
      items.push({
        id: `cmd-nav-${nav.tab}`,
        group: "Navigate",
        label: nav.label,
        icon: nav.icon,
        keywords: `${nav.label} ${nav.keywords}`,
        onRun: () => onNavigate(nav.tab),
      });
    }

    // Period presets
    const presets: { value: DateRangePreset; label: string }[] = [
      { value: "today", label: "Window: 1D (Last 24h)" },
      { value: "week", label: "Window: 7D (Last 7 Days)" },
      { value: "month", label: "Window: 1M (Last 30 Days)" },
      { value: "year", label: "Window: 1Y (Last 365 Days)" },
      { value: "all", label: "Window: Lifetime" },
    ];
    for (const p of presets) {
      items.push({
        id: `cmd-period-${p.value}`,
        group: "Window",
        label: p.label,
        icon: <CalendarRange className="w-4 h-4" />,
        keywords: `period range date ${p.label}`,
        onRun: () => onChangeDatePreset(p.value),
      });
    }

    // Workspace Actions
    items.push(
      {
        id: "cmd-new-tx",
        group: "Workspace",
        label: "New Transaction",
        shortcut: "Ctrl+N",
        icon: <Plus className="w-4 h-4" />,
        keywords: "add expense income log quick add",
        onRun: onFocusQuickAdd,
      },
      {
        id: "cmd-search-ledger",
        group: "Workspace",
        label: "Search Transactions Ledger",
        shortcut: "Ctrl+F",
        icon: <Search className="w-4 h-4" />,
        keywords: "find filter search",
        onRun: onFocusSearch,
      },
      {
        id: "cmd-toggle-sidebar",
        group: "Workspace",
        label: "Toggle Sidebar",
        shortcut: "Ctrl+B",
        icon: <PanelLeft className="w-4 h-4" />,
        keywords: "collapse expand navigation",
        onRun: onToggleSidebar,
      },
      {
        id: "cmd-toggle-density",
        group: "Workspace",
        label:
          density === "compact"
            ? "Switch to Comfortable Density"
            : "Switch to Compact Density",
        shortcut: "Ctrl+Shift+D",
        icon: <Rows3 className="w-4 h-4" />,
        keywords: "density spacing compact comfortable",
        onRun: onToggleDensity,
      },
      {
        id: "cmd-toggle-theme",
        group: "Workspace",
        label:
          theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme",
        icon:
          theme === "dark" ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          ),
        keywords: "dark light appearance mode",
        onRun: onToggleTheme,
      },
      {
        id: "cmd-zoom-in",
        group: "Workspace",
        label: `Zoom In UI (Currently ${uiScale}%)`,
        shortcut: "Ctrl++",
        icon: <ZoomIn className="w-4 h-4" />,
        keywords: "zoom in upscale bigger larger font size scale",
        onRun: onZoomIn,
      },
      {
        id: "cmd-zoom-out",
        group: "Workspace",
        label: `Zoom Out UI (Currently ${uiScale}%)`,
        shortcut: "Ctrl+-",
        icon: <ZoomOut className="w-4 h-4" />,
        keywords: "zoom out downscale smaller font size scale",
        onRun: onZoomOut,
      },
      {
        id: "cmd-zoom-reset",
        group: "Workspace",
        label: "Reset UI Zoom to 100%",
        shortcut: "Ctrl+0",
        icon: <RefreshCw className="w-4 h-4" />,
        keywords: "zoom reset default 100 scale",
        onRun: onResetUiScale,
      },
      {
        id: "cmd-toggle-bridge",
        group: "Workspace",
        label: bridgeRunning
          ? "Stop Local AI Agent HTTP Bridge"
          : "Start Local AI Agent HTTP Bridge",
        icon: <Power className="w-4 h-4" />,
        keywords: "agent bridge server port 7420",
        onRun: onToggleBridge,
      },
      {
        id: "cmd-export-csv",
        group: "Workspace",
        label: "Export Statement (CSV / Excel / PDF)...",
        icon: <Download className="w-4 h-4" />,
        keywords: "export download csv excel xlsx pdf report statement",
        onRun: onExportCsv,
      },
      {
        id: "cmd-sync-now",
        group: "Workspace",
        label: "Sync SQLite WAL & Mirror Files",
        icon: <RefreshCw className="w-4 h-4" />,
        keywords: "refresh reload database sync",
        onRun: onSyncNow,
      },
      {
        id: "cmd-release-notes",
        group: "Workspace",
        label: "Release Notes & What's New",
        icon: <FileText className="w-4 h-4" />,
        keywords: "changelog version release notes whats new history",
        onRun: onOpenReleaseNotes,
      },
      {
        id: "cmd-check-updates",
        group: "Workspace",
        label: "Check for Updates",
        icon: <Download className="w-4 h-4" />,
        keywords: "update upgrade latest release github version",
        onRun: onCheckForUpdates,
      }
    );

    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items.filter(
      (item) =>
        item.id === "cmd-quick-log" ||
        item.label.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [
    quickLogDraft,
    currency,
    query,
    cardDues,
    density,
    theme,
    uiScale,
    bridgeRunning,
    onQuickLog,
    onQuickSettleCard,
    onNavigate,
    onChangeDatePreset,
    onFocusQuickAdd,
    onFocusSearch,
    onToggleSidebar,
    onToggleDensity,
    onToggleTheme,
    onZoomIn,
    onZoomOut,
    onResetUiScale,
    onToggleBridge,
    onExportCsv,
    onSyncNow,
    onOpenReleaseNotes,
    onCheckForUpdates,
  ]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIdx((i) =>
          commands.length ? (i + 1) % commands.length : 0
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIdx((i) =>
          commands.length ? (i - 1 + commands.length) % commands.length : 0
        );
      } else if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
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
      } else if (e.key === "Enter" && commands[activeIdx]) {
        e.preventDefault();
        const chosen = commands[activeIdx];
        onClose();
        chosen.onRun();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, commands, activeIdx, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9995] flex items-start justify-center pt-[6vh] sm:pt-[13vh] px-3 sm:px-4 bg-black/50 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        className="w-full max-w-xl max-h-[86vh] flex flex-col rounded-2xl overflow-hidden bg-white/95 dark:bg-[#13161d]/95 backdrop-blur-xl border border-slate-200/90 dark:border-white/[0.1] shadow-[0_24px_64px_-16px_rgba(0,0,0,0.55)]"
      >
        <div className="flex items-center gap-2.5 sm:gap-3 px-3.5 sm:px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.07] shrink-0">
          <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Type a command or quick-log (e.g. "340 coffee upi")...'
            className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded-md text-[0.625rem] font-mono bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400 shrink-0">
            ESC
          </kbd>
        </div>

        <div className="flex-1 min-h-0 max-h-[55vh] overflow-y-auto p-1.5">
          {commands.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 dark:text-zinc-500">
              No matching commands. Try typing{" "}
              <span className="font-mono text-slate-600 dark:text-zinc-300">
                250 coffee upi
              </span>{" "}
              to quick-log an expense.
            </div>
          ) : (
            commands.map((item, idx) => {
              const showGroup =
                idx === 0 || commands[idx - 1].group !== item.group;
              const active = idx === activeIdx;
              return (
                <React.Fragment key={item.id}>
                  {showGroup && (
                    <div className="px-2.5 pt-2 pb-1 text-[0.625rem] font-semibold tracking-wider uppercase text-slate-400 dark:text-zinc-500">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => {
                      onClose();
                      item.onRun();
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-xs text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      active
                        ? "bg-slate-100 dark:bg-white/[0.08] text-slate-900 dark:text-white"
                        : "text-slate-700 dark:text-zinc-300 hover:bg-slate-100/70 dark:hover:bg-white/[0.05]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0 truncate">
                      <span className="text-slate-400 dark:text-zinc-400 shrink-0">
                        {item.icon}
                      </span>
                      <span className="font-medium truncate">{item.label}</span>
                      {item.sublabel && (
                        <span className="text-[0.6875rem] tabular-nums text-slate-400 dark:text-zinc-500 shrink-0">
                          · {item.sublabel}
                        </span>
                      )}
                    </span>
                    {item.shortcut ? (
                      <kbd className="px-1.5 py-0.5 rounded-md text-[0.625rem] font-mono bg-slate-200/70 dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400 shrink-0">
                        {item.shortcut}
                      </kbd>
                    ) : active ? (
                      <CornerDownLeft className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
                    ) : null}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="px-3.5 sm:px-4 py-2 border-t border-slate-200/80 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[0.6875rem] text-slate-400 dark:text-zinc-500 shrink-0">
          <span>↑↓ Navigate · ↵ Run · Esc Close</span>
          <span className="font-mono">Ctrl+K</span>
        </div>
      </div>
    </div>,
    document.body
  );
};
