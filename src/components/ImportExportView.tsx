import React, { useRef, useState } from "react";
import {
  Database,
  Download,
  FileUp,
  FolderOpen,
  RotateCcw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  FullDatabaseSnapshot,
  SaveTransactionInput,
  TransactionType,
} from "../types";
import { getNowIsoLocal, getTodayDateString } from "../utils/formatters";
import { exportFullJsonBackup } from "../utils/exporters";
import { backendService } from "../services/backend";
import { StatementExporterPanel } from "./StatementExporter";
import {
  ActionButton,
  ConfirmModal,
  OrvenSelect,
  SectionHeader,
  SegmentedTabs,
  SurfaceCard,
} from "./ui/OrvenUI";

type BackupFormat = "folder" | "db" | "json";

interface PendingRestoreRequest {
  kind: "native-file" | "native-folder" | "raw-json";
  sourcePath?: string;
  rawJson?: string;
  label: string;
}

interface ImportExportViewProps {
  snapshot: FullDatabaseSnapshot;
  onBatchImportTransactions: (items: SaveTransactionInput[]) => Promise<void>;
  onRestoreBackup: (
    jsonContent: string,
    mode: "merge" | "replace"
  ) => Promise<void>;
  onRestoreVaultBackup: (
    sourcePath: string,
    sourceKind: "file" | "folder",
    mode: "merge" | "replace"
  ) => Promise<void>;
  onNotify?: (msg: string) => void;
}

const BACKUP_FORMAT_OPTIONS: {
  value: BackupFormat;
  label: string;
  dotColor: string;
}[] = [
  {
    value: "folder",
    label: "Full Vault Folder (expenses.db + mirror.json + mirror.csv)",
    dotColor: "#10b981",
  },
  {
    value: "db",
    label: "SQLite Database Only (.db) — Complete single-file vault",
    dotColor: "#38bdf8",
  },
  {
    value: "json",
    label: "Full JSON Backup (.json) — Complete portable snapshot",
    dotColor: "#a78bfa",
  },
];

export const ImportExportView: React.FC<ImportExportViewProps> = ({
  snapshot,
  onBatchImportTransactions,
  onRestoreBackup,
  onRestoreVaultBackup,
  onNotify,
}) => {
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

  const [backupFormat, setBackupFormat] = useState<BackupFormat>("folder");
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [backupStatus, setBackupStatus] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const [restoreMode, setRestoreMode] = useState<"merge" | "replace">("merge");
  const [restoring, setRestoring] = useState(false);
  const [restoreStatus, setRestoreStatus] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [pendingRestore, setPendingRestore] =
    useState<PendingRestoreRequest | null>(null);
  const fallbackJsonInputRef = useRef<HTMLInputElement>(null);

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
        `Could not read spreadsheet: ${
          err instanceof Error ? err.message : String(err)
        }`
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

  const handleCreateBackup = async () => {
    setCreatingBackup(true);
    setBackupStatus(null);
    try {
      const today = getTodayDateString();
      if (backupFormat === "folder") {
        const pickedFolder = await backendService.openNativeFolderDialog(
          undefined,
          "Select Destination Folder for Full Vault Backup"
        );
        if (!pickedFolder) return;
        const savedDir = await backendService.createVaultBackup(
          "folder",
          pickedFolder
        );
        const msg = `Full vault backup (expenses.db + mirror.json + mirror.csv) saved to ${savedDir}`;
        setBackupStatus({ ok: true, text: msg });
        onNotify?.(msg);
        return;
      }

      if (backupFormat === "db") {
        const picked = await backendService.openNativeSaveFileDialog({
          title: "Save SQLite Database Backup (.db)",
          defaultFileName: `flowledger_backup_${today}.db`,
          filters: [{ name: "SQLite Database", extensions: ["db"] }],
        });
        if (!picked.supported) {
          throw new Error(
            "SQLite .db export requires the desktop app or local FlowLedger backend."
          );
        }
        if (!picked.path) return;
        const savedPath = await backendService.createVaultBackup(
          "db",
          picked.path
        );
        const msg = `Complete SQLite database backup saved to ${savedPath}`;
        setBackupStatus({ ok: true, text: msg });
        onNotify?.(msg);
        return;
      }

      // JSON backup
      const picked = await backendService.openNativeSaveFileDialog({
        title: "Save Full FlowLedger JSON Backup",
        defaultFileName: `flowledger_full_backup_${today}.json`,
        filters: [{ name: "JSON Backup", extensions: ["json"] }],
      });
      if (picked.supported) {
        if (!picked.path) return;
        const savedPath = await backendService.createVaultBackup(
          "json",
          picked.path
        );
        const msg = `Complete JSON backup saved to ${savedPath}`;
        setBackupStatus({ ok: true, text: msg });
        onNotify?.(msg);
      } else {
        const savedPath = await exportFullJsonBackup(snapshot);
        if (!savedPath) return;
        const msg = `Complete JSON backup saved to ${savedPath}`;
        setBackupStatus({ ok: true, text: msg });
        onNotify?.(msg);
      }
    } catch (err) {
      const msg = `Backup failed: ${
        err instanceof Error ? err.message : String(err)
      }`;
      setBackupStatus({ ok: false, text: msg });
      onNotify?.(msg);
    } finally {
      setCreatingBackup(false);
    }
  };

  const executeRestoreRequest = async (
    req: PendingRestoreRequest,
    mode: "merge" | "replace"
  ) => {
    setRestoring(true);
    setRestoreStatus(null);
    try {
      if (req.kind === "raw-json" && req.rawJson) {
        await onRestoreBackup(req.rawJson, mode);
      } else if (req.sourcePath) {
        await onRestoreVaultBackup(
          req.sourcePath,
          req.kind === "native-folder" ? "folder" : "file",
          mode
        );
      }
      setRestoreStatus({
        ok: true,
        text: `Restored complete vault from "${req.label}" (${mode} mode). Automatic pre-restore safety snapshot saved in your storage folder.`,
      });
    } catch (err) {
      setRestoreStatus({
        ok: false,
        text: `Restore failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      });
    } finally {
      setRestoring(false);
    }
  };

  const handleRestoreFileClick = async () => {
    setRestoreStatus(null);
    const picked = await backendService.openNativeOpenFileDialog({
      title: "Select FlowLedger Backup (.db or .json)",
      filters: [
        { name: "FlowLedger Backups", extensions: ["db", "json"] },
        { name: "SQLite Database", extensions: ["db"] },
        { name: "JSON Backup", extensions: ["json"] },
      ],
    });
    if (picked.supported) {
      if (!picked.path) return;
      const req: PendingRestoreRequest = {
        kind: "native-file",
        sourcePath: picked.path,
        label: picked.path,
      };
      if (restoreMode === "replace") {
        setPendingRestore(req);
      } else {
        await executeRestoreRequest(req, "merge");
      }
      return;
    }
    // Pure web fallback
    fallbackJsonInputRef.current?.click();
  };

  const handleRestoreFolderClick = async () => {
    setRestoreStatus(null);
    const pickedFolder = await backendService.openNativeFolderDialog(
      undefined,
      "Select FlowLedger Backup Folder (containing expenses.db or expenses_mirror.json)"
    );
    if (!pickedFolder) return;
    const req: PendingRestoreRequest = {
      kind: "native-folder",
      sourcePath: pickedFolder,
      label: pickedFolder,
    };
    if (restoreMode === "replace") {
      setPendingRestore(req);
    } else {
      await executeRestoreRequest(req, "merge");
    }
  };

  const handleFallbackJsonFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    e.target.value = "";
    const req: PendingRestoreRequest = {
      kind: "raw-json",
      rawJson: text,
      label: file.name,
    };
    if (restoreMode === "replace") {
      setPendingRestore(req);
    } else {
      await executeRestoreRequest(req, "merge");
    }
  };

  const headerMapperOptions = [
    { value: "", label: "Ignore" },
    ...importHeaders.map((h) => ({ value: h, label: h })),
  ];

  return (
    <div className="fl-stack">
      {/* 1. Unified Filtered Statement & Report Exporter */}
      <SurfaceCard>
        <StatementExporterPanel snapshot={snapshot} onNotify={onNotify} />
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
            <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2.5 items-end">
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
                title="Import mapped rows atomically into SQLite and update mirror files"
                onClick={handleRunBulkImport}
              >
                Import {importRows.length} Rows
              </ActionButton>
            </div>
          </div>
        )}
      </SurfaceCard>

      {/* 3. Full Vault Backup & Restore (All Files Bundle, .db, or .json) */}
      <SurfaceCard className="space-y-4">
        <SectionHeader
          icon={<Database className="w-4 h-4" />}
          title="Full Vault Backup & Restore"
          description="Every backup and restore format carries 100% of your data (transactions, sources, categories, budgets, cards, subscriptions, audit log & settings). Restoring saves a safety snapshot first."
        />

        {/* Backup Format Picker + Action */}
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="flex-1 min-w-[14rem]">
            <label className="block fl-label font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
              Backup Format
            </label>
            <OrvenSelect
              value={backupFormat}
              onChange={(val) => {
                setBackupFormat(val as BackupFormat);
                setBackupStatus(null);
              }}
              options={BACKUP_FORMAT_OPTIONS}
              ariaLabel="Backup format"
            />
          </div>
          <ActionButton
            variant="pearl"
            size="lg"
            onClick={handleCreateBackup}
            disabled={creatingBackup}
            title="Save a complete 7-table vault backup in the selected format"
            className="shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>
              {creatingBackup
                ? "Creating Backup..."
                : backupFormat === "folder"
                ? "Backup Vault Folder..."
                : backupFormat === "db"
                ? "Backup .db..."
                : "Backup .json..."}
            </span>
          </ActionButton>
        </div>

        {backupStatus && (
          <div
            className={`p-3 rounded-xl text-xs font-medium break-all ${
              backupStatus.ok
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
            }`}
          >
            {backupStatus.text}
          </div>
        )}

        {/* Restore Controls (Supports .db, .json, and Full Vault Folder) */}
        <div className="pt-3.5 border-t border-slate-200/70 dark:border-white/[0.055] flex flex-wrap items-center justify-between gap-3 text-xs">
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

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <ActionButton
              variant="glass"
              size="md"
              title="Restore from a standalone .db SQLite database or .json backup file (saves safety snapshot first)"
              onClick={handleRestoreFileClick}
              disabled={restoring}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{restoring ? "Restoring..." : "Restore File (.db / .json)"}</span>
            </ActionButton>
            <ActionButton
              variant="glass"
              size="md"
              title="Restore from a Full Vault Backup folder containing expenses.db and mirror files"
              onClick={handleRestoreFolderClick}
              disabled={restoring}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Restore Vault Folder</span>
            </ActionButton>
            <input
              ref={fallbackJsonInputRef}
              type="file"
              accept=".json"
              onChange={handleFallbackJsonFile}
              className="hidden"
            />
          </div>
        </div>

        {restoreStatus && (
          <div
            className={`p-3 rounded-xl text-xs font-medium break-all ${
              restoreStatus.ok
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
            }`}
          >
            {restoreStatus.text}
          </div>
        )}
      </SurfaceCard>

      <ConfirmModal
        open={Boolean(pendingRestore)}
        title="Replace current database with selected backup?"
        description={`FlowLedger will save an automatic pre-restore safety snapshot in your storage folder before replacing your entire vault with "${pendingRestore?.label || ""}".`}
        confirmLabel="Replace Database"
        onConfirm={() => {
          const req = pendingRestore;
          setPendingRestore(null);
          if (req) {
            executeRestoreRequest(req, "replace");
          }
        }}
        onCancel={() => setPendingRestore(null)}
      />
    </div>
  );
};
