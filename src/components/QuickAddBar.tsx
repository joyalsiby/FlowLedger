import React, { useEffect, useRef, useState } from "react";
import {
  Calculator,
  Calendar,
  Check,
  ChevronDown,
  Plus,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  CardDueSummary,
  Category,
  PaymentMethod,
  PaymentMethodGroup,
  SaveTransactionInput,
  Source,
  SubscriptionFrequency,
  SubscriptionMode,
  TransactionType,
} from "../types";
import { evaluateInlineMath } from "../utils/mathEval";
import {
  CURRENCY_CONFIG,
  formatCurrency,
  getNowIsoLocal,
  getTodayDateString,
} from "../utils/formatters";
import {
  ActionButton,
  FloatingPortalPopover,
  FormulaBadge,
  OrvenDatePicker,
  OrvenDateTimePicker,
  OrvenInput,
  OrvenSelect,
  SegmentedTabs,
  SurfaceCard,
  useWorkspaceLayout,
} from "./ui/OrvenUI";

interface QuickAddBarProps {
  sources: Source[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  cardDues: CardDueSummary[];
  defaultCurrency: string;
  onSave: (input: SaveTransactionInput) => Promise<void>;
  onCreatePaymentMethod?: (params: {
    name: string;
    methodGroup: PaymentMethodGroup;
  }) => Promise<PaymentMethod | void>;
  onValidationMessage?: (msg: string) => void;
  prefillData?: Partial<SaveTransactionInput> | null;
  onClearPrefill?: () => void;
  inputRef?: React.RefObject<HTMLInputElement>;
}

const FOCUS_RING =
  "focus:outline-none focus-visible:ring-1 focus-visible:ring-slate-900/35 dark:focus-visible:ring-white/35 focus-visible:ring-offset-0";

const TX_TYPES: {
  value: TransactionType;
  label: string;
  shortLabel?: string;
  dotColor: string;
}[] = [
  { value: "Expense", label: "Expense", dotColor: "#f87171" },
  { value: "Income", label: "Income", dotColor: "#34d399" },
  { value: "OtherIn", label: "Other In", dotColor: "#2dd4bf" },
  { value: "OtherOut", label: "Other Out", dotColor: "#fbbf24" },
  {
    value: "BillSettlement",
    label: "Bill Settlement",
    shortLabel: "Settle",
    dotColor: "#38bdf8",
  },
];

const FREQUENCY_OPTIONS: { value: SubscriptionFrequency; label: string }[] = [
  { value: "Weekly", label: "Weekly" },
  { value: "Monthly", label: "Monthly" },
  { value: "Quarterly", label: "Quarterly" },
  { value: "Yearly", label: "Yearly" },
  { value: "CustomDays", label: "Custom day interval" },
];

const MODE_OPTIONS: { value: SubscriptionMode; label: string }[] = [
  { value: "RemindConfirm", label: "Remind & confirm on dashboard" },
  { value: "AutoLog", label: "Auto-log silently on due date" },
];

export const QuickAddBar: React.FC<QuickAddBarProps> = ({
  sources,
  categories,
  paymentMethods,
  cardDues,
  defaultCurrency,
  onSave,
  onCreatePaymentMethod,
  onValidationMessage,
  prefillData,
  onClearPrefill,
  inputRef,
}) => {
  const { isCompactWidth } = useWorkspaceLayout();
  const localAmountRef = useRef<HTMLInputElement>(null);
  const amountRef = inputRef || localAmountRef;
  const [amountError, setAmountError] = useState(false);

  const [timestamp, setTimestamp] = useState<string>(getNowIsoLocal());
  const [timestampManuallyEdited, setTimestampManuallyEdited] =
    useState<boolean>(false);
  const [amountInput, setAmountInput] = useState<string>("");
  const [txType, setTxType] = useState<TransactionType>("Expense");
  const [sourceName, setSourceName] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>(
    () => categories.find((c) => c.id === "cat-food")?.id || categories[0]?.id || ""
  );
  const [paymentMethodId, setPaymentMethodId] = useState<string>("pm-upi");
  const [settlesMethodId, setSettlesMethodId] = useState<string>("");
  const [currency, setCurrency] = useState<string>(defaultCurrency || "INR");
  const [notes, setNotes] = useState<string>("");
  const [autoFilledHint, setAutoFilledHint] = useState<string | null>(null);

  const [showSourceSuggestions, setShowSourceSuggestions] = useState(false);
  const sourceContainerRef = useRef<HTMLDivElement>(null);
  const [moreMethodsOpen, setMoreMethodsOpen] = useState(false);
  const moreMethodsRef = useRef<HTMLDivElement>(null);

  const [newPmOpen, setNewPmOpen] = useState(false);
  const [newPmName, setNewPmName] = useState("");
  const [newPmGroup, setNewPmGroup] = useState<PaymentMethodGroup>("Standard");
  const [isCreatingPm, setIsCreatingPm] = useState(false);
  const newPmPopoverRef = useRef<HTMLDivElement>(null);
  const newPmInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!newPmOpen) return;
    const timer = setTimeout(() => newPmInputRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [newPmOpen]);

  const handleQuickCreatePm = async () => {
    const trimmed = newPmName.trim();
    if (!trimmed) {
      newPmInputRef.current?.focus();
      onValidationMessage?.(
        "Enter an instrument name first (e.g. Rewards Credit Card, Travel Card)."
      );
      return;
    }
    if (!onCreatePaymentMethod) return;
    setIsCreatingPm(true);
    try {
      const created = await onCreatePaymentMethod({
        name: trimmed,
        methodGroup: newPmGroup,
      });
      if (created && created.id) {
        setPaymentMethodId(created.id);
      }
      setNewPmName("");
      setNewPmOpen(false);
    } finally {
      setIsCreatingPm(false);
    }
  };

  const [isRecurring, setIsRecurring] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [frequency, setFrequency] = useState<SubscriptionFrequency>("Monthly");
  const [customDays, setCustomDays] = useState<number>(30);
  const [nextDueDate, setNextDueDate] = useState<string>(getTodayDateString());
  const [subMode, setSubMode] = useState<SubscriptionMode>("RemindConfirm");

  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!prefillData) return;
    if (prefillData.txType) setTxType(prefillData.txType);
    if (prefillData.amount !== undefined) {
      setAmountInput(
        prefillData.rawExpression || String(prefillData.amount || "")
      );
    }
    if (prefillData.sourceName !== undefined)
      setSourceName(prefillData.sourceName);
    if (prefillData.categoryId) setCategoryId(prefillData.categoryId);
    if (prefillData.paymentMethodId)
      setPaymentMethodId(prefillData.paymentMethodId);
    if (prefillData.settlesMethodId !== undefined)
      setSettlesMethodId(prefillData.settlesMethodId || "");
    if (prefillData.notes !== undefined) {
      setNotes(prefillData.notes || "");
      if (prefillData.notes) setShowDetails(true);
    }
    setTimestamp(getNowIsoLocal());
    setTimestampManuallyEdited(false);
    amountRef.current?.focus();
  }, [prefillData, amountRef]);

  useEffect(() => {
    if (categories.length === 0) return;
    if (!categories.some((c) => c.id === categoryId)) {
      const preferred =
        categories.find((c) => c.id === "cat-food") || categories[0];
      if (preferred) setCategoryId(preferred.id);
    }
  }, [categories, categoryId]);

  useEffect(() => {
    setCurrency(defaultCurrency || "INR");
  }, [defaultCurrency]);

  const mathResult = evaluateInlineMath(amountInput);

  const activeSources = sources.filter((s) => !s.isArchived);
  const matchingSources = activeSources
    .filter((s) =>
      sourceName.trim()
        ? s.name.toLowerCase().includes(sourceName.trim().toLowerCase())
        : true
    )
    .slice(0, 7);

  const hasDirtyEntry =
    Boolean(prefillData) ||
    amountInput.trim() !== "" ||
    sourceName.trim() !== "" ||
    notes.trim() !== "" ||
    txType !== "Expense" ||
    isRecurring;

  const activeMethods = paymentMethods.filter((pm) => pm.isActive);

  useEffect(() => {
    if (activeMethods.length === 0) return;
    const isValid = activeMethods.some((pm) => pm.id === paymentMethodId);
    if (!isValid) {
      const preferred =
        activeMethods.find((pm) => pm.methodGroup === "Standard") ||
        activeMethods[0];
      if (preferred) setPaymentMethodId(preferred.id);
    }
  }, [activeMethods, paymentMethodId]);

  const resolveCategoryId = (
    preferredId: string,
    fallbackKind?: "Expense" | "Income" | "Both"
  ): string => {
    const exact = categories.find((c) => c.id === preferredId);
    if (exact) return exact.id;
    if (fallbackKind) {
      const byKind = categories.find((c) => c.kind === fallbackKind);
      if (byKind) return byKind.id;
    }
    return categories[0]?.id || "";
  };

  const handleResetEntry = () => {
    setAmountInput("");
    setSourceName("");
    setNotes("");
    setTxType("Expense");
    setCategoryId(resolveCategoryId("cat-food", "Expense"));
    const defaultPm =
      activeMethods.find((pm) => pm.id === "pm-upi") ||
      activeMethods.find((pm) => pm.methodGroup === "Standard") ||
      activeMethods[0];
    setPaymentMethodId(defaultPm ? defaultPm.id : "");
    setSettlesMethodId("");
    setIsRecurring(false);
    setShowDetails(false);
    setTimestamp(getNowIsoLocal());
    setTimestampManuallyEdited(false);
    setAmountError(false);
    setAutoFilledHint(null);
    onClearPrefill?.();
  };

  const creditOrPayLaterMethods = paymentMethods.filter(
    (pm) =>
      pm.isActive &&
      (pm.methodGroup === "CreditCard" || pm.methodGroup === "PayLater")
  );

  const applySourceAutoFill = (src: Source) => {
    setSourceName(src.name);
    const hintParts: string[] = [];
    if (src.defaultCategoryId) {
      setCategoryId(src.defaultCategoryId);
      if (src.defaultCategoryName) hintParts.push(src.defaultCategoryName);
    }
    if (src.lastPaymentMethodId && txType !== "BillSettlement") {
      setPaymentMethodId(src.lastPaymentMethodId);
      if (src.lastPaymentMethodName) hintParts.push(src.lastPaymentMethodName);
    }
    if (hintParts.length > 0) {
      setAutoFilledHint(`Auto-filled ${hintParts.join(" · ")}`);
      setTimeout(() => setAutoFilledHint(null), 3200);
    }
    setShowSourceSuggestions(false);
  };

  const handleSourceBlur = () => {
    setTimeout(() => {
      setShowSourceSuggestions(false);
      const exact = activeSources.find(
        (s) => s.name.toLowerCase() === sourceName.trim().toLowerCase()
      );
      if (exact) {
        if (exact.defaultCategoryId) setCategoryId(exact.defaultCategoryId);
        if (exact.lastPaymentMethodId && txType !== "BillSettlement") {
          setPaymentMethodId(exact.lastPaymentMethodId);
        }
      }
    }, 150);
  };

  const handleTxTypeChange = (newType: TransactionType) => {
    setTxType(newType);
    if (newType === "BillSettlement") {
      setCategoryId(resolveCategoryId("cat-settlement", "Both"));
      let targetCardId = settlesMethodId;
      if (!targetCardId && creditOrPayLaterMethods.length > 0) {
        const firstCard = creditOrPayLaterMethods[0];
        targetCardId = firstCard.id;
        setSettlesMethodId(firstCard.id);
        if (!sourceName.trim()) {
          setSourceName(`${firstCard.name} Bill`);
        }
      }
      const currentPmValid = activeMethods.some(
        (pm) => pm.id === paymentMethodId && pm.id !== targetCardId
      );
      if (!currentPmValid) {
        const defaultPayer =
          activeMethods.find(
            (pm) => pm.methodGroup === "Standard" && pm.id !== targetCardId
          ) ||
          activeMethods.find((pm) => pm.id !== targetCardId) ||
          activeMethods[0];
        if (defaultPayer) setPaymentMethodId(defaultPayer.id);
      }
    } else if (newType === "Income") {
      setCategoryId(resolveCategoryId("cat-salary", "Income"));
    } else if (newType === "OtherIn" || newType === "OtherOut") {
      setCategoryId(resolveCategoryId("cat-transfer", "Both"));
    } else if (newType === "Expense") {
      setCategoryId(resolveCategoryId("cat-food", "Expense"));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mathResult.isValid || mathResult.value <= 0) {
      setAmountError(true);
      setTimeout(() => setAmountError(false), 1800);
      amountRef.current?.focus();
      onValidationMessage?.(
        "Enter an amount or inline math formula first (e.g. 250 or 120 * 2)."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const finalSource =
        sourceName.trim() ||
        (txType === "BillSettlement" ? "Card Bill Settlement" : "General");

      const submitTimestamp = timestampManuallyEdited
        ? timestamp || getNowIsoLocal()
        : getNowIsoLocal();

      await onSave({
        timestamp: submitTimestamp,
        amount: mathResult.value,
        rawExpression: mathResult.hasOperators
          ? mathResult.normalizedExpr
          : null,
        currency,
        txType,
        sourceName: finalSource,
        categoryId,
        paymentMethodId,
        settlesMethodId:
          txType === "BillSettlement" ? settlesMethodId || null : null,
        notes: notes.trim(),
        createdBy: "user",
        createSubscription: isRecurring
          ? {
              frequency,
              customIntervalDays:
                frequency === "CustomDays" ? customDays : null,
              nextDueDate,
              mode: subMode,
            }
          : null,
      });

      setAmountInput("");
      setSourceName("");
      setNotes("");
      setIsRecurring(false);
      setTimestamp(getNowIsoLocal());
      setTimestampManuallyEdited(false);
      onClearPrefill?.();
      amountRef.current?.focus();
    } finally {
      setIsSubmitting(false);
    }
  };

  const availableMethods = activeMethods;
  const PINNED_PILL_IDS = [
    "pm-upi",
    "pm-cc-generic",
    "pm-pl-generic",
    "pm-debit",
    "pm-cash",
  ];
  const sortedMethodsForBar = [...availableMethods].sort((a, b) => {
    const idxA = PINNED_PILL_IDS.indexOf(a.id);
    const idxB = PINNED_PILL_IDS.indexOf(b.id);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return 0;
  });
  const pinnedMethods = sortedMethodsForBar.slice(0, 5);
  const overflowMethods = sortedMethodsForBar.slice(5);
  const selectedOverflowPm = overflowMethods.find(
    (pm) => pm.id === paymentMethodId
  );

  const selectedDue = cardDues.find(
    (d) => d.paymentMethodId === settlesMethodId
  );

  const currencySymbolOptions = Object.keys(CURRENCY_CONFIG).map((c) => ({
    value: c,
    label: CURRENCY_CONFIG[c].symbol.trim(),
    sublabel: c,
  }));

  const categoryOptions = categories.map((cat) => ({
    value: cat.id,
    label: cat.name,
    dotColor: cat.color,
  }));

  const settlesCardOptions = [
    { value: "", label: "Select card..." },
    ...creditOrPayLaterMethods.map((pm) => {
      const due = cardDues.find(
        (d) => d.paymentMethodId === pm.id
      )?.outstandingDue;
      return {
        value: pm.id,
        label: `${pm.name} (${formatCurrency(due || 0, currency)})`,
      };
    }),
  ];

  return (
    <form onSubmit={handleSubmit}>
      <SurfaceCard className="space-y-3 !py-3">
        {/* Top Row: Recessed Transaction Type Track + Uniform Payment Instrument Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedTabs
            scrollable
            compact={isCompactWidth}
            value={txType}
            onChange={handleTxTypeChange}
            options={TX_TYPES}
            ariaLabel="Transaction type"
          />

          <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
            {autoFilledHint && (
              <span
                className="inline-flex items-center gap-1 max-w-full sm:max-w-[16.25rem] px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[0.6875rem] font-medium mr-1"
                title={autoFilledHint}
              >
                <Check className="w-3 h-3 shrink-0" />
                <span className="truncate">{autoFilledHint}</span>
              </span>
            )}
            <span
              className={`text-xs font-medium mr-0.5 ${
                txType === "BillSettlement"
                  ? "text-sky-600 dark:text-sky-400"
                  : "text-slate-400 dark:text-zinc-500"
              }`}
            >
              {txType === "BillSettlement" ? "Paid from:" : "Instrument:"}
            </span>

            {pinnedMethods.map((pm) => {
              const selected = paymentMethodId === pm.id;
              const isCard =
                pm.methodGroup === "CreditCard" ||
                pm.methodGroup === "PayLater";
              return (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setPaymentMethodId(pm.id)}
                  aria-pressed={selected}
                  title={pm.name}
                  className={`inline-flex items-center gap-1.5 max-w-[10.5rem] h-8 px-2.5 rounded-lg text-xs cursor-pointer transition-all ${FOCUS_RING} ${
                    selected
                      ? "bg-slate-900 text-white font-semibold shadow-sm dark:bg-white/[0.13] dark:text-white"
                      : "bg-slate-100/80 dark:bg-white/[0.03] text-slate-600 dark:text-zinc-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-zinc-200 font-medium"
                  }`}
                >
                  {isCard && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        selected ? "bg-amber-400" : "bg-amber-400/75"
                      }`}
                    />
                  )}
                  <span className="truncate">{pm.name}</span>
                </button>
              );
            })}

            {overflowMethods.length > 0 && (
              <div ref={moreMethodsRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMoreMethodsOpen((prev) => !prev)}
                  aria-haspopup="listbox"
                  aria-expanded={moreMethodsOpen}
                  title={
                    selectedOverflowPm
                      ? `Selected: ${selectedOverflowPm.name} (${overflowMethods.length} more instruments)`
                      : `${overflowMethods.length} more instruments`
                  }
                  className={`inline-flex items-center gap-1.5 max-w-[11rem] h-8 px-2.5 rounded-lg text-xs cursor-pointer transition-all ${FOCUS_RING} ${
                    selectedOverflowPm
                      ? "bg-slate-900 text-white font-semibold shadow-sm dark:bg-white/[0.13] dark:text-white"
                      : "bg-slate-100/80 dark:bg-white/[0.03] text-slate-600 dark:text-zinc-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-zinc-200 font-medium"
                  }`}
                >
                  <span className="truncate">
                    {selectedOverflowPm
                      ? selectedOverflowPm.name
                      : `+${overflowMethods.length} more`}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                      moreMethodsOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                <FloatingPortalPopover
                  open={moreMethodsOpen}
                  anchorRef={moreMethodsRef}
                  onClose={() => setMoreMethodsOpen(false)}
                  align="right"
                  preferredMaxHeight={240}
                  role="listbox"
                  className="min-w-[13rem] max-w-[18rem] overflow-y-auto rounded-xl p-1 orven-card shadow-2xl border border-slate-200/90 dark:border-white/[0.1] backdrop-blur-xl"
                >
                  {overflowMethods.map((pm) => {
                    const isSelected = paymentMethodId === pm.id;
                    const isCard =
                      pm.methodGroup === "CreditCard" ||
                      pm.methodGroup === "PayLater";
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setPaymentMethodId(pm.id);
                          setMoreMethodsOpen(false);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-xs text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-emerald-500/[0.12] text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300 font-semibold"
                            : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0 truncate">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              isCard ? "bg-amber-400" : "bg-emerald-400"
                            }`}
                          />
                          <span className="truncate">{pm.name}</span>
                        </span>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        )}
                      </button>
                    );
                  })}
                </FloatingPortalPopover>
              </div>
            )}

            {onCreatePaymentMethod && (
              <div ref={newPmPopoverRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNewPmGroup("Standard");
                    setNewPmOpen((prev) => !prev);
                  }}
                  aria-expanded={newPmOpen}
                  title="Create new payment instrument or card"
                  className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium cursor-pointer transition-all ${FOCUS_RING} ${
                    newPmOpen
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-slate-100/80 dark:bg-white/[0.03] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.07]"
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>

                <FloatingPortalPopover
                  open={newPmOpen}
                  anchorRef={newPmPopoverRef}
                  onClose={() => setNewPmOpen(false)}
                  align="right"
                  preferredMaxHeight={240}
                  className="w-[min(18rem,calc(100vw-1.5rem))] rounded-2xl p-3.5 orven-card shadow-2xl border border-slate-200/90 dark:border-white/[0.1] backdrop-blur-xl space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Add Payment Instrument
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewPmOpen(false)}
                      title="Close"
                      className="p-0.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <input
                      ref={newPmInputRef}
                      type="text"
                      value={newPmName}
                      onChange={(e) => setNewPmName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.stopPropagation();
                          handleQuickCreatePm();
                        }
                      }}
                      placeholder="e.g. Rewards Credit Card, Travel Card..."
                      className="h-8 w-full px-2.5 rounded-lg orven-input text-xs placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                    />

                    <SegmentedTabs
                      size="xs"
                      value={newPmGroup}
                      onChange={setNewPmGroup}
                      options={[
                        { value: "Standard", label: "Standard" },
                        { value: "CreditCard", label: "Credit Card" },
                        { value: "PayLater", label: "Pay Later" },
                      ]}
                      className="w-full justify-between"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    <ActionButton
                      variant="glass"
                      size="sm"
                      title="Close without creating (Esc)"
                      onClick={() => setNewPmOpen(false)}
                    >
                      Cancel
                    </ActionButton>
                    <ActionButton
                      variant="pearl"
                      size="sm"
                      disabled={isCreatingPm}
                      title="Create and select this payment instrument (Enter)"
                      onClick={handleQuickCreatePm}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add & Select</span>
                    </ActionButton>
                  </div>
                </FloatingPortalPopover>
              </div>
            )}
          </div>
        </div>

        {/* Row 1: Amount, Source, Category / Settles Card, Action Cluster */}
        <div className="fl-grid-form-12 gap-3 items-end">
          {/* 1. Amount (3 cols) */}
          <div className="fl-form-col-3 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-1.5 min-w-0">
              <label className="fl-label font-medium text-slate-600 dark:text-zinc-300 truncate">
                Amount (inline math)
              </label>
              {amountInput.trim() !== "" && mathResult.isValid && (
                <FormulaBadge
                  expression={
                    mathResult.hasOperators ? mathResult.normalizedExpr : ""
                  }
                  result={formatCurrency(mathResult.value, currency)}
                />
              )}
            </div>
            <div className="relative flex items-center">
              <OrvenSelect
                value={currency}
                onChange={setCurrency}
                ariaLabel="Currency"
                options={currencySymbolOptions}
                className="w-[3.75rem] shrink-0"
                buttonClassName="!rounded-r-none !border-r-0 !px-2 font-semibold"
              />
              <input
                ref={amountRef}
                type="text"
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  if (amountError) setAmountError(false);
                }}
                placeholder="250 + 120 * 2"
                aria-label="Amount"
                title="Enter amount or inline math expression — focus anytime with Ctrl+N or /"
                className={`fl-input w-full min-w-0 pl-2.5 ${
                  amountInput ? "pr-12" : "pr-7"
                } rounded-r-xl rounded-l-none orven-input font-semibold tabular-nums placeholder:text-slate-400 dark:placeholder:text-zinc-500 ${
                  amountError
                    ? "!border-rose-500/70 ring-2 ring-rose-500/20"
                    : ""
                }`}
              />
              {amountInput && (
                <button
                  type="button"
                  onClick={() => {
                    setAmountInput("");
                    amountRef.current?.focus();
                  }}
                  title="Clear amount"
                  aria-label="Clear amount"
                  className="absolute right-7 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-900 dark:text-zinc-500 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <Calculator className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute right-2.5 pointer-events-none" />
            </div>
          </div>

          {/* 2. Source / Merchant (3 cols) */}
          <div ref={sourceContainerRef} className="fl-form-col-3 relative min-w-0">
            <label className="block fl-label font-medium text-slate-600 dark:text-zinc-300 mb-1.5 truncate">
              Source or merchant
            </label>
            <OrvenInput
              type="text"
              value={sourceName}
              onFocus={() => setShowSourceSuggestions(true)}
              onBlur={handleSourceBlur}
              onChange={(e) => {
                setSourceName(e.target.value);
                setShowSourceSuggestions(true);
              }}
              onClear={() => setSourceName("")}
              clearTitle="Clear source"
              placeholder={
                txType === "BillSettlement"
                  ? "e.g. Credit Card Bill"
                  : "Coffee Shop, Groceries, Salary..."
              }
            />

            <FloatingPortalPopover
              open={showSourceSuggestions && matchingSources.length > 0}
              anchorRef={sourceContainerRef}
              onClose={() => setShowSourceSuggestions(false)}
              align="left"
              matchAnchorWidth={true}
              preferredMaxHeight={224}
              className="orven-card rounded-xl shadow-2xl overflow-y-auto p-1 border border-slate-200/90 dark:border-white/[0.1] backdrop-blur-xl"
            >
              {matchingSources.map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applySourceAutoFill(src);
                  }}
                  title={src.name}
                  className="w-full px-3 py-1.5 rounded-lg text-left text-xs hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="font-semibold text-slate-900 dark:text-white truncate min-w-0">
                    {src.name}
                  </span>
                  <span className="text-[0.6875rem] text-slate-500 dark:text-zinc-400 shrink-0 whitespace-nowrap">
                    {src.defaultCategoryName || "General"} ·{" "}
                    {src.lastPaymentMethodName || "UPI"}
                  </span>
                </button>
              ))}
            </FloatingPortalPopover>
          </div>

          {/* 3. Category or Settles Card Account (3 cols) */}
          {txType === "BillSettlement" ? (
            <div className="fl-form-col-3 min-w-0">
              <label className="block fl-label font-medium text-sky-600 dark:text-sky-400 mb-1.5 truncate">
                Settles card / account
              </label>
              <div className="flex gap-1.5 min-w-0">
                <OrvenSelect
                  value={settlesMethodId}
                  onChange={(id) => {
                    setSettlesMethodId(id);
                    const pm = creditOrPayLaterMethods.find((p) => p.id === id);
                    if (pm) setSourceName(`${pm.name} Bill`);
                  }}
                  ariaLabel="Settles card / account"
                  options={settlesCardOptions}
                  className="flex-1 min-w-0"
                />
                {selectedDue && selectedDue.outstandingDue > 0 && (
                  <ActionButton
                    variant="glass"
                    size="lg"
                    className="shrink-0 !px-3.5"
                    title="Fill full outstanding due"
                    onClick={() =>
                      setAmountInput(String(selectedDue.outstandingDue))
                    }
                  >
                    Full
                  </ActionButton>
                )}
              </div>
            </div>
          ) : (
            <div className="fl-form-col-3 min-w-0">
              <label className="block fl-label font-medium text-slate-600 dark:text-zinc-300 mb-1.5">
                Category
              </label>
              <OrvenSelect
                value={categoryId}
                onChange={setCategoryId}
                options={categoryOptions}
              />
            </div>
          )}

          {/* 4. Compact Action Cluster: Details Toggle + Clear + Primary Pearl Add Button */}
          <div className="fl-form-col-3 flex flex-wrap items-center justify-end gap-2 min-w-0">
            <ActionButton
              variant={showDetails || isRecurring || notes.trim() ? "emerald" : "glass"}
              size="lg"
              onClick={() => setShowDetails((prev) => !prev)}
              aria-expanded={showDetails}
              title="Toggle Date/Time, Note, and Recurring Rule options"
              className="!px-3 whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Details</span>
            </ActionButton>

            {hasDirtyEntry && (
              <ActionButton
                variant="glass"
                size="lg"
                onClick={handleResetEntry}
                title="Clear and reset entry fields"
                aria-label="Clear and reset entry fields"
                className="!px-2.5 shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </ActionButton>
            )}

            <ActionButton
              type="submit"
              variant="pearl"
              size="lg"
              disabled={isSubmitting}
              title="Save transaction and refocus Amount for batch logging (Enter)"
              className="flex-1 min-w-[6.75rem] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Entry</span>
            </ActionButton>
          </div>
        </div>

        {/* Expandable Row 2: Date & Time + Note + Recurring Toggle (collapsed by default to keep Ledger above the fold) */}
        {(showDetails || isRecurring) && (
          <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/[0.055] flex flex-wrap items-center gap-2.5">
            <OrvenDateTimePicker
              value={timestamp}
              onChange={(val) => {
                setTimestamp(val);
                setTimestampManuallyEdited(true);
              }}
              align="left"
              ariaLabel="Date & time"
              className={isCompactWidth ? "w-full" : "w-56 shrink-0"}
            />

            <OrvenInput
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onClear={() => setNotes("")}
              clearTitle="Clear note"
              aria-label="Note"
              placeholder="Optional note or context (e.g. Dinner with team, Order #402)..."
              containerClassName="flex-1 min-w-[10rem]"
            />

            <ActionButton
              variant={isRecurring ? "emerald" : "glass"}
              size="lg"
              onClick={() => setIsRecurring(!isRecurring)}
              aria-pressed={isRecurring}
              title="Also save a recurring subscription rule for this entry"
              className="whitespace-nowrap shrink-0"
            >
              <Repeat className="w-4 h-4" />
              <span>Recurring</span>
            </ActionButton>
          </div>
        )}

        {/* Expandable Recurring Rule Configuration Strip */}
        {isRecurring && (
          <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.055] flex flex-wrap items-center gap-2.5 sm:gap-3 text-sm text-slate-700 dark:text-zinc-200">
            <div className="flex items-center gap-2 flex-1 min-w-[11.25rem] sm:flex-none">
              <span className="font-medium text-slate-500 dark:text-zinc-400 shrink-0">
                Frequency:
              </span>
              <OrvenSelect
                size="md"
                value={frequency}
                onChange={(val) => setFrequency(val as SubscriptionFrequency)}
                options={FREQUENCY_OPTIONS}
                className="flex-1 sm:w-44"
              />
            </div>

            {frequency === "CustomDays" && (
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 dark:text-zinc-400">Every</span>
                <input
                  type="number"
                  min={1}
                  value={customDays}
                  onChange={(e) => setCustomDays(Number(e.target.value) || 30)}
                  className="w-16 h-9 px-2.5 rounded-xl orven-input tabular-nums text-xs"
                />
                <span className="text-slate-500 dark:text-zinc-400">days</span>
              </div>
            )}

            <div className="flex items-center gap-2 flex-1 min-w-[11.25rem] sm:flex-none">
              <Calendar className="w-4 h-4 text-slate-400 dark:text-zinc-400 shrink-0" />
              <span className="text-slate-500 dark:text-zinc-400 shrink-0">
                Next due:
              </span>
              <OrvenDatePicker
                size="md"
                value={nextDueDate}
                onChange={setNextDueDate}
                ariaLabel="Next due date"
                className="flex-1 sm:w-40"
              />
            </div>

            <div className="flex items-center gap-2 flex-1 min-w-[13.125rem] sm:flex-none">
              <span className="text-slate-500 dark:text-zinc-400 shrink-0">
                Handling:
              </span>
              <OrvenSelect
                size="md"
                value={subMode}
                onChange={(val) => setSubMode(val as SubscriptionMode)}
                options={MODE_OPTIONS}
                className="flex-1 sm:w-60"
              />
            </div>
          </div>
        )}
      </SurfaceCard>
    </form>
  );
};
