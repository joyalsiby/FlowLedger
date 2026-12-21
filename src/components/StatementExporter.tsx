import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Download, RotateCcw, X } from "lucide-react";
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
import {
  StatementExportFormat,
  exportTransactionsToCsv,
  exportTransactionsToExcel,
  exportTransactionsToPdf,
} from "../utils/exporters";
import {
  ActionButton,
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
  hideHeader?: boolean;
  onNotify?: (msg: string) => void;
  onExportComplete?: (savedPath: string) => void;
}

export const StatementExporterPanel: React.FC<StatementExporterPanelProps> = ({
  snapshot,
  initialFilters,
  hideHeader = false,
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
      {!hideHeader ? (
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
                  onClick={resetExportFilters}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filters</span>
                </ActionButton>
              )}
              <StatusPill tone="emerald" dot>
                {filteredForExport.length} matching entries
              </StatusPill>
            </>
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Filter transactions, choose a format, and pick the save location and
            filename.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {hasActiveExportFilters && (
              <ActionButton
                variant="ghost"
                size="sm"
                onClick={resetExportFilters}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </ActionButton>
            )}
            <StatusPill tone="emerald" dot>
              {filteredForExport.length} matching entries
            </StatusPill>
          </div>
        </div>
      )}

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

      {/* Unified Format Dropdown + Native Save As Export CTA */}
      <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.055] flex flex-wrap items-end gap-2.5">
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
          />
        </div>
        <ActionButton
          variant="pearl"
          size="lg"
          onClick={handleExport}
          disabled={exporting}
          className="shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>
            {exporting
              ? "Saving..."
              : `Export .${exportFormat}...`}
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
      if (e.key === "Escape") {
        e.preventDefault();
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
        aria-label="Export Statement & Reports"
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl overflow-hidden bg-white/95 dark:bg-[#13161d]/95 backdrop-blur-xl border border-slate-200/90 dark:border-white/[0.1] shadow-[0_24px_64px_-16px_rgba(0,0,0,0.55)]"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <Download className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                Export Statement & Reports
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            title="Close (Esc)"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body (Shared StatementExporterPanel) */}
        <div className="p-4 sm:p-5 overflow-y-auto fl-workspace">
          <StatementExporterPanel
            snapshot={snapshot}
            initialFilters={initialFilters}
            hideHeader
            onNotify={onNotify}
            onExportComplete={() => onClose()}
          />
        </div>

        {/* Footer */}
        {onOpenImportExportView && (
          <div className="px-4 sm:px-5 py-2.5 border-t border-slate-200/80 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400 shrink-0">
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
