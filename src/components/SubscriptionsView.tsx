import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BellRing,
  Calendar,
  Check,
  Copy,
  Edit3,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  Category,
  PaymentMethod,
  Source,
  SubscriptionFrequency,
  SubscriptionMode,
  SubscriptionRule,
} from "../types";
import { formatCurrency, getTodayDateString } from "../utils/formatters";
import {
  ActionButton,
  ConfirmModal,
  EmptyStateBox,
  IconActionButton,
  KpiCardHeader,
  OrvenDatePicker,
  OrvenInput,
  OrvenMarkdownInput,
  OrvenMarkdownText,
  OrvenSelect,
  SegmentedMeter,
  StatusPill,
  SurfaceCard,
  TrendBadge,
  useContextMenu,
  useWorkspaceLayout,
} from "./ui/OrvenUI";

interface SubscriptionsViewProps {
  subscriptions: SubscriptionRule[];
  sources: Source[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  currency: string;
  onSaveSubscription: (sub: SubscriptionRule) => Promise<void>;
  onDeleteSubscription: (id: string) => Promise<void>;
  onTriggerNow: (id: string) => Promise<void>;
  onNotify?: (msg: string) => void;
}

const FREQUENCY_OPTIONS: { value: SubscriptionFrequency; label: string }[] = [
  { value: "Weekly", label: "Weekly" },
  { value: "Monthly", label: "Monthly" },
  { value: "Quarterly", label: "Quarterly" },
  { value: "Yearly", label: "Yearly" },
  { value: "CustomDays", label: "Custom interval" },
];

const MODE_OPTIONS: { value: SubscriptionMode; label: string }[] = [
  { value: "RemindConfirm", label: "Remind & confirm on dashboard" },
  { value: "AutoLog", label: "Auto-log silently on due date" },
];

export const SubscriptionsView: React.FC<SubscriptionsViewProps> = ({
  subscriptions,
  sources,
  categories,
  paymentMethods,
  currency,
  onSaveSubscription,
  onDeleteSubscription,
  onTriggerNow,
  onNotify,
}) => {
  const { openContextMenu } = useContextMenu();
  const { isNarrow } = useWorkspaceLayout();
  const [editingId, setEditingId] = useState<string>("");
  const [editingIsActive, setEditingIsActive] = useState<boolean>(true);
  const [sourceName, setSourceName] = useState("");
  const [categoryId, setCategoryId] = useState("cat-subs");
  const [paymentMethodId, setPaymentMethodId] = useState("pm-upi");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState<SubscriptionFrequency>("Monthly");
  const [customDays, setCustomDays] = useState(30);
  const [nextDueDate, setNextDueDate] = useState(getTodayDateString());
  const [mode, setMode] = useState<SubscriptionMode>("RemindConfirm");
  const [notes, setNotes] = useState("");
  const [formMsg, setFormMsg] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState<boolean>(true);

  const [pendingDeleteSub, setPendingDeleteSub] =
    useState<SubscriptionRule | null>(null);

  const categoryOptions = categories.map((c) => ({
    value: c.id,
    label: c.name,
    dotColor: c.color,
  }));

  const paymentMethodOptions = paymentMethods.map((p) => ({
    value: p.id,
    label: p.name,
  }));

  const activeSubs = subscriptions.filter((s) => s.isActive);
  const monthlyBurnRate = activeSubs.reduce((sum, s) => {
    const mult =
      s.frequency === "Weekly"
        ? 4.33
        : s.frequency === "Quarterly"
        ? 1 / 3
        : s.frequency === "Yearly"
        ? 1 / 12
        : s.frequency === "CustomDays"
        ? 30 / Math.max(1, s.customIntervalDays || 30)
        : 1;
    return sum + s.amount * mult;
  }, 0);

  const resetForm = () => {
    setEditingId("");
    setEditingIsActive(true);
    setSourceName("");
    setAmount("");
    setNotes("");
    setFrequency("Monthly");
    setCustomDays(30);
    setNextDueDate(getTodayDateString());
    setMode("RemindConfirm");
  };

  const startEditSubscription = (sub: SubscriptionRule) => {
    setEditingId(sub.id);
    setEditingIsActive(sub.isActive);
    setSourceName(sub.sourceName);
    setCategoryId(sub.categoryId || "cat-subs");
    setPaymentMethodId(sub.paymentMethodId || "pm-upi");
    setAmount(String(sub.amount));
    setFrequency(sub.frequency);
    setCustomDays(sub.customIntervalDays || 30);
    setNextDueDate(sub.nextDueDate);
    setMode(sub.mode);
    setNotes(sub.notes || "");
  };

  const handleAddOrUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!sourceName.trim() || !Number.isFinite(num) || num <= 0) {
      setFormMsg(
        "Please enter both a service/payee name (e.g. Streaming Plan) and a valid amount."
      );
      setTimeout(() => setFormMsg(null), 3500);
      return;
    }
    setFormMsg(null);

    const cat = categories.find((c) => c.id === categoryId);
    const pm = paymentMethods.find((p) => p.id === paymentMethodId);

    await onSaveSubscription({
      id: editingId,
      sourceId: null,
      sourceName: sourceName.trim(),
      categoryId,
      categoryName: cat?.name || "Subscriptions",
      paymentMethodId,
      paymentMethodName: pm?.name || "UPI",
      amount: num,
      frequency,
      customIntervalDays: frequency === "CustomDays" ? customDays : null,
      nextDueDate,
      mode,
      isActive: editingId ? editingIsActive : true,
      notes: notes.trim(),
    });

    resetForm();
  };

  return (
    <div className="fl-stack">
      {/* Top 3 KPI Cards */}
      <div className="fl-grid-kpi-3 fl-grid-gap">
        <SurfaceCard kpi glow={monthlyBurnRate > 0 ? "emerald" : "none"}>
          <KpiCardHeader
            title="Normalized monthly burn"
            tooltip="Estimated monthly recurring commitment across all active subscriptions"
          />
          <div className="my-2 fl-metric font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
            {formatCurrency(monthlyBurnRate, currency)}
            <span className="text-sm font-normal text-slate-400 dark:text-zinc-500">
              {" "}
              / mo
            </span>
          </div>
          <SegmentedMeter
            percent={Math.min(100, (monthlyBurnRate / 25000) * 100)}
            segments={24}
            tone="emerald"
            label={`${activeSubs.length} active`}
          />
        </SurfaceCard>

        <SurfaceCard kpi>
          <KpiCardHeader
            title="Active recurring rules"
            tooltip="Subscriptions and recurring bills currently scheduled"
          />
          <div className="my-2 fl-metric font-bold tabular-nums text-slate-900 dark:text-white">
            {activeSubs.length}
          </div>
          <TrendBadge
            direction={activeSubs.length > 0 ? "up" : "neutral"}
            positiveIsGood={true}
            text={`${
              activeSubs.filter((s) => s.mode === "AutoLog").length
            } auto-log`}
            subtext={`· ${
              activeSubs.filter((s) => s.mode === "RemindConfirm").length
            } remind & confirm`}
          />
        </SurfaceCard>

        <SurfaceCard kpi className="fl-span-full-md">
          <KpiCardHeader
            title="Annualized projection"
            tooltip="12-month projected cash-flow commitment"
          />
          <div className="my-2 fl-metric font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
            {formatCurrency(monthlyBurnRate * 12, currency)}
            <span className="text-sm font-normal text-slate-400 dark:text-zinc-500">
              {" "}
              / yr
            </span>
          </div>
          <TrendBadge
            direction="neutral"
            text="12-month horizon"
            subtext="fixed commitment"
          />
        </SurfaceCard>
      </div>

      {/* Add / Edit Recurring Rule Form */}
      <form onSubmit={handleAddOrUpdate}>
        <SurfaceCard className="space-y-3.5">
          <div className="text-[0.9375rem] font-semibold tracking-tight text-slate-900 dark:text-white flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <span className="flex items-center gap-2 min-w-0">
              <Repeat className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              {editingId
                ? `Edit Recurring Rule: ${sourceName}`
                : "Add Recurring Subscription or Bill Rule"}
            </span>
            {formMsg && (
              <span
                role="alert"
                className="text-xs font-medium text-amber-600 dark:text-amber-400"
              >
                {formMsg}
              </span>
            )}
          </div>

          <div className="fl-grid-form-12 gap-3 items-end">
            <div className="fl-form-col-3 min-w-0">
              <label className="block fl-label font-medium text-slate-600 dark:text-zinc-300 mb-1.5 truncate">
                Service or payee
              </label>
              <OrvenInput
                type="text"
                list="sub-sources-list"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                onClear={() => setSourceName("")}
                clearTitle="Clear service or payee"
                placeholder="Streaming Plan, House Rent, Fiber Internet..."
              />
              <datalist id="sub-sources-list">
                {sources.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </div>

            <div className="fl-form-col-2 min-w-0">
              <label className="block fl-label font-medium text-slate-600 dark:text-zinc-300 mb-1.5 truncate">
                Amount
              </label>
              <OrvenInput
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                onClear={() => setAmount("")}
                clearTitle="Clear amount"
                placeholder="649.00"
                className="tabular-nums"
              />
            </div>

            <div className="fl-form-col-3 min-w-0">
              <label className="block fl-label font-medium text-slate-600 dark:text-zinc-300 mb-1.5 truncate">
                Category
              </label>
              <OrvenSelect
                value={categoryId}
                onChange={setCategoryId}
                options={categoryOptions}
              />
            </div>

            <div className="fl-form-col-2 min-w-0">
              <label className="block fl-label font-medium text-slate-600 dark:text-zinc-300 mb-1.5 truncate">
                Payment instrument
              </label>
              <OrvenSelect
                value={paymentMethodId}
                onChange={setPaymentMethodId}
                options={paymentMethodOptions}
              />
            </div>

            <div className="fl-form-col-2 min-w-0">
              <label className="block fl-label font-medium text-slate-600 dark:text-zinc-300 mb-1.5 truncate">
                Next due date
              </label>
              <OrvenDatePicker
                value={nextDueDate}
                onChange={setNextDueDate}
                align="right"
                ariaLabel="Next due date"
              />
            </div>
          </div>

          <div className="fl-grid-form-12 gap-3 items-end pt-1">
            <div className="fl-form-col-2 min-w-0">
              <label className="block fl-label font-medium text-slate-600 dark:text-zinc-300 mb-1.5 truncate">
                Frequency
              </label>
              <OrvenSelect
                value={frequency}
                onChange={(val) => setFrequency(val as SubscriptionFrequency)}
                options={FREQUENCY_OPTIONS}
              />
            </div>

            {frequency === "CustomDays" && (
              <div className="fl-form-col-2 min-w-0">
                <label className="block fl-label font-medium text-slate-600 dark:text-zinc-300 mb-1.5 truncate">
                  Interval (days)
                </label>
                <input
                  type="number"
                  min={1}
                  value={customDays}
                  onChange={(e) => setCustomDays(Number(e.target.value) || 30)}
                  className="fl-input w-full px-3 rounded-xl orven-input tabular-nums"
                />
              </div>
            )}

            <div className="fl-form-col-4 min-w-0">
              <label className="block fl-label font-medium text-slate-600 dark:text-zinc-300 mb-1.5 truncate">
                Due date behavior
              </label>
              <OrvenSelect
                value={mode}
                onChange={(val) => setMode(val as SubscriptionMode)}
                options={MODE_OPTIONS}
              />
            </div>

            <div
              className={
                frequency === "CustomDays"
                  ? "fl-form-span-2-sm fl-form-col-4 min-w-0"
                  : "fl-form-span-2-sm fl-form-col-6 min-w-0"
              }
            >
              <label className="block fl-label font-medium text-slate-600 dark:text-zinc-300 mb-1.5">
                Note (optional)
              </label>
              <div className="flex flex-wrap items-end gap-2">
                <OrvenMarkdownInput
                  value={notes}
                  onChange={setNotes}
                  onClear={() => setNotes("")}
                  showToolbar
                  ariaLabel="Subscription note"
                  placeholder="Optional note (Ctrl+B bold, paste URL onto text)..."
                  className="flex-1 min-w-[12rem]"
                />
                {(editingId ||
                  sourceName.trim() !== "" ||
                  amount.trim() !== "" ||
                  notes.trim() !== "") && (
                  <ActionButton
                    type="button"
                    variant="glass"
                    size="lg"
                    onClick={resetForm}
                    title={editingId ? "Cancel edit" : "Clear form"}
                    aria-label={editingId ? "Cancel edit" : "Clear form"}
                    className="!px-3 shrink-0"
                  >
                    {editingId ? (
                      <X className="w-4 h-4" />
                    ) : (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Clear</span>
                      </>
                    )}
                  </ActionButton>
                )}
                <ActionButton
                  type="submit"
                  variant="pearl"
                  size="lg"
                  title={
                    editingId
                      ? "Save changes to this recurring rule (Enter)"
                      : "Create new recurring subscription or bill rule (Enter)"
                  }
                  className="shrink-0 whitespace-nowrap"
                >
                  {editingId ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Update Rule</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Save Rule</span>
                    </>
                  )}
                </ActionButton>
              </div>
            </div>
          </div>
        </SurfaceCard>
      </form>

      {/* Subscriptions Table (Desktop) / Stacked Cards (Narrow Workspaces) */}
      <SurfaceCard noPadding className="overflow-hidden">
        {isNarrow ? (
          <div className="divide-y divide-slate-200/60 dark:divide-white/[0.045]">
            {subscriptions.length > 0 && (
              <div className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400 bg-slate-50/70 dark:bg-white/[0.015]">
                <span className="font-medium">
                  {subscriptions.length} recurring{" "}
                  {subscriptions.length === 1 ? "rule" : "rules"}
                </span>
                <button
                  type="button"
                  onClick={() => setSortAsc(!sortAsc)}
                  className="inline-flex items-center gap-1 text-slate-700 dark:text-zinc-200 cursor-pointer"
                >
                  <span>Next Due</span>
                  {sortAsc ? (
                    <ArrowUp className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <ArrowDown className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  )}
                </button>
              </div>
            )}
            {subscriptions.length === 0 ? (
              <EmptyStateBox
                icon={<Repeat className="w-4 h-4" />}
                title="No recurring subscriptions configured yet"
                subtitle="Add a monthly bill, streaming subscription, or rent rule above to track normalized burn and get due-date reminders."
              />
            ) : (
              [...subscriptions]
                .sort((a, b) =>
                  sortAsc
                    ? a.nextDueDate.localeCompare(b.nextDueDate)
                    : b.nextDueDate.localeCompare(a.nextDueDate)
                )
                .map((sub) => (
                  <div
                    key={sub.id}
                    className={`p-3.5 space-y-2 ${
                      !sub.isActive ? "opacity-55" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                          {sub.sourceName}
                        </div>
                        {sub.notes && (
                          <div className="text-xs text-slate-400 dark:text-zinc-500 mt-0.5 break-words">
                            <OrvenMarkdownText
                              text={sub.notes}
                              onChangeText={(nextNotes) =>
                                onSaveSubscription({
                                  ...sub,
                                  notes: nextNotes.trim(),
                                })
                              }
                            />
                          </div>
                        )}
                        <div className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>{sub.categoryName}</span>
                          <span>·</span>
                          <span>{sub.paymentMethodName}</span>
                          <span>·</span>
                          <span>
                            {sub.frequency === "CustomDays"
                              ? `Every ${sub.customIntervalDays}d`
                              : sub.frequency}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="tabular-nums text-sm font-semibold text-slate-900 dark:text-white">
                          {formatCurrency(sub.amount, currency)}
                        </div>
                        <div className="inline-flex items-center gap-1 text-[0.6875rem] tabular-nums text-slate-400 dark:text-zinc-500">
                          <Calendar className="w-3 h-3" />
                          {sub.nextDueDate}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {sub.mode === "AutoLog" ? (
                        <StatusPill tone="emerald">
                          <Zap className="w-3 h-3" /> Auto-log
                        </StatusPill>
                      ) : (
                        <StatusPill tone="amber">
                          <BellRing className="w-3 h-3" /> Remind & confirm
                        </StatusPill>
                      )}
                      <div className="inline-flex items-center gap-1">
                        <ActionButton
                          variant="glass"
                          size="sm"
                          title="Log a transaction for this rule now and advance next due date"
                          onClick={() => onTriggerNow(sub.id)}
                        >
                          Log Now
                        </ActionButton>
                        <IconActionButton
                          variant="glass"
                          size="md"
                          onClick={() => startEditSubscription(sub)}
                          title="Edit recurring rule"
                          aria-label="Edit recurring rule"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </IconActionButton>
                        <IconActionButton
                          variant="glass"
                          size="md"
                          onClick={() =>
                            onSaveSubscription({
                              ...sub,
                              isActive: !sub.isActive,
                            })
                          }
                          title={sub.isActive ? "Pause rule" : "Resume rule"}
                          aria-label={sub.isActive ? "Pause rule" : "Resume rule"}
                        >
                          {sub.isActive ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                        </IconActionButton>
                        <IconActionButton
                          variant="danger"
                          size="md"
                          onClick={() => setPendingDeleteSub(sub)}
                          title="Delete rule"
                          aria-label="Delete rule"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </IconActionButton>
                      </div>
                    </div>
                  </div>
                ))
            )}
          </div>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-white/[0.055] text-xs font-medium text-slate-400 dark:text-zinc-500">
                <th className="fl-cell whitespace-nowrap">Service / Source</th>
                <th className="fl-cell whitespace-nowrap">Category</th>
                <th className="fl-cell whitespace-nowrap">Instrument</th>
                <th className="fl-cell whitespace-nowrap">Frequency</th>
                <th className="fl-cell whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setSortAsc(!sortAsc)}
                    aria-label={`Sort by next due date (${
                      sortAsc ? "ascending" : "descending"
                    })`}
                    className="hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer rounded text-slate-700 dark:text-zinc-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-900/35 dark:focus-visible:ring-white/35"
                  >
                    <span>Next Due</span>
                    {sortAsc ? (
                      <ArrowUp className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <ArrowDown className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </button>
                </th>
                <th className="fl-cell whitespace-nowrap">Handling</th>
                <th className="fl-cell text-right whitespace-nowrap">Amount</th>
                <th className="fl-cell text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.045]">
              {subscriptions.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyStateBox
                      icon={<Repeat className="w-4 h-4" />}
                      title="No recurring subscriptions configured yet"
                      subtitle="Add a monthly bill, streaming subscription, or rent rule above to track normalized burn and get due-date reminders."
                    />
                  </td>
                </tr>
              ) : (
                [...subscriptions]
                  .sort((a, b) =>
                    sortAsc
                      ? a.nextDueDate.localeCompare(b.nextDueDate)
                      : b.nextDueDate.localeCompare(a.nextDueDate)
                  )
                  .map((sub) => (
                    <tr
                      key={sub.id}
                      onContextMenu={(e) => {
                        const amtStr = formatCurrency(sub.amount, currency);
                        openContextMenu(e, [
                          {
                            type: "header",
                            label: sub.sourceName,
                            sublabel: amtStr,
                          },
                          {
                            id: "sub-log-now",
                            label: "Log Now",
                            icon: <Plus className="w-3.5 h-3.5" />,
                            onSelect: () => onTriggerNow(sub.id),
                          },
                          {
                            id: "sub-edit",
                            label: "Edit Rule",
                            icon: <Edit3 className="w-3.5 h-3.5" />,
                            onSelect: () => startEditSubscription(sub),
                          },
                          {
                            id: "sub-toggle-active",
                            label: sub.isActive ? "Pause" : "Resume",
                            icon: sub.isActive ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            ),
                            onSelect: () =>
                              onSaveSubscription({
                                ...sub,
                                isActive: !sub.isActive,
                              }),
                          },
                          {
                            id: "sub-copy-amount",
                            label: "Copy Amount",
                            sublabel: amtStr,
                            icon: <Copy className="w-3.5 h-3.5" />,
                            onSelect: async () => {
                              try {
                                await navigator.clipboard.writeText(amtStr);
                                onNotify?.(`Copied ${amtStr} to clipboard.`);
                              } catch {}
                            },
                          },
                          { type: "divider" },
                          {
                            id: "sub-delete",
                            label: "Delete",
                            icon: <Trash2 className="w-3.5 h-3.5" />,
                            danger: true,
                            onSelect: () => setPendingDeleteSub(sub),
                          },
                        ]);
                      }}
                      className={`${
                        !sub.isActive ? "opacity-50" : ""
                      } hover:bg-slate-50/80 dark:hover:bg-white/[0.02]`}
                    >
                      <td className="fl-cell font-semibold text-slate-900 dark:text-white">
                        <div className="max-w-[16rem] min-w-0">
                          <span
                            className="block truncate"
                            title={sub.sourceName}
                          >
                            {sub.sourceName}
                          </span>
                          {sub.notes && (
                            <div className="text-xs font-normal text-slate-400 dark:text-zinc-500 truncate mt-0.5">
                              <OrvenMarkdownText
                                text={sub.notes}
                                inline
                                onChangeText={(nextNotes) =>
                                  onSaveSubscription({
                                    ...sub,
                                    notes: nextNotes.trim(),
                                  })
                                }
                              />
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="fl-cell whitespace-nowrap text-slate-600 dark:text-zinc-300">
                        {sub.categoryName}
                      </td>
                      <td className="fl-cell whitespace-nowrap text-slate-600 dark:text-zinc-300">
                        {sub.paymentMethodName}
                      </td>
                      <td className="fl-cell whitespace-nowrap text-slate-600 dark:text-zinc-300">
                        {sub.frequency === "CustomDays"
                          ? `Every ${sub.customIntervalDays} days`
                          : sub.frequency}
                      </td>
                      <td className="fl-cell tabular-nums whitespace-nowrap text-slate-600 dark:text-zinc-300">
                        <span className="inline-flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                          {sub.nextDueDate}
                        </span>
                      </td>
                      <td className="fl-cell whitespace-nowrap">
                        {sub.mode === "AutoLog" ? (
                          <StatusPill tone="emerald">
                            <Zap className="w-3 h-3" /> Auto-log
                          </StatusPill>
                        ) : (
                          <StatusPill tone="amber">
                            <BellRing className="w-3 h-3" /> Remind & confirm
                          </StatusPill>
                        )}
                      </td>
                      <td className="fl-cell text-right tabular-nums font-semibold whitespace-nowrap text-slate-900 dark:text-white">
                        {formatCurrency(sub.amount, currency)}
                      </td>
                      <td className="fl-cell text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <ActionButton
                            variant="glass"
                            size="sm"
                            onClick={() => onTriggerNow(sub.id)}
                            title="Log this payment now"
                          >
                            Log Now
                          </ActionButton>
                          <IconActionButton
                            variant="glass"
                            size="md"
                            onClick={() => startEditSubscription(sub)}
                            title="Edit recurring rule"
                            aria-label="Edit recurring rule"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </IconActionButton>
                          <IconActionButton
                            variant="glass"
                            size="md"
                            onClick={() =>
                              onSaveSubscription({
                                ...sub,
                                isActive: !sub.isActive,
                              })
                            }
                            title={sub.isActive ? "Pause rule" : "Resume rule"}
                            aria-label={
                              sub.isActive ? "Pause rule" : "Resume rule"
                            }
                          >
                            {sub.isActive ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                          </IconActionButton>
                          <IconActionButton
                            variant="danger"
                            size="md"
                            onClick={() => setPendingDeleteSub(sub)}
                            title="Delete rule"
                            aria-label="Delete rule"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </IconActionButton>
                        </div>
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
        )}
      </SurfaceCard>

      <ConfirmModal
        open={Boolean(pendingDeleteSub)}
        title={
          pendingDeleteSub
            ? `Delete recurring rule "${pendingDeleteSub.sourceName}"?`
            : ""
        }
        description="Past transactions logged by this subscription will remain in your ledger, but future occurrences will stop."
        confirmLabel="Delete Rule"
        onConfirm={() => {
          if (pendingDeleteSub) {
            onDeleteSubscription(pendingDeleteSub.id);
          }
        }}
        onCancel={() => setPendingDeleteSub(null)}
      />
    </div>
  );
};
