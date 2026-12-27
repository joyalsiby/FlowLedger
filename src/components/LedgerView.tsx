import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BellRing,
  Bot,
  Calculator,
  Calendar,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Edit3,
  FileText,
  Filter,
  MoreHorizontal,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Square,
  Tag,
  Trash2,
  Type,
  X,
} from "lucide-react";
import {
  Category,
  LedgerFilters,
  PaymentMethod,
  SaveTransactionInput,
  Source,
  SubscriptionRule,
  Transaction,
  TransactionType,
} from "../types";
import {
  formatCurrency,
  formatDateTimeDisplay,
  getTodayDateString,
} from "../utils/formatters";
import { evaluateInlineMath } from "../utils/mathEval";
import {
  ActionButton,
  ConfirmModal,
  FormulaBadge,
  IconActionButton,
  OrvenContextMenuEntry,
  OrvenDateTimePicker,
  OrvenInput,
  OrvenSelect,
  StatusPill,
  SurfaceCard,
  useContextMenu,
  useWorkspaceLayout,
} from "./ui/OrvenUI";

interface LedgerViewProps {
  transactions: Transaction[];
  allTransactions: Transaction[];
  sources: Source[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  subscriptions: SubscriptionRule[];
  filters: LedgerFilters;
  onChangeFilters: React.Dispatch<React.SetStateAction<LedgerFilters>>;
  density: "comfortable" | "compact";
  defaultCurrency: string;
  searchInputRef?: React.RefObject<HTMLInputElement>;
  onUpdateTransaction: (input: SaveTransactionInput) => Promise<void>;
  onDeleteTransaction: (tx: Transaction) => Promise<void>;
  onBatchDeleteTransactions?: (ids: string[]) => Promise<void>;
  onBatchUpdateTransactions?: (params: {
    ids: string[];
    categoryId?: string | null;
    paymentMethodId?: string | null;
  }) => Promise<void>;
  onDuplicateToQuickAdd: (tx: Transaction) => void;
  onTriggerSubscriptionNow: (subId: string) => Promise<void>;
  onApproveAgentDelete: (id: string) => Promise<void>;
  onRejectAgentDelete: (id: string) => Promise<void>;
  onNotify?: (msg: string) => void;
}

type LedgerEditField =
  | "full"
  | "source"
  | "notes"
  | "timestamp"
  | "txType"
  | "category"
  | "paymentMethod"
  | "settlesMethod"
  | "amount";

type LedgerCellTarget =
  | "source"
  | "timestamp"
  | "txType"
  | "category"
  | "instrument"
  | "amount";

const TX_TYPE_FILTER_OPTIONS = [
  { value: "ALL", label: "Type: All types" },
  { value: "Expense", label: "Type: Expense", dotColor: "#f87171" },
  { value: "Income", label: "Type: Income", dotColor: "#34d399" },
  { value: "OtherIn", label: "Type: Other In", dotColor: "#2dd4bf" },
  { value: "OtherOut", label: "Type: Other Out", dotColor: "#fbbf24" },
  {
    value: "BillSettlement",
    label: "Type: Bill Settlement",
    dotColor: "#38bdf8",
  },
];

const TX_TYPE_EDIT_OPTIONS = [
  { value: "Expense", label: "Expense", dotColor: "#f87171" },
  { value: "Income", label: "Income", dotColor: "#34d399" },
  { value: "OtherIn", label: "Other In", dotColor: "#2dd4bf" },
  { value: "OtherOut", label: "Other Out", dotColor: "#fbbf24" },
  { value: "BillSettlement", label: "Settlement", dotColor: "#38bdf8" },
];

const PAGE_SIZE_OPTIONS = [
  { value: "25", label: "25 / page" },
  { value: "50", label: "50 / page" },
  { value: "100", label: "100 / page" },
  { value: "500", label: "All (500)" },
];

const SORT_FIELD_OPTIONS = [
  { value: "timestamp", label: "Sort: Date & Time" },
  { value: "amount", label: "Sort: Amount" },
  { value: "sourceName", label: "Sort: Source" },
  { value: "categoryName", label: "Sort: Category" },
  { value: "txType", label: "Sort: Type" },
];

export const LedgerView: React.FC<LedgerViewProps> = ({
  transactions,
  allTransactions,
  sources,
  categories,
  paymentMethods,
  subscriptions,
  filters,
  onChangeFilters,
  defaultCurrency,
  searchInputRef,
  onUpdateTransaction,
  onDeleteTransaction,
  onBatchDeleteTransactions,
  onBatchUpdateTransactions,
  onDuplicateToQuickAdd,
  onTriggerSubscriptionNow,
  onApproveAgentDelete,
  onRejectAgentDelete,
  onNotify,
}) => {
  const { openContextMenu } = useContextMenu();
  const { tier, isNarrow, isMedium } = useWorkspaceLayout();
  const isCondensedTable = !isNarrow && isMedium;
  const isWideTable = tier === "xl";
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingField, setEditingField] = useState<LedgerEditField | null>(
    null
  );
  const [sortField, setSortField] = useState<
    "timestamp" | "txType" | "categoryName" | "amount" | "sourceName"
  >("timestamp");
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  // Pagination state
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Bulk Selection state (hidden by default; revealed via right-click "Select")
  const [selectionMode, setSelectionMode] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const lastSelectedIdRef = useRef<string | null>(null);
  const [batchCatId, setBatchCatId] = useState<string>("");
  const [batchPmId, setBatchPmId] = useState<string>("");
  const [confirmBatchDeleteOpen, setConfirmBatchDeleteOpen] = useState(false);

  // Press Escape to exit Selection Mode cleanly when not editing a cell or inside a modal/menu
  useEffect(() => {
    if (!selectionMode || editingId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        if (
          document.querySelector(
            '[role="dialog"][aria-modal="true"], [role="menu"], [data-orven-popover="true"]'
          )
        ) {
          return;
        }
        e.preventDefault();
        setSelectionMode(false);
        setSelectedIds([]);
        lastSelectedIdRef.current = null;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectionMode, editingId]);

  // Press Escape anywhere to cancel inline row/cell editing when no popover/modal/menu is open
  useEffect(() => {
    if (!editingId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.key !== "Escape") return;
      if (
        document.querySelector(
          '[role="dialog"][aria-modal="true"], [role="menu"], [data-orven-popover="true"]'
        )
      ) {
        return;
      }
      e.preventDefault();
      setEditingId(null);
      setEditingField(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingId]);

  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds([]);
    setSelectionMode(false);
    lastSelectedIdRef.current = null;
  }, [
    filters.search,
    filters.datePreset,
    filters.customStartDate,
    filters.customEndDate,
    filters.txType,
    filters.categoryId,
    filters.sourceName,
    filters.paymentMethodId,
    filters.subscriptionsOnly,
  ]);

  const toggleSort = (
    field: "timestamp" | "txType" | "categoryName" | "amount" | "sourceName"
  ) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const sortedTransactions = [...transactions].sort((a, b) => {
    let cmp = 0;
    if (sortField === "amount") {
      cmp = a.amount - b.amount;
    } else {
      cmp = String(a[sortField] || "").localeCompare(
        String(b[sortField] || "")
      );
    }
    return sortAsc ? cmp : -cmp;
  });

  const totalPages = Math.max(
    1,
    Math.ceil(sortedTransactions.length / pageSize)
  );
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const paginatedTransactions = sortedTransactions.slice(
    pageStart,
    pageStart + pageSize
  );

  const [editAmountExpr, setEditAmountExpr] = useState<string>("");
  const [editSource, setEditSource] = useState<string>("");
  const [editCategoryId, setEditCategoryId] = useState<string>("");
  const [editPaymentMethodId, setEditPaymentMethodId] = useState<string>("");
  const [editSettlesMethodId, setEditSettlesMethodId] = useState<string>("");
  const [editTxType, setEditTxType] = useState<TransactionType>("Expense");
  const [editTimestamp, setEditTimestamp] = useState<string>("");
  const [editNotes, setEditNotes] = useState<string>("");

  const todayStr = getTodayDateString();
  const dueRemindSubscriptions = subscriptions.filter(
    (s) =>
      s.isActive && s.mode === "RemindConfirm" && s.nextDueDate <= todayStr
  );

  const pendingAgentDeletes = allTransactions.filter((t) => t.pendingDelete);

  const startEditing = (tx: Transaction, field: LedgerEditField = "full") => {
    setEditingId(tx.id);
    setEditingField(field);
    setEditAmountExpr(tx.rawExpression || String(tx.amount));
    setEditSource(tx.sourceName);
    setEditCategoryId(tx.categoryId || "cat-food");
    setEditPaymentMethodId(tx.paymentMethodId || "pm-upi");
    setEditSettlesMethodId(tx.settlesMethodId || "");
    setEditTxType(tx.txType);
    setEditTimestamp(tx.timestamp);
    setEditNotes(tx.notes);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditingField(null);
  };

  const saveInlineEdit = async (tx: Transaction) => {
    const evalRes = evaluateInlineMath(editAmountExpr);
    if (!evalRes.isValid || evalRes.value <= 0) {
      onNotify?.("Enter a valid positive amount or math expression.");
      return;
    }

    await onUpdateTransaction({
      id: tx.id,
      timestamp: editTimestamp || tx.timestamp,
      amount: evalRes.value,
      rawExpression: evalRes.hasOperators ? evalRes.normalizedExpr : null,
      currency: tx.currency,
      txType: editTxType,
      sourceName: editSource.trim() || tx.sourceName,
      categoryId:
        editTxType === "BillSettlement" ? "cat-settlement" : editCategoryId,
      paymentMethodId: editPaymentMethodId,
      settlesMethodId:
        editTxType === "BillSettlement" ? editSettlesMethodId || null : null,
      subscriptionId: tx.subscriptionId,
      notes: editNotes,
      createdBy: tx.createdBy,
    });
    cancelEditing();
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds([]);
    lastSelectedIdRef.current = null;
  };

  const selectedTotalAmount = sortedTransactions
    .filter((t) => selectedIds.includes(t.id))
    .reduce((sum, t) => sum + t.amount, 0);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify?.(`Copied ${label} to clipboard.`);
    } catch {
      onNotify?.("Could not access clipboard.");
    }
  };

  const handleCellContextMenu = (
    e: React.MouseEvent,
    tx: Transaction,
    cell: LedgerCellTarget
  ) => {
    const isRowSelected = selectedIds.includes(tx.id);
    const dt = formatDateTimeDisplay(tx.timestamp);
    const amountLabel = formatCurrency(tx.amount, tx.currency);

    const cellSpecificEdits: OrvenContextMenuEntry[] = [];
    if (cell === "source") {
      cellSpecificEdits.push(
        {
          id: "edit-source",
          label: "Edit Source",
          icon: <Type className="w-3.5 h-3.5" />,
          onSelect: () => startEditing(tx, "source"),
        },
        {
          id: "edit-notes",
          label: tx.notes ? "Edit Note" : "Add Note",
          icon: <FileText className="w-3.5 h-3.5" />,
          onSelect: () => startEditing(tx, "notes"),
        }
      );
    } else if (cell === "timestamp") {
      cellSpecificEdits.push({
        id: "edit-timestamp",
        label: "Edit Date & Time",
        icon: <Calendar className="w-3.5 h-3.5" />,
        onSelect: () => startEditing(tx, "timestamp"),
      });
    } else if (cell === "txType") {
      cellSpecificEdits.push({
        id: "edit-type",
        label: "Edit Type",
        icon: <Tag className="w-3.5 h-3.5" />,
        onSelect: () => startEditing(tx, "txType"),
      });
    } else if (cell === "category") {
      if (tx.txType === "BillSettlement") {
        cellSpecificEdits.push({
          id: "edit-settles",
          label: "Edit Settled Card",
          icon: <CreditCard className="w-3.5 h-3.5" />,
          onSelect: () => startEditing(tx, "settlesMethod"),
        });
      } else {
        cellSpecificEdits.push({
          id: "edit-category",
          label: "Edit Category",
          icon: <Tag className="w-3.5 h-3.5" />,
          onSelect: () => startEditing(tx, "category"),
        });
      }
    } else if (cell === "instrument") {
      cellSpecificEdits.push({
        id: "edit-instrument",
        label:
          tx.txType === "BillSettlement"
            ? "Edit Paid-From"
            : "Edit Instrument",
        icon: <CreditCard className="w-3.5 h-3.5" />,
        onSelect: () => startEditing(tx, "paymentMethod"),
      });
      if (tx.txType === "BillSettlement") {
        cellSpecificEdits.push({
          id: "edit-settles-inst",
          label: "Edit Settled Card",
          icon: <CreditCard className="w-3.5 h-3.5" />,
          onSelect: () => startEditing(tx, "settlesMethod"),
        });
      }
    } else if (cell === "amount") {
      cellSpecificEdits.push({
        id: "edit-amount",
        label: "Edit Amount",
        icon: <Calculator className="w-3.5 h-3.5" />,
        onSelect: () => startEditing(tx, "amount"),
      });
    }

    const filterSubItems: OrvenContextMenuEntry[] = [
      {
        id: "filter-source",
        label: tx.sourceName,
        sublabel: "Source",
        icon: <Type className="w-3.5 h-3.5" />,
        onSelect: () =>
          onChangeFilters((prev) => ({ ...prev, sourceName: tx.sourceName })),
      },
      ...(tx.categoryId
        ? [
            {
              id: "filter-category",
              label: tx.categoryName,
              sublabel: "Category",
              icon: <Tag className="w-3.5 h-3.5" />,
              onSelect: () =>
                onChangeFilters((prev) => ({
                  ...prev,
                  categoryId: tx.categoryId || "ALL",
                })),
            } as OrvenContextMenuEntry,
          ]
        : []),
      ...(tx.paymentMethodId
        ? [
            {
              id: "filter-pm",
              label: tx.paymentMethodName,
              sublabel: "Instrument",
              icon: <CreditCard className="w-3.5 h-3.5" />,
              onSelect: () =>
                onChangeFilters((prev) => ({
                  ...prev,
                  paymentMethodId: tx.paymentMethodId || "ALL",
                })),
            } as OrvenContextMenuEntry,
          ]
        : []),
    ];

    const copySubItems: OrvenContextMenuEntry[] = [
      {
        id: "copy-amount",
        label: "Amount",
        sublabel: amountLabel,
        icon: <Calculator className="w-3.5 h-3.5" />,
        onSelect: () => copyText(amountLabel, "amount"),
      },
      {
        id: "copy-summary",
        label: "Summary",
        icon: <FileText className="w-3.5 h-3.5" />,
        onSelect: () =>
          copyText(
            `${tx.sourceName} — ${amountLabel} (${dt.dateLabel}${
              dt.timeLabel ? ` ${dt.timeLabel}` : ""
            } · ${tx.categoryName} · ${tx.paymentMethodName}${
              tx.notes ? ` · ${tx.notes}` : ""
            })`,
            "transaction summary"
          ),
      },
      ...(selectedIds.length > 1
        ? [
            {
              id: "copy-selected-sum",
              label: "Selected Sum",
              sublabel: formatCurrency(selectedTotalAmount, defaultCurrency),
              icon: <Calculator className="w-3.5 h-3.5" />,
              onSelect: () =>
                copyText(
                  formatCurrency(selectedTotalAmount, defaultCurrency),
                  "selected sum"
                ),
            } as OrvenContextMenuEntry,
          ]
        : []),
    ];

    const entries: OrvenContextMenuEntry[] = [
      {
        type: "header",
        label: tx.sourceName,
        sublabel: amountLabel,
      },
      ...cellSpecificEdits,
      {
        id: "edit-full",
        label: "Edit Full Row",
        icon: <Edit3 className="w-3.5 h-3.5" />,
        onSelect: () => startEditing(tx, "full"),
      },
      { type: "divider" },
      {
        id: "select-row",
        label: isRowSelected ? "Deselect" : "Select",
        icon: isRowSelected ? (
          <CheckSquare className="w-3.5 h-3.5" />
        ) : (
          <Square className="w-3.5 h-3.5" />
        ),
        checked: isRowSelected,
        onSelect: () => {
          setSelectionMode(true);
          toggleSelectRow(tx.id);
        },
      },
      ...(selectionMode
        ? [
            {
              id: "exit-select",
              label: "Exit Selection",
              icon: <X className="w-3.5 h-3.5" />,
              onSelect: exitSelectionMode,
            } as OrvenContextMenuEntry,
          ]
        : []),
      {
        id: "log-again",
        label: "Log Again",
        icon: <Plus className="w-3.5 h-3.5" />,
        onSelect: () => onDuplicateToQuickAdd(tx),
      },
      {
        id: "filter-group",
        label: "Filter by",
        icon: <Filter className="w-3.5 h-3.5" />,
        children: filterSubItems,
      },
      {
        id: "copy-group",
        label: "Copy",
        icon: <Copy className="w-3.5 h-3.5" />,
        children: copySubItems,
      },
      { type: "divider" },
      {
        id: "delete-row",
        label: "Delete",
        icon: <Trash2 className="w-3.5 h-3.5" />,
        danger: true,
        onSelect: () => onDeleteTransaction(tx),
      },
      ...(selectedIds.length > 1
        ? [
            {
              id: "delete-selected",
              label: `Delete ${selectedIds.length} Selected`,
              icon: <Trash2 className="w-3.5 h-3.5" />,
              danger: true,
              onSelect: () => setConfirmBatchDeleteOpen(true),
            } as OrvenContextMenuEntry,
          ]
        : []),
    ];

    openContextMenu(e, entries);
  };

  const resetFilters = () => {
    onChangeFilters((prev) => ({
      ...prev,
      search: "",
      txType: "ALL",
      categoryId: "ALL",
      sourceName: "ALL",
      paymentMethodId: "ALL",
      subscriptionsOnly: false,
    }));
  };

  const hasActiveFilters =
    filters.search !== "" ||
    filters.txType !== "ALL" ||
    filters.categoryId !== "ALL" ||
    filters.sourceName !== "ALL" ||
    filters.paymentMethodId !== "ALL" ||
    filters.subscriptionsOnly;

  const pageIds = paginatedTransactions.map((t) => t.id);
  const allPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));

  const toggleSelectAllOnPage = () => {
    if (allPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectRow = (id: string, shiftKey = false) => {
    if (shiftKey && lastSelectedIdRef.current) {
      const startIdx = pageIds.indexOf(lastSelectedIdRef.current);
      const endIdx = pageIds.indexOf(id);
      if (startIdx >= 0 && endIdx >= 0) {
        const [lo, hi] =
          startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
        const rangeIds = pageIds.slice(lo, hi + 1);
        setSelectedIds((prev) => Array.from(new Set([...prev, ...rangeIds])));
        lastSelectedIdRef.current = id;
        return;
      }
    }
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    lastSelectedIdRef.current = id;
  };

  const renderSortIcon = (
    field: "timestamp" | "txType" | "categoryName" | "amount" | "sourceName"
  ) => {
    if (sortField === field) {
      return sortAsc ? (
        <ArrowUp className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <ArrowDown className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
      );
    }
    return (
      <ArrowUpDown className="w-3 h-3 opacity-0 group-hover/sort:opacity-50 transition-opacity" />
    );
  };

  const formatDateGroupHeader = (isoDate: string) => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
      now.getDate()
    )}`;
    const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yestIso = `${yest.getFullYear()}-${pad(yest.getMonth() + 1)}-${pad(
      yest.getDate()
    )}`;

    const [y, m, d] = isoDate.split("-").map(Number);
    const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
    const shortDate = dt.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
    });

    if (isoDate === todayIso) return `Today · ${shortDate}`;
    if (isoDate === yestIso) return `Yesterday · ${shortDate}`;
    return dt.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: y === now.getFullYear() ? undefined : "numeric",
    });
  };

  const groupByDate = sortField === "timestamp";
  const dateGroupTotals = new Map<
    string,
    { expense: number; income: number; count: number }
  >();
  if (groupByDate) {
    for (const tx of paginatedTransactions) {
      const key = tx.timestamp.slice(0, 10);
      const prev = dateGroupTotals.get(key) || {
        expense: 0,
        income: 0,
        count: 0,
      };
      dateGroupTotals.set(key, {
        expense: prev.expense + (tx.txType === "Expense" ? tx.amount : 0),
        income: prev.income + (tx.txType === "Income" ? tx.amount : 0),
        count: prev.count + 1,
      });
    }
  }

  const categoryFilterOptions = [
    { value: "ALL", label: "Category: All" },
    ...categories.map((c) => ({
      value: c.id,
      label: c.name,
      dotColor: c.color,
    })),
  ];

  const sourceFilterOptions = [
    { value: "ALL", label: "Source: All" },
    ...sources.map((s) => ({
      value: s.name,
      label: s.name,
    })),
  ];

  const pmFilterOptions = [
    { value: "ALL", label: "Instrument: All" },
    ...paymentMethods.map((pm) => ({
      value: pm.id,
      label: pm.name,
    })),
  ];

  const categoryEditOptions = categories.map((c) => ({
    value: c.id,
    label: c.name,
    dotColor: c.color,
  }));

  const pmEditOptions = paymentMethods.map((pm) => ({
    value: pm.id,
    label: pm.name,
    dotColor:
      pm.methodGroup === "CreditCard" || pm.methodGroup === "PayLater"
        ? "#fbbf24"
        : undefined,
  }));

  const creditOrPayLaterForEdit = paymentMethods.filter(
    (pm) =>
      pm.methodGroup === "CreditCard" ||
      pm.methodGroup === "PayLater" ||
      pm.id === editSettlesMethodId
  );

  const settlesEditOptions = [
    { value: "", label: "Select card / account..." },
    ...creditOrPayLaterForEdit.map((pm) => ({
      value: pm.id,
      label: pm.name,
      dotColor: "#38bdf8",
    })),
  ];

  const tableColCount = (isCondensedTable ? 4 : 6) + (selectionMode ? 1 : 0);
  const editAmountEval = editingId ? evaluateInlineMath(editAmountExpr) : null;

  const handleEditTypeChange = (val: string) => {
    const nextType = val as TransactionType;
    setEditTxType(nextType);
    if (nextType === "BillSettlement") {
      setEditCategoryId("cat-settlement");
      if (!editSettlesMethodId && creditOrPayLaterForEdit.length > 0) {
        setEditSettlesMethodId(creditOrPayLaterForEdit[0].id);
      }
    } else {
      setEditSettlesMethodId("");
      if (editCategoryId === "cat-settlement") {
        setEditCategoryId(categories[0]?.id || "cat-food");
      }
    }
  };

  const renderFullRowEditor = (tx: Transaction) => {
    const handleEditKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        saveInlineEdit(tx);
      } else if (e.key === "Escape") {
        e.preventDefault();
        cancelEditing();
      }
    };

    return (
      <div className="sticky left-0 w-full max-w-[100cqi] p-3 sm:p-3.5 space-y-3 bg-emerald-50/55 dark:bg-white/[0.03] border-y border-emerald-500/20 dark:border-emerald-400/20">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70 dark:border-white/[0.06]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Edit3 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">
              Edit transaction
            </span>
            <span
              className="text-xs text-slate-500 dark:text-zinc-400 truncate max-w-[14rem]"
              title={tx.sourceName}
            >
              · {tx.sourceName}
            </span>
            {!isNarrow && (
              <span className="text-[0.6875rem] text-slate-400 dark:text-zinc-500 whitespace-nowrap">
                · Enter to save · Esc to cancel
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ActionButton
              variant="glass"
              size="sm"
              onClick={cancelEditing}
              title="Cancel editing (Esc)"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </ActionButton>
            <ActionButton
              variant="emerald"
              size="sm"
              onClick={() => saveInlineEdit(tx)}
              title="Save changes (Enter)"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save Changes</span>
            </ActionButton>
          </div>
        </div>

        <div className="fl-ledger-edit-grid">
          <div className="min-w-0 fl-ledger-edit-col-3">
            <label className="block text-[0.6875rem] font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Source
            </label>
            <input
              type="text"
              autoFocus
              value={editSource}
              onChange={(e) => setEditSource(e.target.value)}
              onKeyDown={handleEditKeyDown}
              aria-label="Source"
              className="h-8 w-full px-2.5 rounded-lg orven-input text-xs font-medium"
            />
          </div>

          <div className="min-w-0 fl-ledger-edit-col-3">
            <div className="flex items-center justify-between gap-1.5 mb-1">
              <label className="block text-[0.6875rem] font-medium text-slate-500 dark:text-zinc-400">
                Amount / Formula
              </label>
              {editAmountEval?.hasOperators && editAmountEval.isValid && (
                <span className="text-[0.6875rem] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
                  = {formatCurrency(editAmountEval.value, tx.currency)}
                </span>
              )}
            </div>
            <input
              type="text"
              value={editAmountExpr}
              onChange={(e) => setEditAmountExpr(e.target.value)}
              onKeyDown={handleEditKeyDown}
              aria-label="Amount or formula"
              className="h-8 w-full px-2.5 rounded-lg orven-input tabular-nums text-xs"
            />
          </div>

          <div className="min-w-0 fl-ledger-edit-col-3">
            <label className="block text-[0.6875rem] font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Date & Time
            </label>
            <OrvenDateTimePicker
              size="sm"
              value={editTimestamp}
              onChange={setEditTimestamp}
            />
          </div>

          <div className="min-w-0 fl-ledger-edit-col-3">
            <label className="block text-[0.6875rem] font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Type
            </label>
            <OrvenSelect
              size="sm"
              value={editTxType}
              onChange={handleEditTypeChange}
              options={TX_TYPE_EDIT_OPTIONS}
            />
          </div>

          <div className="min-w-0 fl-ledger-edit-col-3">
            <label className="block text-[0.6875rem] font-medium text-slate-500 dark:text-zinc-400 mb-1">
              {editTxType === "BillSettlement"
                ? "Settles card / account"
                : "Category"}
            </label>
            {editTxType === "BillSettlement" ? (
              <OrvenSelect
                size="sm"
                value={editSettlesMethodId}
                onChange={setEditSettlesMethodId}
                options={settlesEditOptions}
                ariaLabel="Settles card / account"
              />
            ) : (
              <OrvenSelect
                size="sm"
                value={editCategoryId}
                onChange={setEditCategoryId}
                options={categoryEditOptions}
              />
            )}
          </div>

          <div className="min-w-0 fl-ledger-edit-col-3">
            <label className="block text-[0.6875rem] font-medium text-slate-500 dark:text-zinc-400 mb-1">
              {editTxType === "BillSettlement" ? "Paid from" : "Instrument"}
            </label>
            <OrvenSelect
              size="sm"
              value={editPaymentMethodId}
              onChange={setEditPaymentMethodId}
              options={pmEditOptions}
              ariaLabel={
                editTxType === "BillSettlement"
                  ? "Paid from instrument"
                  : "Payment instrument"
              }
            />
          </div>

          <div className="min-w-0 fl-ledger-edit-col-6 fl-ledger-edit-span-2-sm">
            <label className="block text-[0.6875rem] font-medium text-slate-500 dark:text-zinc-400 mb-1">
              Description / Note
            </label>
            <input
              type="text"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              onKeyDown={handleEditKeyDown}
              placeholder="Add description or note..."
              aria-label="Description or note"
              className="h-8 w-full px-2.5 rounded-lg orven-input text-xs"
            />
          </div>
        </div>
      </div>
    );
  };

  const renderSingleCellEditor = (tx: Transaction) => {
    const handleEditKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        saveInlineEdit(tx);
      } else if (e.key === "Escape") {
        e.preventDefault();
        cancelEditing();
      }
    };

    const fieldLabel =
      editingField === "source"
        ? "Edit Source"
        : editingField === "notes"
        ? "Edit Note"
        : editingField === "timestamp"
        ? "Edit Date & Time"
        : editingField === "txType"
        ? "Edit Type"
        : editingField === "category"
        ? "Edit Category"
        : editingField === "settlesMethod"
        ? "Edit Settled Card"
        : editingField === "paymentMethod"
        ? editTxType === "BillSettlement"
          ? "Edit Paid-From"
          : "Edit Instrument"
        : "Edit Amount";

    return (
      <div className="sticky left-0 w-full max-w-[100cqi] px-3 sm:px-4 py-2.5 bg-emerald-50/60 dark:bg-white/[0.03] border-b border-emerald-500/20 dark:border-emerald-400/20 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 text-[0.6875rem] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-2 py-1 rounded-md whitespace-nowrap shrink-0">
            <Edit3 className="w-3 h-3" />
            {fieldLabel}
          </span>

          {editingField === "source" && (
            <input
              type="text"
              autoFocus
              value={editSource}
              onChange={(e) => setEditSource(e.target.value)}
              onKeyDown={handleEditKeyDown}
              aria-label="Edit source"
              className="h-8 flex-1 min-w-[12rem] max-w-md px-2.5 rounded-lg orven-input text-xs font-medium"
            />
          )}

          {editingField === "notes" && (
            <input
              type="text"
              autoFocus
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              onKeyDown={handleEditKeyDown}
              placeholder="Add description or note..."
              aria-label="Edit description or note"
              className="h-8 flex-1 min-w-[12rem] max-w-lg px-2.5 rounded-lg orven-input text-xs"
            />
          )}

          {editingField === "timestamp" && (
            <OrvenDateTimePicker
              size="sm"
              value={editTimestamp}
              onChange={setEditTimestamp}
              className="w-56"
            />
          )}

          {editingField === "txType" && (
            <OrvenSelect
              size="sm"
              value={editTxType}
              onChange={handleEditTypeChange}
              options={TX_TYPE_EDIT_OPTIONS}
              className="w-44"
            />
          )}

          {editingField === "category" && (
            <OrvenSelect
              size="sm"
              value={editCategoryId}
              onChange={setEditCategoryId}
              options={categoryEditOptions}
              className="w-52"
            />
          )}

          {editingField === "settlesMethod" && (
            <OrvenSelect
              size="sm"
              value={editSettlesMethodId}
              onChange={setEditSettlesMethodId}
              options={settlesEditOptions}
              ariaLabel="Settles card / account"
              className="w-56"
            />
          )}

          {editingField === "paymentMethod" && (
            <OrvenSelect
              size="sm"
              value={editPaymentMethodId}
              onChange={setEditPaymentMethodId}
              options={pmEditOptions}
              className="w-56"
            />
          )}

          {editingField === "amount" && (
            <div className="inline-flex items-center gap-2">
              <input
                type="text"
                autoFocus
                value={editAmountExpr}
                onChange={(e) => setEditAmountExpr(e.target.value)}
                onKeyDown={handleEditKeyDown}
                aria-label="Edit amount or formula"
                className="h-8 w-40 px-2.5 rounded-lg orven-input tabular-nums text-xs"
              />
              {editAmountEval?.hasOperators && editAmountEval.isValid && (
                <span className="text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                  = {formatCurrency(editAmountEval.value, tx.currency)}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <ActionButton
            variant="ghost"
            size="sm"
            onClick={() => setEditingField("full")}
            title="Expand to edit all fields of this transaction"
          >
            <span>Edit all</span>
          </ActionButton>
          <ActionButton
            variant="glass"
            size="sm"
            onClick={cancelEditing}
            title="Cancel (Esc)"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cancel</span>
          </ActionButton>
          <ActionButton
            variant="emerald"
            size="sm"
            onClick={() => saveInlineEdit(tx)}
            title="Save change (Enter)"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Save</span>
          </ActionButton>
        </div>
      </div>
    );
  };

  return (
    <div className="fl-stack">
      {/* 1. Remind & Confirm Due Subscriptions Banner */}
      {dueRemindSubscriptions.length > 0 && (
        <SurfaceCard
          glow="amber"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-sm min-w-0 flex-1 text-slate-700 dark:text-zinc-200">
            <BellRing className="w-4 h-4 mt-0.5 text-amber-500 dark:text-amber-300 shrink-0" />
            <span className="min-w-0 break-words">
              <strong className="text-amber-600 dark:text-amber-300">
                Recurring due ({dueRemindSubscriptions.length}):
              </strong>{" "}
              {dueRemindSubscriptions
                .map(
                  (s) =>
                    `${s.sourceName} (${formatCurrency(
                      s.amount,
                      defaultCurrency
                    )} · due ${s.nextDueDate})`
                )
                .join(", ")}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {dueRemindSubscriptions.map((sub) => (
              <ActionButton
                key={sub.id}
                variant="pearl"
                size="sm"
                onClick={() => onTriggerSubscriptionNow(sub.id)}
                title={`Confirm & log ${sub.sourceName}`}
                className="max-w-[16rem]"
              >
                <span className="truncate">
                  Confirm & log {sub.sourceName}
                </span>
              </ActionButton>
            ))}
          </div>
        </SurfaceCard>
      )}

      {/* 2. Pending AI Agent Deletion Safeguard Banner */}
      {pendingAgentDeletes.length > 0 && (
        <SurfaceCard glow="rose" className="space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-rose-600 dark:text-rose-400">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Agent deletion confirmation required ({pendingAgentDeletes.length})
          </div>
          <div className="space-y-2">
            {pendingAgentDeletes.map((tx) => (
              <div
                key={tx.id}
                className="flex flex-wrap items-center justify-between gap-2 bg-rose-500/[0.06] px-3.5 py-2.5 rounded-xl text-sm text-slate-800 dark:text-zinc-200"
              >
                <div className="min-w-0 break-words">
                  <span className="font-semibold">{tx.sourceName}</span> —{" "}
                  <span className="tabular-nums font-bold whitespace-nowrap">
                    {formatCurrency(tx.amount, tx.currency)}
                  </span>{" "}
                  <span className="text-slate-500 dark:text-zinc-400">
                    ({tx.timestamp.replace("T", " ")} · {tx.categoryName})
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ActionButton
                    variant="danger"
                    size="sm"
                    onClick={() => onApproveAgentDelete(tx.id)}
                  >
                    Approve Delete
                  </ActionButton>
                  <ActionButton
                    variant="glass"
                    size="sm"
                    onClick={() => onRejectAgentDelete(tx.id)}
                  >
                    Keep
                  </ActionButton>
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}

      {/* 3. Ledger Section Header + Filter Toolbar (Single clean toolbar without duplicate period tabs) */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
            <h2 className="text-[0.9375rem] font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              Transactions ledger
            </h2>
            <span className="text-xs text-slate-400 dark:text-zinc-500 tabular-nums whitespace-nowrap">
              · {transactions.length}{" "}
              {transactions.length === 1 ? "entry" : "entries"} shown
            </span>
            {!isNarrow && (
              <span className="text-[0.6875rem] text-slate-400 dark:text-zinc-500 whitespace-nowrap">
                · Double-click any cell to edit · Right-click for actions
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isNarrow && (
              <div className="inline-flex items-center gap-1">
                <OrvenSelect
                  size="sm"
                  value={sortField}
                  onChange={(val) =>
                    setSortField(
                      val as
                        | "timestamp"
                        | "txType"
                        | "categoryName"
                        | "amount"
                        | "sourceName"
                    )
                  }
                  options={SORT_FIELD_OPTIONS}
                  ariaLabel="Sort transactions"
                  className="w-36"
                />
                <IconActionButton
                  variant="glass"
                  size="md"
                  onClick={() => setSortAsc((prev) => !prev)}
                  title={sortAsc ? "Ascending order" : "Descending order"}
                  aria-label="Toggle sort direction"
                >
                  {sortAsc ? (
                    <ArrowUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <ArrowDown className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                </IconActionButton>
              </div>
            )}

            {hasActiveFilters && (
              <ActionButton
                variant="ghost"
                size="sm"
                title="Clear active table search and filter dropdowns"
                onClick={resetFilters}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear filters</span>
              </ActionButton>
            )}
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <OrvenInput
            size="md"
            inputRef={searchInputRef}
            type="text"
            value={filters.search}
            onChange={(e) =>
              onChangeFilters((prev) => ({ ...prev, search: e.target.value }))
            }
            onClear={() =>
              onChangeFilters((prev) => ({ ...prev, search: "" }))
            }
            clearTitle="Clear search"
            leftIcon={<Search className="w-4 h-4" />}
            placeholder="Search source, category, note, or amount... (Ctrl+F)"
            containerClassName={
              isNarrow ? "w-full" : "flex-1 min-w-[12.5rem]"
            }
          />

          <OrvenSelect
            size="md"
            value={filters.txType}
            onChange={(val) =>
              onChangeFilters((prev) => ({ ...prev, txType: val }))
            }
            options={TX_TYPE_FILTER_OPTIONS}
            className="flex-1 min-w-[8.5rem] max-w-[14rem]"
          />

          <OrvenSelect
            size="md"
            value={filters.categoryId}
            onChange={(val) =>
              onChangeFilters((prev) => ({ ...prev, categoryId: val }))
            }
            options={categoryFilterOptions}
            className="flex-1 min-w-[8.5rem] max-w-[14rem]"
          />

          <OrvenSelect
            size="md"
            value={filters.sourceName}
            onChange={(val) =>
              onChangeFilters((prev) => ({ ...prev, sourceName: val }))
            }
            options={sourceFilterOptions}
            className="flex-1 min-w-[8.25rem] max-w-[14rem]"
          />

          <OrvenSelect
            size="md"
            value={filters.paymentMethodId}
            onChange={(val) =>
              onChangeFilters((prev) => ({ ...prev, paymentMethodId: val }))
            }
            options={pmFilterOptions}
            className="flex-1 min-w-[8.5rem] max-w-[14rem]"
          />

          <ActionButton
            variant={filters.subscriptionsOnly ? "emerald" : "glass"}
            title="Show only transactions created from recurring subscription rules"
            onClick={() =>
              onChangeFilters((prev) => ({
                ...prev,
                subscriptionsOnly: !prev.subscriptionsOnly,
              }))
            }
            className={isNarrow ? "flex-1 min-w-[7.2rem] sm:flex-none" : ""}
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>Recurring</span>
          </ActionButton>
        </div>

        {/* Bulk Selection Action Toolbar (Active in Selection Mode) */}
        {(selectionMode || selectedIds.length > 0) && (
          <SurfaceCard
            glow="emerald"
            className="!py-2 !px-3.5 flex flex-wrap items-center justify-between gap-2.5 text-xs"
          >
            <div className="flex flex-wrap items-center gap-2.5 font-semibold text-slate-900 dark:text-white">
              <StatusPill tone="emerald">
                <span className="tabular-nums">
                  {selectedIds.length} selected
                </span>
              </StatusPill>
              {selectedIds.length > 0 && (
                <span className="tabular-nums text-slate-600 dark:text-zinc-300 font-medium">
                  Sum:{" "}
                  <strong className="text-slate-900 dark:text-white">
                    {formatCurrency(selectedTotalAmount, defaultCurrency)}
                  </strong>
                </span>
              )}
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(sortedTransactions.map((t) => t.id))
                }
                className="underline text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white cursor-pointer font-normal"
              >
                Select all {sortedTransactions.length}
              </button>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="underline text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer font-normal"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {selectedIds.length > 0 && (
                <>
                  <OrvenSelect
                    size="sm"
                    value={batchCatId}
                    onChange={async (cid) => {
                      setBatchCatId("");
                      if (cid && onBatchUpdateTransactions) {
                        await onBatchUpdateTransactions({
                          ids: selectedIds,
                          categoryId: cid,
                        });
                        exitSelectionMode();
                      }
                    }}
                    placeholder="Batch Set Category..."
                    options={categoryEditOptions}
                    className="flex-1 min-w-[8.75rem] sm:flex-none sm:w-44"
                  />
                  <OrvenSelect
                    size="sm"
                    value={batchPmId}
                    onChange={async (pmid) => {
                      setBatchPmId("");
                      if (pmid && onBatchUpdateTransactions) {
                        await onBatchUpdateTransactions({
                          ids: selectedIds,
                          paymentMethodId: pmid,
                        });
                        exitSelectionMode();
                      }
                    }}
                    placeholder="Batch Set Instrument..."
                    options={pmEditOptions}
                    className="flex-1 min-w-[8.75rem] sm:flex-none sm:w-44"
                  />
                  <ActionButton
                    variant="danger"
                    size="sm"
                    title="Delete all selected transactions"
                    onClick={() => setConfirmBatchDeleteOpen(true)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete ({selectedIds.length})</span>
                  </ActionButton>
                </>
              )}
              <ActionButton
                variant="glass"
                size="sm"
                title="Exit bulk selection mode (Esc)"
                onClick={exitSelectionMode}
              >
                <X className="w-3.5 h-3.5" />
                <span>Done</span>
              </ActionButton>
            </div>
          </SurfaceCard>
        )}
      </div>

      {/* 4. Ledger Table (Desktop / Condensed Medium) & Compact Responsive Card-List (Narrow Workspaces) */}
      <SurfaceCard noPadding className="overflow-hidden">
        {isNarrow ? (
          <div className="fl-ledger-scroll divide-y divide-slate-200/60 dark:divide-white/[0.045]">
            {selectionMode && paginatedTransactions.length > 0 && (
              <div className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400 bg-slate-50/70 dark:bg-white/[0.015]">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectAllOnPage}
                    className="rounded accent-emerald-500 cursor-pointer"
                  />
                  <span>Select page ({paginatedTransactions.length})</span>
                </label>
                <span className="text-[0.6875rem]">Right-click any row for actions</span>
              </div>
            )}

            {paginatedTransactions.length === 0 ? (
              <div className="py-12 px-4 text-center text-slate-400 dark:text-zinc-500">
                <p className="text-sm font-medium text-slate-700 dark:text-zinc-300">
                  No transactions in this view
                </p>
                <p className="text-xs mt-1">
                  Add an entry above, log via AI Agent chat, or load sample data
                  in Settings.
                </p>
              </div>
            ) : (
              paginatedTransactions.map((tx, rowIdx) => {
                const dateKey = tx.timestamp.slice(0, 10);
                const prevDateKey =
                  rowIdx > 0
                    ? paginatedTransactions[rowIdx - 1].timestamp.slice(0, 10)
                    : null;
                const showDateDivider =
                  groupByDate && dateKey && dateKey !== prevDateKey;
                const groupStat = showDateDivider
                  ? dateGroupTotals.get(dateKey)
                  : null;

                const isEditingRow = editingId === tx.id;
                const isFullEdit = isEditingRow && editingField === "full";
                const isSelected = selectedIds.includes(tx.id);
                const dt = formatDateTimeDisplay(tx.timestamp);
                const isAgentCreated = tx.createdBy?.startsWith("agent:");
                const pillTone =
                  tx.txType === "Expense"
                    ? "rose"
                    : tx.txType === "Income"
                    ? "emerald"
                    : tx.txType === "BillSettlement"
                    ? "sky"
                    : "amber";

                return (
                  <React.Fragment key={tx.id}>
                    {showDateDivider && groupStat && (
                      <div className="px-3.5 py-1.5 bg-slate-50/90 dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[0.6875rem] font-medium text-slate-500 dark:text-zinc-400">
                        <span className="font-semibold text-slate-700 dark:text-zinc-300">
                          {formatDateGroupHeader(dateKey)}
                        </span>
                        <span className="tabular-nums flex flex-wrap items-center gap-x-2 text-slate-400 dark:text-zinc-500">
                          <span>
                            {groupStat.count}{" "}
                            {groupStat.count === 1 ? "entry" : "entries"}
                          </span>
                          {groupStat.expense > 0 && (
                            <span className="text-slate-600 dark:text-zinc-300 font-medium">
                              · {formatCurrency(groupStat.expense, defaultCurrency)}
                            </span>
                          )}
                          {groupStat.income > 0 && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              · +{formatCurrency(groupStat.income, defaultCurrency)}
                            </span>
                          )}
                        </span>
                      </div>
                    )}

                    {isFullEdit ? (
                      renderFullRowEditor(tx)
                    ) : (
                      <>
                        <div
                          onContextMenu={(e) =>
                            handleCellContextMenu(e, tx, "source")
                          }
                          onDoubleClick={() => startEditing(tx, "full")}
                          className={`px-3.5 py-2.5 space-y-1.5 transition-colors ${
                            isEditingRow
                              ? "bg-emerald-50/45 dark:bg-white/[0.03]"
                              : isSelected
                              ? "bg-emerald-500/[0.06] dark:bg-emerald-500/[0.07]"
                              : "hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex items-start gap-2 min-w-0 flex-1">
                              {selectionMode && (
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => {}}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleSelectRow(tx.id, e.shiftKey);
                                  }}
                                  aria-label={`Select ${tx.sourceName}`}
                                  className="rounded accent-emerald-500 cursor-pointer mt-1 shrink-0"
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className="font-semibold text-sm text-slate-900 dark:text-white truncate"
                                    title={tx.sourceName}
                                  >
                                    {tx.sourceName}
                                  </span>
                                  {tx.subscriptionId && (
                                    <Repeat
                                      className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                                    />
                                  )}
                                  {isAgentCreated && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[0.625rem] font-medium shrink-0">
                                      <Bot className="w-3 h-3" />
                                      {tx.createdBy.replace("agent:", "")}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-start gap-1.5 shrink-0">
                              <div
                                className="text-right shrink-0"
                                onContextMenu={(e) =>
                                  handleCellContextMenu(e, tx, "amount")
                                }
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  startEditing(tx, "amount");
                                }}
                              >
                                <div
                                  className={`tabular-nums text-sm font-semibold whitespace-nowrap ${
                                    tx.txType === "Income" ||
                                    tx.txType === "OtherIn"
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : tx.txType === "BillSettlement"
                                      ? "text-sky-600 dark:text-sky-400"
                                      : "text-slate-900 dark:text-white"
                                  }`}
                                >
                                  {tx.txType === "Income" ||
                                  tx.txType === "OtherIn"
                                    ? "+"
                                    : ""}
                                  {formatCurrency(tx.amount, tx.currency)}
                                </div>
                                {tx.rawExpression && (
                                  <div className="mt-0.5 flex justify-end">
                                    <FormulaBadge expression={tx.rawExpression} />
                                  </div>
                                )}
                              </div>
                              <IconActionButton
                                size="xs"
                                variant="ghost"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCellContextMenu(e, tx, "source");
                                }}
                                title="Transaction actions"
                                aria-label={`Actions for ${tx.sourceName}`}
                              >
                                <MoreHorizontal className="w-3.5 h-3.5" />
                              </IconActionButton>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.6875rem] text-slate-500 dark:text-zinc-400">
                            <span
                              onContextMenu={(e) =>
                                handleCellContextMenu(e, tx, "txType")
                              }
                            >
                              <StatusPill tone={pillTone} dot>
                                {tx.txType === "BillSettlement"
                                  ? "Settlement"
                                  : tx.txType === "OtherIn"
                                  ? "Other In"
                                  : tx.txType === "OtherOut"
                                  ? "Other Out"
                                  : tx.txType}
                              </StatusPill>
                            </span>

                            <span
                              onContextMenu={(e) =>
                                handleCellContextMenu(e, tx, "category")
                              }
                              className="inline-flex items-center gap-1.5 text-slate-700 dark:text-zinc-300 font-medium"
                            >
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{
                                  backgroundColor:
                                    tx.categoryColor || "#22c55e",
                                }}
                              />
                              {tx.categoryName}
                            </span>

                            <span
                              onContextMenu={(e) =>
                                handleCellContextMenu(e, tx, "instrument")
                              }
                              className="inline-flex items-center gap-1"
                            >
                              <CreditCard className="w-3 h-3 text-slate-400 dark:text-zinc-500 shrink-0" />
                              <span>{tx.paymentMethodName}</span>
                              {tx.settlesMethodName && (
                                <span className="text-sky-600 dark:text-sky-400 font-medium">
                                  → {tx.settlesMethodName}
                                </span>
                              )}
                            </span>

                            <span
                              onContextMenu={(e) =>
                                handleCellContextMenu(e, tx, "timestamp")
                              }
                              className="inline-flex items-center gap-1 tabular-nums text-slate-400 dark:text-zinc-500 ml-auto"
                            >
                              <Clock className="w-3 h-3 shrink-0" />
                              {groupByDate
                                ? dt.timeLabel || dt.dateLabel
                                : `${dt.dateLabel}${
                                    dt.timeLabel ? ` · ${dt.timeLabel}` : ""
                                  }`}
                            </span>
                          </div>

                          {tx.notes && (
                            <div
                              className="text-xs text-slate-400 dark:text-zinc-500 truncate"
                              title={tx.notes}
                            >
                              {tx.notes}
                            </div>
                          )}
                        </div>
                        {isEditingRow && renderSingleCellEditor(tx)}
                      </>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </div>
        ) : (
        <div
          className="fl-ledger-scroll overflow-x-auto"
          tabIndex={0}
          role="region"
          aria-label="Transactions ledger"
        >
          <table className="fl-ledger-table w-full table-fixed text-left border-collapse">
            <colgroup>
              {selectionMode && (
                <col className={isWideTable ? "w-10" : "w-9"} />
              )}
              <col />
              {isCondensedTable ? (
                <>
                  <col className="w-[7.25rem]" />
                  <col className="w-[12.25rem]" />
                  <col className="w-[7.25rem]" />
                </>
              ) : (
                <>
                  <col
                    className={
                      groupByDate
                        ? isWideTable
                          ? "w-[7rem]"
                          : "w-[6.25rem]"
                        : isWideTable
                        ? "w-[8.5rem]"
                        : "w-[7.25rem]"
                    }
                  />
                  <col
                    className={isWideTable ? "w-[7.25rem]" : "w-[6.5rem]"}
                  />
                  <col
                    className={isWideTable ? "w-[11.75rem]" : "w-[10.5rem]"}
                  />
                  <col
                    className={isWideTable ? "w-[13.75rem]" : "w-[11.75rem]"}
                  />
                  <col
                    className={isWideTable ? "w-[8.75rem]" : "w-[7.75rem]"}
                  />
                </>
              )}
            </colgroup>
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-white/[0.055] text-xs font-medium text-slate-400 dark:text-zinc-500">
                {selectionMode && (
                  <th className="fl-cell">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={toggleSelectAllOnPage}
                      aria-label="Select all transactions on this page"
                      className="rounded accent-emerald-500 cursor-pointer"
                    />
                  </th>
                )}
                <th className="fl-cell whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort("sourceName")}
                    className={`group/sort hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-900/35 dark:focus-visible:ring-white/35 ${
                      sortField === "sourceName"
                        ? "text-slate-800 dark:text-zinc-200"
                        : ""
                    }`}
                  >
                    <span>Source & Context</span>
                    {renderSortIcon("sourceName")}
                  </button>
                </th>
                {isCondensedTable ? (
                  <>
                    <th className="fl-cell whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleSort("txType")}
                          className={`group/sort hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-0.5 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-900/35 dark:focus-visible:ring-white/35 ${
                            sortField === "txType"
                              ? "text-slate-800 dark:text-zinc-200"
                              : ""
                          }`}
                        >
                          <span>Type</span>
                          {sortField === "txType" && renderSortIcon("txType")}
                        </button>
                        <span className="opacity-40">/</span>
                        <button
                          type="button"
                          onClick={() => toggleSort("timestamp")}
                          className={`group/sort hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-0.5 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-900/35 dark:focus-visible:ring-white/35 ${
                            sortField === "timestamp"
                              ? "text-slate-800 dark:text-zinc-200"
                              : ""
                          }`}
                        >
                          <span>{groupByDate ? "Time" : "Date"}</span>
                          {renderSortIcon("timestamp")}
                        </button>
                      </div>
                    </th>
                    <th className="fl-cell whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleSort("categoryName")}
                          className={`group/sort hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-900/35 dark:focus-visible:ring-white/35 ${
                            sortField === "categoryName"
                              ? "text-slate-800 dark:text-zinc-200"
                              : ""
                          }`}
                        >
                          <span>Category</span>
                          {renderSortIcon("categoryName")}
                        </button>
                        <span className="opacity-40">/</span>
                        <span className="font-normal opacity-80">Instrument</span>
                      </div>
                    </th>
                  </>
                ) : (
                  <>
                    <th className="fl-cell whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort("timestamp")}
                        className={`group/sort hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-900/35 dark:focus-visible:ring-white/35 ${
                          sortField === "timestamp"
                            ? "text-slate-800 dark:text-zinc-200"
                            : ""
                        }`}
                      >
                        <span>{groupByDate ? "Time" : "Date & Time"}</span>
                        {renderSortIcon("timestamp")}
                      </button>
                    </th>
                    <th className="fl-cell whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort("txType")}
                        className={`group/sort hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-900/35 dark:focus-visible:ring-white/35 ${
                          sortField === "txType"
                            ? "text-slate-800 dark:text-zinc-200"
                            : ""
                        }`}
                      >
                        <span>Type</span>
                        {renderSortIcon("txType")}
                      </button>
                    </th>
                    <th className="fl-cell whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort("categoryName")}
                        className={`group/sort hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-900/35 dark:focus-visible:ring-white/35 ${
                          sortField === "categoryName"
                            ? "text-slate-800 dark:text-zinc-200"
                            : ""
                        }`}
                      >
                        <span>Category</span>
                        {renderSortIcon("categoryName")}
                      </button>
                    </th>
                    <th className="fl-cell whitespace-nowrap">Instrument</th>
                  </>
                )}
                <th className="fl-cell text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort("amount")}
                    className={`group/sort hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-900/35 dark:focus-visible:ring-white/35 ml-auto ${
                      sortField === "amount"
                        ? "text-slate-800 dark:text-zinc-200"
                        : ""
                    }`}
                  >
                    <span>Amount</span>
                    {renderSortIcon("amount")}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.045]">
              {paginatedTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={tableColCount}
                    className="py-16 text-center text-slate-400 dark:text-zinc-500"
                  >
                    <p className="text-sm font-medium text-slate-700 dark:text-zinc-300">
                      No transactions in this view
                    </p>
                    <p className="text-xs mt-1">
                      Add an entry above, log via AI Agent chat, or load sample
                      data in Settings.
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedTransactions.map((tx, rowIdx) => {
                  const dateKey = tx.timestamp.slice(0, 10);
                  const prevDateKey =
                    rowIdx > 0
                      ? paginatedTransactions[rowIdx - 1].timestamp.slice(0, 10)
                      : null;
                  const showDateDivider =
                    groupByDate && dateKey && dateKey !== prevDateKey;
                  const groupStat = showDateDivider
                    ? dateGroupTotals.get(dateKey)
                    : null;

                  const isEditingRow = editingId === tx.id;
                  const isFullEdit = isEditingRow && editingField === "full";
                  const isSelected = selectedIds.includes(tx.id);
                  const dt = formatDateTimeDisplay(tx.timestamp);
                  const isAgentCreated = tx.createdBy?.startsWith("agent:");

                  const renderDateDividerRow = () =>
                    showDateDivider && groupStat ? (
                      <tr
                        key={`grp-${dateKey}`}
                        className="bg-slate-50/90 dark:bg-white/[0.02]"
                      >
                        <td
                          colSpan={tableColCount}
                          className="px-3.5 py-1.5 text-[0.6875rem] font-medium text-slate-500 dark:text-zinc-400"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                            <span className="font-semibold text-slate-700 dark:text-zinc-300">
                              {formatDateGroupHeader(dateKey)}
                            </span>
                            <span className="tabular-nums flex flex-wrap items-center gap-x-2 text-slate-400 dark:text-zinc-500">
                              <span>
                                {groupStat.count}{" "}
                                {groupStat.count === 1 ? "entry" : "entries"}
                              </span>
                              {groupStat.expense > 0 && (
                                <span className="text-slate-600 dark:text-zinc-300 font-medium">
                                  ·{" "}
                                  {formatCurrency(
                                    groupStat.expense,
                                    defaultCurrency
                                  )}{" "}
                                  spent
                                </span>
                              )}
                              {groupStat.income > 0 && (
                                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                  · +
                                  {formatCurrency(
                                    groupStat.income,
                                    defaultCurrency
                                  )}
                                </span>
                              )}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ) : null;

                  if (isFullEdit) {
                    return (
                      <React.Fragment key={tx.id}>
                        {renderDateDividerRow()}
                        <tr>
                          <td colSpan={tableColCount} className="p-0">
                            {renderFullRowEditor(tx)}
                          </td>
                        </tr>
                      </React.Fragment>
                    );
                  }

                  const pillTone =
                    tx.txType === "Expense"
                      ? "rose"
                      : tx.txType === "Income"
                      ? "emerald"
                      : tx.txType === "BillSettlement"
                      ? "sky"
                      : "amber";

                  const instrumentTooltip = tx.settlesMethodName
                    ? `${tx.paymentMethodName} → ${tx.settlesMethodName}`
                    : tx.paymentMethodName;

                  return (
                    <React.Fragment key={tx.id}>
                      {renderDateDividerRow()}
                      <tr
                        className={`${
                          isEditingRow
                            ? "bg-emerald-50/45 dark:bg-white/[0.03]"
                            : isSelected
                            ? "bg-emerald-500/[0.06] dark:bg-emerald-500/[0.07]"
                            : "hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                        } transition-colors group`}
                      >
                        {selectionMode && (
                          <td
                            className="fl-cell"
                            onContextMenu={(e) =>
                              handleCellContextMenu(e, tx, "source")
                            }
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {}}
                              onClick={(e) =>
                                toggleSelectRow(tx.id, e.shiftKey)
                              }
                              aria-label={`Select ${tx.sourceName}`}
                              title="Click to select (Shift+Click for range)"
                              className="rounded accent-emerald-500 cursor-pointer"
                            />
                          </td>
                        )}

                        {/* 1. Primary Title + Subtext */}
                        <td
                          className={`fl-cell min-w-0 ${
                            isEditingRow &&
                            (editingField === "source" ||
                              editingField === "notes")
                              ? "bg-emerald-500/[0.06]"
                              : ""
                          }`}
                          onContextMenu={(e) =>
                            handleCellContextMenu(e, tx, "source")
                          }
                          onDoubleClick={() => startEditing(tx, "source")}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="font-semibold text-slate-900 dark:text-white truncate"
                              title={`${tx.sourceName} (Double-click to edit)`}
                            >
                              {tx.sourceName}
                            </span>
                            {tx.subscriptionId && (
                              <span
                                title="Recurring subscription"
                                className="text-emerald-600 dark:text-emerald-400 shrink-0"
                              >
                                <Repeat className="w-3.5 h-3.5" />
                              </span>
                            )}
                            {isAgentCreated && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[0.625rem] font-medium whitespace-nowrap shrink-0">
                                <Bot className="w-3 h-3" />
                                {tx.createdBy.replace("agent:", "")}
                              </span>
                            )}
                          </div>
                          <div
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              startEditing(tx, "notes");
                            }}
                            className="text-xs text-slate-400 dark:text-zinc-500 mt-0.5 truncate"
                            title={
                              tx.notes ||
                              `${tx.categoryName} · ${tx.paymentMethodName}`
                            }
                          >
                            {tx.notes ||
                              `${tx.categoryName} · ${tx.paymentMethodName}`}
                          </div>
                        </td>

                        {isCondensedTable ? (
                          <>
                            {/* 2 (Condensed): Type + Time */}
                            <td
                              className={`fl-cell min-w-0 ${
                                isEditingRow &&
                                (editingField === "txType" ||
                                  editingField === "timestamp")
                                  ? "bg-emerald-500/[0.06]"
                                  : ""
                              }`}
                              onContextMenu={(e) =>
                                handleCellContextMenu(e, tx, "txType")
                              }
                              onDoubleClick={() => startEditing(tx, "txType")}
                            >
                              <div className="flex flex-col items-start gap-1 min-w-0">
                                <StatusPill tone={pillTone} dot>
                                  {tx.txType === "BillSettlement"
                                    ? "Settlement"
                                    : tx.txType === "OtherIn"
                                    ? "Other In"
                                    : tx.txType === "OtherOut"
                                    ? "Other Out"
                                    : tx.txType}
                                </StatusPill>
                                <div
                                  onContextMenu={(e) => {
                                    e.stopPropagation();
                                    handleCellContextMenu(e, tx, "timestamp");
                                  }}
                                  onDoubleClick={(e) => {
                                    e.stopPropagation();
                                    startEditing(tx, "timestamp");
                                  }}
                                  className="inline-flex items-center gap-1 text-[0.6875rem] tabular-nums text-slate-500 dark:text-zinc-400 max-w-full truncate"
                                  title={`${dt.dateLabel}${
                                    dt.timeLabel ? ` at ${dt.timeLabel}` : ""
                                  }`}
                                >
                                  <Clock className="w-3 h-3 text-slate-400 dark:text-zinc-500 shrink-0" />
                                  <span className="truncate">
                                    {groupByDate
                                      ? dt.timeLabel || dt.dateLabel
                                      : `${dt.dateLabel}${
                                          dt.timeLabel
                                            ? ` · ${dt.timeLabel}`
                                            : ""
                                        }`}
                                  </span>
                                </div>
                              </div>
                            </td>

                            {/* 3 (Condensed): Category + Instrument */}
                            <td
                              className={`fl-cell min-w-0 ${
                                isEditingRow &&
                                (editingField === "category" ||
                                  editingField === "settlesMethod" ||
                                  editingField === "paymentMethod")
                                  ? "bg-emerald-500/[0.06]"
                                  : ""
                              }`}
                              onContextMenu={(e) =>
                                handleCellContextMenu(e, tx, "category")
                              }
                              onDoubleClick={() =>
                                startEditing(
                                  tx,
                                  tx.txType === "BillSettlement"
                                    ? "settlesMethod"
                                    : "category"
                                )
                              }
                            >
                              <div className="space-y-0.5 min-w-0">
                                <div
                                  className="flex items-center gap-1.5 text-slate-700 dark:text-zinc-200 font-medium min-w-0"
                                  title={tx.categoryName}
                                >
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{
                                      backgroundColor:
                                        tx.categoryColor || "#22c55e",
                                    }}
                                  />
                                  <span className="truncate">
                                    {tx.categoryName}
                                  </span>
                                </div>
                                <div
                                  onContextMenu={(e) => {
                                    e.stopPropagation();
                                    handleCellContextMenu(e, tx, "instrument");
                                  }}
                                  onDoubleClick={(e) => {
                                    e.stopPropagation();
                                    startEditing(tx, "paymentMethod");
                                  }}
                                  className="flex items-center gap-1 text-xs text-slate-500 dark:text-zinc-400 min-w-0"
                                  title={instrumentTooltip}
                                >
                                  <CreditCard className="w-3 h-3 text-slate-400 dark:text-zinc-500 shrink-0" />
                                  <span className="truncate">
                                    {tx.paymentMethodName}
                                    {tx.settlesMethodName && (
                                      <span className="text-sky-600 dark:text-sky-400 font-medium">
                                        {" "}
                                        → {tx.settlesMethodName}
                                      </span>
                                    )}
                                  </span>
                                </div>
                              </div>
                            </td>
                          </>
                        ) : (
                          <>
                            {/* 2 (Full): Clock Icon + Date & Time */}
                            <td
                              className={`fl-cell whitespace-nowrap tabular-nums text-slate-600 dark:text-zinc-300 ${
                                isEditingRow && editingField === "timestamp"
                                  ? "bg-emerald-500/[0.06]"
                                  : ""
                              }`}
                              onContextMenu={(e) =>
                                handleCellContextMenu(e, tx, "timestamp")
                              }
                              onDoubleClick={() =>
                                startEditing(tx, "timestamp")
                              }
                            >
                              {groupByDate ? (
                                <div
                                  className="inline-flex items-center gap-1.5 text-slate-500 dark:text-zinc-400"
                                  title={`${dt.dateLabel}${
                                    dt.timeLabel ? ` at ${dt.timeLabel}` : ""
                                  }`}
                                >
                                  <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
                                  <span>{dt.timeLabel || dt.dateLabel}</span>
                                </div>
                              ) : (
                                <div
                                  className="leading-tight"
                                  title={`${dt.dateLabel}${
                                    dt.timeLabel ? ` at ${dt.timeLabel}` : ""
                                  }`}
                                >
                                  <div className="inline-flex items-center gap-1.5">
                                    <Clock className="w-3 h-3 text-slate-400 dark:text-zinc-500 shrink-0" />
                                    <span>{dt.dateLabel}</span>
                                  </div>
                                  {dt.timeLabel && (
                                    <div className="text-[0.6875rem] text-slate-400 dark:text-zinc-500 pl-[1.125rem] mt-0.5">
                                      {dt.timeLabel}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>

                            {/* 3 (Full): Soft Borderless Status Badge */}
                            <td
                              className={`fl-cell whitespace-nowrap ${
                                isEditingRow && editingField === "txType"
                                  ? "bg-emerald-500/[0.06]"
                                  : ""
                              }`}
                              onContextMenu={(e) =>
                                handleCellContextMenu(e, tx, "txType")
                              }
                              onDoubleClick={() => startEditing(tx, "txType")}
                            >
                              <StatusPill tone={pillTone} dot>
                                {tx.txType === "BillSettlement"
                                  ? "Settlement"
                                  : tx.txType === "OtherIn"
                                  ? "Other In"
                                  : tx.txType === "OtherOut"
                                  ? "Other Out"
                                  : tx.txType}
                              </StatusPill>
                            </td>

                            {/* 4 (Full): Category with Color Node */}
                            <td
                              className={`fl-cell min-w-0 ${
                                isEditingRow &&
                                (editingField === "category" ||
                                  editingField === "settlesMethod")
                                  ? "bg-emerald-500/[0.06]"
                                  : ""
                              }`}
                              onContextMenu={(e) =>
                                handleCellContextMenu(e, tx, "category")
                              }
                              onDoubleClick={() =>
                                startEditing(
                                  tx,
                                  tx.txType === "BillSettlement"
                                    ? "settlesMethod"
                                    : "category"
                                )
                              }
                            >
                              <div
                                className="flex items-center gap-2 text-slate-700 dark:text-zinc-200 font-medium min-w-0"
                                title={tx.categoryName}
                              >
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{
                                    backgroundColor:
                                      tx.categoryColor || "#22c55e",
                                  }}
                                />
                                <span className="truncate">
                                  {tx.categoryName}
                                </span>
                              </div>
                            </td>

                            {/* 5 (Full): Payment Method */}
                            <td
                              className={`fl-cell min-w-0 text-slate-600 dark:text-zinc-300 ${
                                isEditingRow && editingField === "paymentMethod"
                                  ? "bg-emerald-500/[0.06]"
                                  : ""
                              }`}
                              onContextMenu={(e) =>
                                handleCellContextMenu(e, tx, "instrument")
                              }
                              onDoubleClick={() =>
                                startEditing(tx, "paymentMethod")
                              }
                            >
                              <div
                                className="flex items-center gap-1.5 min-w-0"
                                title={instrumentTooltip}
                              >
                                <CreditCard className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
                                <span className="truncate">
                                  {tx.paymentMethodName}
                                  {tx.settlesMethodName && (
                                    <span className="text-sky-600 dark:text-sky-400 font-medium">
                                      {" "}
                                      → {tx.settlesMethodName}
                                    </span>
                                  )}
                                </span>
                              </div>
                            </td>
                          </>
                        )}

                        {/* 6. Amount + Optional fx Formula */}
                        <td
                          className={`fl-cell text-right whitespace-nowrap ${
                            isEditingRow && editingField === "amount"
                              ? "bg-emerald-500/[0.06]"
                              : ""
                          }`}
                          onContextMenu={(e) =>
                            handleCellContextMenu(e, tx, "amount")
                          }
                          onDoubleClick={() => startEditing(tx, "amount")}
                        >
                          <div
                            className={`tabular-nums font-semibold ${
                              tx.txType === "Income" || tx.txType === "OtherIn"
                                ? "text-emerald-600 dark:text-emerald-400"
                                : tx.txType === "BillSettlement"
                                ? "text-sky-600 dark:text-sky-400"
                                : "text-slate-900 dark:text-white"
                            }`}
                          >
                            {tx.txType === "Income" || tx.txType === "OtherIn"
                              ? "+"
                              : ""}
                            {formatCurrency(tx.amount, tx.currency)}
                          </div>
                          {tx.rawExpression && (
                            <div className="mt-0.5 flex justify-end">
                              <FormulaBadge expression={tx.rawExpression} />
                            </div>
                          )}
                        </td>
                      </tr>
                      {isEditingRow && (
                        <tr>
                          <td colSpan={tableColCount} className="p-0">
                            {renderSingleCellEditor(tx)}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        )}

        {/* Pagination Footer */}
        {sortedTransactions.length > 0 && (
          <div className="px-3 sm:px-4 py-2.5 border-t border-slate-200/80 dark:border-white/[0.055] flex flex-wrap items-center justify-between gap-2.5 text-xs text-slate-500 dark:text-zinc-400">
            <div className="flex items-center gap-2 tabular-nums">
              <span>
                Showing{" "}
                <strong className="text-slate-800 dark:text-zinc-200">
                  {pageStart + 1}–
                  {Math.min(
                    pageStart + pageSize,
                    sortedTransactions.length
                  )}
                </strong>{" "}
                of{" "}
                <strong className="text-slate-800 dark:text-zinc-200">
                  {sortedTransactions.length}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <OrvenSelect
                size="sm"
                align="right"
                value={String(pageSize)}
                onChange={(val) => {
                  setPageSize(Number(val) || 25);
                  setCurrentPage(1);
                }}
                options={PAGE_SIZE_OPTIONS}
                className="w-28"
              />
              <div className="flex items-center gap-1">
                <ActionButton
                  variant="glass"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  title="Previous page"
                  className="w-8 !p-0"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </ActionButton>
                <span className="px-2 tabular-nums font-medium text-slate-700 dark:text-zinc-300">
                  Page {safePage} / {totalPages}
                </span>
                <ActionButton
                  variant="glass"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  title="Next page"
                  className="w-8 !p-0"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </ActionButton>
              </div>
            </div>
          </div>
        )}
      </SurfaceCard>

      <ConfirmModal
        open={confirmBatchDeleteOpen}
        title={`Delete ${selectedIds.length} selected transaction(s)?`}
        description="This will remove the selected entries from your SQLite database and mirror files."
        confirmLabel={`Delete ${selectedIds.length} Entries`}
        onConfirm={async () => {
          if (onBatchDeleteTransactions) {
            await onBatchDeleteTransactions(selectedIds);
            exitSelectionMode();
          }
        }}
        onCancel={() => setConfirmBatchDeleteOpen(false)}
      />
    </div>
  );
};
