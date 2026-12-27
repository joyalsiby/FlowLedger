import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BarChart3,
  Bot,
  Clipboard,
  Copy,
  CreditCard,
  Download,
  FileText,
  FolderGit2,
  LayoutDashboard,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Power,
  RefreshCw,
  Repeat,
  Rows3,
  Scissors,
  Search,
  Settings,
  Sun,
  Terminal,
  TextSelect,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  AppSettings,
  CardDueSummary,
  FullDatabaseSnapshot,
  LedgerFilters,
  NavTab,
  SaveTransactionInput,
  Transaction,
} from "./types";
import {
  AgentBridgeStatus,
  UI_SCALE_DEFAULT,
  UI_SCALE_MAX,
  UI_SCALE_MIN,
  UI_SCALE_STEP,
  backendService,
  clampUiScale,
  isTauriRuntime,
  loadUiPrefs,
  saveUiPrefs,
} from "./services/backend";
import {
  DATE_RANGE_PRESET_OPTIONS,
  filterTransactions,
  formatCurrency,
  matchesDatePreset,
} from "./utils/formatters";
import { ExportModal } from "./components/StatementExporter";
import {
  ActionButton,
  FlowLedgerLogo,
  OrvenContextMenuEntry,
  SegmentedTabs,
  WorkspaceLayoutProvider,
  setNativeInputValue,
  useContextMenu,
} from "./components/ui/OrvenUI";
import { CommandPalette } from "./components/CommandPalette";
import { QuickAddBar } from "./components/QuickAddBar";
import { SummaryCards } from "./components/SummaryCards";
import { LedgerView } from "./components/LedgerView";
import {
  APP_VERSION,
  GithubReleaseAsset,
  INITIAL_UPDATE_INSTALL_STATE,
  UpdateCheckState,
  UpdateInstallState,
  compareSemver,
  downloadAppUpdate,
  fetchLatestGithubRelease,
  getLastSeenVersion,
  installDownloadedUpdate,
  markCurrentVersionSeen,
} from "./utils/releaseNotes";

const ReleaseNotesModal = lazy(() =>
  import("./components/ReleaseNotesModal").then((m) => ({
    default: m.ReleaseNotesModal,
  }))
);
const SubscriptionsView = lazy(() =>
  import("./components/SubscriptionsView").then((m) => ({
    default: m.SubscriptionsView,
  }))
);
const SourcesCategoriesView = lazy(() =>
  import("./components/SourcesCategoriesView").then((m) => ({
    default: m.SourcesCategoriesView,
  }))
);
const AnalyticsBudgetsView = lazy(() =>
  import("./components/AnalyticsBudgetsView").then((m) => ({
    default: m.AnalyticsBudgetsView,
  }))
);
const ImportExportView = lazy(() =>
  import("./components/ImportExportView").then((m) => ({
    default: m.ImportExportView,
  }))
);
const AiAgentsView = lazy(() =>
  import("./components/AiAgentsView").then((m) => ({
    default: m.AiAgentsView,
  }))
);
const SettingsView = lazy(() =>
  import("./components/SettingsView").then((m) => ({
    default: m.SettingsView,
  }))
);

export function App() {
  const { openContextMenu } = useContextMenu();
  const initialPrefs = loadUiPrefs();
  const [snapshot, setSnapshot] = useState<FullDatabaseSnapshot | null>(null);
  const [density, setDensity] = useState<"comfortable" | "compact">(
    initialPrefs.density
  );
  const [theme, setTheme] = useState<"dark" | "light" | "system">(
    initialPrefs.theme
  );
  const [resolvedDark, setResolvedDark] = useState<boolean>(() => {
    if (initialPrefs.theme === "dark") return true;
    if (initialPrefs.theme === "light") return false;
    return (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    );
  });
  const [uiScale, setUiScale] = useState<number>(
    initialPrefs.uiScale || UI_SCALE_DEFAULT
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    Boolean(initialPrefs.sidebarCollapsed)
  );
  const [viewportPx, setViewportPx] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 1340
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);
  const [railExpandedOverride, setRailExpandedOverride] =
    useState<boolean>(false);

  const mainScrollRef = useRef<HTMLElement>(null);

  const [bridgeStatus, setBridgeStatus] = useState<AgentBridgeStatus>({
    running: false,
    port: 7420,
    url: "http://127.0.0.1:7420",
    storageFolder: "%APPDATA%\\FlowLedger",
  });
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [prefillQuickAdd, setPrefillQuickAdd] =
    useState<Partial<SaveTransactionInput> | null>(null);

  const [deletedUndoTx, setDeletedUndoTx] = useState<Transaction | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);
  const [releaseNotesOpen, setReleaseNotesOpen] = useState<boolean>(false);
  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);
  const [updateState, setUpdateState] = useState<UpdateCheckState>({
    status: "idle",
    checkedAt: null,
    latestRelease: null,
    errorMessage: null,
  });
  const [updateInstallState, setUpdateInstallState] =
    useState<UpdateInstallState>(INITIAL_UPDATE_INSTALL_STATE);

  const quickAddAmountRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const autoStartAttemptedRef = useRef(false);
  const uiScaleRef = useRef<number>(uiScale);
  uiScaleRef.current = uiScale;

  const [filters, setFilters] = useState<LedgerFilters>({
    search: "",
    datePreset: initialPrefs.datePreset || "month",
    customStartDate: "",
    customEndDate: "",
    txType: "ALL",
    categoryId: "ALL",
    sourceName: "ALL",
    paymentMethodId: "ALL",
    subscriptionsOnly: false,
  });

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3800);
  }, []);

  const checkForUpdates = useCallback(
    async (silent = false) => {
      setUpdateState((prev) => ({
        ...prev,
        status: "checking",
        errorMessage: null,
      }));
      try {
        const latest = await fetchLatestGithubRelease(undefined, {
          bypassCache: !silent,
        });
        const cmp = compareSemver(latest.version, APP_VERSION);
        const nextStatus = cmp > 0 ? "update-available" : "up-to-date";
        setUpdateState({
          status: nextStatus,
          checkedAt: new Date().toISOString(),
          latestRelease: latest,
          errorMessage: null,
        });
        if (!silent) {
          showToast(
            cmp > 0
              ? `FlowLedger v${latest.version} is available on GitHub Releases.`
              : `You're up to date on FlowLedger v${APP_VERSION}.`
          );
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Could not reach GitHub Releases.";
        setUpdateState((prev) => ({
          ...prev,
          status: "offline",
          checkedAt: new Date().toISOString(),
          errorMessage: msg,
        }));
        if (!silent) {
          showToast(msg);
        }
      }
    },
    [showToast]
  );

  const handleInstallReadyUpdate = useCallback(
    async (installerPath: string, version: string | null) => {
      setUpdateInstallState((prev) => ({
        ...prev,
        phase: "installing",
        errorMessage: null,
      }));
      try {
        showToast(
          `Installing FlowLedger${version ? ` v${version}` : ""} — restarting app...`
        );
        await installDownloadedUpdate(installerPath);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Could not launch the downloaded installer.";
        setUpdateInstallState((prev) => ({
          ...prev,
          phase: "error",
          errorMessage: msg,
        }));
        showToast(msg);
      }
    },
    [showToast]
  );

  const handleDownloadAndInstallUpdate = useCallback(
    async (asset: GithubReleaseAsset, version: string) => {
      setUpdateInstallState({
        phase: "downloading",
        version,
        assetName: asset.name,
        downloadedBytes: 0,
        totalBytes: asset.size || 0,
        percent: 0,
        installerPath: null,
        errorMessage: null,
      });

      try {
        const installerPath = await downloadAppUpdate(
          asset,
          (progress) => {
            setUpdateInstallState((prev) => ({
              ...prev,
              phase:
                progress.phase === "ready"
                  ? "ready"
                  : progress.phase === "verifying"
                  ? "verifying"
                  : "downloading",
              downloadedBytes: progress.downloadedBytes,
              totalBytes: progress.totalBytes || prev.totalBytes,
              percent: progress.percent,
            }));
          },
          updateState.latestRelease?.checksumAsset
        );

        if (!installerPath) {
          setUpdateInstallState({
            ...INITIAL_UPDATE_INSTALL_STATE,
            version,
          });
          showToast(
            `Started downloading ${asset.name}. Run the installer to update.`
          );
          return;
        }

        setUpdateInstallState((prev) => ({
          ...prev,
          phase: "ready",
          percent: 100,
          installerPath,
        }));

        await handleInstallReadyUpdate(installerPath, version);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Update download failed. Please try again.";
        setUpdateInstallState((prev) => ({
          ...prev,
          phase: "error",
          errorMessage: msg,
        }));
        showToast(msg);
      }
    },
    [handleInstallReadyUpdate, showToast, updateState.latestRelease]
  );

  // Passive background update check + upgraded-version notice
  useEffect(() => {
    const lastSeen = getLastSeenVersion();
    if (lastSeen && compareSemver(APP_VERSION, lastSeen) > 0) {
      showToast(
        `Updated to FlowLedger v${APP_VERSION} — press Ctrl+K for Release Notes.`
      );
    }
    markCurrentVersionSeen(APP_VERSION);

    const timer = setTimeout(() => {
      checkForUpdates(true);
    }, 3000);
    return () => clearTimeout(timer);
  }, [checkForUpdates, showToast]);

  useEffect(() => {
    const basePx = Math.round(((16 * uiScale) / 100) * 10) / 10;
    document.documentElement.style.fontSize = `${basePx}px`;
  }, [uiScale]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("app-density-compact", density === "compact");
    root.classList.toggle("app-density-comfortable", density !== "compact");
  }, [density]);

  useEffect(() => {
    const onResize = () => setViewportPx(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const logicalViewportWidth = viewportPx / Math.max(0.5, uiScale / 100);
  const isDrawerViewport = logicalViewportWidth < 768;
  const isAutoRailViewport =
    logicalViewportWidth >= 768 && logicalViewportWidth < 1120;

  useEffect(() => {
    if (!isDrawerViewport) {
      setMobileDrawerOpen(false);
    }
    if (!isAutoRailViewport) {
      setRailExpandedOverride(false);
    }
  }, [isDrawerViewport, isAutoRailViewport]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        if (document.querySelector('[role="menu"], [data-orven-popover="true"]')) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [mobileDrawerOpen]);

  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const syncDark = () => {
      const isDark =
        theme === "dark" || (theme === "system" && mq.matches);
      root.classList.toggle("dark", isDark);
      setResolvedDark(isDark);
    };
    syncDark();
    if (theme === "system") {
      mq.addEventListener("change", syncDark);
      return () => mq.removeEventListener("change", syncDark);
    }
  }, [theme]);

  const refreshAll = useCallback(async () => {
    try {
      const data = await backendService.getSnapshot();
      const prefs = loadUiPrefs();
      data.settings.density = prefs.density;
      data.settings.theme = prefs.theme;
      setSnapshot(data);

      const status = await backendService.getAgentBridgeStatus(
        data.settings.agentApiPort || 7420
      );
      setBridgeStatus(status);

      if (
        !autoStartAttemptedRef.current &&
        data.settings.agentApiEnabled &&
        !status.running
      ) {
        autoStartAttemptedRef.current = true;
        try {
          const started = await backendService.startAgentBridge(
            data.settings.agentApiPort || 7420
          );
          setBridgeStatus(started);
        } catch {}
      }
    } catch (err) {
      console.error("[FlowLedger refreshAll]", err);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    let cancelled = false;
    const unlisteners: (() => void)[] = [];
    const inTauri = isTauriRuntime();

    if (inTauri) {
      import("@tauri-apps/api/event").then(({ listen }) => {
        listen<string>("agent-data-changed", (event) => {
          refreshAll();
          if (event.payload) {
            showToast(event.payload);
          }
        }).then((fn) => {
          if (cancelled) fn();
          else unlisteners.push(fn);
        });

        listen("focus-quick-add", () => {
          setActiveTab("dashboard");
          setTimeout(() => quickAddAmountRef.current?.focus(), 60);
        }).then((fn) => {
          if (cancelled) fn();
          else unlisteners.push(fn);
        });
      });
    }

    const pollMs = inTauri ? 15000 : 5000;
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      refreshAll();
    }, pollMs);

    const onVisibilityChange = () => {
      if (!document.hidden) refreshAll();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      for (const fn of unlisteners) fn();
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [refreshAll, showToast]);

  const runMutation = useCallback(
    async <T,>(
      op: () => Promise<T>,
      successMsg?: string | ((result: T) => string | void)
    ): Promise<T | undefined> => {
      try {
        const res = await op();
        if (typeof successMsg === "function") {
          const msg = successMsg(res);
          if (msg) showToast(msg);
        } else if (successMsg) {
          showToast(successMsg);
        }
        return res;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : String(err || "Operation failed.");
        showToast(`Error: ${msg}`);
        return undefined;
      }
    },
    [showToast]
  );

  const handleToggleDensity = useCallback(async () => {
    const nextDensity = density === "comfortable" ? "compact" : "comfortable";
    setDensity(nextDensity);
    saveUiPrefs({ density: nextDensity });
    setSnapshot((prev) =>
      prev
        ? { ...prev, settings: { ...prev.settings, density: nextDensity } }
        : prev
    );
    showToast(
      nextDensity === "compact"
        ? "Switched to Compact high-density layout"
        : "Switched to Comfortable spacious layout"
    );

    if (snapshot) {
      try {
        const updated = await backendService.updateSettings({
          ...snapshot.settings,
          density: nextDensity,
        });
        setSnapshot(updated);
      } catch {}
    }
  }, [density, snapshot, showToast]);

  const handleToggleTheme = useCallback(async () => {
    const nextTheme = resolvedDark ? "light" : "dark";
    setTheme(nextTheme);
    saveUiPrefs({ theme: nextTheme });
    setSnapshot((prev) =>
      prev
        ? { ...prev, settings: { ...prev.settings, theme: nextTheme } }
        : prev
    );

    if (snapshot) {
      try {
        const updated = await backendService.updateSettings({
          ...snapshot.settings,
          theme: nextTheme,
        });
        setSnapshot(updated);
      } catch {}
    }
  }, [resolvedDark, snapshot]);

  const handleSetUiScale = useCallback(
    (nextScale: number, silent = false) => {
      const clamped = clampUiScale(nextScale);
      if (uiScaleRef.current !== clamped) {
        uiScaleRef.current = clamped;
        setUiScale(clamped);
        saveUiPrefs({ uiScale: clamped });
      }
      if (!silent) {
        showToast(
          clamped === UI_SCALE_DEFAULT
            ? `UI Zoom reset to ${UI_SCALE_DEFAULT}%`
            : `UI Zoom set to ${clamped}%`
        );
      }
    },
    [showToast]
  );

  const handleZoomIn = useCallback(() => {
    const prev = uiScaleRef.current;
    const next = clampUiScale(prev + UI_SCALE_STEP);
    if (next !== prev) {
      uiScaleRef.current = next;
      setUiScale(next);
      saveUiPrefs({ uiScale: next });
      showToast(`UI Zoom: ${next}%`);
    } else {
      showToast(`UI Zoom is already at maximum (${UI_SCALE_MAX}%)`);
    }
  }, [showToast]);

  const handleZoomOut = useCallback(() => {
    const prev = uiScaleRef.current;
    const next = clampUiScale(prev - UI_SCALE_STEP);
    if (next !== prev) {
      uiScaleRef.current = next;
      setUiScale(next);
      saveUiPrefs({ uiScale: next });
      showToast(`UI Zoom: ${next}%`);
    } else {
      showToast(`UI Zoom is already at minimum (${UI_SCALE_MIN}%)`);
    }
  }, [showToast]);

  const handleResetUiScale = useCallback(() => {
    handleSetUiScale(UI_SCALE_DEFAULT);
  }, [handleSetUiScale]);

  const handleToggleSidebar = useCallback(() => {
    if (isDrawerViewport) {
      setMobileDrawerOpen((prev) => !prev);
      return;
    }
    if (isAutoRailViewport) {
      setRailExpandedOverride((prev) => !prev);
      return;
    }
    setSidebarCollapsed((prev) => {
      const next = !prev;
      saveUiPrefs({ sidebarCollapsed: next });
      return next;
    });
  }, [isDrawerViewport, isAutoRailViewport]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;

      const target = e.target as HTMLElement | null;
      const inInput = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable ||
            target.closest('[contenteditable="true"]'))
      );

      // Detect any open modal dialog (ExportModal, ReleaseNotesModal, ConfirmModal, Link Editor, etc.)
      const hasOpenModal = Boolean(
        document.querySelector('[role="dialog"][aria-modal="true"]')
      );
      const hasOpenMenu = Boolean(document.querySelector('[role="menu"]'));
      const mod = e.ctrlKey || e.metaKey;
      const keyLower = e.key.toLowerCase();

      if (mod && !e.shiftKey && !e.altKey && keyLower === "k") {
        // Don't stack Command Palette on top of another modal (allow Ctrl+K to close Command Palette itself)
        if (hasOpenModal && !commandPaletteOpen) return;
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      } else if (mod && !e.shiftKey && !e.altKey && keyLower === "n") {
        if (hasOpenModal || hasOpenMenu) return;
        e.preventDefault();
        setActiveTab("dashboard");
        setTimeout(() => quickAddAmountRef.current?.focus(), 50);
      } else if (
        !inInput &&
        !hasOpenModal &&
        !hasOpenMenu &&
        !mod &&
        !e.altKey &&
        e.key === "/"
      ) {
        e.preventDefault();
        setActiveTab("dashboard");
        setTimeout(() => quickAddAmountRef.current?.focus(), 50);
      } else if (mod && !e.shiftKey && !e.altKey && keyLower === "f") {
        if (hasOpenModal || hasOpenMenu) return;
        e.preventDefault();
        setActiveTab("dashboard");
        setTimeout(() => searchInputRef.current?.focus(), 50);
      } else if (mod && !e.shiftKey && !e.altKey && keyLower === "b") {
        // Never hijack Ctrl+B while editing text (e.g. bold formatting in Description & Notes) or inside an overlay
        if (inInput || hasOpenModal || hasOpenMenu) return;
        e.preventDefault();
        handleToggleSidebar();
      } else if (mod && e.shiftKey && !e.altKey && keyLower === "d") {
        if (hasOpenModal || hasOpenMenu) return;
        e.preventDefault();
        handleToggleDensity();
      } else if (
        mod &&
        !e.altKey &&
        (e.key === "+" ||
          e.key === "=" ||
          e.code === "Equal" ||
          e.code === "NumpadAdd")
      ) {
        e.preventDefault();
        handleZoomIn();
      } else if (
        mod &&
        !e.altKey &&
        (e.key === "-" ||
          e.key === "_" ||
          e.code === "Minus" ||
          e.code === "NumpadSubtract")
      ) {
        e.preventDefault();
        handleZoomOut();
      } else if (
        mod &&
        !e.altKey &&
        (e.key === "0" || e.code === "Digit0" || e.code === "Numpad0")
      ) {
        e.preventDefault();
        handleResetUiScale();
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (e.deltaY < 0) {
          handleZoomIn();
        } else if (e.deltaY > 0) {
          handleZoomOut();
        }
      }
    };

    window.addEventListener("keydown", handler);
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", handler);
      window.removeEventListener("wheel", onWheel);
    };
  }, [
    commandPaletteOpen,
    handleToggleDensity,
    handleToggleSidebar,
    handleZoomIn,
    handleZoomOut,
    handleResetUiScale,
  ]);

  // Suppress default browser right-click menu so the app behaves like a native desktop window
  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    window.addEventListener("contextmenu", onContextMenu);
    return () => window.removeEventListener("contextmenu", onContextMenu);
  }, []);

  useEffect(() => {
    saveUiPrefs({ datePreset: filters.datePreset });
  }, [filters.datePreset]);

  const filteredTransactions = useMemo(() => {
    if (!snapshot) return [];
    return filterTransactions(snapshot.transactions, filters);
  }, [snapshot, filters]);

  const periodTransactions = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.transactions.filter(
      (tx) =>
        !tx.pendingDelete &&
        matchesDatePreset(
          tx.timestamp,
          filters.datePreset,
          filters.customStartDate,
          filters.customEndDate
        )
    );
  }, [
    snapshot,
    filters.datePreset,
    filters.customStartDate,
    filters.customEndDate,
  ]);

  if (!snapshot) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#f3f4f6] dark:bg-[#08090c] text-sm text-slate-500 dark:text-zinc-400">
        <span className="flex items-center gap-2.5">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          Loading FlowLedger SQLite WAL Engine...
        </span>
      </div>
    );
  }

  const currency = snapshot.settings.defaultCurrency || "INR";
  const totalUnsettledDues = snapshot.cardDues.reduce(
    (s, d) => s + d.outstandingDue,
    0
  );
  const pendingDeletesCount = snapshot.transactions.filter(
    (t) => t.pendingDelete
  ).length;

  const handleQuickSettleCard = (due: CardDueSummary) => {
    setActiveTab("dashboard");
    const activePms = snapshot.paymentMethods.filter((pm) => pm.isActive);
    const defaultPayer =
      activePms.find(
        (pm) =>
          pm.methodGroup === "Standard" && pm.id !== due.paymentMethodId
      ) ||
      activePms.find((pm) => pm.id !== due.paymentMethodId) ||
      activePms[0];
    const settleCat =
      snapshot.categories.find((c) => c.id === "cat-settlement") ||
      snapshot.categories.find((c) => c.kind === "Both") ||
      snapshot.categories[0];
    setPrefillQuickAdd({
      txType: "BillSettlement",
      amount: due.outstandingDue,
      sourceName: `${due.paymentMethodName} Bill`,
      categoryId: settleCat ? settleCat.id : undefined,
      paymentMethodId: defaultPayer ? defaultPayer.id : undefined,
      settlesMethodId: due.paymentMethodId,
      notes: `Bill settlement for ${due.paymentMethodName}`,
    });
  };

  const handleDuplicateTransaction = (tx: Transaction) => {
    setActiveTab("dashboard");
    setPrefillQuickAdd({
      txType: tx.txType,
      amount: tx.amount,
      rawExpression: tx.rawExpression,
      sourceName: tx.sourceName,
      categoryId: tx.categoryId,
      paymentMethodId: tx.paymentMethodId,
      settlesMethodId: tx.settlesMethodId,
      notes: tx.notes,
    });
    showToast(`Loaded "${tx.sourceName}" into Quick-Add bar.`);
  };

  const handleDeleteWithUndo = async (tx: Transaction) => {
    await runMutation(async () => {
      const updated = await backendService.deleteTransaction(tx.id);
      setSnapshot(updated);
      setDeletedUndoTx(tx);
    });
  };

  const handleUndoDelete = async () => {
    if (!deletedUndoTx) return;
    await runMutation(async () => {
      const updated = await backendService.saveTransaction({
        id: deletedUndoTx.id,
        timestamp: deletedUndoTx.timestamp,
        amount: deletedUndoTx.amount,
        rawExpression: deletedUndoTx.rawExpression,
        currency: deletedUndoTx.currency,
        txType: deletedUndoTx.txType,
        sourceName: deletedUndoTx.sourceName,
        categoryId: deletedUndoTx.categoryId,
        paymentMethodId: deletedUndoTx.paymentMethodId,
        settlesMethodId: deletedUndoTx.settlesMethodId,
        subscriptionId: deletedUndoTx.subscriptionId,
        notes: deletedUndoTx.notes,
        createdBy: deletedUndoTx.createdBy,
      });
      setSnapshot(updated);
      setDeletedUndoTx(null);
    }, "Transaction restored.");
  };

  const handleStartBridge = async (port: number) => {
    await runMutation(
      async () => {
        const status = await backendService.startAgentBridge(port);
        setBridgeStatus(status);
        return status;
      },
      (status) => `AI Agent Bridge started on ${status.url}`
    );
  };

  const handleStopBridge = async () => {
    await runMutation(async () => {
      const status = await backendService.stopAgentBridge();
      setBridgeStatus(status);
    }, "AI Agent Bridge stopped.");
  };

  const handleUpdateSettings = async (newSettings: AppSettings) => {
    setDensity(newSettings.density);
    setTheme(newSettings.theme);
    saveUiPrefs({
      density: newSettings.density,
      theme: newSettings.theme,
    });
    await runMutation(async () => {
      const s = await backendService.updateSettings(newSettings);
      setSnapshot(s);
    }, "Settings saved.");
  };

  const navItems: {
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    badge?: string | number;
  }[] = [
    {
      id: "dashboard",
      label: "Dashboard & Ledger",
      icon: <LayoutDashboard className="w-4 h-4" />,
    },
    {
      id: "subscriptions",
      label: "Subscriptions",
      icon: <Repeat className="w-4 h-4" />,
      badge:
        snapshot.subscriptions.filter((s) => s.isActive).length || undefined,
    },
    {
      id: "sources",
      label: "Sources & Categories",
      icon: <FolderGit2 className="w-4 h-4" />,
      badge: snapshot.sources.filter((s) => !s.isArchived).length || undefined,
    },
    {
      id: "analytics",
      label: "Analytics & Budgets",
      icon: <BarChart3 className="w-4 h-4" />,
    },
    {
      id: "export",
      label: "Import, Export & Backup",
      icon: <Download className="w-4 h-4" />,
    },
    {
      id: "agents",
      label: "AI & Agents",
      icon: <Bot className="w-4 h-4" />,
      badge:
        pendingDeletesCount > 0
          ? `${pendingDeletesCount}!`
          : bridgeStatus.running
          ? "Live"
          : "Off",
    },
    {
      id: "settings",
      label: "Settings",
      icon: <Settings className="w-4 h-4" />,
      badge:
        updateState.status === "update-available" ? "Update" : undefined,
    },
  ];

  const isCompact = density === "compact";
  const todayFormatted = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const hasSample =
    snapshot.settings.sampleDataLoaded ||
    snapshot.transactions.some(
      (t) => t.id.startsWith("tx-sample-") || t.notes?.includes("#sample")
    );

  // 1c (Inputs / Selection Clipboard Menu) + 2d (Empty Workspace Menu)
  const handleRootContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const isEditableInput =
      target &&
      ((target.tagName === "INPUT" &&
        ![
          "checkbox",
          "radio",
          "button",
          "submit",
          "reset",
          "file",
          "color",
          "range",
        ].includes((target as HTMLInputElement).type.toLowerCase())) ||
        target.tagName === "TEXTAREA");

    if (isEditableInput) {
      const el = target as HTMLInputElement | HTMLTextAreaElement;
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      const hasSel = end > start;
      const isReadOnly = el.readOnly || el.disabled;

      openContextMenu(e, [
        {
          id: "clip-cut",
          label: "Cut",
          icon: <Scissors className="w-3.5 h-3.5" />,
          shortcut: "Ctrl+X",
          disabled: !hasSel || isReadOnly,
          onSelect: async () => {
            const selected = el.value.slice(start, end);
            try {
              await navigator.clipboard.writeText(selected);
            } catch {}
            const next = el.value.slice(0, start) + el.value.slice(end);
            setNativeInputValue(el, next);
            el.focus();
            el.setSelectionRange(start, start);
          },
        },
        {
          id: "clip-copy",
          label: "Copy",
          icon: <Copy className="w-3.5 h-3.5" />,
          shortcut: "Ctrl+C",
          disabled: !hasSel,
          onSelect: async () => {
            try {
              await navigator.clipboard.writeText(el.value.slice(start, end));
              showToast("Copied to clipboard.");
            } catch {}
          },
        },
        {
          id: "clip-paste",
          label: "Paste",
          icon: <Clipboard className="w-3.5 h-3.5" />,
          shortcut: "Ctrl+V",
          disabled: isReadOnly,
          onSelect: async () => {
            try {
              const clip = await navigator.clipboard.readText();
              const next =
                el.value.slice(0, start) + clip + el.value.slice(end);
              setNativeInputValue(el, next);
              el.focus();
              const caret = start + clip.length;
              el.setSelectionRange(caret, caret);
            } catch {
              showToast("Clipboard paste blocked — press Ctrl+V.");
            }
          },
        },
        { type: "divider" },
        {
          id: "clip-select-all",
          label: "Select All",
          icon: <TextSelect className="w-3.5 h-3.5" />,
          shortcut: "Ctrl+A",
          disabled: !el.value.length,
          onSelect: () => {
            el.focus();
            el.select();
          },
        },
      ]);
      return;
    }

    const selectedText = window.getSelection()?.toString() || "";
    if (selectedText.trim().length > 0) {
      openContextMenu(e, [
        {
          id: "sel-copy",
          label: "Copy Selected Text",
          icon: <Copy className="w-3.5 h-3.5" />,
          shortcut: "Ctrl+C",
          onSelect: async () => {
            try {
              await navigator.clipboard.writeText(selectedText);
              showToast("Copied selection to clipboard.");
            } catch {}
          },
        },
      ]);
      return;
    }

    // 2d: Simple Global Workspace Context Menu (Windows-style View submenu)
    const workspaceEntries: OrvenContextMenuEntry[] = [
      {
        id: "ws-new-tx",
        label: "New Transaction",
        icon: <Plus className="w-3.5 h-3.5" />,
        shortcut: "Ctrl+N",
        onSelect: () => {
          setActiveTab("dashboard");
          setTimeout(() => quickAddAmountRef.current?.focus(), 50);
        },
      },
      {
        id: "ws-search",
        label: "Search Ledger",
        icon: <Search className="w-3.5 h-3.5" />,
        shortcut: "Ctrl+F",
        onSelect: () => {
          setActiveTab("dashboard");
          setTimeout(() => searchInputRef.current?.focus(), 50);
        },
      },
      { type: "divider" },
      {
        id: "ws-view-group",
        label: "View",
        icon: <Rows3 className="w-3.5 h-3.5" />,
        children: [
          {
            id: "ws-sidebar",
            label: sidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar",
            icon: sidebarCollapsed ? (
              <PanelLeftOpen className="w-3.5 h-3.5" />
            ) : (
              <PanelLeftClose className="w-3.5 h-3.5" />
            ),
            shortcut: "Ctrl+B",
            onSelect: handleToggleSidebar,
          },
          {
            id: "ws-density",
            label: isCompact ? "Comfortable Density" : "Compact Density",
            icon: <Rows3 className="w-3.5 h-3.5" />,
            shortcut: "Ctrl+Shift+D",
            onSelect: handleToggleDensity,
          },
          {
            id: "ws-theme",
            label: resolvedDark ? "Light Theme" : "Dark Theme",
            icon: resolvedDark ? (
              <Sun className="w-3.5 h-3.5" />
            ) : (
              <Moon className="w-3.5 h-3.5" />
            ),
            onSelect: handleToggleTheme,
          },
          { type: "divider" },
          {
            id: "ws-zoom-in",
            label: "Zoom In",
            icon: <ZoomIn className="w-3.5 h-3.5" />,
            shortcut: "Ctrl++",
            disabled: uiScale >= UI_SCALE_MAX,
            onSelect: handleZoomIn,
          },
          {
            id: "ws-zoom-out",
            label: "Zoom Out",
            icon: <ZoomOut className="w-3.5 h-3.5" />,
            shortcut: "Ctrl+-",
            disabled: uiScale <= UI_SCALE_MIN,
            onSelect: handleZoomOut,
          },
          {
            id: "ws-zoom-reset",
            label: `Reset Zoom (${uiScale}%)`,
            icon: <RefreshCw className="w-3.5 h-3.5" />,
            shortcut: "Ctrl+0",
            disabled: uiScale === UI_SCALE_DEFAULT,
            onSelect: handleResetUiScale,
          },
        ],
      },
      {
        id: "ws-export-csv",
        label: "Export Statement...",
        icon: <Download className="w-3.5 h-3.5" />,
        onSelect: () => setExportModalOpen(true),
      },
      {
        id: "ws-sync",
        label: "Sync Now",
        icon: <RefreshCw className="w-3.5 h-3.5" />,
        onSelect: async () => {
          await refreshAll();
          showToast("Synced SQLite WAL database & mirror files.");
        },
      },
      {
        id: "ws-release-notes",
        label: "Release Notes & Updates",
        icon: <FileText className="w-3.5 h-3.5" />,
        onSelect: () => setReleaseNotesOpen(true),
      },
    ];
    openContextMenu(e, workspaceEntries);
  };

  const openAgentCardContextMenu = (e: React.MouseEvent) => {
    openContextMenu(e, [
      {
        type: "header",
        label: "AI Agent Bridge",
        sublabel: bridgeStatus.running ? `:${bridgeStatus.port}` : "Stopped",
      },
      {
        id: "agent-toggle",
        label: bridgeStatus.running ? "Stop Bridge" : "Start Bridge",
        icon: <Power className="w-3.5 h-3.5" />,
        danger: bridgeStatus.running,
        onSelect: () =>
          bridgeStatus.running
            ? handleStopBridge()
            : handleStartBridge(snapshot.settings.agentApiPort || 7420),
      },
      ...(snapshot.settings.agentApiToken
        ? [
            {
              id: "agent-copy-token",
              label: "Copy Token",
              icon: <Copy className="w-3.5 h-3.5" />,
              onSelect: async () => {
                try {
                  await navigator.clipboard.writeText(
                    snapshot.settings.agentApiToken || ""
                  );
                  showToast("Copied local Bearer token.");
                } catch {}
              },
            } as OrvenContextMenuEntry,
          ]
        : []),
      {
        id: "agent-open",
        label: "Open AI & Agents",
        icon: <Terminal className="w-3.5 h-3.5" />,
        onSelect: () => setActiveTab("agents"),
      },
    ]);
  };

  const effectiveSidebarCollapsed = isDrawerViewport
    ? false
    : isAutoRailViewport
    ? !railExpandedOverride
    : sidebarCollapsed;

  const sidebarLogicalWidth = isDrawerViewport
    ? 0
    : effectiveSidebarCollapsed
    ? isCompact
      ? 64
      : 72
    : isCompact
    ? 224
    : 256;
  const logicalMainWidth = Math.max(260, logicalViewportWidth - sidebarLogicalWidth);
  const showPeriodTabs = activeTab === "dashboard" || activeTab === "analytics";
  const periodTabsInline =
    showPeriodTabs && (hasSample ? logicalMainWidth >= 1160 : logicalMainWidth >= 1040);
  const periodTabsCompact =
    logicalMainWidth < 540 || (periodTabsInline && logicalMainWidth < 1260);

  const navigateToTab = (tab: NavTab) => {
    setActiveTab(tab);
    if (isDrawerViewport) setMobileDrawerOpen(false);
  };

  const renderSidebarContent = (collapsed: boolean) => (
    <>
      <div className="space-y-3.5">
        {/* Top Brand Lockup */}
        {collapsed ? (
          <div className="flex flex-col items-center pb-2.5 border-b border-slate-200/70 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={() => navigateToTab("dashboard")}
              title="FlowLedger — Dashboard (Ctrl+B to expand sidebar)"
              className="w-11 h-11 rounded-2xl bg-emerald-500/[0.08] dark:bg-emerald-400/[0.07] hover:bg-emerald-500/[0.14] dark:hover:bg-emerald-400/[0.12] flex items-center justify-center cursor-pointer transition-colors"
            >
              <FlowLedgerLogo
                size={34}
                className="drop-shadow-[0_4px_12px_rgba(16,185,129,0.28)]"
              />
            </button>
          </div>
        ) : (
          <div className="pb-3 border-b border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigateToTab("dashboard")}
              title="FlowLedger — Go to Dashboard"
              className="flex-1 min-w-0 group flex items-center gap-3 px-1.5 py-1 rounded-xl hover:bg-slate-100/80 dark:hover:bg-white/[0.035] transition-colors text-left cursor-pointer"
            >
              <div className="relative shrink-0 flex items-center justify-center">
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-emerald-400/20 blur-md opacity-65 group-hover:opacity-95 transition-opacity"
                />
                <FlowLedgerLogo
                  size={38}
                  className="relative drop-shadow-[0_4px_10px_rgba(16,185,129,0.22)]"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 leading-none">
                  <span className="text-lg font-bold tracking-[-0.025em] text-slate-900 dark:text-white truncate">
                    Flow
                    <span className="bg-gradient-to-r from-emerald-600 to-cyan-600 dark:from-emerald-300 dark:to-cyan-300 bg-clip-text text-transparent">
                      Ledger
                    </span>
                  </span>
                </div>
                <div className="mt-1 text-[0.6875rem] font-medium text-slate-500 dark:text-zinc-400 truncate">
                  Personal Cash-Flow
                </div>
              </div>
            </button>

            {isDrawerViewport && (
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                title="Close navigation drawer (Esc)"
                aria-label="Close navigation drawer"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Navigation Links */}
        <nav className="space-y-0.5">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateToTab(item.id)}
                title={
                  collapsed
                    ? `${item.label}${
                        item.badge !== undefined ? ` (${item.badge})` : ""
                      }`
                    : undefined
                }
                className={`w-full relative flex items-center cursor-pointer ${
                  collapsed
                    ? "justify-center p-2.5"
                    : `justify-between ${
                        isCompact
                          ? "px-2.5 py-2 text-xs"
                          : "px-3 py-2 text-[0.8125rem]"
                      }`
                } rounded-xl font-medium transition-all ${
                  active
                    ? "bg-slate-900 text-white dark:bg-white/[0.075] dark:text-white font-semibold"
                    : "text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/[0.035] hover:text-slate-900 dark:hover:text-zinc-200"
                }`}
              >
                <span
                  className={`flex items-center ${
                    collapsed ? "justify-center" : "gap-2.5 truncate"
                  }`}
                >
                  <span
                    className={
                      active
                        ? "text-emerald-400"
                        : "text-slate-400 dark:text-zinc-500"
                    }
                  >
                    {item.icon}
                  </span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[0.625rem] leading-none tabular-nums font-medium shrink-0 ${
                      item.badge === "Live" || item.badge === "Update"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                        : String(item.badge).endsWith("!")
                        ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 font-semibold"
                        : active
                        ? "bg-white/15 text-white"
                        : "bg-slate-200/70 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-400"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
                {collapsed && item.badge !== undefined && (
                  <span
                    className={`absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full ${
                      item.badge === "Live"
                        ? "bg-emerald-400"
                        : item.badge === "Off"
                        ? "bg-zinc-500"
                        : String(item.badge).endsWith("!")
                        ? "bg-rose-400"
                        : "bg-emerald-400"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Sidebar Section: Unsettled Dues + Subtle AI Agent Bridge Card */}
      <div className="space-y-2">
        {totalUnsettledDues > 0 &&
          (collapsed ? (
            <button
              type="button"
              onClick={() => {
                const highestDue = [...snapshot.cardDues].sort(
                  (a, b) => b.outstandingDue - a.outstandingDue
                )[0];
                if (highestDue && highestDue.outstandingDue > 0) {
                  handleQuickSettleCard(highestDue);
                  showToast(
                    `Pre-filled Bill Settlement for ${highestDue.paymentMethodName}`
                  );
                } else {
                  navigateToTab("dashboard");
                }
              }}
              title={`Unsettled Card Dues: ${formatCurrency(
                totalUnsettledDues,
                currency
              )} — Click to Settle`}
              className="w-full p-2.5 rounded-xl orven-card orven-glow-amber flex items-center justify-center text-amber-600 dark:text-amber-300 transition-colors hover:brightness-[0.985] dark:hover:brightness-[1.08] cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                const highestDue = [...snapshot.cardDues].sort(
                  (a, b) => b.outstandingDue - a.outstandingDue
                )[0];
                if (highestDue && highestDue.outstandingDue > 0) {
                  handleQuickSettleCard(highestDue);
                  showToast(
                    `Pre-filled Bill Settlement for ${highestDue.paymentMethodName}`
                  );
                } else {
                  navigateToTab("dashboard");
                }
                if (isDrawerViewport) setMobileDrawerOpen(false);
              }}
              className="w-full p-3 rounded-xl orven-card orven-glow-amber text-left transition-colors hover:brightness-[0.985] dark:hover:brightness-[1.08] cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs font-medium text-amber-600 dark:text-amber-300 gap-2">
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  <CreditCard className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Unsettled Card Dues</span>
                </span>
                <span className="text-[0.625rem] leading-none px-1.5 py-1 rounded-md bg-amber-500/15 font-semibold shrink-0">
                  Settle
                </span>
              </div>
              <div className="tabular-nums font-bold text-sm text-slate-900 dark:text-white mt-1">
                {formatCurrency(totalUnsettledDues, currency)}
              </div>
            </button>
          ))}

        {/* Bottom-Left AI Agent Bridge Card */}
        {collapsed ? (
          <div
            onContextMenu={openAgentCardContextMenu}
            className="orven-spotlight-card rounded-2xl p-2 flex flex-col items-center gap-1.5 relative overflow-hidden"
          >
            <button
              type="button"
              onClick={() => {
                navigateToTab("agents");
                showToast(
                  "AI Agent Bridge — type a natural-language entry or manage MCP below."
                );
              }}
              title="AI Agent Bridge"
              className="w-8 h-8 rounded-xl bg-slate-200/80 dark:bg-white/[0.06] flex items-center justify-center text-emerald-600 dark:text-emerald-400 cursor-pointer hover:bg-slate-300/70 dark:hover:bg-white/[0.1] transition-colors"
            >
              <Terminal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                bridgeStatus.running
                  ? handleStopBridge()
                  : handleStartBridge(snapshot.settings.agentApiPort || 7420)
              }
              title={
                bridgeStatus.running
                  ? `Bridge Live on 127.0.0.1:${bridgeStatus.port} — Click to Stop`
                  : "Start AI Agent HTTP Bridge"
              }
              className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                bridgeStatus.running
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                  : "orven-btn-glass text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Power className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div
            onContextMenu={openAgentCardContextMenu}
            className="orven-spotlight-card rounded-2xl p-3 space-y-2.5 relative overflow-hidden"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <Terminal className="w-4 h-4" />
              </div>
              <div className="min-w-0 text-left">
                <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <span className="truncate">AI Agent Bridge</span>
                  {bridgeStatus.running && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                  )}
                </div>
                <div className="text-[0.6875rem] text-slate-500 dark:text-zinc-400 truncate">
                  {bridgeStatus.running
                    ? `Live on 127.0.0.1:${bridgeStatus.port}`
                    : "Antigravity · Claude · Hermes"}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <ActionButton
                variant="glass"
                size="sm"
                title="Open AI & Agents Bridge (MCP setup, local HTTP API & audit log)"
                onClick={() => {
                  navigateToTab("agents");
                  showToast(
                    "AI Agent Bridge — type a natural-language entry or manage MCP below."
                  );
                }}
                className="flex-1 min-w-0"
              >
                <span className="truncate">Ask Agent</span>
              </ActionButton>
              <button
                type="button"
                onClick={() =>
                  bridgeStatus.running
                    ? handleStopBridge()
                    : handleStartBridge(snapshot.settings.agentApiPort || 7420)
                }
                title={
                  bridgeStatus.running
                    ? "Stop AI Agent HTTP Bridge"
                    : "Start AI Agent HTTP Bridge"
                }
                aria-label={
                  bridgeStatus.running
                    ? "Stop AI Agent HTTP Bridge"
                    : "Start AI Agent HTTP Bridge"
                }
                className={`h-8 w-8 shrink-0 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                  bridgeStatus.running
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                    : "orven-btn-glass text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Power className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );

  const periodTabsNode = showPeriodTabs ? (
    <SegmentedTabs
      size="xs"
      scrollable
      compact={periodTabsCompact}
      value={filters.datePreset}
      onChange={(preset) => {
        setFilters((prev) => ({ ...prev, datePreset: preset }));
        saveUiPrefs({ datePreset: preset });
      }}
      options={DATE_RANGE_PRESET_OPTIONS.map((p) => ({
        value: p.value,
        label: p.pillLabel,
        shortLabel: p.value === "all" ? "All" : p.shortLabel,
        title: p.pillLabel,
      }))}
      ariaLabel="Select cash-flow time period"
    />
  ) : null;

  const syncedTxCount = snapshot.transactions.filter(
    (t) => !t.pendingDelete
  ).length;

  return (
    <div
      onContextMenu={handleRootContextMenu}
      className={`h-screen overflow-hidden flex bg-[#f7f8fa] dark:bg-[#090b0f] text-slate-900 dark:text-[#f1f3f7] ${
        isCompact ? "app-density-compact" : "app-density-comfortable"
      }`}
    >
      {/* Adaptive Sidebar: Persistent Rail/Panel on >=768 logical px, Slide-Over Drawer on narrow screens */}
      {isDrawerViewport ? (
        mobileDrawerOpen && (
          <div className="fixed inset-0 z-40 flex">
            <div
              aria-hidden="true"
              onClick={() => setMobileDrawerOpen(false)}
              className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            />
            <aside
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              className="relative z-10 w-[min(17rem,84vw)] p-3.5 h-full overflow-y-auto overflow-x-hidden border-r border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0d0f14] flex flex-col justify-between gap-3 shadow-2xl"
            >
              {renderSidebarContent(false)}
            </aside>
          </div>
        )
      ) : (
        <aside
          className={`${
            effectiveSidebarCollapsed
              ? isCompact
                ? "w-16 p-2"
                : "w-[4.5rem] p-2.5"
              : isCompact
              ? "w-56 p-3"
              : "w-64 p-3.5"
          } shrink-0 h-full overflow-y-auto overflow-x-hidden border-r border-slate-200/80 dark:border-white/[0.065] bg-white dark:bg-[#0d0f14] flex flex-col justify-between gap-3 transition-all duration-200`}
        >
          {renderSidebarContent(effectiveSidebarCollapsed)}
        </aside>
      )}

      {/* Edge-to-Edge Main Content Canvas */}
      <div className="flex-1 h-full flex flex-col min-w-0 bg-[#f7f8fa] dark:bg-[#090b0f] overflow-hidden">
        {/* Adaptive Top Workspace Header (Always stays compact & single-row per strip) */}
        <header className="fl-header-bar shrink-0 border-b border-slate-200/80 dark:border-white/[0.055] z-20 backdrop-blur-md bg-white/90 dark:bg-[#0b0d12]/90">
          <div
            className={`${
              isCompact
                ? "min-h-[3rem] px-3 sm:px-4 py-1.5"
                : "min-h-[3.35rem] px-3.5 sm:px-5 py-2"
            } flex items-center justify-between gap-2`}
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={handleToggleSidebar}
                title={
                  isDrawerViewport
                    ? mobileDrawerOpen
                      ? "Close Menu (Ctrl+B)"
                      : "Open Menu (Ctrl+B)"
                    : effectiveSidebarCollapsed
                    ? "Expand Sidebar (Ctrl+B)"
                    : "Collapse Sidebar (Ctrl+B)"
                }
                aria-label={
                  isDrawerViewport
                    ? mobileDrawerOpen
                      ? "Close Menu"
                      : "Open Menu"
                    : effectiveSidebarCollapsed
                    ? "Expand Sidebar"
                    : "Collapse Sidebar"
                }
                className="w-8 h-8 -ml-1 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
              >
                {isDrawerViewport ? (
                  <Menu className="w-4 h-4" />
                ) : effectiveSidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
              <span
                aria-hidden="true"
                className="h-4 w-px bg-slate-200 dark:bg-white/[0.08] shrink-0"
              />
              <h1 className="text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white truncate min-w-[5.5rem]">
                {navItems.find((n) => n.id === activeTab)?.label}
              </h1>
              {(periodTabsInline
                ? logicalMainWidth >= 1240
                : logicalMainWidth >= 900) && (
                <span className="text-xs text-slate-400 dark:text-zinc-500 whitespace-nowrap shrink-0">
                  · {todayFormatted}
                </span>
              )}
              <button
                type="button"
                onClick={async () => {
                  await refreshAll();
                  showToast("Synced SQLite WAL database & mirror files.");
                }}
                title={`${syncedTxCount} synced — click to force database & mirror sync`}
                className="h-6 inline-flex items-center gap-1.5 px-2 rounded-md text-[0.6875rem] leading-none font-medium whitespace-nowrap tabular-nums bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-slate-600 dark:text-zinc-300 cursor-pointer transition-colors shrink-0"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                <span>
                  {logicalMainWidth < 460
                    ? syncedTxCount
                    : `${syncedTxCount} synced`}
                </span>
              </button>
            </div>

            <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
              {periodTabsInline && periodTabsNode}

              {hasSample && (
                <ActionButton
                  variant="glass"
                  size="sm"
                  className="h-8"
                  title="Remove the bundled sample transactions"
                  onClick={async () => {
                    const s = await backendService.toggleSampleData(false);
                    setSnapshot(s);
                    showToast("Cleared sample dataset.");
                  }}
                >
                  {logicalMainWidth < 760 || periodTabsInline
                    ? "Clear Sample"
                    : "Clear Sample Data"}
                </ActionButton>
              )}

              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                title="Open Command Palette & Quick-Log (Ctrl+K)"
                aria-label="Open Command Palette (Ctrl+K)"
                className={`h-8 ${
                  logicalMainWidth < 540 ? "w-8 px-0 justify-center" : "px-2.5"
                } rounded-lg inline-flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400 bg-[#eff2f6] hover:bg-[#e4e9f0] dark:bg-white/[0.055] dark:hover:bg-white/[0.095] transition-colors cursor-pointer shrink-0`}
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                {logicalMainWidth >= 1220 && <span>Command</span>}
                {logicalMainWidth >= 540 && (
                  <kbd className="text-[0.625rem] leading-none font-mono text-slate-400 dark:text-zinc-500">
                    Ctrl+K
                  </kbd>
                )}
              </button>

              <ActionButton
                variant="glass"
                size="sm"
                onClick={handleToggleTheme}
                title={
                  resolvedDark
                    ? "Switch to Alabaster Light Theme"
                    : "Switch to Orven Obsidian Dark Theme"
                }
                aria-label="Toggle Dark / Light Theme"
                className="h-8 w-8 !p-0"
              >
                {resolvedDark ? (
                  <Sun className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                ) : (
                  <Moon className="w-3.5 h-3.5 shrink-0 text-slate-700 dark:text-zinc-300" />
                )}
              </ActionButton>

              <ActionButton
                variant="pearl"
                size="sm"
                className={`h-8 ${logicalMainWidth < 440 ? "w-8 !p-0" : ""}`}
                onClick={() => setExportModalOpen(true)}
                title="Open Filtered Statement Exporter (CSV, Excel, or Printable A4 PDF)"
                aria-label="Export"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                {logicalMainWidth >= 440 && <span>Export</span>}
              </ActionButton>
            </div>
          </div>

          {/* Dedicated Single-Line Period Bar on Narrow/Medium Workspaces */}
          {showPeriodTabs && !periodTabsInline && (
            <div
              className={`${
                isCompact ? "px-3 sm:px-4 py-1.5" : "px-3.5 sm:px-5 py-1.5"
              } border-t border-slate-200/60 dark:border-white/[0.045] flex items-center justify-between gap-2 overflow-x-auto no-scrollbar`}
            >
              {periodTabsNode}
            </div>
          )}
        </header>

        {/* Scrollable Workspace Body (Container-Query Root) */}
        <main
          ref={mainScrollRef}
          className={`fl-workspace flex-1 min-h-0 overflow-y-auto overflow-x-hidden ${
            isCompact ? "p-3 sm:p-4" : "p-3.5 sm:p-5"
          } fl-stack`}
        >
          <WorkspaceLayoutProvider
            targetRef={mainScrollRef}
            uiScale={uiScale}
          >
          {activeTab === "dashboard" && (
            <>
              <SummaryCards
                periodTransactions={periodTransactions}
                allTransactions={snapshot.transactions}
                cardDues={snapshot.cardDues}
                currency={currency}
                overallMonthlyBudget={snapshot.settings.overallMonthlyBudget}
                datePreset={filters.datePreset}
                customStartDate={filters.customStartDate}
                customEndDate={filters.customEndDate}
                onChangeDatePreset={(preset) => {
                  setFilters((prev) => ({ ...prev, datePreset: preset }));
                  saveUiPrefs({ datePreset: preset });
                }}
                onChangeCustomDates={(start, end) =>
                  setFilters((prev) => ({
                    ...prev,
                    customStartDate: start,
                    customEndDate: end,
                  }))
                }
                activeTxTypeFilter={filters.txType}
                onSelectTxTypeFilter={(txType) => {
                  setFilters((prev) => ({ ...prev, txType }));
                  showToast(
                    txType === "ALL"
                      ? "Showing all transaction types"
                      : `Filtered ledger to ${txType}`
                  );
                }}
                activePaymentMethodFilter={filters.paymentMethodId}
                onSelectPaymentMethodFilter={(pmId) =>
                  setFilters((prev) => ({ ...prev, paymentMethodId: pmId }))
                }
                onQuickSettleCard={handleQuickSettleCard}
                onOpenAnalytics={() => setActiveTab("analytics")}
                onOpenSettings={() => setActiveTab("settings")}
                onNotify={showToast}
              />

              <QuickAddBar
                sources={snapshot.sources}
                categories={snapshot.categories}
                paymentMethods={snapshot.paymentMethods}
                cardDues={snapshot.cardDues}
                defaultCurrency={currency}
                prefillData={prefillQuickAdd}
                onClearPrefill={() => setPrefillQuickAdd(null)}
                onValidationMessage={showToast}
                inputRef={quickAddAmountRef}
                onCreatePaymentMethod={async ({ name, methodGroup }) => {
                  return runMutation(
                    async () => {
                      const s = await backendService.savePaymentMethod({
                        id: null,
                        name,
                        methodGroup,
                        isActive: true,
                      });
                      setSnapshot(s);
                      return s.paymentMethods.find(
                        (p) => p.name.toLowerCase() === name.toLowerCase()
                      );
                    },
                    `Added instrument "${name}".`
                  );
                }}
                onSave={async (input) => {
                  await runMutation(
                    async () => {
                      const s = await backendService.saveTransaction(input);
                      setSnapshot(s);
                    },
                    `Saved ${formatCurrency(
                      input.amount,
                      input.currency || currency
                    )} (${input.sourceName})`
                  );
                }}
              />

              <LedgerView
                transactions={filteredTransactions}
                allTransactions={snapshot.transactions}
                sources={snapshot.sources}
                categories={snapshot.categories}
                paymentMethods={snapshot.paymentMethods}
                subscriptions={snapshot.subscriptions}
                filters={filters}
                onChangeFilters={setFilters}
                density={density}
                defaultCurrency={currency}
                searchInputRef={searchInputRef}
                onUpdateTransaction={async (input) => {
                  await runMutation(async () => {
                    const s = await backendService.saveTransaction(input);
                    setSnapshot(s);
                  }, "Transaction updated.");
                }}
                onDeleteTransaction={handleDeleteWithUndo}
                onBatchDeleteTransactions={async (ids) => {
                  await runMutation(async () => {
                    const s = await backendService.batchDeleteTransactions(ids);
                    setSnapshot(s);
                  }, `Deleted ${ids.length} selected transaction(s).`);
                }}
                onBatchUpdateTransactions={async (params) => {
                  await runMutation(async () => {
                    const s = await backendService.batchUpdateTransactions(params);
                    setSnapshot(s);
                  }, `Updated ${params.ids.length} selected transaction(s).`);
                }}
                onDuplicateToQuickAdd={handleDuplicateTransaction}
                onTriggerSubscriptionNow={async (subId) => {
                  await runMutation(async () => {
                    const s = await backendService.triggerSubscriptionNow(subId);
                    setSnapshot(s);
                  }, "Recurring subscription payment logged.");
                }}
                onApproveAgentDelete={async (id) => {
                  await runMutation(async () => {
                    const s = await backendService.approveAgentDelete(id);
                    setSnapshot(s);
                  }, "Approved agent deletion.");
                }}
                onRejectAgentDelete={async (id) => {
                  await runMutation(async () => {
                    const s = await backendService.rejectAgentDelete(id);
                    setSnapshot(s);
                  }, "Kept transaction.");
                }}
                onNotify={showToast}
              />
            </>
          )}

          <Suspense
            fallback={
              <div className="py-12 flex items-center justify-center text-xs text-slate-500 dark:text-zinc-400">
                Loading view...
              </div>
            }
          >
          {activeTab === "subscriptions" && (
            <SubscriptionsView
              subscriptions={snapshot.subscriptions}
              sources={snapshot.sources}
              categories={snapshot.categories}
              paymentMethods={snapshot.paymentMethods}
              currency={currency}
              onSaveSubscription={async (sub) => {
                await runMutation(async () => {
                  const s = await backendService.saveSubscription(sub);
                  setSnapshot(s);
                }, "Recurring rule saved.");
              }}
              onDeleteSubscription={async (id) => {
                await runMutation(async () => {
                  const s = await backendService.deleteSubscription(id);
                  setSnapshot(s);
                }, "Recurring rule deleted.");
              }}
              onTriggerNow={async (id) => {
                await runMutation(async () => {
                  const s = await backendService.triggerSubscriptionNow(id);
                  setSnapshot(s);
                }, "Logged occurrence & advanced due date.");
              }}
              onNotify={showToast}
            />
          )}

          {activeTab === "sources" && (
            <SourcesCategoriesView
              sources={snapshot.sources}
              categories={snapshot.categories}
              paymentMethods={snapshot.paymentMethods}
              currency={currency}
              onRenameSource={async (id, newName, catId, pmId) => {
                await runMutation(async () => {
                  const s = await backendService.renameSource(
                    id,
                    newName,
                    catId,
                    pmId
                  );
                  setSnapshot(s);
                }, `Updated source "${newName}".`);
              }}
              onMergeSources={async (fromId, intoId) => {
                await runMutation(async () => {
                  const s = await backendService.mergeSources(fromId, intoId);
                  setSnapshot(s);
                }, "Merged duplicate sources.");
              }}
              onToggleArchiveSource={async (id, isArchived) => {
                await runMutation(async () => {
                  const s = await backendService.toggleArchiveSource(
                    id,
                    isArchived
                  );
                  setSnapshot(s);
                });
              }}
              onDeleteSource={async (id) => {
                await runMutation(async () => {
                  const s = await backendService.deleteSource(id);
                  setSnapshot(s);
                }, "Source removed.");
              }}
              onDeleteUnusedSources={async () => {
                await runMutation(async () => {
                  const s = await backendService.deleteUnusedSources();
                  setSnapshot(s);
                }, "Removed all unused (0-entry) sources.");
              }}
              onSaveCategory={async (params) => {
                await runMutation(async () => {
                  const s = await backendService.saveCategory(params);
                  setSnapshot(s);
                }, `Saved category "${params.name}".`);
              }}
              onDeleteCategory={async (id) => {
                await runMutation(async () => {
                  const s = await backendService.deleteCategory(id);
                  setSnapshot(s);
                }, "Category deleted.");
              }}
              onFilterLedgerBySource={(sourceName) => {
                setFilters((prev) => ({ ...prev, sourceName }));
                setActiveTab("dashboard");
                showToast(`Filtered ledger to "${sourceName}".`);
              }}
              onFilterLedgerByCategory={(categoryId) => {
                setFilters((prev) => ({ ...prev, categoryId }));
                setActiveTab("dashboard");
                showToast("Filtered ledger by category.");
              }}
              onNotify={showToast}
            />
          )}

          {activeTab === "analytics" && (
            <AnalyticsBudgetsView
              allTransactions={snapshot.transactions}
              categories={snapshot.categories}
              paymentMethods={snapshot.paymentMethods}
              cardDues={snapshot.cardDues}
              subscriptions={snapshot.subscriptions}
              currency={currency}
              overallMonthlyBudget={snapshot.settings.overallMonthlyBudget}
              datePreset={filters.datePreset}
              customStartDate={filters.customStartDate}
              customEndDate={filters.customEndDate}
              onChangeDatePreset={(preset) => {
                setFilters((prev) => ({ ...prev, datePreset: preset }));
                saveUiPrefs({ datePreset: preset });
              }}
              onChangeCustomDates={(start, end) =>
                setFilters((prev) => ({
                  ...prev,
                  customStartDate: start,
                  customEndDate: end,
                }))
              }
              onSaveCategoryBudget={async (cat, monthlyBudget) => {
                await runMutation(async () => {
                  const s = await backendService.saveCategory({
                    id: cat.id,
                    name: cat.name,
                    kind: cat.kind,
                    color: cat.color,
                    icon: cat.icon,
                    monthlyBudget,
                  });
                  setSnapshot(s);
                }, `Updated monthly budget for "${cat.name}".`);
              }}
              onSaveOverallBudget={async (monthlyBudget) => {
                await runMutation(async () => {
                  const s = await backendService.updateSettings({
                    ...snapshot.settings,
                    overallMonthlyBudget: monthlyBudget,
                  });
                  setSnapshot(s);
                }, "Updated overall monthly budget target.");
              }}
            />
          )}

          {activeTab === "export" && (
            <ImportExportView
              snapshot={snapshot}
              onBatchImportTransactions={async (items) => {
                await runMutation(async () => {
                  const s = await backendService.batchSaveTransactions(items);
                  setSnapshot(s);
                }, `Imported ${items.length} transactions.`);
              }}
              onRestoreBackup={async (jsonContent, mode) => {
                await runMutation(async () => {
                  const s = await backendService.restoreJsonBackup(
                    jsonContent,
                    mode
                  );
                  setSnapshot(s);
                }, `Database restored (${mode} mode).`);
              }}
              onRestoreVaultBackup={async (sourcePath, sourceKind, mode) => {
                await runMutation(async () => {
                  const s = await backendService.restoreVaultBackup(
                    sourcePath,
                    sourceKind,
                    mode
                  );
                  setSnapshot(s);
                }, `Vault restored (${mode} mode).`);
              }}
              onNotify={showToast}
            />
          )}

          {activeTab === "agents" && (
            <AiAgentsView
              snapshot={snapshot}
              bridgeStatus={bridgeStatus}
              onStartBridge={handleStartBridge}
              onStopBridge={handleStopBridge}
              onProbeBridge={async () => {
                const st = await backendService.getAgentBridgeStatus(
                  bridgeStatus.port || 7420
                );
                setBridgeStatus(st);
                if (!st.running) {
                  return `Bridge is currently stopped on port ${st.port}. Click "Start Agent Bridge" above.`;
                }
                return `Connected to ${st.url}/api/health — SQLite WAL (${
                  snapshot.transactions.length
                } transactions, ${snapshot.categories.length} categories).`;
              }}
              onToggleAutoStartBridge={async (enabled) => {
                await runMutation(async () => {
                  const s = await backendService.updateSettings({
                    ...snapshot.settings,
                    agentApiEnabled: enabled,
                  });
                  setSnapshot(s);
                });
              }}
              onBatchSaveFromAgentSimulator={async (agentName, items) => {
                await runMutation(async () => {
                  const s = await backendService.batchSaveTransactions(
                    items,
                    agentName
                  );
                  setSnapshot(s);
                }, `Logged ${items.length} entry(s) via ${agentName}.`);
              }}
              onRevertAudit={async (auditId) => {
                await runMutation(async () => {
                  const s = await backendService.revertAgentAudit(auditId);
                  setSnapshot(s);
                }, "Reverted AI agent action.");
              }}
              onApproveDelete={async (id) => {
                await runMutation(async () => {
                  const s = await backendService.approveAgentDelete(id);
                  setSnapshot(s);
                }, "Approved agent deletion.");
              }}
              onRejectDelete={async (id) => {
                await runMutation(async () => {
                  const s = await backendService.rejectAgentDelete(id);
                  setSnapshot(s);
                }, "Rejected agent deletion.");
              }}
              onExportSkillFile={(dir, md) =>
                backendService.exportSkillToPath(dir, md)
              }
            />
          )}

          {activeTab === "settings" && (
            <SettingsView
              settings={{ ...snapshot.settings, density, theme }}
              paymentMethods={snapshot.paymentMethods}
              uiScale={uiScale}
              onChangeUiScale={(nextScale) => handleSetUiScale(nextScale)}
              updateState={updateState}
              updateInstallState={updateInstallState}
              onDownloadAndInstallUpdate={handleDownloadAndInstallUpdate}
              onInstallReadyUpdate={handleInstallReadyUpdate}
              onOpenReleaseNotes={() => setReleaseNotesOpen(true)}
              onCheckForUpdates={() => checkForUpdates(false)}
              onUpdateSettings={handleUpdateSettings}
              onMigrateStorageFolder={async (newPath) => {
                await runMutation(async () => {
                  const s = await backendService.switchStorageFolder(newPath);
                  setSnapshot(s);
                  try {
                    const st = await backendService.getAgentBridgeStatus(
                      s.settings.agentApiPort || 7420
                    );
                    setBridgeStatus(st);
                  } catch {}
                }, `Switched storage folder to ${newPath}`);
              }}
              onSavePaymentMethod={async (params) => {
                await runMutation(async () => {
                  const s = await backendService.savePaymentMethod(params);
                  setSnapshot(s);
                }, `Saved payment method "${params.name}".`);
              }}
              onDeletePaymentMethod={async (id) => {
                await runMutation(async () => {
                  const s = await backendService.deletePaymentMethod(id);
                  setSnapshot(s);
                }, "Payment instrument deleted.");
              }}
              onToggleSampleData={async (enable) => {
                await runMutation(
                  async () => {
                    const s = await backendService.toggleSampleData(enable);
                    setSnapshot(s);
                  },
                  enable
                    ? "Loaded 9 sample transactions & card dues."
                    : "Cleared sample transactions."
                );
              }}
            />
          )}
          </Suspense>
          </WorkspaceLayoutProvider>
        </main>
      </div>

      {/* Command Palette (Ctrl+K) */}
      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        sources={snapshot.sources}
        paymentMethods={snapshot.paymentMethods}
        cardDues={snapshot.cardDues}
        currency={currency}
        theme={theme}
        density={density}
        uiScale={uiScale}
        bridgeRunning={bridgeStatus.running}
        onNavigate={setActiveTab}
        onQuickLog={async (input) => {
          const s = await backendService.saveTransaction(input);
          setSnapshot(s);
          showToast(
            `Logged ${formatCurrency(input.amount, input.currency || currency)} (${
              input.sourceName
            })`
          );
        }}
        onQuickSettleCard={handleQuickSettleCard}
        onFocusQuickAdd={() => {
          setActiveTab("dashboard");
          setTimeout(() => quickAddAmountRef.current?.focus(), 50);
        }}
        onFocusSearch={() => {
          setActiveTab("dashboard");
          setTimeout(() => searchInputRef.current?.focus(), 50);
        }}
        onChangeDatePreset={(preset) => {
          setFilters((prev) => ({ ...prev, datePreset: preset }));
          saveUiPrefs({ datePreset: preset });
        }}
        onToggleSidebar={handleToggleSidebar}
        onToggleDensity={handleToggleDensity}
        onToggleTheme={handleToggleTheme}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onResetUiScale={handleResetUiScale}
        onToggleBridge={() =>
          bridgeStatus.running
            ? handleStopBridge()
            : handleStartBridge(snapshot.settings.agentApiPort || 7420)
        }
        onExportCsv={() => setExportModalOpen(true)}
        onSyncNow={async () => {
          await refreshAll();
          showToast("Synced SQLite WAL database & mirror files.");
        }}
        onOpenReleaseNotes={() => setReleaseNotesOpen(true)}
        onCheckForUpdates={() => {
          setReleaseNotesOpen(true);
          checkForUpdates(false);
        }}
      />

      {/* Unified Export Statement Overlay Modal */}
      <ExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        snapshot={snapshot}
        initialFilters={filters}
        onOpenImportExportView={() => setActiveTab("export")}
        onNotify={showToast}
      />

      {/* Release Notes & Update Checker Modal */}
      {releaseNotesOpen && (
        <Suspense fallback={null}>
          <ReleaseNotesModal
            open={releaseNotesOpen}
            onClose={() => setReleaseNotesOpen(false)}
            updateState={updateState}
            updateInstallState={updateInstallState}
            onDownloadAndInstallUpdate={handleDownloadAndInstallUpdate}
            onInstallReadyUpdate={handleInstallReadyUpdate}
            onCheckForUpdates={() => checkForUpdates(false)}
          />
        </Suspense>
      )}

      {/* Floating Toast Notification */}
      {(deletedUndoTx || toastMessage) && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-3 right-3 sm:bottom-5 sm:right-5 z-50 flex items-center gap-3 max-w-[min(32rem,calc(100vw-1.5rem))] pl-3.5 sm:pl-4 pr-2 py-2 rounded-2xl orven-card text-xs sm:text-sm font-medium shadow-2xl"
        >
          <span className="min-w-0 break-words text-slate-800 dark:text-zinc-100">
            {deletedUndoTx
              ? `Deleted "${deletedUndoTx.sourceName}" (${formatCurrency(
                  deletedUndoTx.amount,
                  deletedUndoTx.currency
                )})`
              : toastMessage}
          </span>
          {deletedUndoTx && (
            <ActionButton
              variant="pearl"
              size="sm"
              onClick={handleUndoDelete}
            >
              <Undo2 className="w-3.5 h-3.5" />
              Undo
            </ActionButton>
          )}
          <button
            type="button"
            onClick={() => {
              setDeletedUndoTx(null);
              setToastMessage(null);
            }}
            title="Dismiss"
            aria-label="Dismiss notification"
            className="shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
export default App;
