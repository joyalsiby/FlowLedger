import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  Edit3,
  RotateCcw,
  X,
} from "lucide-react";
import {
  CardDueSummary,
  Category,
  DateRangePreset,
  PaymentMethod,
  SubscriptionRule,
  Transaction,
} from "../types";
import {
  computePeriodBudgetInfo,
  computeSummaryMetrics,
  formatCurrency,
  matchesDatePreset,
} from "../utils/formatters";
import {
  ActionButton,
  EmptyStateBox,
  IconActionButton,
  KpiCardHeader,
  OrvenBarChartBucket,
  OrvenDatePicker,
  OrvenDonutRing,
  OrvenRhythmMatrix,
  OrvenSelect,
  OrvenTrajectoryChart,
  SegmentedMeter,
  SegmentedTabs,
  StatusPill,
  SurfaceCard,
  TrendBadge,
} from "./ui/OrvenUI";

interface AnalyticsBudgetsViewProps {
  allTransactions: Transaction[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  cardDues: CardDueSummary[];
  subscriptions: SubscriptionRule[];
  currency: string;
  overallMonthlyBudget?: number | null;
  datePreset: DateRangePreset;
  customStartDate: string;
  customEndDate: string;
  onChangeDatePreset: (preset: DateRangePreset) => void;
  onChangeCustomDates: (start: string, end: string) => void;
  onSaveCategoryBudget?: (
    category: Category,
    monthlyBudget: number | null
  ) => Promise<void>;
  onSaveOverallBudget?: (monthlyBudget: number | null) => Promise<void>;
}

type TrajectoryGranularity = "daily14" | "dailyMonth" | "weekly8" | "monthly8";
type TrajectoryMetricMode = "expense" | "incomeVsExpense" | "allOutflows";
type RingBreakdownMode = "instrument" | "category" | "flowType";
type SourceLeaderboardMode = "Expense" | "OtherOut" | "Income";
type BudgetListFilter = "all" | "active" | "alerts";

const RING_PALETTE = [
  "#10b981", // Emerald
  "#f59e0b", // Amber
  "#f43f5e", // Rose
  "#38bdf8", // Sky
  "#a855f7", // Violet
  "#14b8a6", // Teal
  "#f97316", // Orange
  "#ec4899", // Pink
];

const GRANULARITY_TABS: { value: TrajectoryGranularity; label: string }[] = [
  { value: "daily14", label: "14D Daily" },
  { value: "dailyMonth", label: "30D (3-Day)" },
  { value: "weekly8", label: "8W Weekly" },
  { value: "monthly8", label: "8M Monthly" },
];

const METRIC_MODE_TABS: { value: TrajectoryMetricMode; label: string }[] = [
  { value: "expense", label: "Expenses" },
  { value: "incomeVsExpense", label: "Income vs Exp" },
  { value: "allOutflows", label: "Exp + Other Out" },
];

const RING_MODE_TABS: { value: RingBreakdownMode; label: string }[] = [
  { value: "instrument", label: "Instrument" },
  { value: "category", label: "Category" },
  { value: "flowType", label: "Flow Type" },
];

const SOURCE_MODE_TABS: { value: SourceLeaderboardMode; label: string }[] = [
  { value: "Expense", label: "Expenses" },
  { value: "OtherOut", label: "Other Out" },
  { value: "Income", label: "Income" },
];

const BUDGET_FILTER_TABS: { value: BudgetListFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "alerts", label: "With Spend" },
];

export const AnalyticsBudgetsView: React.FC<AnalyticsBudgetsViewProps> = ({
  allTransactions,
  categories,
  paymentMethods,
  cardDues,
  subscriptions,
  currency,
  overallMonthlyBudget,
  datePreset,
  customStartDate,
  customEndDate,
  onChangeCustomDates,
  onSaveCategoryBudget,
  onSaveOverallBudget,
}) => {
  const [filterCategoryId, setFilterCategoryId] = useState<string>("ALL");
  const [filterPaymentMethodId, setFilterPaymentMethodId] =
    useState<string>("ALL");

  const [granularity, setGranularity] =
    useState<TrajectoryGranularity>("dailyMonth");
  const [metricMode, setMetricMode] =
    useState<TrajectoryMetricMode>("incomeVsExpense");
  const [scaleToCap, setScaleToCap] = useState<boolean>(false);

  const [ringMode, setRingMode] = useState<RingBreakdownMode>("instrument");
  const [sourceMode, setSourceMode] =
    useState<SourceLeaderboardMode>("Expense");

  const [budgetFilter, setBudgetFilter] = useState<BudgetListFilter>("all");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatBudgetInput, setEditCatBudgetInput] = useState<string>("");
  const [editingOverallCap, setEditingOverallCap] = useState<boolean>(false);
  const [overallCapInput, setOverallCapInput] = useState<string>(
    overallMonthlyBudget ? String(overallMonthlyBudget) : "50000"
  );

  useEffect(() => {
    if (datePreset === "today" || datePreset === "week") {
      setGranularity("daily14");
    } else if (datePreset === "month") {
      setGranularity("dailyMonth");
    } else if (datePreset === "year" || datePreset === "all") {
      setGranularity("monthly8");
    }
  }, [datePreset]);

  const activeAllTxs = useMemo(
    () =>
      allTransactions.filter((t) => {
        if (t.pendingDelete) return false;
        if (filterCategoryId !== "ALL" && t.categoryId !== filterCategoryId) {
          return false;
        }
        if (
          filterPaymentMethodId !== "ALL" &&
          t.paymentMethodId !== filterPaymentMethodId &&
          t.settlesMethodId !== filterPaymentMethodId
        ) {
          return false;
        }
        return true;
      }),
    [allTransactions, filterCategoryId, filterPaymentMethodId]
  );

  const periodTxs = useMemo(
    () =>
      activeAllTxs.filter((tx) =>
        matchesDatePreset(
          tx.timestamp,
          datePreset,
          customStartDate,
          customEndDate
        )
      ),
    [activeAllTxs, datePreset, customStartDate, customEndDate]
  );

  const metrics = useMemo(() => computeSummaryMetrics(periodTxs), [periodTxs]);

  const baseMonthlyBudget =
    overallMonthlyBudget && overallMonthlyBudget > 0
      ? overallMonthlyBudget
      : 50000;

  const periodInfo = useMemo(
    () =>
      computePeriodBudgetInfo(
        datePreset,
        baseMonthlyBudget,
        activeAllTxs,
        customStartDate,
        customEndDate
      ),
    [
      datePreset,
      baseMonthlyBudget,
      activeAllTxs,
      customStartDate,
      customEndDate,
    ]
  );

  const periodCap = periodInfo.periodBudgetCap;
  const budgetUsedPct =
    periodCap > 0 ? Math.round((metrics.totalExpenses / periodCap) * 100) : 0;
  const budgetHeadroom = periodCap - metrics.totalExpenses;

  const parseLocalYmdMs = (ymd: string): number => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((ymd || "").trim());
    if (!m) return Number.NaN;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
  };

  const distinctCurrencies = useMemo(() => {
    const set = new Set<string>();
    for (const tx of periodTxs) {
      if (tx.currency) set.add(tx.currency);
    }
    return Array.from(set);
  }, [periodTxs]);

  const effectiveElapsedDays = useMemo(() => {
    const now = new Date();
    const todayLocalMs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    if (datePreset === "today") return 1;
    if (datePreset === "week") return 7;
    if (datePreset === "month") return 30;
    if (datePreset === "year") return 365;
    if (datePreset === "custom" && customStartDate && customEndDate) {
      const s = parseLocalYmdMs(customStartDate);
      const e = parseLocalYmdMs(customEndDate);
      if (Number.isFinite(s) && Number.isFinite(e) && e >= s) {
        return Math.max(1, Math.round((e - s) / 86400000) + 1);
      }
    }
    const dates = periodTxs
      .map((t) => t.timestamp.slice(0, 10))
      .filter(Boolean)
      .sort();
    if (dates.length > 0) {
      const firstMs = parseLocalYmdMs(dates[0]);
      if (Number.isFinite(firstMs)) {
        return Math.max(
          1,
          Math.round((todayLocalMs - firstMs) / 86400000) + 1
        );
      }
    }
    return 1;
  }, [datePreset, customStartDate, customEndDate, periodTxs]);

  const dailyBurnRate = metrics.totalExpenses / effectiveElapsedDays;
  const projected30DayBurn = dailyBurnRate * 30;

  const expenseTxs = useMemo(
    () => periodTxs.filter((t) => t.txType === "Expense"),
    [periodTxs]
  );
  const incomeTxs = useMemo(
    () => periodTxs.filter((t) => t.txType === "Income"),
    [periodTxs]
  );
  const otherOutTxs = useMemo(
    () => periodTxs.filter((t) => t.txType === "OtherOut"),
    [periodTxs]
  );
  const otherInTxs = useMemo(
    () => periodTxs.filter((t) => t.txType === "OtherIn"),
    [periodTxs]
  );

  const avgExpenseTicket =
    expenseTxs.length > 0 ? metrics.totalExpenses / expenseTxs.length : 0;

  const largestExpenseTx = useMemo(() => {
    if (expenseTxs.length === 0) return null;
    return [...expenseTxs].sort((a, b) => b.amount - a.amount)[0];
  }, [expenseTxs]);

  const savingsRatePct =
    metrics.totalIncome > 0
      ? Math.round((metrics.netBalance / metrics.totalIncome) * 100)
      : 0;

  const cardSharePct =
    metrics.totalExpenses > 0
      ? Math.round(
          (metrics.creditAndPayLaterSpend / metrics.totalExpenses) * 100
        )
      : 0;

  const totalUnsettledDues = useMemo(
    () => cardDues.reduce((sum, d) => sum + d.outstandingDue, 0),
    [cardDues]
  );

  const monthlyRecurringBurn = useMemo(
    () =>
      subscriptions
        .filter((s) => s.isActive)
        .reduce((sum, s) => {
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
        }, 0),
    [subscriptions]
  );

  // ============================================================================
  // 1. Trajectory Series
  // ============================================================================
  const trajectorySeries: OrvenBarChartBucket[] = useMemo(() => {
    const now = new Date();

    type RawBucket = {
      key: string;
      label: string;
      fullLabel: string;
      income: number;
      expense: number;
      otherOut: number;
      otherIn: number;
    };

    const buckets: RawBucket[] = [];
    const bucketMap = new Map<string, RawBucket>();

    if (granularity === "daily14") {
      for (let i = 13; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
          2,
          "0"
        )}-${String(d.getDate()).padStart(2, "0")}`;
        const label = d.toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
        });
        const b: RawBucket = {
          key,
          label: label.split(" ")[0],
          fullLabel: label,
          income: 0,
          expense: 0,
          otherOut: 0,
          otherIn: 0,
        };
        buckets.push(b);
        bucketMap.set(key, b);
      }

      for (const tx of activeAllTxs) {
        const dKey = tx.timestamp.slice(0, 10);
        const b = bucketMap.get(dKey);
        if (!b) continue;
        if (tx.txType === "Income") b.income += tx.amount;
        else if (tx.txType === "Expense") b.expense += tx.amount;
        else if (tx.txType === "OtherOut") b.otherOut += tx.amount;
        else if (tx.txType === "OtherIn") b.otherIn += tx.amount;
      }
    } else if (granularity === "dailyMonth") {
      // Rolling last 30 days split into 10 consecutive 3-day buckets
      for (let idx = 9; idx >= 0; idx--) {
        const endD = new Date(now);
        endD.setDate(endD.getDate() - idx * 3);
        const startD = new Date(endD);
        startD.setDate(startD.getDate() - 2);
        const startStr = `${startD.getFullYear()}-${String(
          startD.getMonth() + 1
        ).padStart(2, "0")}-${String(startD.getDate()).padStart(2, "0")}`;
        const endStr = `${endD.getFullYear()}-${String(
          endD.getMonth() + 1
        ).padStart(2, "0")}-${String(endD.getDate()).padStart(2, "0")}`;
        const startShort = startD.toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
        });
        const endShort = endD.toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
        });
        const label =
          startD.getMonth() === endD.getMonth()
            ? `${startD.getDate()}–${endD.getDate()}`
            : `${startShort.split(" ")[0]}–${endShort.split(" ")[0]}`;
        const b: RawBucket = {
          key: `${startStr}_${endStr}`,
          label,
          fullLabel: `${startShort} – ${endShort}`,
          income: 0,
          expense: 0,
          otherOut: 0,
          otherIn: 0,
        };
        buckets.push(b);
      }
      for (const tx of activeAllTxs) {
        const dStr = tx.timestamp.slice(0, 10);
        for (const b of buckets) {
          const [s, e] = b.key.split("_");
          if (dStr >= s && dStr <= e) {
            if (tx.txType === "Income") b.income += tx.amount;
            else if (tx.txType === "Expense") b.expense += tx.amount;
            else if (tx.txType === "OtherOut") b.otherOut += tx.amount;
            else if (tx.txType === "OtherIn") b.otherIn += tx.amount;
            break;
          }
        }
      }
    } else if (granularity === "weekly8") {
      for (let w = 7; w >= 0; w--) {
        const endD = new Date(now);
        endD.setDate(endD.getDate() - w * 7);
        const startD = new Date(endD);
        startD.setDate(startD.getDate() - 6);
        const startStr = `${startD.getFullYear()}-${String(
          startD.getMonth() + 1
        ).padStart(2, "0")}-${String(startD.getDate()).padStart(2, "0")}`;
        const endStr = `${endD.getFullYear()}-${String(
          endD.getMonth() + 1
        ).padStart(2, "0")}-${String(endD.getDate()).padStart(2, "0")}`;
        const label = startD.toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
        });
        const b: RawBucket = {
          key: `${startStr}_${endStr}`,
          label,
          fullLabel: `${startStr} to ${endStr}`,
          income: 0,
          expense: 0,
          otherOut: 0,
          otherIn: 0,
        };
        buckets.push(b);
      }

      for (const tx of activeAllTxs) {
        const dStr = tx.timestamp.slice(0, 10);
        for (const b of buckets) {
          const [s, e] = b.key.split("_");
          if (dStr >= s && dStr <= e) {
            if (tx.txType === "Income") b.income += tx.amount;
            else if (tx.txType === "Expense") b.expense += tx.amount;
            else if (tx.txType === "OtherOut") b.otherOut += tx.amount;
            else if (tx.txType === "OtherIn") b.otherIn += tx.amount;
            break;
          }
        }
      }
    } else {
      for (let i = 7; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
          2,
          "0"
        )}`;
        const label = d.toLocaleDateString("en-IN", { month: "short" });
        const fullLabel = d.toLocaleDateString("en-IN", {
          month: "short",
          year: "numeric",
        });
        const b: RawBucket = {
          key,
          label,
          fullLabel,
          income: 0,
          expense: 0,
          otherOut: 0,
          otherIn: 0,
        };
        buckets.push(b);
        bucketMap.set(key, b);
      }

      for (const tx of activeAllTxs) {
        const mKey = tx.timestamp.slice(0, 7);
        const b = bucketMap.get(mKey);
        if (!b) continue;
        if (tx.txType === "Income") b.income += tx.amount;
        else if (tx.txType === "Expense") b.expense += tx.amount;
        else if (tx.txType === "OtherOut") b.otherOut += tx.amount;
        else if (tx.txType === "OtherIn") b.otherIn += tx.amount;
      }
    }

    const withPrimary = buckets.map((b) => {
      const primaryValue =
        metricMode === "allOutflows" ? b.expense + b.otherOut : b.expense;
      const secondaryValue =
        metricMode === "incomeVsExpense"
          ? b.income
          : metricMode === "allOutflows"
          ? b.otherOut
          : 0;
      return {
        ...b,
        primaryValue,
        secondaryValue,
      };
    });

    let peakIdx = -1;
    let maxVal = 0;
    withPrimary.forEach((b, idx) => {
      if (b.primaryValue > maxVal) {
        maxVal = b.primaryValue;
        peakIdx = idx;
      }
    });

    return withPrimary.map((item, idx) => ({
      ...item,
      isHighlight: idx === peakIdx && item.primaryValue > 0,
    }));
  }, [activeAllTxs, granularity, metricMode]);

  const bucketCapTarget = useMemo(() => {
    if (granularity === "daily14") return Math.round(baseMonthlyBudget / 30);
    if (granularity === "dailyMonth")
      return Math.round((baseMonthlyBudget * 3) / 30);
    if (granularity === "weekly8")
      return Math.round((baseMonthlyBudget * 7) / 30);
    return baseMonthlyBudget;
  }, [granularity, baseMonthlyBudget]);

  const maxChartVal = useMemo(() => {
    const dataMax = Math.max(
      100,
      ...trajectorySeries.map((b) =>
        Math.max(b.primaryValue, b.secondaryValue)
      )
    );
    const rawTarget = scaleToCap
      ? Math.max(dataMax * 1.1, bucketCapTarget * 1.12)
      : dataMax * 1.16;

    const magnitude = Math.pow(10, Math.floor(Math.log10(rawTarget)));
    const normalized = rawTarget / magnitude;
    let niceNorm = 1;
    if (normalized <= 1.2) niceNorm = 1.2;
    else if (normalized <= 1.6) niceNorm = 1.6;
    else if (normalized <= 2) niceNorm = 2;
    else if (normalized <= 2.4) niceNorm = 2.4;
    else if (normalized <= 3.2) niceNorm = 3.2;
    else if (normalized <= 4) niceNorm = 4;
    else if (normalized <= 6) niceNorm = 6;
    else if (normalized <= 8) niceNorm = 8;
    else niceNorm = 10;

    return niceNorm * magnitude;
  }, [trajectorySeries, scaleToCap, bucketCapTarget]);

  // ============================================================================
  // 2. Ring Breakdown
  // ============================================================================
  const ringBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { amount: number; count: number; color?: string }
    >();
    let total = 0;

    if (ringMode === "instrument") {
      for (const tx of periodTxs) {
        if (tx.txType === "Expense") {
          total += tx.amount;
          const prev = map.get(tx.paymentMethodName) || { amount: 0, count: 0 };
          map.set(tx.paymentMethodName, {
            amount: prev.amount + tx.amount,
            count: prev.count + 1,
          });
        }
      }
    } else if (ringMode === "category") {
      for (const tx of periodTxs) {
        if (tx.txType !== "Expense") continue;
        total += tx.amount;
        const prev = map.get(tx.categoryName) || {
          amount: 0,
          count: 0,
          color: tx.categoryColor,
        };
        map.set(tx.categoryName, {
          amount: prev.amount + tx.amount,
          count: prev.count + 1,
          color: tx.categoryColor || prev.color,
        });
      }
    } else {
      const typeMeta: Record<string, { label: string; color: string }> = {
        Expense: { label: "Expenses", color: "#f43f5e" },
        Income: { label: "Income", color: "#10b981" },
        OtherOut: { label: "Other Out (Splits/Loans)", color: "#f59e0b" },
        OtherIn: { label: "Other In (Refunds/Splits)", color: "#14b8a6" },
        BillSettlement: { label: "Card Bill Settlements", color: "#38bdf8" },
      };
      for (const tx of periodTxs) {
        const meta = typeMeta[tx.txType] || {
          label: tx.txType,
          color: "#a855f7",
        };
        total += tx.amount;
        const prev = map.get(meta.label) || {
          amount: 0,
          count: 0,
          color: meta.color,
        };
        map.set(meta.label, {
          amount: prev.amount + tx.amount,
          count: prev.count + 1,
          color: meta.color,
        });
      }
    }

    return {
      total,
      items: Array.from(map.entries())
        .sort((a, b) => b[1].amount - a[1].amount)
        .map(([name, info], idx) => ({
          name,
          amount: info.amount,
          count: info.count,
          pct: total > 0 ? Math.round((info.amount / total) * 100) : 0,
          color: info.color || RING_PALETTE[idx % RING_PALETTE.length],
        })),
    };
  }, [periodTxs, ringMode]);

  // ============================================================================
  // 3. Period-Scoped Category Budget Matrix
  // ============================================================================
  const periodCategoryRows = useMemo(() => {
    const spentByCat = new Map<string, { spent: number; count: number }>();
    for (const tx of periodTxs) {
      if (tx.txType === "Expense" && tx.categoryId) {
        const prev = spentByCat.get(tx.categoryId) || { spent: 0, count: 0 };
        spentByCat.set(tx.categoryId, {
          spent: prev.spent + tx.amount,
          count: prev.count + 1,
        });
      }
    }

    const periodRatio =
      baseMonthlyBudget > 0 ? periodCap / baseMonthlyBudget : 1;

    return categories
      .filter((c) => c.kind !== "Income")
      .map((cat) => {
        const stat = spentByCat.get(cat.id) || { spent: 0, count: 0 };
        const monthlyCap = cat.monthlyBudget || 0;
        const scaledCap =
          monthlyCap > 0 ? Math.round(monthlyCap * periodRatio) : 0;
        const pct =
          scaledCap > 0 ? Math.round((stat.spent / scaledCap) * 100) : 0;
        const over = scaledCap > 0 && stat.spent > scaledCap;
        const warn = scaledCap > 0 && pct >= 80 && !over;
        return {
          cat,
          spent: stat.spent,
          txCount: stat.count,
          monthlyCap,
          scaledCap,
          pct,
          over,
          warn,
        };
      })
      .filter((row) => {
        if (budgetFilter === "active") {
          return row.spent > 0 || row.monthlyCap > 0;
        }
        if (budgetFilter === "alerts") {
          return row.over || row.warn || row.spent > 0;
        }
        return true;
      })
      .sort((a, b) => b.spent - a.spent || b.scaledCap - a.scaledCap);
  }, [categories, periodTxs, periodCap, baseMonthlyBudget, budgetFilter]);

  // ============================================================================
  // 4. Top Sources Leaderboard
  // ============================================================================
  const topSources = useMemo(() => {
    const map = new Map<
      string,
      { amount: number; count: number; categoryName: string }
    >();
    let total = 0;
    for (const tx of periodTxs) {
      if (tx.txType !== sourceMode) continue;
      total += tx.amount;
      const prev = map.get(tx.sourceName) || {
        amount: 0,
        count: 0,
        categoryName: tx.categoryName,
      };
      map.set(tx.sourceName, {
        amount: prev.amount + tx.amount,
        count: prev.count + 1,
        categoryName: tx.categoryName || prev.categoryName,
      });
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1].amount - a[1].amount)
      .slice(0, 6)
      .map(([name, info]) => ({
        name,
        amount: info.amount,
        count: info.count,
        avg: info.count > 0 ? info.amount / info.count : 0,
        categoryName: info.categoryName,
        pct: total > 0 ? Math.round((info.amount / total) * 100) : 0,
      }));
  }, [periodTxs, sourceMode]);

  // ============================================================================
  // 5. Day-of-Week & Time-of-Day Spending Rhythm
  // ============================================================================
  const spendingRhythm = useMemo(() => {
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const days = dayNames.map((label) => ({ label, amount: 0, count: 0 }));

    const slots = [
      {
        id: "morning",
        label: "Morning",
        shortWindow: "(6a–12p)",
        amount: 0,
        count: 0,
      },
      {
        id: "afternoon",
        label: "Afternoon",
        shortWindow: "(12p–5p)",
        amount: 0,
        count: 0,
      },
      {
        id: "evening",
        label: "Evening",
        shortWindow: "(5p–10p)",
        amount: 0,
        count: 0,
      },
      {
        id: "night",
        label: "Late Night",
        shortWindow: "(10p–6a)",
        amount: 0,
        count: 0,
      },
    ];

    for (const tx of periodTxs) {
      if (tx.txType !== "Expense" && tx.txType !== "OtherOut") continue;
      const [datePart, timePart] = tx.timestamp.split("T");
      if (datePart) {
        const [y, m, d] = datePart.split("-").map(Number);
        const dt = new Date(y, (m || 1) - 1, d || 1);
        const dow = dt.getDay();
        if (days[dow]) {
          days[dow].amount += tx.amount;
          days[dow].count += 1;
        }
      }
      const hour = timePart ? Number(timePart.slice(0, 2)) || 0 : 12;
      if (hour >= 6 && hour < 12) {
        slots[0].amount += tx.amount;
        slots[0].count += 1;
      } else if (hour >= 12 && hour < 17) {
        slots[1].amount += tx.amount;
        slots[1].count += 1;
      } else if (hour >= 17 && hour < 22) {
        slots[2].amount += tx.amount;
        slots[2].count += 1;
      } else {
        slots[3].amount += tx.amount;
        slots[3].count += 1;
      }
    }

    const maxDayAmt = Math.max(1, ...days.map((d) => d.amount));
    const maxSlotAmt = Math.max(1, ...slots.map((s) => s.amount));
    const totalSlotAmt = slots.reduce((s, x) => s + x.amount, 0);

    return {
      days: days.map((d) => ({
        ...d,
        pctOfPeak: Math.round((d.amount / maxDayAmt) * 100),
        isPeak: d.amount > 0 && d.amount === maxDayAmt,
      })),
      slots: slots.map((s) => ({
        ...s,
        pct: totalSlotAmt > 0 ? Math.round((s.amount / totalSlotAmt) * 100) : 0,
        isPeak: s.amount > 0 && s.amount === maxSlotAmt,
      })),
    };
  }, [periodTxs]);

  const formatAxisLabel = (val: number) => {
    if (val <= 0) return "0";
    if (val >= 100000) return `${(val / 100000).toFixed(1)}L`;
    if (val >= 1000) {
      const k = val / 1000;
      return Number.isInteger(k) ? `${k}k` : `${k.toFixed(1)}k`;
    }
    return String(Math.round(val));
  };

  const categoryFilterOptions = useMemo(
    () => [
      { value: "ALL", label: "Category: All Categories" },
      ...categories.map((c) => ({
        value: c.id,
        label: c.name,
        dotColor: c.color,
      })),
    ],
    [categories]
  );

  const pmFilterOptions = useMemo(
    () => [
      { value: "ALL", label: "Instrument: All Instruments" },
      ...paymentMethods.map((pm) => ({
        value: pm.id,
        label: pm.name,
      })),
    ],
    [paymentMethods]
  );

  // Actionable Cash-Flow Health Diagnostics (moved from Dashboard with real drivers)
  const healthDiagnostics = useMemo(() => {
    const budgetScore = Math.max(0, 100 - Math.max(0, budgetUsedPct * 0.75));
    const savingsRate =
      metrics.totalIncome > 0
        ? Math.round((metrics.netBalance / metrics.totalIncome) * 100)
        : null;
    const savingsBonus =
      savingsRate === null ? 0 : savingsRate >= 30 ? 8 : savingsRate < 0 ? -12 : 0;
    const duePenalty =
      baseMonthlyBudget > 0 && totalUnsettledDues > baseMonthlyBudget * 0.5
        ? 10
        : totalUnsettledDues > baseMonthlyBudget * 0.25
        ? 5
        : 0;
    const score = Math.max(
      10,
      Math.min(100, Math.round(budgetScore + savingsBonus - duePenalty))
    );

    const tone: "emerald" | "amber" | "rose" =
      budgetUsedPct >= 100 || score < 50
        ? "rose"
        : budgetUsedPct >= 80 || score < 75
        ? "amber"
        : "emerald";
    const verdict =
      budgetUsedPct >= 100
        ? "Over Cap"
        : score >= 85
        ? "Healthy"
        : score >= 65
        ? "On Track"
        : "Watch Pace";

    const pacePct =
      baseMonthlyBudget > 0
        ? Math.round((projected30DayBurn / baseMonthlyBudget) * 100)
        : 0;
    const remainingDaysForPacing = (() => {
      const now = new Date();
      const todayLocalMs = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
      ).getTime();
      if (datePreset === "custom" && customEndDate) {
        const endMs = parseLocalYmdMs(customEndDate);
        if (Number.isFinite(endMs) && endMs >= todayLocalMs) {
          return Math.max(1, Math.round((endMs - todayLocalMs) / 86400000) + 1);
        }
      }
      if (datePreset === "month") {
        const daysInMonth = new Date(
          now.getFullYear(),
          now.getMonth() + 1,
          0
        ).getDate();
        return Math.max(1, daysInMonth - now.getDate() + 1);
      }
      return Math.max(1, effectiveElapsedDays);
    })();
    const safeDailyRemaining =
      budgetHeadroom > 0 ? budgetHeadroom / remainingDaysForPacing : 0;

    return {
      score,
      tone,
      verdict,
      savingsRate,
      pacePct,
      safeDailyRemaining,
      remainingDaysForPacing,
    };
  }, [
    budgetUsedPct,
    metrics.totalIncome,
    metrics.netBalance,
    baseMonthlyBudget,
    totalUnsettledDues,
    projected30DayBurn,
    budgetHeadroom,
    effectiveElapsedDays,
    datePreset,
    customEndDate,
  ]);

  const hasDimensionFilter =
    filterCategoryId !== "ALL" || filterPaymentMethodId !== "ALL";

  const trajectoryTotals = useMemo(
    () =>
      trajectorySeries.reduce(
        (acc, b) => ({
          primary: acc.primary + b.primaryValue,
          secondary: acc.secondary + b.secondaryValue,
          expense: acc.expense + b.expense,
          income: acc.income + b.income,
        }),
        { primary: 0, secondary: 0, expense: 0, income: 0 }
      ),
    [trajectorySeries]
  );

  return (
    <div className="fl-stack">
      {/* 1. Compact Dimension Slicer Bar (Period tabs live in top header bar) */}
      <SurfaceCard className="!py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
            <span className="text-xs font-medium text-slate-400 dark:text-zinc-500 mr-0.5 shrink-0">
              Slice by:
            </span>
            <OrvenSelect
              size="sm"
              value={filterCategoryId}
              onChange={setFilterCategoryId}
              options={categoryFilterOptions}
              className="flex-1 min-w-[8.75rem] sm:flex-none sm:w-48"
            />
            <OrvenSelect
              size="sm"
              value={filterPaymentMethodId}
              onChange={setFilterPaymentMethodId}
              options={pmFilterOptions}
              className="flex-1 min-w-[9rem] sm:flex-none sm:w-52"
            />
            {hasDimensionFilter && (
              <ActionButton
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFilterCategoryId("ALL");
                  setFilterPaymentMethodId("ALL");
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Slice</span>
              </ActionButton>
            )}
            <span className="text-xs text-slate-400 dark:text-zinc-500 tabular-nums">
              · {periodTxs.length}{" "}
              {periodTxs.length === 1 ? "entry" : "entries"} in{" "}
              {periodInfo.periodDescription}
            </span>
            {distinctCurrencies.length > 1 && (
              <StatusPill
                tone="amber"
                title={`Mixed currencies (${distinctCurrencies.join(", ")}) are summed nominally without FX conversion`}
              >
                Mixed: {distinctCurrencies.join(" / ")}
              </StatusPill>
            )}
          </div>

          {datePreset === "custom" ? (
            <div className="flex flex-wrap items-center gap-2 text-xs w-full sm:w-auto">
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
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
              <span>
                {periodInfo.shortLabel} Budget Cap:{" "}
                <strong className="text-slate-800 dark:text-zinc-200 tabular-nums">
                  {formatCurrency(periodCap, currency)}
                </strong>
              </span>
              {periodCap !== baseMonthlyBudget && (
                <>
                  <span>·</span>
                  <span>
                    Base:{" "}
                    <strong className="text-slate-700 dark:text-zinc-300 tabular-nums">
                      {formatCurrency(baseMonthlyBudget, currency)}/mo
                    </strong>
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </SurfaceCard>

      {/* 1.5. Cash-Flow Health & Pacing Diagnostics (Actionable Drivers) */}
      <SurfaceCard
        glow={healthDiagnostics.tone}
        className="fl-grid-12 gap-4 items-center"
      >
        <div className="fl-col-4 space-y-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 min-w-0">
              <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="truncate">
                Cash-flow health · {periodInfo.shortLabel}
              </span>
            </span>
            <StatusPill tone={healthDiagnostics.tone}>
              {healthDiagnostics.verdict}
            </StatusPill>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="fl-metric font-bold tabular-nums text-slate-900 dark:text-white">
              {healthDiagnostics.score}
            </span>
            <span className="text-xs text-slate-400 dark:text-zinc-500 tabular-nums">
              / 100 composite score
            </span>
          </div>
          <SegmentedMeter
            percent={healthDiagnostics.score}
            segments={24}
            tone={healthDiagnostics.tone}
            label={`${budgetUsedPct}% cap`}
          />
        </div>

        <div className="fl-col-8 fl-grid-diag-4 gap-2.5 text-xs">
          <div className="p-2.5 rounded-xl bg-slate-100/75 dark:bg-white/[0.025] space-y-0.5 min-w-0">
            <div className="text-[0.6875rem] text-slate-500 dark:text-zinc-400 leading-snug">
              Budget headroom
            </div>
            <div
              className={`font-semibold tabular-nums leading-snug ${
                budgetHeadroom >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {budgetHeadroom >= 0
                ? `${formatCurrency(budgetHeadroom, currency, true)} left`
                : `${formatCurrency(Math.abs(budgetHeadroom), currency, true)} over`}
            </div>
            <div
              className="text-[0.6875rem] text-slate-400 dark:text-zinc-500 tabular-nums leading-snug"
              title={
                budgetHeadroom > 0
                  ? `Remaining headroom spread across ${healthDiagnostics.remainingDaysForPacing} day(s)`
                  : "Exceeded period cap"
              }
            >
              {budgetHeadroom > 0
                ? `~${formatCurrency(healthDiagnostics.safeDailyRemaining, currency, true)}/d (${healthDiagnostics.remainingDaysForPacing}d)`
                : "Exceeded period cap"}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-100/75 dark:bg-white/[0.025] space-y-0.5 min-w-0">
            <div className="text-[0.6875rem] text-slate-500 dark:text-zinc-400 leading-snug">
              30D burn pace
            </div>
            <div
              className={`font-semibold tabular-nums leading-snug ${
                healthDiagnostics.pacePct > 100
                  ? "text-rose-600 dark:text-rose-400"
                  : healthDiagnostics.pacePct > 85
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-slate-900 dark:text-white"
              }`}
            >
              {healthDiagnostics.pacePct}% of cap
            </div>
            <div className="text-[0.6875rem] text-slate-400 dark:text-zinc-500 tabular-nums leading-snug">
              {formatCurrency(projected30DayBurn, currency, true)} / 30d
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-100/75 dark:bg-white/[0.025] space-y-0.5 min-w-0">
            <div className="text-[0.6875rem] text-slate-500 dark:text-zinc-400 leading-snug">
              Savings rate
            </div>
            <div
              className={`font-semibold tabular-nums leading-snug ${
                healthDiagnostics.savingsRate === null
                  ? "text-slate-700 dark:text-zinc-300"
                  : healthDiagnostics.savingsRate >= 20
                  ? "text-emerald-600 dark:text-emerald-400"
                  : healthDiagnostics.savingsRate < 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-amber-600 dark:text-amber-400"
              }`}
            >
              {healthDiagnostics.savingsRate === null
                ? "No income logged"
                : `${healthDiagnostics.savingsRate}% saved`}
            </div>
            <div className="text-[0.6875rem] text-slate-400 dark:text-zinc-500 tabular-nums leading-snug">
              Net {metrics.netBalance >= 0 ? "+" : ""}
              {formatCurrency(metrics.netBalance, currency, true)}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-100/75 dark:bg-white/[0.025] space-y-0.5 min-w-0">
            <div className="text-[0.6875rem] text-slate-500 dark:text-zinc-400 leading-snug">
              Unsettled card dues
            </div>
            <div
              className={`font-semibold tabular-nums leading-snug ${
                totalUnsettledDues === 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-amber-600 dark:text-amber-400"
              }`}
            >
              {totalUnsettledDues === 0
                ? "All settled"
                : formatCurrency(totalUnsettledDues, currency, true)}
            </div>
            <div className="text-[0.6875rem] text-slate-400 dark:text-zinc-500 tabular-nums leading-snug">
              {monthlyRecurringBurn > 0
                ? `${formatCurrency(monthlyRecurringBurn, currency, true)}/mo fixed`
                : `${cardSharePct}% via cards`}
            </div>
          </div>
        </div>
      </SurfaceCard>

      {/* 2. 6-Card Financial Intelligence & Velocity KPI Grid */}
      <div className="fl-grid-kpi-6 fl-grid-gap">
        {/* Card 1: Period Expense & Budget Pacing */}
        <SurfaceCard
          kpi
          glow={
            budgetUsedPct >= 100
              ? "rose"
              : budgetUsedPct >= 80
              ? "amber"
              : "emerald"
          }
          className="flex flex-col justify-between"
        >
          <KpiCardHeader
            title={`Expenses · ${periodInfo.cardSuffix}`}
            tooltip={`Total expenses in ${periodInfo.periodDescription} vs prorated ${periodInfo.shortLabel} budget cap`}
          />
          <div
            className="my-2 fl-metric font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap"
            title={formatCurrency(metrics.totalExpenses, currency)}
          >
            {formatCurrency(metrics.totalExpenses, currency, true)}
          </div>
          <div className="space-y-1.5">
            <SegmentedMeter
              percent={budgetUsedPct}
              segments={18}
              label={`${budgetUsedPct}%`}
            />
            <div className="text-[0.6875rem] text-slate-500 dark:text-zinc-400 tabular-nums truncate">
              {budgetHeadroom >= 0
                ? `${formatCurrency(budgetHeadroom, currency, true)} headroom left`
                : `${formatCurrency(Math.abs(budgetHeadroom), currency, true)} over cap`}
            </div>
          </div>
        </SurfaceCard>

        {/* Card 2: Daily Burn Velocity & 30D Run-Rate */}
        <SurfaceCard kpi className="flex flex-col justify-between">
          <KpiCardHeader
            title={`Daily burn · ${periodInfo.shortLabel}`}
            tooltip={`Average daily expense across ${effectiveElapsedDays} active day(s) in window, plus 30-day projected run-rate`}
          />
          <div
            className="my-2 fl-metric font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap"
            title={`${formatCurrency(dailyBurnRate, currency)} / day`}
          >
            {formatCurrency(dailyBurnRate, currency, true)}
            <span className="text-xs font-normal text-slate-400 dark:text-zinc-500">
              /d
            </span>
          </div>
          <TrendBadge
            direction={
              metrics.totalExpenses === 0
                ? "neutral"
                : projected30DayBurn <= baseMonthlyBudget
                ? "up"
                : "down"
            }
            positiveIsGood={true}
            text={`30D pace: ${formatCurrency(
              projected30DayBurn,
              currency,
              true
            )}`}
          />
        </SurfaceCard>

        {/* Card 3: Period Income & Net Savings Rate */}
        <SurfaceCard kpi className="flex flex-col justify-between">
          <KpiCardHeader
            title={`Income & net · ${periodInfo.shortLabel}`}
            tooltip={`Total income and net savings rate (Income − Expenses) for ${periodInfo.periodDescription}`}
          />
          <div
            className="my-2 fl-metric font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap"
            title={formatCurrency(metrics.totalIncome, currency)}
          >
            {formatCurrency(metrics.totalIncome, currency, true)}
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
                ? `${savingsRatePct}% saved`
                : `Net ${formatCurrency(metrics.netBalance, currency, true)}`
            }
            subtext={`(${incomeTxs.length} in)`}
          />
        </SurfaceCard>

        {/* Card 4: Peak Expense & Average Ticket Size */}
        <SurfaceCard kpi className="flex flex-col justify-between">
          <KpiCardHeader
            title={`Avg & peak ticket · ${periodInfo.shortLabel}`}
            tooltip="Average expense transaction amount and largest single expense in the selected window"
          />
          <div
            className="my-2 fl-metric font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap"
            title={`Average expense: ${formatCurrency(avgExpenseTicket, currency)}`}
          >
            {formatCurrency(avgExpenseTicket, currency, true)}
          </div>
          <div className="text-xs text-slate-500 dark:text-zinc-400 truncate tabular-nums">
            {largestExpenseTx ? (
              <span
                title={`Peak: ${largestExpenseTx.sourceName} (${formatCurrency(
                  largestExpenseTx.amount,
                  currency
                )})`}
              >
                Peak:{" "}
                <strong className="text-slate-800 dark:text-zinc-200">
                  {formatCurrency(largestExpenseTx.amount, currency, true)}
                </strong>{" "}
                ({largestExpenseTx.sourceName})
              </span>
            ) : (
              <span>0 expenses in period</span>
            )}
          </div>
        </SurfaceCard>

        {/* Card 5: Credit & Pay Later Share vs Unsettled Dues */}
        <SurfaceCard kpi className="flex flex-col justify-between">
          <KpiCardHeader
            title={`Card spend · ${periodInfo.shortLabel}`}
            tooltip="Credit Card & Pay Later spend during this period and current unsettled bill balance"
          />
          <div
            className="my-2 fl-metric font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap"
            title={formatCurrency(metrics.creditAndPayLaterSpend, currency)}
          >
            {formatCurrency(metrics.creditAndPayLaterSpend, currency, true)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs tabular-nums text-slate-500 dark:text-zinc-400">
            <span className="text-amber-600 dark:text-amber-300 font-medium whitespace-nowrap">
              {cardSharePct}% of spend
            </span>
            <span
              className="truncate"
              title={`Unsettled Due: ${formatCurrency(totalUnsettledDues, currency)}`}
            >
              Due: {formatCurrency(totalUnsettledDues, currency, true)}
            </span>
          </div>
        </SurfaceCard>

        {/* Card 6: Other In / Out */}
        <SurfaceCard kpi className="flex flex-col justify-between">
          <KpiCardHeader
            title={`Other in / out · ${periodInfo.shortLabel}`}
            tooltip={`Transfers, friend splits, loans & refunds (${otherInTxs.length} in, ${otherOutTxs.length} out)`}
          />
          <div
            className="my-2 fl-metric font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap"
            title={`${metrics.otherNet >= 0 ? "+" : ""}${formatCurrency(
              metrics.otherNet,
              currency
            )}`}
          >
            {metrics.otherNet >= 0 ? "+" : ""}
            {formatCurrency(metrics.otherNet, currency, true)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs tabular-nums text-slate-500 dark:text-zinc-400">
            <span className="whitespace-nowrap">
              In:{" "}
              <strong className="font-medium text-emerald-600 dark:text-emerald-400">
                {formatCurrency(metrics.otherIn, currency, true)}
              </strong>
            </span>
            <span className="whitespace-nowrap">
              Out:{" "}
              <strong className="font-medium text-amber-600 dark:text-amber-300">
                {formatCurrency(metrics.otherOut, currency, true)}
              </strong>
            </span>
          </div>
        </SurfaceCard>
      </div>

      {/* 3. Row 1: Interactive Cash-Flow Trajectory Chart (7 cols) + Multi-Mode Ring Chart (5 cols) */}
      <div className="fl-grid-12 fl-grid-gap">
        <SurfaceCard className="fl-col-7 flex flex-col justify-between space-y-3.5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <KpiCardHeader
                title="Cash-flow trajectory & peak burn"
                tooltip="Switch granularity (14D / Month / 8W / 8M), compare Income vs Expenses side-by-side, or toggle budget-cap scaling"
              />

              <SegmentedTabs
                size="xs"
                scrollable
                value={granularity}
                onChange={setGranularity}
                options={GRANULARITY_TABS}
                ariaLabel="Chart granularity"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-baseline gap-2.5 sm:gap-3">
                <span className="fl-metric font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatCurrency(trajectoryTotals.primary, currency)}
                </span>
                <TrendBadge
                  direction={
                    trajectoryTotals.income > trajectoryTotals.expense
                      ? "up"
                      : trajectoryTotals.expense > 0
                      ? "down"
                      : "neutral"
                  }
                  positiveIsGood={true}
                  text={
                    metricMode === "incomeVsExpense"
                      ? `Income ${formatCurrency(
                          trajectoryTotals.income,
                          currency,
                          true
                        )}`
                      : `Net ${
                          metrics.netBalance >= 0 ? "+" : ""
                        }${formatCurrency(metrics.netBalance, currency, true)}`
                  }
                  subtext={`(${
                    GRANULARITY_TABS.find((g) => g.value === granularity)
                      ?.label || "window"
                  })`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 max-w-full">
                <SegmentedTabs
                  size="xs"
                  scrollable
                  value={metricMode}
                  onChange={setMetricMode}
                  options={METRIC_MODE_TABS}
                  ariaLabel="Chart metric mode"
                />

                <button
                  type="button"
                  onClick={() => setScaleToCap((prev) => !prev)}
                  title={
                    scaleToCap
                      ? "Currently scaled to full budget cap — click to auto-scale bars to actual data"
                      : "Auto-scaled to actual data — click to include full budget cap line in scale"
                  }
                  className={`h-8 px-2.5 rounded-lg inline-flex items-center justify-center text-[0.6875rem] leading-none font-medium cursor-pointer transition-all ${
                    scaleToCap
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold"
                      : "orven-btn-glass text-slate-600 dark:text-zinc-300"
                  }`}
                >
                  {scaleToCap ? "Scale: Cap" : "Scale: Auto"}
                </button>
              </div>
            </div>
          </div>

          <OrvenTrajectoryChart
            buckets={trajectorySeries}
            maxVal={maxChartVal}
            targetValue={bucketCapTarget}
            showSecondary={metricMode === "incomeVsExpense"}
            primaryLabel={
              metricMode === "allOutflows" ? "Outflow" : "Expenses"
            }
            secondaryLabel="Income"
            formatValue={(val) => formatCurrency(val, currency, true)}
            formatAxisLabel={formatAxisLabel}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-white/[0.05] text-xs text-slate-500 dark:text-zinc-400">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>
                  {metricMode === "allOutflows"
                    ? "Peak Outflow"
                    : "Peak Expense"}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500/40" />
                <span>
                  {metricMode === "allOutflows"
                    ? "Regular Outflow"
                    : "Regular Expense"}
                </span>
              </span>
              {metricMode === "incomeVsExpense" && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-sky-400" />
                  <span>Income</span>
                </span>
              )}
              {bucketCapTarget <= maxChartVal && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 border-t border-dashed border-amber-400/70" />
                  <span>
                    Bucket Cap ({formatCurrency(bucketCapTarget, currency, true)})
                  </span>
                </span>
              )}
            </div>
            <span className="tabular-nums">
              Fixed Recurring Base:{" "}
              <strong className="text-slate-700 dark:text-zinc-200">
                {formatCurrency(monthlyRecurringBurn, currency)}/mo
              </strong>
            </span>
          </div>
        </SurfaceCard>

        {/* Right 5 Cols: Multi-Mode Ring Chart */}
        <SurfaceCard className="fl-col-5 flex flex-col justify-between space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <KpiCardHeader
              title={`Distribution · ${periodInfo.shortLabel}`}
              tooltip="Switch between Payment Instrument, Category, and Cash-Flow Type breakdowns. Hover any segment to inspect."
            />
            <SegmentedTabs
              size="xs"
              scrollable
              value={ringMode}
              onChange={setRingMode}
              options={RING_MODE_TABS}
              ariaLabel="Distribution breakdown mode"
            />
          </div>

          <OrvenDonutRing
            total={ringBreakdown.total}
            centerLabel={
              ringMode === "flowType"
                ? "Total volume"
                : `${periodInfo.shortLabel} spend`
            }
            items={ringBreakdown.items}
            formatValue={(val, compact) =>
              formatCurrency(val, currency, Boolean(compact))
            }
            emptyText={`No matching transactions in ${periodInfo.periodDescription}`}
          />
        </SurfaceCard>
      </div>

      {/* 4. Row 2: Period-Scoped Category Budget Matrix + Top Sources Leaderboard & Spending Rhythm */}
      <div className="fl-grid-12 fl-grid-gap">
        {/* Left 7 Cols: Category Budget Health Matrix */}
        <SurfaceCard className="fl-col-7 fl-cat-matrix space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <KpiCardHeader
                title={`Category budget health · ${periodInfo.cardSuffix}`}
                tooltip={`Compares category spend in ${periodInfo.periodDescription} against prorated ${periodInfo.shortLabel} category targets. Click the edit icon on any category to update its monthly budget.`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <SegmentedTabs
                size="xs"
                scrollable
                value={budgetFilter}
                onChange={setBudgetFilter}
                options={BUDGET_FILTER_TABS}
                ariaLabel="Filter category budgets"
              />

              {editingOverallCap ? (
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    value={overallCapInput}
                    onChange={(e) => setOverallCapInput(e.target.value)}
                    placeholder="50000"
                    className="w-24 h-8 px-2.5 rounded-lg orven-input text-xs tabular-nums"
                  />
                  <IconActionButton
                    variant="emerald"
                    size="md"
                    onClick={async () => {
                      if (onSaveOverallBudget) {
                        const val = Number(overallCapInput);
                        await onSaveOverallBudget(
                          Number.isFinite(val) && val > 0 ? val : null
                        );
                      }
                      setEditingOverallCap(false);
                    }}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </IconActionButton>
                  <IconActionButton
                    variant="glass"
                    size="md"
                    onClick={() => setEditingOverallCap(false)}
                  >
                    <X className="w-3.5 h-3.5" />
                  </IconActionButton>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setOverallCapInput(String(baseMonthlyBudget));
                    setEditingOverallCap(true);
                  }}
                  title="Click to edit overall monthly budget target"
                  className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg orven-btn-glass text-xs tabular-nums cursor-pointer"
                >
                  <span>
                    {periodInfo.shortLabel} Cap:{" "}
                    <strong>{formatCurrency(periodCap, currency)}</strong>
                  </span>
                  <Edit3 className="w-3 h-3 text-slate-400" />
                </button>
              )}
            </div>
          </div>

          {periodCategoryRows.length === 0 ? (
            <EmptyStateBox
              title={`No categories match this filter in ${periodInfo.periodDescription}`}
              subtitle="Switch the filter pill above to All or log a transaction."
            />
          ) : (
            <div className="divide-y divide-slate-200/60 dark:divide-white/[0.045]">
              {periodCategoryRows.map((row) => {
                const {
                  cat,
                  spent,
                  txCount,
                  monthlyCap,
                  scaledCap,
                  pct,
                  over,
                  warn,
                } = row;
                const isEditing = editingCatId === cat.id;

                return (
                  <div
                    key={cat.id}
                    className="py-2.5 fl-grid-cat-row items-center gap-2 text-sm"
                  >
                    {/* Category Color Node & Name (4 cols) */}
                    <div className="fl-cat-col-4 flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span
                        className="font-medium text-slate-800 dark:text-zinc-100 truncate"
                        title={cat.name}
                      >
                        {cat.name}
                      </span>
                      {txCount > 0 && (
                        <span className="text-[0.6875rem] text-slate-400 dark:text-zinc-500 tabular-nums shrink-0">
                          {txCount}×
                        </span>
                      )}
                      {(over || warn) && (
                        <AlertTriangle
                          className={`w-3.5 h-3.5 shrink-0 ${
                            over
                              ? "text-rose-500 dark:text-rose-400"
                              : "text-amber-500 dark:text-amber-400"
                          }`}
                        />
                      )}
                    </div>

                    {/* Spent vs Prorated Period Cap + Inline Monthly Cap Editor (5 cols) */}
                    <div className="fl-cat-col-5 flex flex-wrap items-center gap-1.5 tabular-nums whitespace-nowrap text-xs">
                      {isEditing ? (
                        <div className="flex items-center gap-1">
                          <span className="text-[0.6875rem] text-slate-500 dark:text-zinc-400">
                            Monthly cap:
                          </span>
                          <input
                            type="number"
                            value={editCatBudgetInput}
                            onChange={(e) =>
                              setEditCatBudgetInput(e.target.value)
                            }
                            placeholder="e.g. 8000"
                            className="w-24 h-7 px-2 rounded-lg orven-input text-xs tabular-nums"
                          />
                          <IconActionButton
                            variant="emerald"
                            size="sm"
                            onClick={async () => {
                              if (onSaveCategoryBudget) {
                                const num = Number(editCatBudgetInput);
                                await onSaveCategoryBudget(
                                  cat,
                                  Number.isFinite(num) && num > 0 ? num : null
                                );
                              }
                              setEditingCatId(null);
                            }}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </IconActionButton>
                          <IconActionButton
                            variant="glass"
                            size="sm"
                            onClick={() => setEditingCatId(null)}
                          >
                            <X className="w-3.5 h-3.5" />
                          </IconActionButton>
                        </div>
                      ) : (
                        <>
                          <span
                            className={`font-semibold ${
                              over
                                ? "text-rose-600 dark:text-rose-400"
                                : warn
                                ? "text-amber-600 dark:text-amber-300"
                                : spent > 0
                                ? "text-slate-900 dark:text-white"
                                : "text-slate-400 dark:text-zinc-500"
                            }`}
                          >
                            {formatCurrency(spent, currency)}
                          </span>
                          {scaledCap > 0 ? (
                            <span className="text-slate-400 dark:text-zinc-500">
                              / {formatCurrency(scaledCap, currency, true)}
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-zinc-500">
                              · No cap
                            </span>
                          )}
                          {onSaveCategoryBudget && (
                            <IconActionButton
                              variant="ghost"
                              size="xs"
                              onClick={() => {
                                setEditingCatId(cat.id);
                                setEditCatBudgetInput(
                                  monthlyCap > 0 ? String(monthlyCap) : ""
                                );
                              }}
                              title={`Edit monthly budget for ${cat.name}`}
                            >
                              <Edit3 className="w-3 h-3" />
                            </IconActionButton>
                          )}
                        </>
                      )}
                    </div>

                    {/* Segmented LED Progress Bar + Clean Tabular Percentage (3 cols) */}
                    <div className="fl-cat-col-3 flex items-center gap-2">
                      <div className="flex-1">
                        <SegmentedMeter
                          percent={pct}
                          segments={16}
                          tone={over ? "rose" : warn ? "amber" : "emerald"}
                        />
                      </div>
                      {scaledCap > 0 && (
                        <span
                          className={`w-8 text-right text-[0.6875rem] tabular-nums font-medium shrink-0 ${
                            over
                              ? "text-rose-600 dark:text-rose-400 font-semibold"
                              : warn
                              ? "text-amber-600 dark:text-amber-300 font-semibold"
                              : spent > 0
                              ? "text-slate-700 dark:text-zinc-300"
                              : "text-slate-400 dark:text-zinc-500"
                          }`}
                        >
                          {pct}%
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SurfaceCard>

        {/* Right 5 Cols: Stacked Top Sources Leaderboard + Day-of-Week / Time-of-Day Rhythm */}
        <div className="fl-col-5 fl-stack min-w-0">
          <SurfaceCard className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <KpiCardHeader
                title={`Top sources · ${periodInfo.shortLabel}`}
                tooltip="Top merchants, payees, or recipients ranked by volume in the selected window"
              />
              <SegmentedTabs
                size="xs"
                scrollable
                value={sourceMode}
                onChange={setSourceMode}
                options={SOURCE_MODE_TABS}
                ariaLabel="Top sources flow mode"
              />
            </div>

            {topSources.length === 0 ? (
              <EmptyStateBox
                title={`No ${sourceMode} sources in ${periodInfo.periodDescription}`}
              />
            ) : (
              <div className="space-y-3">
                {topSources.map((src, idx) => (
                  <div key={src.name} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span
                        className="min-w-0 font-medium text-slate-800 dark:text-zinc-200 flex items-center gap-2"
                        title={`${src.name} (${src.categoryName}) — ${
                          src.count
                        } entries, avg ${formatCurrency(src.avg, currency)}`}
                      >
                        <span className="text-xs font-mono text-slate-400 dark:text-zinc-500 shrink-0">
                          0{idx + 1}
                        </span>
                        <span className="truncate">{src.name}</span>
                        <span className="text-[0.6875rem] text-slate-400 dark:text-zinc-500 shrink-0 tabular-nums">
                          {src.count}×
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums whitespace-nowrap font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(src.amount, currency)}{" "}
                        <span className="text-slate-400 dark:text-zinc-500 text-xs font-normal">
                          ({src.pct}%)
                        </span>
                      </span>
                    </div>
                    <SegmentedMeter
                      percent={Math.max(6, src.pct)}
                      segments={22}
                      tone={sourceMode === "OtherOut" ? "amber" : "emerald"}
                    />
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard className="space-y-3.5">
            <KpiCardHeader
              title={`Spending rhythm (day & time) · ${periodInfo.shortLabel}`}
              tooltip="Reveals which days of the week and times of day carry your highest outflow"
            />

            <OrvenRhythmMatrix
              days={spendingRhythm.days}
              slots={spendingRhythm.slots}
              formatValue={(val, compact) =>
                formatCurrency(val, currency, Boolean(compact))
              }
            />
          </SurfaceCard>
        </div>
      </div>
    </div>
  );
};
