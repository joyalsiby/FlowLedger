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
  Layout,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AppSettings, PaymentMethod, PaymentMethodGroup } from "../types";
import { CURRENCY_CONFIG } from "../utils/formatters";
import {
  APP_VERSION,
  UpdateCheckState,
  openExternalUrl,
} from "../utils/releaseNotes";
import {
  UI_SCALE_DEFAULT,
  UI_SCALE_MAX,
  UI_SCALE_MIN,
  UI_SCALE_PRESETS,
  UI_SCALE_STEP,
  backendService,
} from "../services/backend";
import {
  ActionButton,
  ConfirmModal,
  IconActionButton,
  OrvenInput,
  OrvenSelect,
  SectionHeader,
  StatusPill,
  SurfaceCard,
} from "./ui/OrvenUI";

interface SettingsViewProps {
  settings: AppSettings;
  paymentMethods: PaymentMethod[];
  uiScale: number;
  onSetUiScale: (scale: number, silent?: boolean) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetUiScale: () => void;
  updateState: UpdateCheckState;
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

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  paymentMethods,
  uiScale,
  onSetUiScale,
  onZoomIn,
  onZoomOut,
  onResetUiScale,
  updateState,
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

  const handleApplyMigration = async (e?: React.FormEvent) => {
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
      setMigrationStatus({ ok: true, text: "Data moved to the new folder." });
    } catch (err) {
      setMigrationStatus({
        ok: false,
        text: `Couldn't move data: ${String(err)}`,
      });
    }
  };

  const handleAddPaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPmName.trim()) {
      setPmMsg(
        "Enter an instrument or card name first (e.g. ICICI Sapphiro Card)."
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
          description="Where your expense data and backups are saved."
        />

        <form
          onSubmit={handleApplyMigration}
          className="flex flex-col sm:flex-row gap-2.5"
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
            placeholder="e.g. D:\MyExpenses"
            className="flex-1 min-w-0 fl-input px-3.5 rounded-xl orven-input font-mono"
          />
          <ActionButton
            variant="glass"
            size="lg"
            onClick={handleBrowseFolder}
            disabled={pickingFolder}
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
            className="whitespace-nowrap"
          >
            Apply
          </ActionButton>
        </form>

        {isFolderDirty && (
          <div className="text-xs text-slate-500 dark:text-zinc-400 break-all">
            Currently saved in{" "}
            <span className="font-mono text-slate-700 dark:text-zinc-300">
              {settings.storageFolder}
            </span>{" "}
            ·{" "}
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
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <OrvenInput
            type="text"
            value={newPmName}
            onChange={(e) => setNewPmName(e.target.value)}
            onClear={() => setNewPmName("")}
            clearTitle="Clear instrument name"
            placeholder="e.g. ICICI Sapphiro Card, Flipkart Pay Later, Simpl..."
            containerClassName="flex-1 min-w-0"
          />
          <OrvenSelect
            value={newPmGroup}
            onChange={(val) => setNewPmGroup(val as PaymentMethodGroup)}
            options={PM_GROUP_OPTIONS}
            className="sm:w-64 lg:w-72 shrink-0"
          />
          <ActionButton
            type="submit"
            variant="pearl"
            size="lg"
            className="shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Account</span>
          </ActionButton>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-2.5 pt-1">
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
                      size="sm"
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
                      size="sm"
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
                    className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white leading-snug break-words flex items-center gap-2"
                    title={pm.name}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isCard ? "bg-amber-400" : "bg-emerald-400"
                      }`}
                    />
                    <span className="truncate">{pm.name}</span>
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
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors mr-0.5 ${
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

      {/* 3. Currency, Monthly Budget Target, Theme, Density & UI Zoom */}
      <SurfaceCard className="space-y-4">
        <SectionHeader
          icon={<Layout className="w-4 h-4" />}
          title="Currency, Monthly Budget Target, Appearance & UI Zoom"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-3.5 items-end">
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
              Overall Monthly Budget Target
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
              Row Density (Ctrl+Shift+D)
            </label>
            <OrvenSelect
              value={settings.density}
              onChange={(val) =>
                onUpdateSettings({
                  ...settings,
                  density: val as AppSettings["density"],
                })
              }
              options={DENSITY_OPTIONS}
            />
          </div>
        </div>

        {/* UI Zoom / Upscale & Downscale Controls */}
        <div className="pt-3.5 border-t border-slate-200/70 dark:border-white/[0.06] flex flex-col xl:flex-row xl:items-center justify-between gap-3.5">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                UI Zoom & Display Scale
              </span>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold tabular-nums bg-slate-200/70 dark:bg-white/[0.07] text-slate-800 dark:text-zinc-100">
                {uiScale}%
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Upscale or downscale the entire interface ({UI_SCALE_MIN}%–
              {UI_SCALE_MAX}%). Shortcuts:{" "}
              <span className="font-mono text-slate-600 dark:text-zinc-300">
                Ctrl + / −
              </span>
              ,{" "}
              <span className="font-mono text-slate-600 dark:text-zinc-300">
                Ctrl + 0
              </span>
              , or{" "}
              <span className="font-mono text-slate-600 dark:text-zinc-300">
                Ctrl + Scroll
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Stepper + Slider */}
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-100/80 dark:bg-[#0b0e14]">
              <IconActionButton
                size="sm"
                onClick={onZoomOut}
                disabled={uiScale <= UI_SCALE_MIN}
                title="Zoom Out (Ctrl+-)"
                aria-label="Zoom out UI"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </IconActionButton>
              <input
                type="range"
                min={UI_SCALE_MIN}
                max={UI_SCALE_MAX}
                step={UI_SCALE_STEP}
                value={uiScale}
                onChange={(e) => onSetUiScale(Number(e.target.value), true)}
                aria-label="UI zoom percentage"
                className="w-28 sm:w-32 accent-emerald-500 cursor-pointer"
              />
              <IconActionButton
                size="sm"
                onClick={onZoomIn}
                disabled={uiScale >= UI_SCALE_MAX}
                title="Zoom In (Ctrl++)"
                aria-label="Zoom in UI"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </IconActionButton>
            </div>

            {/* Quick Presets */}
            <div
              role="group"
              aria-label="UI zoom presets"
              className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-slate-200/70 dark:bg-[#090b0e]"
            >
              {UI_SCALE_PRESETS.map((preset) => {
                const active = uiScale === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onSetUiScale(preset)}
                    aria-pressed={active}
                    className={`px-2 py-1 rounded-lg text-[11px] font-mono tabular-nums cursor-pointer transition-all ${
                      active
                        ? "bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)] dark:bg-[#1e222b] dark:text-white font-semibold"
                        : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                    }`}
                  >
                    {preset}%
                  </button>
                );
              })}
            </div>

            <ActionButton
              variant="glass"
              size="sm"
              onClick={onResetUiScale}
              disabled={uiScale === UI_SCALE_DEFAULT}
              title="Reset UI Zoom to 100% (Ctrl+0)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </ActionButton>
          </div>
        </div>
      </SurfaceCard>

      {/* 4. Sample Data Seeder Toggle */}
      <SurfaceCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-0.5">
          <h3 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0" />
            Sample Personal Finance Dataset
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
            Load or clear sample transactions (Swiggy, Amazon Pay Later, HDFC
            Credit Card, Rent, Salary, Bill Settlement) without affecting your
            own entries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <ActionButton
            variant="glass"
            size="md"
            onClick={() => onToggleSampleData(true)}
          >
            Load Sample Data
          </ActionButton>
          <ActionButton
            variant="glass"
            size="md"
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
              <span className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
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
                  onClick={() =>
                    openExternalUrl(
                      updateState.latestRelease!.setupExeAsset?.downloadUrl ||
                        updateState.latestRelease!.htmlUrl
                    )
                  }
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    Download v{updateState.latestRelease.version}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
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
              disabled={updateState.status === "checking"}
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
