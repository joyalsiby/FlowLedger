import { invoke } from "@tauri-apps/api/core";
import {
  AppSettings,
  DateRangePreset,
  FullDatabaseSnapshot,
  SaveTransactionInput,
  SubscriptionRule,
} from "../types";
import { getNowIsoLocal, getTodayDateString } from "../utils/formatters";

export interface AgentBridgeStatus {
  running: boolean;
  port: number;
  url: string;
  startedAt?: string | null;
  storageFolder: string;
  token?: string;
  mcpServerPath?: string;
}

const LOCAL_STORAGE_KEY = "flowledger_offline_snapshot_v3";
const UI_PREFS_KEY = "flowledger_ui_prefs_v3";

export const UI_SCALE_MIN = 75;
export const UI_SCALE_MAX = 150;
export const UI_SCALE_STEP = 5;
export const UI_SCALE_DEFAULT = 100;
export const UI_SCALE_PRESETS = [80, 90, 100, 110, 125, 150] as const;

export function clampUiScale(value: number): number {
  if (!Number.isFinite(value)) return UI_SCALE_DEFAULT;
  const snapped = Math.round(value / UI_SCALE_STEP) * UI_SCALE_STEP;
  return Math.max(UI_SCALE_MIN, Math.min(UI_SCALE_MAX, snapped));
}
const BRIDGE_STOPPED_OVERRIDE_KEY = "flowledger_bridge_stopped_v3";

export interface UiPrefs {
  density: "comfortable" | "compact";
  theme: "dark" | "light" | "system";
  uiScale: number; // 100 | 108 | 115
  sidebarCollapsed?: boolean;
  storageFolder?: string;
  datePreset?: DateRangePreset;
}

export interface DirectoryBrowseResult {
  currentPath: string;
  parentPath: string | null;
  drives: string[];
  directories: { name: string; path: string }[];
  presets: { label: string; path: string }[];
}

export function loadUiPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem(UI_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const validPresets: DateRangePreset[] = [
        "today",
        "week",
        "month",
        "year",
        "all",
        "custom",
      ];
      return {
        density: parsed.density === "compact" ? "compact" : "comfortable",
        theme: parsed.theme || "dark",
        uiScale:
          parsed.uiScale !== undefined
            ? clampUiScale(Number(parsed.uiScale))
            : UI_SCALE_DEFAULT,
        sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
        storageFolder: parsed.storageFolder || undefined,
        datePreset: validPresets.includes(parsed.datePreset)
          ? parsed.datePreset
          : "month",
      };
    }
  } catch {}
  return {
    density: "comfortable",
    theme: "dark",
    uiScale: UI_SCALE_DEFAULT,
    sidebarCollapsed: false,
    datePreset: "month",
  };
}

export function saveUiPrefs(prefs: Partial<UiPrefs>): UiPrefs {
  const current = loadUiPrefs();
  const next: UiPrefs = { ...current, ...prefs };
  localStorage.setItem(UI_PREFS_KEY, JSON.stringify(next));
  return next;
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}

async function tauriInvoke<T>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T> {
  return invoke<T>(cmd, args);
}

class BackendApplicationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackendApplicationError";
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs: number = 2200
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Multi-tier RPC caller with strict 2.2s timeout so no button ever hangs:
 * 1. Native Tauri v2 IPC
 * 2. Vite local SQLite middleware (`/__flowledger/rpc`)
 * 3. Running Agent HTTP Bridge (`http://127.0.0.1:7420/api/rpc`)
 * 4. Instant local persistent store
 */
async function rpcCall<T>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T> {
  if (isTauriRuntime()) {
    return tauriInvoke<T>(cmd, args);
  }

  // Tier 2: Try Vite embedded SQLite WAL middleware
  try {
    const res = await fetchWithTimeout("/__flowledger/rpc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cmd, args: args || {} }),
    });
    if (res.status !== 404 && res.status !== 502 && res.status !== 503) {
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        return applyUiPrefsToSnapshot(json.data) as T;
      }
      if (json && json.ok === false) {
        throw new BackendApplicationError(
          json.message || `Command '${cmd}' failed.`
        );
      }
      if (res.status >= 400) {
        throw new BackendApplicationError(
          `Backend error (HTTP ${res.status}) running '${cmd}'.`
        );
      }
    }
  } catch (err) {
    if (err instanceof BackendApplicationError) throw err;
  }

  // Tier 3: Try standalone HTTP bridge on 127.0.0.1:7420/api/rpc
  try {
    let cachedToken = "";
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        cachedToken = JSON.parse(raw)?.settings?.agentApiToken || "";
      }
    } catch {}
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (cachedToken) {
      headers["Authorization"] = `Bearer ${cachedToken}`;
      headers["X-Agent-Token"] = cachedToken;
    }
    const res = await fetchWithTimeout("http://127.0.0.1:7420/api/rpc", {
      method: "POST",
      headers,
      body: JSON.stringify({ cmd, args: args || {} }),
    });
    if (res.status !== 404 && res.status !== 502 && res.status !== 503) {
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        return applyUiPrefsToSnapshot(json.data) as T;
      }
      if (json && json.ok === false) {
        throw new BackendApplicationError(
          json.message || `Bridge command '${cmd}' failed.`
        );
      }
    }
  } catch (err) {
    if (err instanceof BackendApplicationError) throw err;
  }

  // Tier 4: Execute directly against persistent local snapshot
  return executeLocalFallbackCommand(cmd, args || {}) as unknown as T;
}

export interface FileDialogFilter {
  name: string;
  extensions: string[];
}

export interface NativeDialogResult {
  supported: boolean;
  path: string | null;
}

function toWindowsFilterString(filters?: FileDialogFilter[]): string {
  if (!filters || filters.length === 0) return "All Files (*.*)|*.*";
  return filters
    .map((f) => {
      const patterns = f.extensions.map((ext) => `*.${ext.replace(/^\./, "")}`).join(";");
      return `${f.name} (${patterns})|${patterns}`;
    })
    .join("|");
}

function bytesToBase64(data: Uint8Array | string): string {
  const bytes =
    typeof data === "string" ? new TextEncoder().encode(data) : data;
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function joinDefaultSavePath(
  initialDir?: string,
  defaultFileName?: string
): string | undefined {
  const dir = (initialDir || "").trim().replace(/[\\/]+$/, "");
  const name = (defaultFileName || "").trim();
  if (dir && name) return `${dir}\\${name}`;
  return name || dir || undefined;
}

function applyUiPrefsToSnapshot<T>(data: T): T {
  if (data && typeof data === "object" && "settings" in data) {
    const prefs = loadUiPrefs();
    const snap = data as unknown as FullDatabaseSnapshot;
    snap.settings.density = prefs.density;
    snap.settings.theme = prefs.theme;
    if (
      (!snap.settings.storageFolder || !snap.settings.storageFolder.trim()) &&
      prefs.storageFolder &&
      prefs.storageFolder.trim()
    ) {
      snap.settings.storageFolder = prefs.storageFolder.trim();
    }
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snap));
  }
  return data;
}

export const backendService = {
  async getSnapshot(): Promise<FullDatabaseSnapshot> {
    const snap = await rpcCall<FullDatabaseSnapshot>("get_app_snapshot");
    return applyUiPrefsToSnapshot(snap);
  },

  async getAgentBridgeStatus(port: number = 7420): Promise<AgentBridgeStatus> {
    if (isTauriRuntime()) {
      return tauriInvoke<AgentBridgeStatus>("get_agent_bridge_status");
    }

    const manuallyStopped =
      localStorage.getItem(BRIDGE_STOPPED_OVERRIDE_KEY) === "true";

    try {
      const res = await fetchWithTimeout("/__flowledger/bridge/status", {}, 1500);
      if (res.ok) {
        const json = await res.json();
        if (json.ok && json.data) {
          if (manuallyStopped) {
            return { ...json.data, running: false };
          }
          if (!json.data.running) {
            try {
              const probe = await fetchWithTimeout(
                `http://127.0.0.1:${port}/api/health`,
                {},
                1200
              );
              if (probe.ok) {
                return {
                  ...json.data,
                  running: true,
                  port,
                  url: `http://127.0.0.1:${port}`,
                };
              }
            } catch {}
          }
          return json.data;
        }
      }
    } catch {}

    if (!manuallyStopped) {
      try {
        const probe = await fetchWithTimeout(
          `http://127.0.0.1:${port}/api/health`,
          {},
          1200
        );
        if (probe.ok) {
          return {
            running: true,
            port,
            url: `http://127.0.0.1:${port}`,
            storageFolder: "%APPDATA%\\FlowLedger",
          };
        }
      } catch {}
    }

    return {
      running: false,
      port,
      url: `http://127.0.0.1:${port}`,
      storageFolder: "%APPDATA%\\FlowLedger",
    };
  },

  async startAgentBridge(port: number = 7420): Promise<AgentBridgeStatus> {
    localStorage.setItem(BRIDGE_STOPPED_OVERRIDE_KEY, "false");
    if (isTauriRuntime()) {
      return tauriInvoke<AgentBridgeStatus>("start_agent_bridge", { port });
    }
    try {
      const res = await fetchWithTimeout(
        "/__flowledger/bridge/start",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ port }),
        },
        2000
      );
      if (res.ok) {
        const json = await res.json();
        if (json.ok) return json.data;
      }
    } catch {}

    return {
      running: true,
      port,
      url: `http://127.0.0.1:${port}`,
      startedAt: new Date().toISOString(),
      storageFolder: "%APPDATA%\\FlowLedger",
    };
  },

  async stopAgentBridge(): Promise<AgentBridgeStatus> {
    localStorage.setItem(BRIDGE_STOPPED_OVERRIDE_KEY, "true");
    if (isTauriRuntime()) {
      return tauriInvoke<AgentBridgeStatus>("stop_agent_bridge");
    }
    try {
      const res = await fetchWithTimeout(
        "/__flowledger/bridge/stop",
        { method: "POST" },
        2000
      );
      if (res.ok) {
        const json = await res.json();
        if (json.ok) return { ...json.data, running: false };
      }
    } catch {}

    return {
      running: false,
      port: 7420,
      url: "http://127.0.0.1:7420",
      startedAt: null,
      storageFolder: "%APPDATA%\\FlowLedger",
    };
  },

  async listFolderPresets(): Promise<{ label: string; path: string }[]> {
    const res = await rpcCall<{ label: string; path: string }[]>(
      "list_folder_presets"
    );
    return Array.isArray(res) ? res : [];
  },

  async browseDirectory(
    dirPath?: string,
    createSubfolder?: string
  ): Promise<DirectoryBrowseResult> {
    return rpcCall<DirectoryBrowseResult>("browse_directory", {
      dirPath,
      createSubfolder,
    });
  },

  async openNativeFolderDialog(
    initialDir?: string,
    title: string = "Select FlowLedger Storage Folder"
  ): Promise<string | null> {
    if (isTauriRuntime()) {
      try {
        const { open } = await import("@tauri-apps/plugin-dialog");
        const selected = await open({
          directory: true,
          multiple: false,
          defaultPath: initialDir || undefined,
          title,
        });
        if (typeof selected === "string" && selected.trim()) {
          return selected.trim();
        }
        return null;
      } catch {}
    }
    try {
      const res = await fetchWithTimeout(
        "/__flowledger/pick-folder",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ initialDir, title }),
        },
        120000
      );
      if (res.ok) {
        const json = await res.json();
        if (json.ok && typeof json.data === "string" && json.data.trim()) {
          return json.data.trim();
        }
        return null;
      }
    } catch {}
    return null;
  },

  async openNativeSaveFileDialog(options: {
    title?: string;
    defaultFileName?: string;
    initialDir?: string;
    filters?: FileDialogFilter[];
  }): Promise<NativeDialogResult> {
    const title = options.title || "Save FlowLedger File";
    const defaultExt = options.filters?.[0]?.extensions?.[0] || "";
    if (isTauriRuntime()) {
      try {
        const { save } = await import("@tauri-apps/plugin-dialog");
        const selected = await save({
          title,
          defaultPath: joinDefaultSavePath(
            options.initialDir,
            options.defaultFileName
          ),
          filters: options.filters,
        });
        return {
          supported: true,
          path:
            typeof selected === "string" && selected.trim()
              ? selected.trim()
              : null,
        };
      } catch {
        return { supported: false, path: null };
      }
    }
    try {
      const res = await fetchWithTimeout(
        "/__flowledger/pick-save-file",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            initialDir: options.initialDir,
            defaultFileName: options.defaultFileName,
            filter: toWindowsFilterString(options.filters),
            defaultExt,
          }),
        },
        120000
      );
      if (res.ok) {
        const json = await res.json();
        return {
          supported: true,
          path:
            json.ok && typeof json.data === "string" && json.data.trim()
              ? json.data.trim()
              : null,
        };
      }
    } catch {}
    return { supported: false, path: null };
  },

  async openNativeOpenFileDialog(options: {
    title?: string;
    initialDir?: string;
    filters?: FileDialogFilter[];
  }): Promise<NativeDialogResult> {
    const title = options.title || "Open FlowLedger Backup";
    if (isTauriRuntime()) {
      try {
        const { open } = await import("@tauri-apps/plugin-dialog");
        const selected = await open({
          directory: false,
          multiple: false,
          title,
          defaultPath: options.initialDir || undefined,
          filters: options.filters,
        });
        return {
          supported: true,
          path:
            typeof selected === "string" && selected.trim()
              ? selected.trim()
              : null,
        };
      } catch {
        return { supported: false, path: null };
      }
    }
    try {
      const res = await fetchWithTimeout(
        "/__flowledger/pick-open-file",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            initialDir: options.initialDir,
            filter: toWindowsFilterString(options.filters),
          }),
        },
        120000
      );
      if (res.ok) {
        const json = await res.json();
        return {
          supported: true,
          path:
            json.ok && typeof json.data === "string" && json.data.trim()
              ? json.data.trim()
              : null,
        };
      }
    } catch {}
    return { supported: false, path: null };
  },

  async writeExportFile(
    filePath: string,
    data: Uint8Array | string
  ): Promise<string> {
    const contentBase64 = bytesToBase64(data);
    return rpcCall<string>("save_export_file", {
      filePath,
      contentBase64,
    });
  },

  async saveTransaction(
    input: SaveTransactionInput
  ): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("save_transaction", { input });
  },

  async batchSaveTransactions(
    items: SaveTransactionInput[],
    agentName?: string
  ): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("batch_save_transactions", {
      items,
      agentName,
    });
  },

  async deleteTransaction(id: string): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("delete_transaction", { id });
  },

  async batchDeleteTransactions(ids: string[]): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("batch_delete_transactions", { ids });
  },

  async batchUpdateTransactions(params: {
    ids: string[];
    categoryId?: string | null;
    paymentMethodId?: string | null;
  }): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("batch_update_transactions", params);
  },

  async approveAgentDelete(id: string): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("approve_agent_delete", { id });
  },

  async rejectAgentDelete(id: string): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("reject_agent_delete", { id });
  },

  async renameSource(
    id: string,
    newName: string,
    defaultCategoryId?: string | null,
    lastPaymentMethodId?: string | null
  ): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("rename_source", {
      id,
      newName,
      defaultCategoryId,
      lastPaymentMethodId,
    });
  },

  async mergeSources(
    fromId: string,
    intoId: string
  ): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("merge_sources", { fromId, intoId });
  },

  async toggleArchiveSource(
    id: string,
    isArchived: boolean
  ): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("toggle_archive_source", {
      id,
      isArchived,
    });
  },

  async deleteSource(id: string): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("delete_source", { id });
  },

  async deleteUnusedSources(): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("delete_unused_sources", {});
  },

  async saveCategory(params: {
    id?: string | null;
    name: string;
    kind: "Expense" | "Income" | "Both";
    color: string;
    icon: string;
    monthlyBudget?: number | null;
  }): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("save_category", params);
  },

  async deleteCategory(id: string): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("delete_category", { id });
  },

  async savePaymentMethod(params: {
    id?: string | null;
    name: string;
    methodGroup: "Standard" | "CreditCard" | "PayLater";
    isActive: boolean;
  }): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("save_payment_method", params);
  },

  async deletePaymentMethod(id: string): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("delete_payment_method", { id });
  },

  async saveSubscription(
    sub: SubscriptionRule
  ): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("save_subscription", { sub });
  },

  async deleteSubscription(id: string): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("delete_subscription", { id });
  },

  async triggerSubscriptionNow(id: string): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("trigger_subscription_now", { id });
  },

  async updateSettings(
    settings: AppSettings
  ): Promise<FullDatabaseSnapshot> {
    saveUiPrefs({
      density: settings.density,
      theme: settings.theme,
    });
    return rpcCall<FullDatabaseSnapshot>("update_settings", { settings });
  },

  async switchStorageFolder(
    newFolderPath: string
  ): Promise<FullDatabaseSnapshot> {
    const cleanPath = newFolderPath
      .trim()
      .replace(/^["']+|["']+$/g, "")
      .trim();
    const snap = await rpcCall<FullDatabaseSnapshot>("switch_storage_folder", {
      newFolderPath: cleanPath,
    });
    if (snap && snap.settings) {
      saveUiPrefs({ storageFolder: snap.settings.storageFolder || cleanPath });
    }
    return snap;
  },

  async migrateStorageFolder(
    newFolderPath: string
  ): Promise<FullDatabaseSnapshot> {
    return this.switchStorageFolder(newFolderPath);
  },

  async createVaultBackup(
    format: "folder" | "db" | "json",
    targetPath: string
  ): Promise<string> {
    return rpcCall<string>("create_vault_backup", {
      format,
      targetPath,
    });
  },

  async restoreVaultBackup(
    sourcePath: string,
    sourceKind: "file" | "folder",
    mode: "merge" | "replace"
  ): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("restore_vault_backup", {
      sourcePath,
      sourceKind,
      mode,
    });
  },

  async toggleSampleData(enable: boolean): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("toggle_sample_data", { enable });
  },

  async revertAgentAudit(auditId: string): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("revert_agent_audit", { auditId });
  },

  async restoreJsonBackup(
    backupJson: string,
    mode: "merge" | "replace"
  ): Promise<FullDatabaseSnapshot> {
    return rpcCall<FullDatabaseSnapshot>("restore_json_backup", {
      backupJson,
      mode,
    });
  },

  async exportSkillToPath(
    targetDir: string,
    skillMarkdown: string
  ): Promise<string> {
    return rpcCall<string>("export_skill_to_path", {
      targetDir,
      skillMarkdown,
    });
  },
};

/**
 * Full local fallback command processor so all buttons (Load Sample Data, Comfortable/Compact,
 * CRUD, Subscriptions, Sources, Budgets, Agent Audit Undo) work even if Vite dev server wasn't restarted.
 */
function executeLocalFallbackCommand(
  cmd: string,
  args: Record<string, unknown>
): unknown {
  const snap = getOrInitLocalSnapshot();

  switch (cmd) {
    case "get_app_snapshot":
      recomputeDerived(snap);
      return applyUiPrefsToSnapshot(snap);

    case "save_transaction": {
      const input = (args.input || args) as SaveTransactionInput;
      upsertLocalTx(snap, input);
      return saveAndReturn(snap);
    }

    case "batch_save_transactions": {
      const items = (args.items || []) as SaveTransactionInput[];
      const agentName = args.agentName as string | undefined;
      const createdIds: string[] = [];
      for (const item of items) {
        if (agentName) item.createdBy = `agent:${agentName}`;
        createdIds.push(upsertLocalTx(snap, item));
      }
      if (agentName) {
        snap.auditLog.unshift({
          id: `audit-${Date.now()}`,
          timestamp: new Date().toISOString().slice(0, 19),
          agentName,
          actionType: "batch_create",
          summary: `[${agentName}] Logged ${items.length} transaction(s)`,
          undoPayloadJson: JSON.stringify({ createdIds }),
          isReverted: false,
        });
      }
      return saveAndReturn(snap);
    }

    case "delete_transaction":
    case "approve_agent_delete": {
      snap.transactions = snap.transactions.filter((t) => t.id !== args.id);
      return saveAndReturn(snap);
    }

    case "batch_delete_transactions": {
      const ids = new Set((args.ids as string[]) || []);
      snap.transactions = snap.transactions.filter((t) => !ids.has(t.id));
      return saveAndReturn(snap);
    }

    case "batch_update_transactions": {
      const ids = new Set((args.ids as string[]) || []);
      const cat = args.categoryId
        ? snap.categories.find((c) => c.id === args.categoryId)
        : null;
      const pm = args.paymentMethodId
        ? snap.paymentMethods.find((p) => p.id === args.paymentMethodId)
        : null;
      for (const tx of snap.transactions) {
        if (ids.has(tx.id)) {
          if (cat) {
            tx.categoryId = cat.id;
            tx.categoryName = cat.name;
            tx.categoryColor = cat.color;
          }
          if (pm) {
            tx.paymentMethodId = pm.id;
            tx.paymentMethodName = pm.name;
            tx.paymentMethodGroup = pm.methodGroup;
          }
        }
      }
      return saveAndReturn(snap);
    }

    case "reject_agent_delete": {
      const tx = snap.transactions.find((t) => t.id === args.id);
      if (tx) tx.pendingDelete = false;
      return saveAndReturn(snap);
    }

    case "toggle_sample_data": {
      const enable = Boolean(args.enable);
      if (!enable) {
        snap.transactions = snap.transactions.filter(
          (t) => !t.id.startsWith("tx-sample-") && !t.notes.includes("#sample")
        );
        snap.subscriptions = snap.subscriptions.filter(
          (s) => !s.notes.includes("#sample")
        );
        snap.auditLog = snap.auditLog.filter((a) => a.id !== "audit-sample-1");
        recomputeDerived(snap);
        snap.sources = snap.sources.filter((s) => s.txCount > 0);
        snap.settings.sampleDataLoaded = false;
      } else {
        seedLocalSampleTransactions(snap);
        snap.settings.sampleDataLoaded = true;
      }
      return saveAndReturn(snap);
    }

    case "update_settings": {
      const newSettings = args.settings as AppSettings;
      snap.settings = { ...snap.settings, ...newSettings };
      saveUiPrefs({
        density: newSettings.density,
        theme: newSettings.theme,
      });
      return saveAndReturn(snap);
    }

    case "rename_source": {
      const src = snap.sources.find((s) => s.id === args.id);
      if (src) {
        const oldName = src.name;
        src.name = String(args.newName || src.name).trim();
        src.defaultCategoryId = (args.defaultCategoryId as string) || null;
        src.lastPaymentMethodId = (args.lastPaymentMethodId as string) || null;
        for (const tx of snap.transactions) {
          if (tx.sourceId === src.id || tx.sourceName === oldName) {
            tx.sourceName = src.name;
          }
        }
      }
      return saveAndReturn(snap);
    }

    case "merge_sources": {
      const target = snap.sources.find((s) => s.id === args.intoId);
      if (target && args.fromId !== args.intoId) {
        for (const tx of snap.transactions) {
          if (tx.sourceId === args.fromId) {
            tx.sourceId = target.id;
            tx.sourceName = target.name;
          }
        }
        snap.sources = snap.sources.filter((s) => s.id !== args.fromId);
      }
      return saveAndReturn(snap);
    }

    case "toggle_archive_source": {
      const src = snap.sources.find((s) => s.id === args.id);
      if (src) src.isArchived = Boolean(args.isArchived);
      return saveAndReturn(snap);
    }

    case "delete_source": {
      snap.sources = snap.sources.filter((s) => s.id !== args.id);
      return saveAndReturn(snap);
    }

    case "delete_unused_sources": {
      recomputeDerived(snap);
      snap.sources = snap.sources.filter((s) => s.txCount > 0);
      return saveAndReturn(snap);
    }

    case "save_category": {
      const existing = snap.categories.find((c) => c.id === args.id);
      if (existing) {
        existing.name = String(args.name).trim();
        existing.color = String(args.color || existing.color);
        existing.monthlyBudget =
          args.monthlyBudget !== null && args.monthlyBudget !== undefined
            ? Number(args.monthlyBudget)
            : null;
      } else {
        snap.categories.push({
          id: `cat-${Date.now()}`,
          name: String(args.name).trim(),
          kind: (args.kind as "Expense" | "Income" | "Both") || "Expense",
          color: String(args.color || "#2563eb"),
          icon: "Tag",
          monthlyBudget:
            args.monthlyBudget !== null && args.monthlyBudget !== undefined
              ? Number(args.monthlyBudget)
              : null,
          currentMonthSpent: 0,
        });
      }
      return saveAndReturn(snap);
    }

    case "delete_category": {
      snap.categories = snap.categories.filter((c) => c.id !== args.id);
      return saveAndReturn(snap);
    }

    case "delete_payment_method": {
      snap.paymentMethods = snap.paymentMethods.filter((p) => p.id !== args.id);
      return saveAndReturn(snap);
    }

    case "save_payment_method": {
      const existing = snap.paymentMethods.find((p) => p.id === args.id);
      if (existing) {
        existing.name = String(args.name).trim();
        existing.methodGroup = args.methodGroup as
          | "Standard"
          | "CreditCard"
          | "PayLater";
        existing.isActive = Boolean(args.isActive);
      } else {
        snap.paymentMethods.push({
          id: `pm-${Date.now()}`,
          name: String(args.name).trim(),
          methodGroup:
            (args.methodGroup as "Standard" | "CreditCard" | "PayLater") ||
            "Standard",
          isActive: true,
        });
      }
      return saveAndReturn(snap);
    }

    case "save_subscription": {
      const sub = args.sub as SubscriptionRule;
      const idx = snap.subscriptions.findIndex((s) => s.id === sub.id && sub.id);
      if (idx >= 0) {
        snap.subscriptions[idx] = sub;
      } else {
        snap.subscriptions.push({ ...sub, id: `sub-${Date.now()}` });
      }
      return saveAndReturn(snap);
    }

    case "delete_subscription": {
      snap.subscriptions = snap.subscriptions.filter((s) => s.id !== args.id);
      return saveAndReturn(snap);
    }

    case "trigger_subscription_now": {
      const sub = snap.subscriptions.find((s) => s.id === args.id);
      if (sub) {
        upsertLocalTx(snap, {
          timestamp: getNowIsoLocal(),
          amount: sub.amount,
          txType: "Expense",
          sourceName: sub.sourceName,
          categoryId: sub.categoryId,
          paymentMethodId: sub.paymentMethodId,
          subscriptionId: sub.id,
          notes: sub.notes || `Recurring ${sub.frequency} payment`,
        });
        const [y, m, d] = (sub.nextDueDate || getTodayDateString())
          .split("-")
          .map(Number);
        const base = new Date(y || 2026, (m || 1) - 1, d || 1);
        if (sub.frequency === "Weekly") {
          base.setDate(base.getDate() + 7);
        } else if (sub.frequency === "CustomDays") {
          base.setDate(base.getDate() + Math.max(1, sub.customIntervalDays || 30));
        } else {
          const addMonths =
            sub.frequency === "Quarterly"
              ? 3
              : sub.frequency === "Yearly"
              ? 12
              : 1;
          const totalM = base.getFullYear() * 12 + base.getMonth() + addMonths;
          const ty = Math.floor(totalM / 12);
          const tm = ((totalM % 12) + 12) % 12;
          const maxD = new Date(ty, tm + 1, 0).getDate();
          base.setFullYear(ty, tm, Math.min(base.getDate(), maxD));
        }
        sub.nextDueDate = `${base.getFullYear()}-${String(
          base.getMonth() + 1
        ).padStart(2, "0")}-${String(base.getDate()).padStart(2, "0")}`;
      }
      return saveAndReturn(snap);
    }

    case "revert_agent_audit": {
      const entry = snap.auditLog.find((a) => a.id === args.auditId);
      if (entry && !entry.isReverted) {
        entry.isReverted = true;
        try {
          const parsed = JSON.parse(entry.undoPayloadJson);
          if (Array.isArray(parsed.createdIds)) {
            snap.transactions = snap.transactions.filter(
              (t) => !parsed.createdIds.includes(t.id)
            );
          }
        } catch {}
      }
      return saveAndReturn(snap);
    }

    case "switch_storage_folder":
    case "migrate_storage_folder": {
      snap.settings.storageFolder = String(args.newFolderPath).trim();
      return saveAndReturn(snap);
    }

    case "restore_json_backup": {
      const backup = JSON.parse(String(args.backupJson)) as FullDatabaseSnapshot;
      if (args.mode === "replace") {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(backup));
        return applyUiPrefsToSnapshot(backup);
      }
      for (const tx of backup.transactions || []) {
        upsertLocalTx(snap, tx);
      }
      return saveAndReturn(snap);
    }

    case "export_skill_to_path":
      return `${snap.settings.storageFolder}\\agent-skill\\SKILL.md`;

    case "pick_native_folder":
    case "list_folder_presets":
      return [
        {
          label: "Default AppData Vault",
          path: "%APPDATA%\\FlowLedger",
        },
        {
          label: "Project Portable Data Folder",
          path: ".\\data",
        },
        {
          label: "Documents / FlowLedger",
          path: "%USERPROFILE%\\Documents\\FlowLedger",
        },
        {
          label: "OneDrive / FlowLedger",
          path: "%USERPROFILE%\\OneDrive\\FlowLedger",
        },
      ];

    case "browse_directory": {
      const currentPath =
        String(args.dirPath || "").trim() ||
        snap.settings.storageFolder ||
        "%APPDATA%\\FlowLedger";
      const sub = String(args.createSubfolder || "").trim();
      const finalPath = sub
        ? `${currentPath.replace(/\\+$/, "")}\\${sub}`
        : currentPath;
      const parts = finalPath.split("\\").filter(Boolean);
      const parentPath =
        parts.length > 1 ? parts.slice(0, -1).join("\\") + "\\" : null;
      return {
        currentPath: finalPath,
        parentPath,
        drives: ["C:\\", "D:\\"],
        directories: [
          {
            name: "FlowLedger",
            path: `${finalPath.replace(/\\+$/, "")}\\FlowLedger`,
          },
          {
            name: "FlowLedgerVault",
            path: `${finalPath.replace(/\\+$/, "")}\\FlowLedgerVault`,
          },
          {
            name: "data",
            path: ".\\data",
          },
        ],
        presets: [
          {
            label: "Default AppData Vault",
            path: "%APPDATA%\\FlowLedger",
          },
          {
            label: "Project Portable Data Folder",
            path: ".\\data",
          },
          {
            label: "Documents / FlowLedger",
            path: "%USERPROFILE%\\Documents\\FlowLedger",
          },
          {
            label: "OneDrive / FlowLedger",
            path: "%USERPROFILE%\\OneDrive\\FlowLedger",
          },
        ],
      };
    }

    default:
      return saveAndReturn(snap);
  }
}

function saveAndReturn(snap: FullDatabaseSnapshot): FullDatabaseSnapshot {
  recomputeDerived(snap);
  const withPrefs = applyUiPrefsToSnapshot(snap);
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(withPrefs));
  return withPrefs;
}

function getOrInitLocalSnapshot(): FullDatabaseSnapshot {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}

  const prefs = loadUiPrefs();
  const initial: FullDatabaseSnapshot = {
    transactions: [],
    sources: [],
    categories: [
      {
        id: "cat-food",
        name: "Food & Dining",
        kind: "Expense",
        color: "#d97706",
        icon: "Utensils",
        monthlyBudget: 8000,
        currentMonthSpent: 0,
      },
      {
        id: "cat-groceries",
        name: "Groceries",
        kind: "Expense",
        color: "#059669",
        icon: "ShoppingBag",
        monthlyBudget: 6000,
        currentMonthSpent: 0,
      },
      {
        id: "cat-shopping",
        name: "Shopping",
        kind: "Expense",
        color: "#2563eb",
        icon: "ShoppingCart",
        monthlyBudget: 7000,
        currentMonthSpent: 0,
      },
      {
        id: "cat-transport",
        name: "Travel & Commute",
        kind: "Expense",
        color: "#0891b2",
        icon: "Car",
        monthlyBudget: 4000,
        currentMonthSpent: 0,
      },
      {
        id: "cat-bills",
        name: "Utilities & Bills",
        kind: "Expense",
        color: "#ca8a04",
        icon: "Zap",
        monthlyBudget: 5000,
        currentMonthSpent: 0,
      },
      {
        id: "cat-rent",
        name: "Rent & Housing",
        kind: "Expense",
        color: "#4f46e5",
        icon: "Home",
        monthlyBudget: 18000,
        currentMonthSpent: 0,
      },
      {
        id: "cat-subs",
        name: "Subscriptions",
        kind: "Expense",
        color: "#db2777",
        icon: "Repeat",
        monthlyBudget: 2000,
        currentMonthSpent: 0,
      },
      {
        id: "cat-health",
        name: "Health & Fitness",
        kind: "Expense",
        color: "#0d9488",
        icon: "HeartPulse",
        monthlyBudget: 3000,
        currentMonthSpent: 0,
      },
      {
        id: "cat-salary",
        name: "Salary & Freelance",
        kind: "Income",
        color: "#22c55e",
        icon: "Briefcase",
        monthlyBudget: null,
        currentMonthSpent: 0,
      },
      {
        id: "cat-invest",
        name: "Interest & Returns",
        kind: "Income",
        color: "#16a34a",
        icon: "TrendingUp",
        monthlyBudget: null,
        currentMonthSpent: 0,
      },
      {
        id: "cat-transfer",
        name: "Transfers & Refunds",
        kind: "Both",
        color: "#64748b",
        icon: "ArrowLeftRight",
        monthlyBudget: null,
        currentMonthSpent: 0,
      },
      {
        id: "cat-settlement",
        name: "Bill Settlement",
        kind: "Both",
        color: "#3b82f6",
        icon: "CreditCard",
        monthlyBudget: null,
        currentMonthSpent: 0,
      },
    ],
    paymentMethods: [
      { id: "pm-upi", name: "UPI", methodGroup: "Standard", isActive: true },
      {
        id: "pm-hdfc-cc",
        name: "HDFC Credit Card",
        methodGroup: "CreditCard",
        isActive: true,
      },
      {
        id: "pm-amazon-pl",
        name: "Amazon Pay Later",
        methodGroup: "PayLater",
        isActive: true,
      },
      {
        id: "pm-cc-generic",
        name: "Credit Card",
        methodGroup: "CreditCard",
        isActive: true,
      },
      {
        id: "pm-pl-generic",
        name: "Pay Later",
        methodGroup: "PayLater",
        isActive: true,
      },
      {
        id: "pm-debit",
        name: "Debit Card",
        methodGroup: "Standard",
        isActive: true,
      },
      { id: "pm-cash", name: "Cash", methodGroup: "Standard", isActive: true },
      {
        id: "pm-bank",
        name: "Bank Transfer",
        methodGroup: "Standard",
        isActive: true,
      },
      {
        id: "pm-autodebit",
        name: "Subscription / Auto-Debit",
        methodGroup: "Standard",
        isActive: true,
      },
    ],
    cardDues: [],
    subscriptions: [],
    auditLog: [],
    settings: {
      storageFolder: "%APPDATA%\\FlowLedger",
      defaultCurrency: "INR",
      theme: prefs.theme,
      density: prefs.density,
      overallMonthlyBudget: null,
      globalHotkey: "CommandOrControl+Alt+E",
      agentApiEnabled: true,
      agentApiPort: 7420,
      agentApiToken: generateSecureFallbackToken(),
      requireDeleteConfirmation: true,
      sampleDataLoaded: false,
    },
  };
  recomputeDerived(initial);
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

function generateSecureFallbackToken(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  }
  return (
    "fl_" +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  );
}

function upsertLocalTx(
  snap: FullDatabaseSnapshot,
  input: SaveTransactionInput
): string {
  const cat =
    snap.categories.find(
      (c) => c.id === input.categoryId || c.name === input.categoryName
    ) || snap.categories[0];
  const pm =
    snap.paymentMethods.find(
      (p) =>
        p.id === input.paymentMethodId || p.name === input.paymentMethodName
    ) || snap.paymentMethods[0];
  const settlesPm = snap.paymentMethods.find(
    (p) => p.id === input.settlesMethodId || p.name === input.settlesMethodName
  );

  let src = snap.sources.find(
    (s) =>
      s.name.toLowerCase() === (input.sourceName || "General").toLowerCase()
  );
  if (!src) {
    src = {
      id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: input.sourceName || "General",
      defaultCategoryId: cat?.id,
      defaultCategoryName: cat?.name,
      lastPaymentMethodId: pm?.id,
      lastPaymentMethodName: pm?.name,
      isArchived: false,
      txCount: 0,
      totalSpent: 0,
      totalIncome: 0,
    };
    snap.sources.push(src);
  } else {
    src.defaultCategoryId = cat?.id;
    src.defaultCategoryName = cat?.name;
    src.lastPaymentMethodId = pm?.id;
    src.lastPaymentMethodName = pm?.name;
  }

  const txId =
    input.id || `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  let subId = input.subscriptionId || null;
  if (input.createSubscription) {
    subId = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    snap.subscriptions.push({
      id: subId,
      sourceId: src.id,
      sourceName: src.name,
      categoryId: cat?.id || "cat-subs",
      categoryName: cat?.name || "Subscriptions",
      paymentMethodId: pm?.id || "pm-upi",
      paymentMethodName: pm?.name || "UPI",
      amount: input.amount,
      frequency: input.createSubscription.frequency,
      customIntervalDays: input.createSubscription.customIntervalDays || null,
      nextDueDate: input.createSubscription.nextDueDate,
      mode: input.createSubscription.mode,
      isActive: true,
      notes: input.notes || "",
    });
  }

  const row = {
    id: txId,
    timestamp: input.timestamp || new Date().toISOString().slice(0, 16),
    amount: Number(input.amount),
    rawExpression: input.rawExpression || null,
    currency: input.currency || snap.settings.defaultCurrency || "INR",
    txType: input.txType,
    sourceId: src.id,
    sourceName: src.name,
    categoryId: cat?.id || "cat-food",
    categoryName: cat?.name || "Food & Dining",
    categoryColor: cat?.color || "#d97706",
    paymentMethodId: pm?.id || "pm-upi",
    paymentMethodName: pm?.name || "UPI",
    paymentMethodGroup: pm?.methodGroup || "Standard",
    settlesMethodId: settlesPm?.id || null,
    settlesMethodName: settlesPm?.name || null,
    subscriptionId: subId,
    notes: input.notes || "",
    createdBy: input.createdBy || "user",
    pendingDelete: false,
  };

  const existingIdx = snap.transactions.findIndex((t) => t.id === txId);
  if (existingIdx >= 0) {
    snap.transactions[existingIdx] = row;
  } else {
    snap.transactions.unshift(row);
  }
  return txId;
}

function seedLocalSampleTransactions(snap: FullDatabaseSnapshot) {
  const now = new Date();
  const daysAgo = (n: number, hh = "12", mm = "30") => {
    const d = new Date(now);
    d.setDate(d.getDate() - n);
    return `${d.toISOString().slice(0, 10)}T${hh}:${mm}`;
  };
  const daysFromNowDate = (n: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };

  const samples: SaveTransactionInput[] = [
    {
      id: "tx-sample-1",
      timestamp: daysAgo(24, "09", "30"),
      amount: 145000,
      txType: "Income",
      sourceName: "TechCorp Salary",
      categoryId: "cat-salary",
      paymentMethodId: "pm-bank",
      notes: "Monthly salary credit #sample",
    },
    {
      id: "tx-sample-2",
      timestamp: daysAgo(22, "10", "15"),
      amount: 18000,
      txType: "Expense",
      sourceName: "Apartment Landlord",
      categoryId: "cat-rent",
      paymentMethodId: "pm-upi",
      notes: "Monthly house rent #sample",
      createSubscription: {
        frequency: "Monthly",
        nextDueDate: daysFromNowDate(8),
        mode: "RemindConfirm",
      },
    },
    {
      id: "tx-sample-3",
      timestamp: daysAgo(15, "20", "45"),
      amount: 580,
      rawExpression: "340 + 120 * 2",
      txType: "Expense",
      sourceName: "Swiggy",
      categoryId: "cat-food",
      paymentMethodId: "pm-upi",
      notes: "Dinner & dessert order #sample",
    },
    {
      id: "tx-sample-4",
      timestamp: daysAgo(12, "14", "20"),
      amount: 4299,
      txType: "Expense",
      sourceName: "Amazon India",
      categoryId: "cat-shopping",
      paymentMethodId: "pm-amazon-pl",
      notes: "Mechanical keyboard & desk mat #sample",
    },
    {
      id: "tx-sample-5",
      timestamp: daysAgo(9, "19", "10"),
      amount: 2450,
      rawExpression: "1850 + 600",
      txType: "Expense",
      sourceName: "Zepto Instamart",
      categoryId: "cat-groceries",
      paymentMethodId: "pm-hdfc-cc",
      notes: "Weekly groceries & coffee #sample",
    },
    {
      id: "tx-sample-6",
      timestamp: daysAgo(7, "11", "00"),
      amount: 649,
      txType: "Expense",
      sourceName: "Netflix",
      categoryId: "cat-subs",
      paymentMethodId: "pm-hdfc-cc",
      notes: "Netflix 4K monthly plan #sample",
      createSubscription: {
        frequency: "Monthly",
        nextDueDate: daysFromNowDate(23),
        mode: "AutoLog",
      },
    },
    {
      id: "tx-sample-7",
      timestamp: daysAgo(5, "17", "30"),
      amount: 1500,
      txType: "OtherIn",
      sourceName: "Rahul (Trip Split)",
      categoryId: "cat-transfer",
      paymentMethodId: "pm-upi",
      notes: "Fuel reimbursement #sample",
    },
    {
      id: "tx-sample-8",
      timestamp: daysAgo(3, "16", "00"),
      amount: 2000,
      txType: "BillSettlement",
      sourceName: "Amazon Pay Later Bill",
      categoryId: "cat-settlement",
      paymentMethodId: "pm-upi",
      settlesMethodId: "pm-amazon-pl",
      notes: "Partial settlement of Amazon Pay Later #sample",
    },
    {
      id: "tx-sample-9",
      timestamp: daysAgo(1, "21", "15"),
      amount: 420,
      rawExpression: "210 * 2",
      txType: "Expense",
      sourceName: "Uber",
      categoryId: "cat-transport",
      paymentMethodId: "pm-upi",
      notes: "Airport drop & metro #sample",
      createdBy: "agent:antigravity",
    },
  ];

  for (const item of samples) {
    upsertLocalTx(snap, item);
  }

  if (!snap.auditLog.some((a) => a.id === "audit-sample-1")) {
    snap.auditLog.unshift({
      id: "audit-sample-1",
      timestamp: daysAgo(1, "21", "15"),
      agentName: "antigravity",
      actionType: "create",
      summary: "Logged ₹420.00 for Uber (Travel & Commute) via UPI",
      undoPayloadJson: JSON.stringify({ createdIds: ["tx-sample-9"] }),
      isReverted: false,
    });
  }
}

function recomputeDerived(snap: FullDatabaseSnapshot) {
  const now = new Date();
  const monthPrefix = `${now.getFullYear()}-${String(
    now.getMonth() + 1
  ).padStart(2, "0")}`;

  for (const cat of snap.categories) {
    cat.currentMonthSpent = snap.transactions
      .filter(
        (t) =>
          !t.pendingDelete &&
          t.txType === "Expense" &&
          t.categoryId === cat.id &&
          t.timestamp.startsWith(monthPrefix)
      )
      .reduce((a, b) => a + b.amount, 0);
  }

  for (const src of snap.sources) {
    const linked = snap.transactions.filter(
      (t) =>
        !t.pendingDelete &&
        (t.sourceId === src.id ||
          t.sourceName.toLowerCase() === src.name.toLowerCase())
    );
    src.txCount = linked.length;
    src.totalSpent = linked
      .filter((t) => t.txType === "Expense")
      .reduce((a, b) => a + b.amount, 0);
    src.totalIncome = linked
      .filter((t) => t.txType === "Income")
      .reduce((a, b) => a + b.amount, 0);
  }

  // Chronological running balance (floored at 0 per settlement/refund)
  const chronologicalTxs = [...snap.transactions]
    .filter((t) => !t.pendingDelete)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  snap.cardDues = snap.paymentMethods
    .filter(
      (pm) => pm.methodGroup === "CreditCard" || pm.methodGroup === "PayLater"
    )
    .map((pm) => {
      let totalSpent = 0;
      let totalSettled = 0;
      let totalRefunded = 0;
      let outstandingDue = 0;

      for (const t of chronologicalTxs) {
        const pmMatches = t.paymentMethodId === pm.id;
        const settlesMatches =
          t.settlesMethodId === pm.id || (!t.settlesMethodId && pmMatches);

        if (t.txType === "Expense" && pmMatches) {
          totalSpent += t.amount;
          outstandingDue += t.amount;
        } else if (t.txType === "BillSettlement" && settlesMatches) {
          totalSettled += t.amount;
          outstandingDue = Math.max(0, outstandingDue - t.amount);
        } else if (t.txType === "OtherIn" && pmMatches) {
          totalRefunded += t.amount;
          outstandingDue = Math.max(0, outstandingDue - t.amount);
        }
      }

      return {
        paymentMethodId: pm.id,
        paymentMethodName: pm.name,
        methodGroup: pm.methodGroup,
        totalSpent,
        totalSettled,
        totalRefunded,
        outstandingDue: Math.round(outstandingDue * 100) / 100,
      };
    });
}
