import React from "react";
import {
  BarChart3,
  CheckCircle2,
  Copy,
  CreditCard,
  Filter,
  Settings,
  Wallet,
} from "lucide-react";
import { CardDueSummary, DateRangePreset, Transaction } from "../types";
import {
  computePeriodBudgetInfo,
  computeSummaryMetrics,
  formatCurrency,
} from "../utils/formatters";
import {
  KpiCardHeader,
  OrvenContextMenuEntry,
  OrvenDatePicker,
  SurfaceCard,
  TrendBadge,
  useContextMenu,
} from "./ui/OrvenUI";

interface SummaryCardsProps {
  periodTransactions: Transaction[];
  allTransactions: Transaction[];
  cardDues: CardDueSummary[];
  currency: string;
  overallMonthlyBudget?: number | null;
  datePreset: DateRangePreset;
  customStartDate: string;
  customEndDate: string;
  onChangeDatePreset: (preset: DateRangePreset) => void;
  onChangeCustomDates: (start: string, end: string) => void;
  activeTxTypeFilter?: string;
  onSelectTxTypeFilter?: (txType: string) => void;
  activePaymentMethodFilter: string;
  onSelectPaymentMethodFilter: (pmId: string) => void;
  onQuickSettleCard: (due: CardDueSummary) => void;
  onOpenAnalytics?: () => void;
  onOpenSettings?: () => void;
  onNotify?: (msg: string) => void;
}

export const SummaryCards: React.FC<SummaryCardsProps> = ({
  periodTransactions,
  allTransactions,
  cardDues,
  currency,
  overallMonthlyBudget,
  datePreset,
  customStartDate,
  customEndDate,
  onChangeCustomDates,
  activeTxTypeFilter = "ALL",
  onSelectTxTypeFilter,
  activePaymentMethodFilter,
  onSelectPaymentMethodFilter,
  onQuickSettleCard,
  onOpenAnalytics,
  onOpenSettings,
  onNotify,
}) => {
  const { openContextMenu } = useContextMenu();

  const copyValue = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify?.(`Copied ${label} (${text})`);
    } catch {
      onNotify?.("Could not access clipboard.");
    }
  };

  const openKpiContextMenu = (
    e: React.MouseEvent,
    opts: {
      title: string;
      formattedValue: string;
      filterType?: string;
      filterLabel?: string;
    }
  ) => {
    const entries: OrvenContextMenuEntry[] = [
      { type: "header", label: opts.title, sublabel: opts.formattedValue },
      ...(opts.filterType && onSelectTxTypeFilter
        ? [
            {
              id: "kpi-filter",
              label:
                activeTxTypeFilter === opts.filterType
                  ? "Clear Filter"
                  : opts.filterLabel || `Filter by ${opts.filterType}`,
              icon: <Filter className="w-3.5 h-3.5" />,
              onSelect: () =>
                onSelectTxTypeFilter(
                  activeTxTypeFilter === opts.filterType
                    ? "ALL"
                    : opts.filterType!
                ),
            } as OrvenContextMenuEntry,
          ]
        : []),
      {
        id: "kpi-copy",
        label: "Copy Value",
        sublabel: opts.formattedValue,
        icon: <Copy className="w-3.5 h-3.5" />,
        onSelect: () => copyValue(opts.formattedValue, opts.title),
      },
      ...(onOpenAnalytics
        ? [
            {
              id: "kpi-analytics",
              label: "Open Analytics",
              icon: <BarChart3 className="w-3.5 h-3.5" />,
              onSelect: onOpenAnalytics,
            } as OrvenContextMenuEntry,
          ]
        : []),
    ];
    openContextMenu(e, entries);
  };

  const openCardChipContextMenu = (
    e: React.MouseEvent,
    due: CardDueSummary,
    isFiltered: boolean
  ) => {
    const dueStr = formatCurrency(due.outstandingDue, currency);
    const entries: OrvenContextMenuEntry[] = [
      { type: "header", label: due.paymentMethodName, sublabel: dueStr },
      ...(due.outstandingDue > 0
        ? [
            {
              id: "card-settle",
              label: "Settle Full Due",
              sublabel: dueStr,
              icon: <Wallet className="w-3.5 h-3.5" />,
              onSelect: () => onQuickSettleCard(due),
            } as OrvenContextMenuEntry,
          ]
        : []),
      {
        id: "card-filter",
        label: isFiltered ? "Clear Card Filter" : "Filter in Ledger",
        icon: <Filter className="w-3.5 h-3.5" />,
        onSelect: () =>
          onSelectPaymentMethodFilter(isFiltered ? "ALL" : due.paymentMethodId),
      },
      {
        id: "card-copy",
        label: "Copy Due",
        icon: <Copy className="w-3.5 h-3.5" />,
        onSelect: () => copyValue(dueStr, `${due.paymentMethodName} due`),
      },
      ...(onOpenSettings
        ? [
            { type: "divider" } as OrvenContextMenuEntry,
            {
              id: "card-settings",
              label: "Manage Cards",
              icon: <Settings className="w-3.5 h-3.5" />,
              onSelect: onOpenSettings,
            } as OrvenContextMenuEntry,
          ]
        : []),
    ];
    openContextMenu(e, entries);
  };
  const metrics = computeSummaryMetrics(periodTransactions);
  const distinctCurrencies = Array.from(
    new Set(
      periodTransactions
        .filter((t) => !t.pendingDelete && t.currency)
        .map((t) => t.currency)
    )
  );
  const totalUnsettledDues = cardDues.reduce(
    (sum, d) => sum + d.outstandingDue,
    0
  );

  const periodInfo = computePeriodBudgetInfo(
    datePreset,
    overallMonthlyBudget || 50000,
    allTransactions,
    customStartDate,
    customEndDate
  );

  const budgetCap = periodInfo.periodBudgetCap;
  const budgetUsedPct =
    budgetCap > 0 ? Math.round((metrics.totalExpenses / budgetCap) * 100) : 0;

  const savingsRatePct =
    metrics.totalIncome > 0
      ? Math.round((metrics.netBalance / metrics.totalIncome) * 100)
      : 0;

  const incomeTxCount = periodTransactions.filter(
    (t) => !t.pendingDelete && t.txType === "Income"
  ).length;
  const expenseTxCount = periodTransactions.filter(
    (t) => !t.pendingDelete && t.txType === "Expense"
  ).length;

  return (
    <div className="fl-stack">
      {/* Custom Date Range Strip (Primary period tabs live in top header bar) */}
      {datePreset === "custom" && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
          <span className="text-slate-500 dark:text-zinc-400 tabular-nums">
            Custom window · {periodTransactions.length}{" "}
            {periodTransactions.length === 1 ? "entry" : "entries"}
          </span>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="flex items-center gap-1.5 flex-1 min-w-[8.5rem] sm:flex-none">
              <span className="text-slate-500 dark:text-zinc-400 shrink-0">
                From:
              </span>
              <OrvenDatePicker
                size="sm"
                value={customStartDate}
                onChange={(val) => onChangeCustomDates(val, customEndDate)}
                placeholder="Start date..."
                className="flex-1 sm:w-36"
              />
            </div>
            <div className="flex items-center gap-1.5 flex-1 min-w-[8.5rem] sm:flex-none">
              <span className="text-slate-500 dark:text-zinc-400 shrink-0">
                To:
              </span>
              <OrvenDatePicker
                size="sm"
                value={customEndDate}
                onChange={(val) => onChangeCustomDates(customStartDate, val)}
                placeholder="End date..."
                className="flex-1 sm:w-36"
              />
            </div>
          </div>
        </div>
      )}

      {distinctCurrencies.length > 1 && (
        <div className="px-3 py-1.5 rounded-xl bg-amber-500/[0.09] text-amber-700 dark:text-amber-300 text-[0.6875rem] flex items-center justify-between gap-2">
          <span>
            Mixed currencies in view ({distinctCurrencies.join(", ")}) — KPI
            totals are summed nominally in {currency} without live FX
            conversion.
          </span>
        </div>
      )}

      {/* Balanced 4-Card KPI Strip (Health diagnostics live in Analytics & Budgets) */}
      <div className="fl-grid-kpi-4 fl-grid-gap">
        {/* 1. Period Income */}
        <div
          role="button"
          tabIndex={0}
          onClick={() =>
            onSelectTxTypeFilter?.(
              activeTxTypeFilter === "Income" ? "ALL" : "Income"
            )
          }
          onContextMenu={(e) =>
            openKpiContextMenu(e, {
              title: `Income · ${periodInfo.cardSuffix}`,
              formattedValue: formatCurrency(metrics.totalIncome, currency),
              filterType: "Income",
              filterLabel: "Filter Ledger by Income",
            })
          }
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelectTxTypeFilter?.(
                activeTxTypeFilter === "Income" ? "ALL" : "Income"
              );
            }
          }}
          title="Click to filter ledger by Income"
          className="cursor-pointer rounded-2xl"
        >
          <SurfaceCard
            kpi
            className={`h-full flex flex-col justify-between transition-all hover:brightness-[0.985] dark:hover:brightness-[1.08] ${
              activeTxTypeFilter === "Income"
                ? "!bg-slate-100/90 dark:!bg-[#1b202b] ring-1 ring-slate-900/[0.12] dark:ring-white/[0.16]"
                : ""
            }`}
          >
            <KpiCardHeader
              title={`Income · ${periodInfo.cardSuffix}`}
              tooltip={`Income logged during ${periodInfo.periodDescription} (click to filter ledger)`}
            />
            <div
              className="my-1.5 fl-metric font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap"
              title={formatCurrency(metrics.totalIncome, currency)}
            >
              {formatCurrency(metrics.totalIncome, currency, true)}
            </div>
            <TrendBadge
              direction={metrics.totalIncome > 0 ? "up" : "neutral"}
              positiveIsGood={true}
              text={`${incomeTxCount} ${
                incomeTxCount === 1 ? "entry" : "entries"
              }`}
              subtext={`in ${periodInfo.shortLabel}`}
            />
          </SurfaceCard>
        </div>

        {/* 2. Period Expenses */}
        <div
          role="button"
          tabIndex={0}
          onClick={() =>
            onSelectTxTypeFilter?.(
              activeTxTypeFilter === "Expense" ? "ALL" : "Expense"
            )
          }
          onContextMenu={(e) =>
            openKpiContextMenu(e, {
              title: `Expenses · ${periodInfo.cardSuffix}`,
              formattedValue: formatCurrency(metrics.totalExpenses, currency),
              filterType: "Expense",
              filterLabel: "Filter Ledger by Expenses",
            })
          }
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelectTxTypeFilter?.(
                activeTxTypeFilter === "Expense" ? "ALL" : "Expense"
              );
            }
          }}
          title="Click to filter ledger by Expenses"
          className="cursor-pointer rounded-2xl"
        >
          <SurfaceCard
            kpi
            className={`h-full flex flex-col justify-between transition-all hover:brightness-[0.985] dark:hover:brightness-[1.08] ${
              activeTxTypeFilter === "Expense"
                ? "!bg-slate-100/90 dark:!bg-[#1b202b] ring-1 ring-slate-900/[0.12] dark:ring-white/[0.16]"
                : ""
            }`}
          >
            <KpiCardHeader
              title={`Expenses · ${periodInfo.cardSuffix}`}
              tooltip={`Expenses logged during ${periodInfo.periodDescription} (${expenseTxCount} entries — click to filter ledger)`}
            />
            <div
              className="my-1.5 fl-metric font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap"
              title={formatCurrency(metrics.totalExpenses, currency)}
            >
              {formatCurrency(metrics.totalExpenses, currency, true)}
            </div>
            <TrendBadge
              direction={
                metrics.totalExpenses === 0
                  ? "neutral"
                  : budgetUsedPct > 85
                  ? "up"
                  : "down"
              }
              positiveIsGood={false}
              text={`${budgetUsedPct}%`}
              subtext={`of ${formatCurrency(budgetCap, currency, true)} cap`}
            />
          </SurfaceCard>
        </div>

        {/* 3. Period Net Cash Flow */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelectTxTypeFilter?.("ALL")}
          onContextMenu={(e) =>
            openKpiContextMenu(e, {
              title: `Net cash flow · ${periodInfo.cardSuffix}`,
              formattedValue: `${
                metrics.netBalance >= 0 ? "+" : ""
              }${formatCurrency(metrics.netBalance, currency)}`,
            })
          }
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelectTxTypeFilter?.("ALL");
            }
          }}
          title="Click to view all cash-flow entries"
          className="cursor-pointer rounded-2xl"
        >
          <SurfaceCard
            kpi
            className="h-full flex flex-col justify-between transition-all hover:brightness-[0.985] dark:hover:brightness-[1.09]"
          >
            <KpiCardHeader
              title={`Net cash flow · ${periodInfo.cardSuffix}`}
              tooltip={`Income minus Expenses for ${periodInfo.periodDescription}`}
            />
            <div
              className="my-1.5 fl-metric font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap"
              title={`${metrics.netBalance >= 0 ? "+" : ""}${formatCurrency(
                metrics.netBalance,
                currency
              )}`}
            >
              {metrics.netBalance >= 0 ? "+" : ""}
              {formatCurrency(metrics.netBalance, currency, true)}
            </div>
            <TrendBadge
              direction={
                metrics.netBalance > 0
                  ? "up"
                  : metrics.netBalance < 0
                  ? "down"
                  : "neutral"
              }
              positiveIsGood={true}
              text={
                metrics.totalIncome > 0
                  ? `${savingsRatePct}% net rate`
                  : metrics.totalExpenses > 0
                  ? `${expenseTxCount} expense${
                      expenseTxCount === 1 ? "" : "s"
                    }`
                  : "Even"
              }
              subtext={
                metrics.billSettlements > 0
                  ? `· Settled ${formatCurrency(
                      metrics.billSettlements,
                      currency,
                      true
                    )}`
                  : "Income − Expenses"
              }
            />
          </SurfaceCard>
        </div>

        {/* 4. Period Other In / Out */}
        <div
          role="button"
          tabIndex={0}
          onClick={() =>
            onSelectTxTypeFilter?.(
              activeTxTypeFilter === "OtherIn" ? "ALL" : "OtherIn"
            )
          }
          onContextMenu={(e) =>
            openKpiContextMenu(e, {
              title: `Other in / out · ${periodInfo.shortLabel}`,
              formattedValue: `${
                metrics.otherNet >= 0 ? "+" : ""
              }${formatCurrency(metrics.otherNet, currency)}`,
              filterType: "OtherIn",
              filterLabel: "Filter Ledger by Other In",
            })
          }
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelectTxTypeFilter?.(
                activeTxTypeFilter === "OtherIn" ? "ALL" : "OtherIn"
              );
            }
          }}
          title="Click to filter ledger by Other In / Refunds"
          className="cursor-pointer rounded-2xl"
        >
          <SurfaceCard
            kpi
            className={`h-full flex flex-col justify-between transition-all hover:brightness-[0.985] dark:hover:brightness-[1.08] ${
              activeTxTypeFilter === "OtherIn"
                ? "!bg-slate-100/90 dark:!bg-[#1b202b] ring-1 ring-slate-900/[0.12] dark:ring-white/[0.16]"
                : ""
            }`}
          >
            <KpiCardHeader
              title={`Other in / out · ${periodInfo.shortLabel}`}
              tooltip={`Friend splits, transfers & refunds during ${periodInfo.periodDescription}`}
            />
            <div
              className="my-1.5 fl-metric font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap"
              title={`${metrics.otherNet >= 0 ? "+" : ""}${formatCurrency(
                metrics.otherNet,
                currency
              )}`}
            >
              {metrics.otherNet >= 0 ? "+" : ""}
              {formatCurrency(metrics.otherNet, currency, true)}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
              <span className="whitespace-nowrap">
                In:{" "}
                <strong className="font-medium text-slate-700 dark:text-zinc-300">
                  {formatCurrency(metrics.otherIn, currency, true)}
                </strong>
              </span>
              <span className="whitespace-nowrap">
                Out:{" "}
                <strong className="font-medium text-slate-700 dark:text-zinc-300">
                  {formatCurrency(metrics.otherOut, currency, true)}
                </strong>
              </span>
            </div>
          </SurfaceCard>
        </div>
      </div>

      {/* Credit Card & Pay Later Unsettled Dues Strip */}
      {cardDues.length > 0 && (
        <SurfaceCard className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 !py-2.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs min-w-0">
            <span className="inline-flex items-center gap-2 font-semibold text-sm text-slate-800 dark:text-white whitespace-nowrap">
              <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              Credit & Pay Later
            </span>
            <span className="hidden sm:inline text-slate-300 dark:text-white/10">
              |
            </span>
            <span className="text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
              Spend ({periodInfo.shortLabel}):{" "}
              <strong className="text-slate-800 dark:text-zinc-200 font-semibold">
                {formatCurrency(metrics.creditAndPayLaterSpend, currency)}
              </strong>
            </span>
            <span className="text-slate-300 dark:text-white/10">·</span>
            <span className="text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
              Unsettled:{" "}
              <strong
                className={
                  totalUnsettledDues > 0
                    ? "text-amber-600 dark:text-amber-300 font-semibold"
                    : "text-emerald-600 dark:text-emerald-400 font-semibold"
                }
              >
                {formatCurrency(totalUnsettledDues, currency)}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            {cardDues.map((due) => {
              const isFiltered =
                activePaymentMethodFilter === due.paymentMethodId;
              return (
                <div
                  key={due.paymentMethodId}
                  onContextMenu={(e) =>
                    openCardChipContextMenu(e, due, isFiltered)
                  }
                  className={`inline-flex items-center gap-2 max-w-full px-2.5 py-1 rounded-lg text-xs transition-all ${
                    isFiltered
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold"
                      : "bg-slate-100/90 dark:bg-white/[0.035] hover:bg-slate-200/70 dark:hover:bg-white/[0.06]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onSelectPaymentMethodFilter(
                        isFiltered ? "ALL" : due.paymentMethodId
                      )
                    }
                    title="Click to filter transactions for this card/account"
                    className="flex items-center gap-1.5 min-w-0 cursor-pointer"
                  >
                    <span
                      className="font-medium text-slate-700 dark:text-zinc-200 truncate max-w-[10.5rem]"
                      title={due.paymentMethodName}
                    >
                      {due.paymentMethodName}
                    </span>
                    <span
                      className={`tabular-nums font-semibold whitespace-nowrap ${
                        due.outstandingDue > 0
                          ? "text-amber-600 dark:text-amber-300"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {formatCurrency(due.outstandingDue, currency)}
                    </span>
                  </button>

                  {due.outstandingDue > 0 ? (
                    <button
                      type="button"
                      onClick={() => onQuickSettleCard(due)}
                      className="px-2 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-[0.6875rem] font-semibold cursor-pointer transition-colors"
                    >
                      Settle
                    </button>
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        </SurfaceCard>
      )}
    </div>
  );
};
