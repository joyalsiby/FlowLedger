import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  CreditCard,
  Database,
  Download,
  Edit3,
  FileText,
  FolderOpen,
  HardDrive,
  Info,
  Keyboard,
  Layout,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { AppSettings, PaymentMethod, PaymentMethodGroup } from "../types";
import { CURRENCY_CONFIG } from "../utils/formatters";
import {
  APP_VERSION,
  GithubReleaseAsset,
  UpdateCheckState,
  UpdateInstallState,
  formatBytes,
  openExternalUrl,
} from "../utils/releaseNotes";
import { backendService } from "../services/backend";
import {
  ActionButton,
  ConfirmModal,
  IconActionButton,
  OrvenInput,
  OrvenSelect,
  SectionHeader,
  SegmentedMeter,
  StatusPill,
  SurfaceCard,
} from "./ui/OrvenUI";

interface SettingsViewProps {
  settings: AppSettings;
  paymentMethods: PaymentMethod[];
  uiScale: number;
  onChangeUiScale: (nextScale: number) => void;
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
  onOpenReleaseNotes: () => void;
  onCheckForUpdates: () => Promise<void>;
  onUpdateSettings: (newSettings: AppSettings) => Promise<void>;
  onMigrateStorageFolder: (newPath: string) => Promise<void>;
  onSavePaymentMethod: (params: {
    id?: string | null;
    name: string;
    methodGroup: PaymentMethodGroup;
    isActive: boolean;
  }) => Promise<void>;
  onDeletePaymentMethod: (id: string) => Promise<void>;
  onToggleSampleData: (enable: boolean) => Promise<void>;
}

const cleanPath = (p: string) => p.trim().replace(/^["']+|["']+$/g, "").trim();

const PM_GROUP_OPTIONS: { value: PaymentMethodGroup; label: string }[] = [
  {
    value: "CreditCard",
    label: "Credit Card (Tracks Unsettled Dues)",
  },
  {
    value: "PayLater",
    label: "Pay Later Account (Tracks Unsettled Dues)",
  },
  {
    value: "Standard",
    label: "Standard Method (UPI / Bank / Cash / Debit)",
  },
];

const THEME_OPTIONS = [
  { value: "dark", label: "Orven Obsidian (Dark)" },
  { value: "light", label: "Alabaster (Light)" },
  { value: "system", label: "System Default" },
];

const DENSITY_OPTIONS = [
  { value: "comfortable", label: "Comfortable (Spacious)" },
  { value: "compact", label: "Compact (High-Density)" },
];

const BASE_UI_SCALE_OPTIONS = [
  { value: "75", label: "75% (Compact)" },
  { value: "80", label: "80%" },
  { value: "85", label: "85%" },
  { value: "90", label: "90%" },
  { value: "95", label: "95%" },
  { value: "100", label: "100% (Default)" },
  { value: "105", label: "105%" },
  { value: "110", label: "110%" },
  { value: "115", label: "115%" },
  { value: "120", label: "120%" },
  { value: "125", label: "125% (Large)" },
  { value: "135", label: "135%" },
  { value: "150", label: "150% (Extra Large)" },
];

const KEYBOARD_SHORTCUTS: { label: string; keys: string }[] = [
  { label: "Global Quick-Add (Desktop)", keys: "Ctrl + Alt + E" },
  { label: "Command Palette", keys: "Ctrl + K" },
  { label: "Quick-Add Entry", keys: "Ctrl + N or /" },
  { label: "Search Ledger", keys: "Ctrl + F" },
  { label: "Toggle Row Density", keys: "Ctrl + Shift + D" },
  { label: "Toggle Sidebar (outside inputs)", keys: "Ctrl + B" },
  { label: "Bold / Italic in Notes", keys: "Ctrl + B / Ctrl + I" },
  { label: "Insert / Edit Link in Notes", keys: "Ctrl + Shift + K" },
  { label: "Zoom In / Out / Reset", keys: "Ctrl + + / - / 0" },
  { label: "Smooth Zoom", keys: "Ctrl + Scroll" },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  paymentMethods,
  uiScale,
  onChangeUiScale,
  updateState,
  updateInstallState,
  onDownloadAndInstallUpdate,
  onInstallReadyUpdate,
  onOpenReleaseNotes,
  onCheckForUpdates,
  onUpdateSettings,
  onMigrateStorageFolder,
  onSavePaymentMethod,
  onDeletePaymentMethod,
  onToggleSampleData,
}) => {
  const [folderInput, setFolderInput] = useState(settings.storageFolder);
  const [isFolderDirty, setIsFolderDirty] = useState(false);
  const [migrationStatus, setMigrationStatus] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [pickingFolder, setPickingFolder] = useState(false);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [overallBudgetInput, setOverallBudgetInput] = useState(
    settings.overallMonthlyBudget ? String(settings.overallMonthlyBudget) : ""
  );

  const [newPmName, setNewPmName] = useState("");
  const [newPmGroup, setNewPmGroup] = useState<PaymentMethodGroup>("CreditCard");
  const [pmMsg, setPmMsg] = useState<string | null>(null);

  const [editingPmId, setEditingPmId] = useState<string | null>(null);
  const [editPmName, setEditPmName] = useState("");
  const [editPmGroup, setEditPmGroup] =
    useState<PaymentMethodGroup>("Standard");

  const [pendingDeletePm, setPendingDeletePm] = useState<PaymentMethod | null>(
    null
  );

  useEffect(() => {
    if (!isFolderDirty) {
      setFolderInput(settings.storageFolder);
    }
  }, [settings.storageFolder, isFolderDirty]);

  useEffect(() => {
    setOverallBudgetInput(
      settings.overallMonthlyBudget ? String(settings.overallMonthlyBudget) : ""
    );
  }, [settings.overallMonthlyBudget]);

  const handleBrowseFolder = async () => {
    setPickingFolder(true);
    try {
      const picked = await backendService.openNativeFolderDialog(
        cleanPath(folderInput) || settings.storageFolder
      );
      if (picked) {
        setFolderInput(picked);
        setIsFolderDirty(picked !== settings.storageFolder);
      }
    } finally {
      setPickingFolder(false);
    }
  };

  const handleApplyFolderSwitch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const target = cleanPath(folderInput);
    if (!target) {
      setMigrationStatus({
        ok: false,
        text: "Enter or choose a folder first.",
      });
      folderInputRef.current?.focus();
      return;
    }
    try {
      setFolderInput(target);
      await onMigrateStorageFolder(target);
      setIsFolderDirty(false);
      setMigrationStatus({
        ok: true,
        text: "Switched active storage folder. Previous folder data remains untouched.",
      });
    } catch (err) {
      setMigrationStatus({
        ok: false,
        text: `Couldn't switch storage folder: ${String(err)}`,
      });
    }
  };

  const handleAddPaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPmName.trim()) {
      setPmMsg(
        "Enter an instrument or card name first (e.g. Rewards Credit Card)."
      );
      setTimeout(() => setPmMsg(null), 3200);
      return;
    }
    setPmMsg(null);
    await onSavePaymentMethod({
      id: null,
      name: newPmName.trim(),
      methodGroup: newPmGroup,
      isActive: true,
    });
    setNewPmName("");
  };

  const currencyOptions = Object.entries(CURRENCY_CONFIG).map(
    ([code, cfg]) => ({
      value: code,
      label: cfg.label,
    })
  );

  const uiScaleOptions = BASE_UI_SCALE_OPTIONS.some(
    (opt) => opt.value === String(uiScale)
  )
    ? BASE_UI_SCALE_OPTIONS
    : [
        ...BASE_UI_SCALE_OPTIONS,
        { value: String(uiScale), label: `${uiScale}%` },
      ].sort((a, b) => Number(a.value) - Number(b.value));

  const primaryUpdateAsset =
    updateState.latestRelease?.setupExeAsset ||
    updateState.latestRelease?.msiAsset ||
    null;
  const isUpdatingInApp =
    updateInstallState.phase === "downloading" ||
    updateInstallState.phase === "verifying" ||
    updateInstallState.phase === "installing";

  const isBudgetDirty =
    (overallBudgetInput.trim() ? Number(overallBudgetInput) : null) !==
    (settings.overallMonthlyBudget ?? null);

  return (
    <div className="fl-stack">
      {/* 1. Storage Folder */}
      <SurfaceCard className="space-y-3">
        <SectionHeader
          icon={<HardDrive className="w-4 h-4" />}
          title="Storage Folder"
          description="Active vault folder. Point to a folder with existing data to load it, or an empty folder to start fresh — your previous folder stays untouched."
        />

        <form
          onSubmit={handleApplyFolderSwitch}
          className="flex flex-wrap items-center gap-2.5"
        >
          <input
            ref={folderInputRef}
            type="text"
            value={folderInput}
            onChange={(e) => {
              const val = e.target.value.replace(/^["']+|["']+$/g, "");
              setFolderInput(val);
              setIsFolderDirty(val.trim() !== settings.storageFolder);
              setMigrationStatus(null);
            }}
            placeholder="e.g. C:\Users\You\Documents\FlowLedger"
            className="flex-1 min-w-[12.5rem] fl-input px-3.5 rounded-xl orven-input font-mono"
          />
          <div className="flex items-center gap-2 shrink-0">
            <ActionButton
              variant="glass"
              size="lg"
              onClick={handleBrowseFolder}
              disabled={pickingFolder}
              title="Choose a local or cloud-synced vault folder"
              className="whitespace-nowrap"
            >
              <FolderOpen className="w-4 h-4" />
              <span>{pickingFolder ? "Choosing..." : "Browse"}</span>
            </ActionButton>
            <ActionButton
              type="submit"
              variant={isFolderDirty ? "pearl" : "glass"}
              size="lg"
              disabled={!isFolderDirty}
              title="Switch active vault non-destructively (keeps previous folder untouched)"
              className="whitespace-nowrap"
            >
              Apply
            </ActionButton>
          </div>
        </form>

        {isFolderDirty && (
          <div className="text-xs text-slate-500 dark:text-zinc-400 break-all">
            Currently using{" "}
            <span className="font-mono text-slate-700 dark:text-zinc-300">
              {settings.storageFolder}
            </span>{" "}
            (will stay untouched) ·{" "}
            <button
              type="button"
              onClick={() => {
                setFolderInput(settings.storageFolder);
                setIsFolderDirty(false);
              }}
              className="underline hover:text-slate-900 dark:hover:text-zinc-200 cursor-pointer"
            >
              Undo
            </button>
          </div>
        )}

        {migrationStatus && (
          <div
            className={`text-xs font-medium ${
              migrationStatus.ok
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {migrationStatus.text}
          </div>
        )}
      </SurfaceCard>

      {/* 2. Payment Methods, Credit Cards & Pay Later Lines */}
      <SurfaceCard className="space-y-3.5">
        <SectionHeader
          icon={<CreditCard className="w-4 h-4" />}
          title="Payment Instruments, Credit Cards & Pay Later Accounts"
          description="Accounts marked as Credit Card or Pay Later automatically track unsettled dues (Spend minus Bill Settlements minus Refunds) with a 1-click Settle button."
          actions={
            pmMsg ? (
              <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                {pmMsg}
              </span>
            ) : undefined
          }
        />

        <form
          onSubmit={handleAddPaymentMethod}
          className="flex flex-wrap items-center gap-2.5"
        >
          <OrvenInput
            type="text"
            value={newPmName}
            onChange={(e) => setNewPmName(e.target.value)}
            onClear={() => setNewPmName("")}
            clearTitle="Clear instrument name"
            placeholder="e.g. Rewards Credit Card, Store Pay Later, Savings Bank..."
            containerClassName="flex-1 min-w-[12.5rem]"
          />
          <OrvenSelect
            value={newPmGroup}
            onChange={(val) => setNewPmGroup(val as PaymentMethodGroup)}
            options={PM_GROUP_OPTIONS}
            className="flex-1 min-w-[12.5rem] sm:flex-none sm:w-64 lg:w-72 shrink-0"
          />
          <ActionButton
            type="submit"
            variant="pearl"
            size="lg"
            title="Add a new payment method, Credit Card, or Pay Later account"
            className="shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Account</span>
          </ActionButton>
        </form>

        <div className="fl-grid-3 gap-2.5 pt-1">
          {paymentMethods.map((pm) => {
            const isEditing = editingPmId === pm.id;
            const isCard =
              pm.methodGroup === "CreditCard" || pm.methodGroup === "PayLater";
            if (isEditing) {
              return (
                <div
                  key={pm.id}
                  className="p-3 rounded-xl bg-slate-200/70 dark:bg-white/[0.06] space-y-2 text-sm"
                >
                  <input
                    type="text"
                    value={editPmName}
                    onChange={(e) => setEditPmName(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-lg orven-input text-xs"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <OrvenSelect
                      size="sm"
                      value={editPmGroup}
                      onChange={(val) =>
                        setEditPmGroup(val as PaymentMethodGroup)
                      }
                      options={[
                        { value: "Standard", label: "Standard" },
                        { value: "CreditCard", label: "Credit Card" },
                        { value: "PayLater", label: "Pay Later" },
                      ]}
                      className="flex-1"
                    />
                    <IconActionButton
                      variant="emerald"
                      size="md"
                      onClick={async () => {
                        if (editPmName.trim()) {
                          await onSavePaymentMethod({
                            id: pm.id,
                            name: editPmName.trim(),
                            methodGroup: editPmGroup,
                            isActive: pm.isActive,
                          });
                        }
                        setEditingPmId(null);
                      }}
                      title="Save changes"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </IconActionButton>
                    <IconActionButton
                      variant="glass"
                      size="md"
                      onClick={() => setEditingPmId(null)}
                      title="Cancel"
                    >
                      <X className="w-3.5 h-3.5" />
                    </IconActionButton>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={pm.id}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100/75 dark:bg-white/[0.03] hover:bg-slate-200/60 dark:hover:bg-white/[0.05] text-sm transition-all ${
                  !pm.isActive ? "opacity-55" : ""
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div
                    className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white leading-snug break-words flex items-start gap-2"
                    title={pm.name}
                  >
                    <span
                      className={`w-2 h-2 mt-1.5 rounded-full shrink-0 ${
                        isCard ? "bg-amber-400" : "bg-emerald-400"
                      }`}
                    />
                    <span className="break-words">{pm.name}</span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400 pl-4">
                    {pm.methodGroup === "CreditCard"
                      ? "Credit Card Line"
                      : pm.methodGroup === "PayLater"
                      ? "Pay Later Line"
                      : "Standard Method"}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onSavePaymentMethod({
                        id: pm.id,
                        name: pm.name,
                        methodGroup: pm.methodGroup,
                        isActive: !pm.isActive,
                      })
                    }
                    title={
                      pm.isActive
                        ? "Active — click to disable in Quick-Add"
                        : "Inactive — click to enable"
                    }
                    className={`h-7 px-2 inline-flex items-center rounded-lg text-[0.6875rem] leading-none font-medium cursor-pointer transition-colors mr-0.5 ${
                      pm.isActive
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                        : "bg-slate-200/70 dark:bg-white/[0.05] text-slate-500 dark:text-zinc-400"
                    }`}
                  >
                    {pm.isActive ? "Active" : "Off"}
                  </button>
                  <IconActionButton
                    size="sm"
                    onClick={() => {
                      setEditingPmId(pm.id);
                      setEditPmName(pm.name);
                      setEditPmGroup(pm.methodGroup);
                    }}
                    title="Edit instrument"
                    aria-label="Edit instrument"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </IconActionButton>
                  {pm.id !== "pm-upi" && (
                    <IconActionButton
                      size="sm"
                      variant="danger"
                      onClick={() => setPendingDeletePm(pm)}
                      title="Delete instrument"
                      aria-label="Delete instrument"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </IconActionButton>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </SurfaceCard>

      {/* 3. Currency, Monthly Budget Target, Theme, Density & Display Scale */}
      <SurfaceCard className="space-y-3.5">
        <SectionHeader
          icon={<Layout className="w-4 h-4" />}
          title="Currency, Budget Target, Theme & Display Scale"
        />

        <div className="fl-grid-filters-5 gap-3.5 items-end">
          <div className="min-w-0">
            <label
              className="block fl-label font-medium text-slate-600 dark:text-zinc-400 mb-1.5 truncate"
              title="Default Currency"
            >
              Default Currency
            </label>
            <OrvenSelect
              value={settings.defaultCurrency}
              onChange={(val) =>
                onUpdateSettings({
                  ...settings,
                  defaultCurrency: val,
                })
              }
              options={currencyOptions}
            />
          </div>

          <div className="min-w-0">
            <label
              className="block fl-label font-medium text-slate-600 dark:text-zinc-400 mb-1.5 truncate"
              title="Overall Monthly Budget Target"
            >
              Monthly Budget Target
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                value={overallBudgetInput}
                onChange={(e) => setOverallBudgetInput(e.target.value)}
                placeholder="50000"
                className="flex-1 w-full min-w-0 fl-input px-3 rounded-xl orven-input tabular-nums"
              />
              <ActionButton
                variant={isBudgetDirty ? "pearl" : "glass"}
                size="lg"
                title="Save overall monthly budget target"
                className="shrink-0 !px-4"
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    overallMonthlyBudget: overallBudgetInput.trim()
                      ? Number(overallBudgetInput)
                      : null,
                  })
                }
              >
                Save
              </ActionButton>
            </div>
          </div>

          <div className="min-w-0">
            <label
              className="block fl-label font-medium text-slate-600 dark:text-zinc-400 mb-1.5 truncate"
              title="Theme"
            >
              Theme
            </label>
            <OrvenSelect
              value={settings.theme}
              onChange={(val) =>
                onUpdateSettings({
                  ...settings,
                  theme: val as AppSettings["theme"],
                })
              }
              options={THEME_OPTIONS}
            />
          </div>

          <div className="min-w-0">
            <label
              className="block fl-label font-medium text-slate-600 dark:text-zinc-400 mb-1.5 truncate"
              title="Row Density (Ctrl+Shift+D)"
            >
              Row Density
            </label>
            <OrvenSelect
              value={settings.density}
              onChange={(val) =>
                onUpdateSettings({
                  ...settings,
                  density: val as AppSettings["density"],
                })
              }
              title="Switch Comfortable / Compact spacing (Ctrl+Shift+D)"
              options={DENSITY_OPTIONS}
            />
          </div>

          <div className="min-w-0 fl-span-last-sm">
            <label
              className="block fl-label font-medium text-slate-600 dark:text-zinc-400 mb-1.5 truncate"
              title="UI Zoom & Display Scale (Ctrl++, Ctrl+-, Ctrl+0, or Ctrl+Scroll)"
            >
              UI Zoom & Display Scale
            </label>
            <OrvenSelect
              value={String(uiScale)}
              onChange={(val) => onChangeUiScale(Number(val) || 100)}
              options={uiScaleOptions}
              ariaLabel="UI Zoom & Display Scale"
              title="Scale interface 75%–150% (Ctrl++, Ctrl+-, Ctrl+0, or Ctrl+Scroll)"
            />
          </div>
        </div>
      </SurfaceCard>

      {/* 3b. Keyboard Shortcuts Reference */}
      <SurfaceCard className="space-y-3">
        <SectionHeader
          icon={<Keyboard className="w-4 h-4" />}
          title="Keyboard Shortcuts"
          description="Use keyboard or scroll shortcuts anywhere in FlowLedger to navigate and scale the UI."
          actions={
            <span className="px-2 py-0.5 rounded-md text-[0.6875rem] font-sans font-medium tabular-nums bg-slate-200/70 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300">
              UI Zoom: {uiScale}%
            </span>
          }
        />

        <div className="fl-grid-3 gap-2">
          {KEYBOARD_SHORTCUTS.map((item) => (
            <div
              key={item.label}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100/75 dark:bg-white/[0.03]"
            >
              <span className="text-xs font-medium text-slate-700 dark:text-zinc-300 leading-snug">
                {item.label}
              </span>
              <span className="px-2 py-0.5 rounded-md text-[0.6875rem] font-sans font-medium text-slate-800 dark:text-zinc-100 bg-white/90 dark:bg-white/[0.07] shrink-0 whitespace-nowrap">
                {item.keys}
              </span>
            </div>
          ))}
        </div>
      </SurfaceCard>

      {/* 4. Sample Data Seeder Toggle */}
      <SurfaceCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-0.5">
          <h3 className="text-[0.9375rem] font-semibold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0" />
            Sample Personal Finance Dataset
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
            Load or clear sample transactions (Payroll, Rent, City Bistro,
            Online Store, Fresh Market, Credit Card, Pay Later, Bill Settlement)
            without affecting your own entries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <ActionButton
            variant="glass"
            size="md"
            title="Load 9 realistic sample transactions & recurring rules (removable anytime)"
            onClick={() => onToggleSampleData(true)}
          >
            Load Sample Data
          </ActionButton>
          <ActionButton
            variant="glass"
            size="md"
            title="Remove only #sample transactions and unused sample sources"
            onClick={() => onToggleSampleData(false)}
          >
            Clear Sample Data
          </ActionButton>
        </div>
      </SurfaceCard>

      {/* 5. About, Release Notes & Updates */}
      <SurfaceCard className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Info className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0" />
              <span className="text-[0.9375rem] font-semibold tracking-tight text-slate-900 dark:text-white">
                FlowLedger
              </span>
              <StatusPill tone="neutral">v{APP_VERSION}</StatusPill>
              {updateState.status === "update-available" &&
                updateState.latestRelease && (
                  <StatusPill tone="emerald" dot>
                    v{updateState.latestRelease.version} Available
                  </StatusPill>
                )}
              {updateState.status === "up-to-date" && (
                <StatusPill tone="emerald">Up to date</StatusPill>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Offline-first Personal Expense & Cash-Flow Calculator · SQLite WAL
              · Tauri v2 + React
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {updateState.status === "update-available" &&
              updateState.latestRelease && (
                <ActionButton
                  variant="pearl"
                  size="md"
                  disabled={isUpdatingInApp}
                  onClick={() => {
                    if (
                      updateInstallState.phase === "ready" &&
                      updateInstallState.installerPath
                    ) {
                      onInstallReadyUpdate(
                        updateInstallState.installerPath,
                        updateState.latestRelease!.version
                      );
                    } else if (primaryUpdateAsset) {
                      onDownloadAndInstallUpdate(
                        primaryUpdateAsset,
                        updateState.latestRelease!.version
                      );
                    } else {
                      openExternalUrl(updateState.latestRelease!.htmlUrl);
                    }
                  }}
                >
                  {isUpdatingInApp ? (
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
                      ? `Install v${updateState.latestRelease.version}`
                      : `Update to v${updateState.latestRelease.version}`}
                  </span>
                </ActionButton>
              )}
            <ActionButton
              variant="glass"
              size="md"
              onClick={onOpenReleaseNotes}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Release Notes</span>
            </ActionButton>
            <ActionButton
              variant="glass"
              size="md"
              onClick={onCheckForUpdates}
              disabled={updateState.status === "checking" || isUpdatingInApp}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  updateState.status === "checking" ? "animate-spin" : ""
                }`}
              />
              <span>
                {updateState.status === "checking"
                  ? "Checking..."
                  : "Check for Updates"}
              </span>
            </ActionButton>
          </div>
        </div>

        {/* In-App Update Download & Install Progress Bar */}
        {updateInstallState.phase !== "idle" && (
          <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-white/[0.03] space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-slate-800 dark:text-zinc-200">
                {updateInstallState.phase === "downloading"
                  ? `Downloading FlowLedger v${updateInstallState.version || ""}...`
                  : updateInstallState.phase === "verifying"
                  ? `Verifying SHA-256 checksum for FlowLedger v${updateInstallState.version || ""}...`
                  : updateInstallState.phase === "installing"
                  ? `Launching FlowLedger v${updateInstallState.version || ""} installer — closing app to finish update...`
                  : updateInstallState.phase === "ready"
                  ? `FlowLedger v${updateInstallState.version || ""} is verified and ready to install.`
                  : updateInstallState.errorMessage || "Update download failed."}
              </span>
              {updateInstallState.phase === "downloading" &&
                updateInstallState.totalBytes > 0 && (
                  <span className="tabular-nums text-slate-500 dark:text-zinc-400">
                    {formatBytes(updateInstallState.downloadedBytes)} /{" "}
                    {formatBytes(updateInstallState.totalBytes)}
                  </span>
                )}
              {updateInstallState.phase === "error" &&
                updateState.latestRelease && (
                  <button
                    type="button"
                    onClick={() =>
                      openExternalUrl(
                        primaryUpdateAsset?.downloadUrl ||
                          updateState.latestRelease!.htmlUrl
                      )
                    }
                    className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer font-medium"
                  >
                    <span>Download via Browser</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}
            </div>
            {(updateInstallState.phase === "downloading" ||
              updateInstallState.phase === "verifying" ||
              updateInstallState.phase === "ready" ||
              updateInstallState.phase === "installing") && (
              <SegmentedMeter
                percent={updateInstallState.percent}
                segments={28}
                tone="emerald"
                label={`${updateInstallState.percent}%`}
              />
            )}
          </div>
        )}

        {updateState.status === "offline" && updateState.errorMessage && (
          <div className="text-xs text-slate-500 dark:text-zinc-400">
            {updateState.errorMessage}
          </div>
        )}
      </SurfaceCard>

      <ConfirmModal
        open={Boolean(pendingDeletePm)}
        title={
          pendingDeletePm
            ? `Delete payment instrument "${pendingDeletePm.name}"?`
            : ""
        }
        description="Existing transactions using this instrument will stay in your ledger."
        confirmLabel="Delete Instrument"
        onConfirm={() => {
          if (pendingDeletePm) {
            onDeletePaymentMethod(pendingDeletePm.id);
          }
        }}
        onCancel={() => setPendingDeletePm(null)}
      />
    </div>
  );
};
