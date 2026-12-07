import React, { useMemo, useState } from "react";
import {
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  RotateCcw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  DateRangePreset,
  FullDatabaseSnapshot,
  LedgerFilters,
  SaveTransactionInput,
  TransactionType,
} from "../types";
import {
  computeSummaryMetrics,
  filterTransactions,
  formatCurrency,
  getNowIsoLocal,
} from "../utils/formatters";
import {
  exportFullJsonBackup,
  exportTransactionsToCsv,
  exportTransactionsToExcel,
  exportTransactionsToPdf,
} from "../utils/exporters";
import {
  ActionButton,
  ConfirmModal,
  OrvenDatePicker,
  OrvenSelect,
  SectionHeader,
  SegmentedTabs,
  StatusPill,
  SurfaceCard,
} from "./ui/OrvenUI";

interface ImportExportViewProps {
  snapshot: FullDatabaseSnapshot;
  onBatchImportTransactions: (items: SaveTransactionInput[]) => Promise<void>;
  onRestoreBackup: (
    jsonContent: string,
    mode: "merge" | "replace"
  ) => Promise<void>;
}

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

export const ImportExportView: React.FC<ImportExportViewProps> = ({
  snapshot,
  onBatchImportTransactions,
  onRestoreBackup,
}) => {
  const [exportFilters, setExportFilters] = useState<LedgerFilters>({
    search: "",
    datePreset: "all",
    customStartDate: "",
    customEndDate: "",
    txType: "ALL",
    categoryId: "ALL",
    sourceName: "ALL",
    paymentMethodId: "ALL",
    subscriptionsOnly: false,
  });

  const [importRows, setImportRows] = useState<Record<string, unknown>[]>([]);
  const [importHeaders, setImportHeaders] = useState<string[]>([]);
  const [colDate, setColDate] = useState<string>("");
  const [colAmount, setColAmount] = useState<string>("");
  const [colSource, setColSource] = useState<string>("");
  const [colCategory, setColCategory] = useState<string>("");
  const [colType, setColType] = useState<string>("");
  const [colMethod, setColMethod] = useState<string>("");
  const [colNotes, setColNotes] = useState<string>("");
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const [restoreMode, setRestoreMode] = useState<"merge" | "replace">("merge");
  const [restoreStatus, setRestoreStatus] = useState<string | null>(null);
  const [pendingRestoreJson, setPendingRestoreJson] = useState<string | null>(
    null
  );

  const hasActiveExportFilters =
    exportFilters.datePreset !== "all" ||
    exportFilters.txType !== "ALL" ||
    exportFilters.categoryId !== "ALL" ||
    exportFilters.sourceName !== "ALL" ||
    exportFilters.paymentMethodId !== "ALL";

  const resetExportFilters = () => {
    setExportFilters({
      search: "",
      datePreset: "all",
      customStartDate: "",
      customEndDate: "",
      txType: "ALL",
      categoryId: "ALL",
      sourceName: "ALL",
      paymentMethodId: "ALL",
      subscriptionsOnly: false,
    });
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

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const XLSX = await import("xlsx");
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        firstSheet,
        { defval: "" }
      );
      if (jsonRows.length === 0) {
        setImportStatus("No rows found in file.");
        return;
      }

      const headers = Object.keys(jsonRows[0]);
      setImportHeaders(headers);
      setImportRows(jsonRows);

      const findHeader = (keywords: string[]) =>
        headers.find((h) =>
          keywords.some((k) => h.toLowerCase().includes(k))
        ) || "";

      setColDate(findHeader(["date", "time", "timestamp"]));
      setColAmount(findHeader(["amount", "inr", "value", "debit", "price"]));
      setColSource(
        findHeader(["source", "merchant", "description", "narration", "payee"])
      );
      setColCategory(findHeader(["category", "group"]));
      setColType(findHeader(["type", "dr/cr"]));
      setColMethod(findHeader(["method", "payment", "mode", "card"]));
      setColNotes(findHeader(["note", "remark", "tag"]));
      setImportStatus(`Loaded ${jsonRows.length} rows. Verify column mapping.`);
    } catch (err) {
      setImportStatus(
        `Could not read spreadsheet: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  const handleRunBulkImport = async () => {
    if (!colAmount || importRows.length === 0) return;
    const batch: SaveTransactionInput[] = [];

    for (const row of importRows) {
      const rawAmt = String(row[colAmount] ?? "")
        .replace(/[^0-9.-]/g, "")
        .trim();
      const num = Math.abs(Number(rawAmt));
      if (!Number.isFinite(num) || num <= 0) continue;

      const rawDate = colDate ? String(row[colDate] ?? "").trim() : "";
      const timestamp =
        rawDate && /^\d{4}-\d{2}-\d{2}/.test(rawDate)
          ? rawDate.replace(" ", "T").slice(0, 16)
          : getNowIsoLocal();

      const rawType = colType
        ? String(row[colType] ?? "").toLowerCase()
        : "expense";
      const txType: TransactionType =
        rawType.includes("inc") || rawType.includes("cr")
          ? "Income"
          : rawType.includes("settle")
          ? "BillSettlement"
          : rawType.includes("otherin") || rawType.includes("refund")
          ? "OtherIn"
          : rawType.includes("otherout")
          ? "OtherOut"
          : "Expense";

      batch.push({
        timestamp,
        amount: num,
        currency: snapshot.settings.defaultCurrency,
        txType,
        sourceName: colSource
          ? String(row[colSource] ?? "Imported").trim() || "Imported"
          : "Imported",
        categoryName: colCategory
          ? String(row[colCategory] ?? "").trim() || null
          : null,
        paymentMethodName: colMethod
          ? String(row[colMethod] ?? "UPI").trim() || "UPI"
          : "UPI",
        notes: colNotes ? String(row[colNotes] ?? "").trim() : "CSV Import",
        createdBy: "user",
      });
    }

    if (batch.length === 0) {
      setImportStatus("No valid positive amount rows found to import.");
      return;
    }

    await onBatchImportTransactions(batch);
    setImportRows([]);
    setImportStatus(
      `Imported ${batch.length} transactions into SQLite & updated mirror files.`
    );
  };

  const executeRestore = async (text: string, mode: "merge" | "replace") => {
    try {
      await onRestoreBackup(text, mode);
      setRestoreStatus(
        `Database restored (${mode} mode). Safety snapshot saved in storage folder.`
      );
    } catch (err) {
      setRestoreStatus(`Restore failed: ${String(err)}`);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    e.target.value = "";
    if (restoreMode === "replace") {
      setPendingRestoreJson(text);
    } else {
      await executeRestore(text, "merge");
    }
  };

  const categoryFilterOptions = [
    { value: "ALL", label: "All Categories" },
    ...snapshot.categories.map((c) => ({
      value: c.id,
      label: c.name,
      dotColor: c.color,
    })),
  ];

  const sourceFilterOptions = [
    { value: "ALL", label: "All Sources" },
    ...snapshot.sources.map((s) => ({
      value: s.name,
      label: s.name,
    })),
  ];

  const pmFilterOptions = [
    { value: "ALL", label: "All Instruments" },
    ...snapshot.paymentMethods.map((pm) => ({
      value: pm.id,
      label: pm.name,
    })),
  ];

  const headerMapperOptions = [
    { value: "", label: "Ignore" },
    ...importHeaders.map((h) => ({ value: h, label: h })),
  ];

  const currency = snapshot.settings.defaultCurrency;

  return (
    <div className="fl-stack">
      {/* 1. Filtered Statement Exporter */}
      <SurfaceCard className="space-y-4">
        <SectionHeader
          icon={<Download className="w-4 h-4" />}
          title="Filtered Statement & Report Exporter"
          description="Filter by period, transaction type, category, source, or payment instrument before generating reports."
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
            <div className="flex items-center gap-2 flex-1 min-w-[160px] sm:flex-none">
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
            <div className="flex items-center gap-2 flex-1 min-w-[160px] sm:flex-none">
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

        {/* 3 Uniform Export Format Cards */}
        <div className="fl-grid-3 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-100/75 dark:bg-white/[0.03] hover:bg-slate-200/60 dark:hover:bg-white/[0.05] transition-colors flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  CSV Spreadsheet
                </div>
                <div className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                  UTF-8 with BOM · Excel ready
                </div>
              </div>
            </div>
            <ActionButton
              variant="glass"
              onClick={() => exportTransactionsToCsv(filteredForExport)}
            >
              Export .csv
            </ActionButton>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-100/75 dark:bg-white/[0.03] hover:bg-slate-200/60 dark:hover:bg-white/[0.05] transition-colors flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  Excel Workbook
                </div>
                <div className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                  Totals block & card dues sheet
                </div>
              </div>
            </div>
            <ActionButton
              variant="glass"
              onClick={() =>
                exportTransactionsToExcel(
                  filteredForExport,
                  snapshot.cardDues,
                  currency,
                  filterDescription
                )
              }
            >
              Export .xlsx
            </ActionButton>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-100/75 dark:bg-white/[0.03] hover:bg-slate-200/60 dark:hover:bg-white/[0.05] transition-colors flex flex-wrap items-center justify-between gap-3 fl-span-full-md">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-500/10 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  Printable A4 PDF
                </div>
                <div className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                  Summary card & statement
                </div>
              </div>
            </div>
            <ActionButton
              variant="glass"
              onClick={() =>
                exportTransactionsToPdf(
                  filteredForExport,
                  snapshot.cardDues,
                  currency,
                  filterDescription
                )
              }
            >
              Export .pdf
            </ActionButton>
          </div>
        </div>
      </SurfaceCard>

      {/* 2. Bulk CSV / Excel Statement Importer */}
      <SurfaceCard className="space-y-3.5">
        <SectionHeader
          icon={<FileUp className="w-4 h-4" />}
          title="Bulk CSV / Excel Statement Importer"
          description="Map columns from any existing bank or expense sheet to import past entries."
          actions={
            <label className="h-9 px-3.5 rounded-xl orven-btn-glass text-xs font-medium cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5" />
              <span>Choose CSV or XLSX</span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleFileSelect}
                className="hidden"
              />
            </label>
          }
        />

        {importStatus && (
          <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
            {importStatus}
          </div>
        )}

        {importHeaders.length > 0 && (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(145px,1fr))] gap-2.5 items-end">
              {[
                { label: "Amount *", val: colAmount, set: setColAmount },
                { label: "Source / Payee", val: colSource, set: setColSource },
                { label: "Date", val: colDate, set: setColDate },
                { label: "Category", val: colCategory, set: setColCategory },
                { label: "Type", val: colType, set: setColType },
                { label: "Method", val: colMethod, set: setColMethod },
                { label: "Notes", val: colNotes, set: setColNotes },
              ].map((m) => (
                <div key={m.label} className="min-w-0">
                  <label className="block fl-label font-medium text-slate-600 dark:text-zinc-400 mb-1 truncate">
                    {m.label}
                  </label>
                  <OrvenSelect
                    value={m.val}
                    onChange={m.set}
                    options={headerMapperOptions}
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <ActionButton
                variant="pearl"
                size="lg"
                onClick={handleRunBulkImport}
              >
                Import {importRows.length} Rows
              </ActionButton>
            </div>
          </div>
        )}
      </SurfaceCard>

      {/* 3. Full JSON Backup & Restore */}
      <SurfaceCard className="space-y-3.5">
        <SectionHeader
          icon={<Database className="w-4 h-4" />}
          title="Full JSON Database Backup & One-Click Restore"
          description="Exports all transactions, sources, categories, budgets, recurring rules, and settings. Restoring saves a safety snapshot first."
          actions={
            <ActionButton
              variant="pearl"
              size="md"
              onClick={() => exportFullJsonBackup(snapshot)}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Full JSON Backup</span>
            </ActionButton>
          }
        />

        <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.055] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Restore mode:
            </span>
            <SegmentedTabs
              size="xs"
              scrollable
              value={restoreMode}
              onChange={setRestoreMode}
              options={[
                {
                  value: "merge",
                  label: "Merge (keep existing)",
                  title: "Merge (keep existing + upsert backup)",
                },
                {
                  value: "replace",
                  label: "Replace (snapshot first)",
                  title: "Replace (snapshot current DB, then replace)",
                },
              ]}
            />
          </div>

          <label className="h-[34px] px-3 py-1.5 rounded-lg orven-btn-glass text-xs font-medium cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restore from Backup JSON</span>
            <input
              type="file"
              accept=".json"
              onChange={handleRestoreFile}
              className="hidden"
            />
          </label>
        </div>

        {restoreStatus && (
          <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
            {restoreStatus}
          </div>
        )}
      </SurfaceCard>

      <ConfirmModal
        open={Boolean(pendingRestoreJson)}
        title="Replace current database with JSON backup?"
        description="FlowLedger will automatically save a pre-restore safety snapshot in your storage folder before replacing your current transactions, sources, and subscriptions."
        confirmLabel="Replace Database"
        onConfirm={() => {
          if (pendingRestoreJson) {
            executeRestore(pendingRestoreJson, "replace");
          }
        }}
        onCancel={() => setPendingRestoreJson(null)}
      />
    </div>
  );
};
