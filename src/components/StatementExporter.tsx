import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Download,
  ExternalLink,
  Link2,
  RotateCcw,
  X,
} from "lucide-react";
import {
  DateRangePreset,
  FullDatabaseSnapshot,
  LedgerFilters,
} from "../types";
import {
  computeSummaryMetrics,
  filterTransactions,
  formatCurrency,
} from "../utils/formatters";
import { extractPlainNoteAndLinks } from "../utils/markdown";
import { openExternalUrl } from "../utils/releaseNotes";
import {
  StatementExportFormat,
  exportTransactionsToCsv,
  exportTransactionsToExcel,
  exportTransactionsToPdf,
} from "../utils/exporters";
import {
  ActionButton,
  IconActionButton,
  OrvenDatePicker,
  OrvenSelect,
  SectionHeader,
  StatusPill,
} from "./ui/OrvenUI";

const PERIOD_OPTIONS = [
  { value: "today", label: "Period: 1D · Last 24h" },
  { value: "week", label: "Period: 7D · Last 7 Days" },
  { value: "month", label: "Period: 1M · Last 30 Days" },
  { value: "year", label: "Period: 1Y · Last 365 Days" },
  { value: "all", label: "Period: Lifetime" },
  { value: "custom", label: "Period: Custom Range" },
];

const TYPE_OPTIONS = [
  { value: "ALL", label: "All Types" },
  { value: "Expense", label: "Expense Only", dotColor: "#f87171" },
  { value: "Income", label: "Income Only", dotColor: "#34d399" },
  { value: "OtherIn", label: "Other In", dotColor: "#2dd4bf" },
  { value: "OtherOut", label: "Other Out", dotColor: "#fbbf24" },
  { value: "BillSettlement", label: "Bill Settlements", dotColor: "#38bdf8" },
];

const FORMAT_OPTIONS: {
  value: StatementExportFormat;
  label: string;
  dotColor: string;
}[] = [
  {
    value: "csv",
    label: "CSV Spreadsheet (.csv) — UTF-8 with BOM · Excel ready",
    dotColor: "#10b981",
  },
  {
    value: "xlsx",
    label: "Excel Workbook (.xlsx) — Totals block & Card Dues sheet",
    dotColor: "#34d399",
  },
  {
    value: "pdf",
    label: "Printable A4 PDF (.pdf) — Summary card & statement",
    dotColor: "#38bdf8",
  },
];

const DEFAULT_FILTERS: LedgerFilters = {
  search: "",
  datePreset: "all",
  customStartDate: "",
  customEndDate: "",
  txType: "ALL",
  categoryId: "ALL",
  sourceName: "ALL",
  paymentMethodId: "ALL",
  subscriptionsOnly: false,
};

interface StatementExporterPanelProps {
  snapshot: FullDatabaseSnapshot;
  initialFilters?: Partial<LedgerFilters>;
  modalCloseAction?: () => void;
  onNotify?: (msg: string) => void;
  onExportComplete?: (savedPath: string) => void;
}

export const StatementExporterPanel: React.FC<StatementExporterPanelProps> = ({
  snapshot,
  initialFilters,
  modalCloseAction,
  onNotify,
  onExportComplete,
}) => {
  const [exportFilters, setExportFilters] = useState<LedgerFilters>(() => ({
    ...DEFAULT_FILTERS,
    ...initialFilters,
    search: "",
    subscriptionsOnly: false,
  }));
  const [exportFormat, setExportFormat] =
    useState<StatementExportFormat>("csv");
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const hasActiveExportFilters =
    exportFilters.datePreset !== "all" ||
    exportFilters.txType !== "ALL" ||
    exportFilters.categoryId !== "ALL" ||
    exportFilters.sourceName !== "ALL" ||
    exportFilters.paymentMethodId !== "ALL";

  const resetExportFilters = () => {
    setExportFilters({ ...DEFAULT_FILTERS });
    setExportStatus(null);
  };

  const filteredForExport = useMemo(
    () => filterTransactions(snapshot.transactions, exportFilters),
    [snapshot.transactions, exportFilters]
  );

  const exportMetrics = useMemo(
    () => computeSummaryMetrics(filteredForExport),
    [filteredForExport]
  );

  const filterDescription = useMemo(() => {
    const parts: string[] = [];
    parts.push(`Range: ${exportFilters.datePreset}`);
    if (exportFilters.txType !== "ALL")
      parts.push(`Type: ${exportFilters.txType}`);
    if (exportFilters.sourceName !== "ALL")
      parts.push(`Source: ${exportFilters.sourceName}`);
    return parts.join(" | ");
  }, [exportFilters]);

  const categoryFilterOptions = useMemo(
    () => [
      { value: "ALL", label: "All Categories" },
      ...snapshot.categories.map((c) => ({
        value: c.id,
        label: c.name,
        dotColor: c.color,
      })),
    ],
    [snapshot.categories]
  );

  const sourceFilterOptions = useMemo(
    () => [
      { value: "ALL", label: "All Sources" },
      ...snapshot.sources.map((s) => ({
        value: s.name,
        label: s.name,
      })),
    ],
    [snapshot.sources]
  );

  const pmFilterOptions = useMemo(
    () => [
      { value: "ALL", label: "All Instruments" },
      ...snapshot.paymentMethods.map((pm) => ({
        value: pm.id,
        label: pm.name,
      })),
    ],
    [snapshot.paymentMethods]
  );

  const currency = snapshot.settings.defaultCurrency;

  const extractedLinks = useMemo(() => {
    const list: { source: string; label: string; url: string }[] = [];
    for (const tx of filteredForExport) {
      if (!tx.notes) continue;
      const { links } = extractPlainNoteAndLinks(tx.notes);
      for (const l of links) {
        list.push({ source: tx.sourceName, label: l.label, url: l.url });
      }
    }
    return list;
  }, [filteredForExport]);

  const handleExport = async () => {
    setExporting(true);
    setExportStatus(null);
    try {
      let savedPath: string | null = null;
      if (exportFormat === "csv") {
        savedPath = await exportTransactionsToCsv(
          filteredForExport,
          "flowledger_expenses"
        );
      } else if (exportFormat === "xlsx") {
        savedPath = await exportTransactionsToExcel(
          filteredForExport,
          snapshot.cardDues,
          currency,
          filterDescription
        );
      } else {
        savedPath = await exportTransactionsToPdf(
          filteredForExport,
          snapshot.cardDues,
          currency,
          filterDescription
        );
      }

      if (!savedPath) {
        return; // User cancelled Windows Save As dialog
      }

      const msg = `Exported ${filteredForExport.length} entries to ${savedPath}`;
      setExportStatus({ ok: true, text: msg });
      onNotify?.(msg);
      onExportComplete?.(savedPath);
    } catch (err) {
      const msg = `Export failed: ${
        err instanceof Error ? err.message : String(err)
      }`;
      setExportStatus({ ok: false, text: msg });
      onNotify?.(msg);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        icon={<Download className="w-4 h-4" />}
        title="Filtered Statement & Report Exporter"
        description="Filter by period, transaction type, category, source, or payment instrument, pick a format, and choose where to save."
        actions={
          <>
            {hasActiveExportFilters && (
              <ActionButton
                variant="ghost"
                size="sm"
                title="Reset all export filters to defaults"
                onClick={resetExportFilters}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </ActionButton>
            )}
            <StatusPill tone="emerald" dot>
              {filteredForExport.length} matching entries
            </StatusPill>
            {modalCloseAction && (
              <IconActionButton
                size="md"
                onClick={modalCloseAction}
                title="Close (Esc)"
                aria-label="Close export modal"
              >
                <X className="w-4 h-4" />
              </IconActionButton>
            )}
          </>
        }
      />

      <div className="fl-grid-filters-5 gap-2.5">
        <OrvenSelect
          value={exportFilters.datePreset}
          onChange={(val) =>
            setExportFilters((p) => ({
              ...p,
              datePreset: val as DateRangePreset,
            }))
          }
          options={PERIOD_OPTIONS}
        />

        <OrvenSelect
          value={exportFilters.txType}
          onChange={(val) =>
            setExportFilters((p) => ({ ...p, txType: val }))
          }
          options={TYPE_OPTIONS}
        />

        <OrvenSelect
          value={exportFilters.categoryId}
          onChange={(val) =>
            setExportFilters((p) => ({ ...p, categoryId: val }))
          }
          options={categoryFilterOptions}
        />

        <OrvenSelect
          value={exportFilters.sourceName}
          onChange={(val) =>
            setExportFilters((p) => ({ ...p, sourceName: val }))
          }
          options={sourceFilterOptions}
        />

        <OrvenSelect
          value={exportFilters.paymentMethodId}
          onChange={(val) =>
            setExportFilters((p) => ({
              ...p,
              paymentMethodId: val,
            }))
          }
          options={pmFilterOptions}
          className="fl-span-last-sm"
        />
      </div>

      {exportFilters.datePreset === "custom" && (
        <div className="flex flex-wrap items-center gap-2.5 text-sm">
          <div className="flex items-center gap-2 flex-1 min-w-[10rem] sm:flex-none">
            <span className="text-slate-500 dark:text-zinc-400 shrink-0">
              From:
            </span>
            <OrvenDatePicker
              value={exportFilters.customStartDate}
              onChange={(val) =>
                setExportFilters((p) => ({
                  ...p,
                  customStartDate: val,
                }))
              }
              placeholder="Start date..."
              className="flex-1 sm:w-44"
            />
          </div>
          <div className="flex items-center gap-2 flex-1 min-w-[10rem] sm:flex-none">
            <span className="text-slate-500 dark:text-zinc-400 shrink-0">
              To:
            </span>
            <OrvenDatePicker
              value={exportFilters.customEndDate}
              onChange={(val) =>
                setExportFilters((p) => ({
                  ...p,
                  customEndDate: val,
                }))
              }
              placeholder="End date..."
              className="flex-1 sm:w-44"
            />
          </div>
        </div>
      )}

      {/* 4-Column Totals Summary Strip */}
      <div className="fl-grid-kpi-4 gap-2.5 tabular-nums">
        <div className="px-3.5 py-2.5 rounded-xl bg-slate-100/70 dark:bg-white/[0.025] flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
          <span className="text-slate-500 dark:text-zinc-400">Income</span>
          <strong className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
            {formatCurrency(exportMetrics.totalIncome, currency)}
          </strong>
        </div>
        <div className="px-3.5 py-2.5 rounded-xl bg-slate-100/70 dark:bg-white/[0.025] flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
          <span className="text-slate-500 dark:text-zinc-400">Expenses</span>
          <strong className="text-sm font-semibold text-rose-600 dark:text-rose-400">
            {formatCurrency(exportMetrics.totalExpenses, currency)}
          </strong>
        </div>
        <div className="px-3.5 py-2.5 rounded-xl bg-slate-100/70 dark:bg-white/[0.025] flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
          <span className="text-slate-500 dark:text-zinc-400">
            Net Cash Flow
          </span>
          <strong className="text-sm font-semibold text-slate-900 dark:text-white">
            {formatCurrency(exportMetrics.netBalance, currency)}
          </strong>
        </div>
        <div className="px-3.5 py-2.5 rounded-xl bg-slate-100/70 dark:bg-white/[0.025] flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
          <span className="text-slate-500 dark:text-zinc-400">
            Card & Pay Later
          </span>
          <strong className="text-sm font-semibold text-amber-600 dark:text-amber-300">
            {formatCurrency(exportMetrics.creditAndPayLaterSpend, currency)}
          </strong>
        </div>
      </div>

      {/* Prominent Attached Links Preview (clearly separated from descriptions) */}
      {extractedLinks.length > 0 && (
        <div className="p-3 rounded-xl bg-emerald-500/[0.06] border border-emerald-500/15 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              Attached Links Included in Export ({extractedLinks.length})
            </span>
            <span className="text-[0.6875rem] text-slate-500 dark:text-zinc-400">
              Exported in dedicated Links column &amp; PDF Reference Table
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {extractedLinks.slice(0, 6).map((item, idx) => (
              <button
                key={`${item.url}-${idx}`}
                type="button"
                onClick={() => openExternalUrl(item.url)}
                title={`${item.source}: ${item.url} — Click to open`}
                className="inline-flex items-center gap-1.5 max-w-full px-2.5 py-1.5 rounded-lg bg-white/90 dark:bg-[#151a24] text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 transition-colors cursor-pointer shadow-sm"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[14rem]">{item.label}</span>
                <span className="text-[0.6875rem] font-normal text-slate-400 dark:text-zinc-500 truncate max-w-[8rem]">
                  · {item.source}
                </span>
              </button>
            ))}
            {extractedLinks.length > 6 && (
              <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 dark:text-zinc-400">
                +{extractedLinks.length - 6} more links
              </span>
            )}
          </div>
        </div>
      )}

      {/* Unified Format Dropdown + Native Save As Export CTA */}
      <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.055] flex flex-wrap items-end gap-2.5">
        <div className="flex-1 min-w-[14rem]">
          <label className="block fl-label font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
            Export Format
          </label>
          <OrvenSelect
            value={exportFormat}
            onChange={(val) => {
              setExportFormat(val as StatementExportFormat);
              setExportStatus(null);
            }}
            options={FORMAT_OPTIONS}
            ariaLabel="Export format"
            title="Choose CSV, Excel (.xlsx), or Printable A4 PDF statement format"
          />
        </div>
        <ActionButton
          variant="pearl"
          size="lg"
          onClick={handleExport}
          disabled={exporting}
          title={`Choose destination folder and save .${exportFormat} statement`}
          className="shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>
            {exporting ? "Saving..." : `Export .${exportFormat}...`}
          </span>
        </ActionButton>
      </div>

      {exportStatus && (
        <div
          className={`p-3 rounded-xl text-xs font-medium break-all ${
            exportStatus.ok
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
          }`}
        >
          {exportStatus.text}
        </div>
      )}
    </div>
  );
};

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  snapshot: FullDatabaseSnapshot;
  initialFilters?: Partial<LedgerFilters>;
  onOpenImportExportView?: () => void;
  onNotify?: (msg: string) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  snapshot,
  initialFilters,
  onOpenImportExportView,
  onNotify,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      prevFocus?.focus?.();
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9994] flex items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Filtered Statement & Report Exporter"
        className="w-full max-w-[66rem] max-h-[90vh] flex flex-col rounded-2xl overflow-hidden orven-card border border-slate-200/90 dark:border-white/[0.09] shadow-[0_24px_64px_-16px_rgba(0,0,0,0.65)]"
      >
        {/* Body: Exact mirror of ImportExportView's exporter card with matching density & Orven surfaces */}
        <div className="fl-workspace fl-panel overflow-y-auto">
          <StatementExporterPanel
            snapshot={snapshot}
            initialFilters={initialFilters}
            modalCloseAction={onClose}
            onNotify={onNotify}
            onExportComplete={() => onClose()}
          />
        </div>

        {/* Subtle Footer Link to Full Import / Backup Suite */}
        {onOpenImportExportView && (
          <div className="px-5 py-2.5 border-t border-slate-200/80 dark:border-white/[0.06] bg-slate-50/70 dark:bg-white/[0.015] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400 shrink-0">
            <span>
              Need CSV import or Full Vault Backup (.db / .json / folder)?
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenImportExportView();
              }}
              className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <span>Open Import, Export & Backup</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
