import { DateRangePreset, LedgerFilters, Transaction } from "../types";

export const CURRENCY_CONFIG: Record<
  string,
  { symbol: string; locale: string; label: string }
> = {
  INR: { symbol: "₹", locale: "en-IN", label: "INR (₹) — Indian Rupee" },
  USD: { symbol: "$", locale: "en-US", label: "USD ($) — US Dollar" },
  EUR: { symbol: "€", locale: "de-DE", label: "EUR (€) — Euro" },
  GBP: { symbol: "£", locale: "en-GB", label: "GBP (£) — British Pound" },
  AED: { symbol: "AED ", locale: "en-AE", label: "AED — UAE Dirham" },
};

/**
 * Formats numbers using Indian digit grouping (`₹1,00,000.00`) by default,
 * or the chosen currency's locale formatting.
 */
export function formatCurrency(
  amount: number,
  currencyCode: string = "INR",
  compact: boolean = false
): string {
  const cfg = CURRENCY_CONFIG[currencyCode] || CURRENCY_CONFIG.INR;
  const safeAmount = Number.isFinite(amount) ? amount : 0;

  if (compact && Math.abs(safeAmount) >= 100000 && currencyCode === "INR") {
    const lakhs = safeAmount / 100000;
    return `${cfg.symbol}${lakhs.toFixed(2)}L`;
  }

  try {
    return new Intl.NumberFormat(cfg.locale, {
      style: "currency",
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    return `${cfg.symbol}${safeAmount.toFixed(2)}`;
  }
}

export function formatTime12Hour(timePart?: string): string {
  if (!timePart) return "";
  const match = /^(\d{1,2}):(\d{2})/.exec(timePart.trim());
  if (!match) return timePart.slice(0, 5);
  const hour24 = Number(match[1]);
  const minute = match[2];
  if (!Number.isFinite(hour24) || hour24 < 0 || hour24 > 23) {
    return timePart.slice(0, 5);
  }
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${minute} ${period}`;
}

export function formatDateTimeDisplay(isoString: string): {
  dateLabel: string;
  timeLabel: string;
} {
  if (!isoString) return { dateLabel: "-", timeLabel: "" };
  const [datePart, timePart] = isoString.split("T");
  const timeLabel = formatTime12Hour(timePart);
  try {
    const [y, m, d] = datePart.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const dateLabel = dt.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    return {
      dateLabel,
      timeLabel,
    };
  } catch {
    return { dateLabel: datePart, timeLabel };
  }
}

export function getNowIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function getTodayDateString(): string {
  return getNowIsoLocal().slice(0, 10);
}

function formatLocalYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseLocalTimestampMs(ts: string): { ms: number; hasTime: boolean } | null {
  if (!ts) return null;
  const [datePart, timePart] = ts.split("T");
  const dateBits = (datePart || "").split("-").map(Number);
  if (dateBits.length < 3 || dateBits.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const [y, m, d] = dateBits;
  if (timePart) {
    const timeBits = timePart.split(":").map((s) => Number(s.slice(0, 2)));
    const hh = Number.isFinite(timeBits[0]) ? timeBits[0] : 0;
    const mm = Number.isFinite(timeBits[1]) ? timeBits[1] : 0;
    const ss = Number.isFinite(timeBits[2]) ? timeBits[2] : 0;
    return {
      ms: new Date(y, m - 1, d, hh, mm, ss).getTime(),
      hasTime: true,
    };
  }
  return {
    ms: new Date(y, m - 1, d, 0, 0, 0).getTime(),
    hasTime: false,
  };
}

export function matchesDatePreset(
  txTimestamp: string,
  preset: DateRangePreset,
  customStart: string,
  customEnd: string
): boolean {
  if (preset === "all") return true;
  const txDateStr = (txTimestamp || "").slice(0, 10);
  if (!txDateStr) return true;

  const now = new Date();
  const todayStr = formatLocalYmd(now);

  if (preset === "today") {
    const parsed = parseLocalTimestampMs(txTimestamp);
    if (!parsed) return txDateStr === todayStr;
    if (!parsed.hasTime) return txDateStr === todayStr;
    const nowMs = now.getTime();
    const cutoffMs = nowMs - 24 * 60 * 60 * 1000;
    return parsed.ms >= cutoffMs && parsed.ms <= nowMs + 60_000;
  }

  if (preset === "week") {
    const startOf7d = new Date(now);
    startOf7d.setDate(startOf7d.getDate() - 6);
    const startStr = formatLocalYmd(startOf7d);
    return txDateStr >= startStr && txDateStr <= todayStr;
  }

  if (preset === "month") {
    const startOf30d = new Date(now);
    startOf30d.setDate(startOf30d.getDate() - 29);
    const startStr = formatLocalYmd(startOf30d);
    return txDateStr >= startStr && txDateStr <= todayStr;
  }

  if (preset === "year") {
    const startOf365d = new Date(now);
    startOf365d.setDate(startOf365d.getDate() - 364);
    const startStr = formatLocalYmd(startOf365d);
    return txDateStr >= startStr && txDateStr <= todayStr;
  }

  if (preset === "custom") {
    if (customStart && txDateStr < customStart) return false;
    if (customEnd && txDateStr > customEnd) return false;
    return true;
  }

  return true;
}

export function filterTransactions(
  transactions: Transaction[],
  filters: LedgerFilters
): Transaction[] {
  const q = filters.search.trim().toLowerCase();

  return transactions.filter((tx) => {
    if (tx.pendingDelete) return false;

    if (
      !matchesDatePreset(
        tx.timestamp,
        filters.datePreset,
        filters.customStartDate,
        filters.customEndDate
      )
    ) {
      return false;
    }

    if (filters.txType !== "ALL" && tx.txType !== filters.txType) {
      return false;
    }

    if (filters.categoryId !== "ALL" && tx.categoryId !== filters.categoryId) {
      return false;
    }

    if (
      filters.sourceName !== "ALL" &&
      tx.sourceName.toLowerCase() !== filters.sourceName.toLowerCase()
    ) {
      return false;
    }

    if (
      filters.paymentMethodId !== "ALL" &&
      tx.paymentMethodId !== filters.paymentMethodId &&
      tx.settlesMethodId !== filters.paymentMethodId
    ) {
      return false;
    }

    if (filters.subscriptionsOnly && !tx.subscriptionId) {
      return false;
    }

    if (q) {
      const hay =
        `${tx.sourceName} ${tx.categoryName} ${tx.paymentMethodName} ${
          tx.settlesMethodName || ""
        } ${tx.notes} ${tx.amount}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

export function computeSummaryMetrics(transactions: Transaction[]) {
  let totalIncome = 0;
  let totalExpenses = 0;
  let otherIn = 0;
  let otherOut = 0;
  let billSettlements = 0;
  let creditAndPayLaterSpend = 0;

  for (const tx of transactions) {
    if (tx.pendingDelete) continue;
    if (tx.txType === "Income") {
      totalIncome += tx.amount;
    } else if (tx.txType === "Expense") {
      totalExpenses += tx.amount;
      if (
        tx.paymentMethodGroup === "CreditCard" ||
        tx.paymentMethodGroup === "PayLater"
      ) {
        creditAndPayLaterSpend += tx.amount;
      }
    } else if (tx.txType === "OtherIn") {
      otherIn += tx.amount;
    } else if (tx.txType === "OtherOut") {
      otherOut += tx.amount;
    } else if (tx.txType === "BillSettlement") {
      billSettlements += tx.amount;
    }
  }

  return {
    totalIncome,
    totalExpenses,
    netBalance: totalIncome - totalExpenses,
    otherIn,
    otherOut,
    otherNet: otherIn - otherOut,
    billSettlements,
    creditAndPayLaterSpend,
  };
}

export const DATE_RANGE_PRESET_OPTIONS: {
  value: DateRangePreset;
  shortLabel: string;
  pillLabel: string;
  cardTitleSuffix: string;
}[] = [
  {
    value: "today",
    shortLabel: "24h",
    pillLabel: "1D · 24h",
    cardTitleSuffix: "Last 24h",
  },
  {
    value: "week",
    shortLabel: "7D",
    pillLabel: "7D · 7 Days",
    cardTitleSuffix: "7 Days",
  },
  {
    value: "month",
    shortLabel: "30D",
    pillLabel: "1M · 30 Days",
    cardTitleSuffix: "30 Days",
  },
  {
    value: "year",
    shortLabel: "1Y",
    pillLabel: "1Y · 365 Days",
    cardTitleSuffix: "365 Days",
  },
  {
    value: "all",
    shortLabel: "Lifetime",
    pillLabel: "Lifetime",
    cardTitleSuffix: "Lifetime",
  },
  {
    value: "custom",
    shortLabel: "Custom",
    pillLabel: "Custom",
    cardTitleSuffix: "Custom",
  },
];

function parseLocalYmdToMs(ymd: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((ymd || "").trim());
  if (!m) return Number.NaN;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
}

export function computePeriodBudgetInfo(
  preset: DateRangePreset,
  monthlyBudget: number,
  transactions: Transaction[],
  customStart: string = "",
  customEnd: string = ""
): {
  shortLabel: string;
  cardSuffix: string;
  periodDescription: string;
  periodBudgetCap: number;
} {
  const now = new Date();
  const todayLocalMs = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const baseMonthly = monthlyBudget > 0 ? monthlyBudget : 50000;

  if (preset === "today") {
    return {
      shortLabel: "24h",
      cardSuffix: "Last 24h",
      periodDescription: "Last 24 Hours",
      periodBudgetCap: Math.round(baseMonthly / 30),
    };
  }

  if (preset === "week") {
    return {
      shortLabel: "7D",
      cardSuffix: "7 Days",
      periodDescription: "Last 7 Days",
      periodBudgetCap: Math.round((baseMonthly * 7) / 30),
    };
  }

  if (preset === "month") {
    return {
      shortLabel: "30D",
      cardSuffix: "30 Days",
      periodDescription: "Last 30 Days",
      periodBudgetCap: baseMonthly,
    };
  }

  if (preset === "year") {
    return {
      shortLabel: "1Y",
      cardSuffix: "365 Days",
      periodDescription: "Last 365 Days",
      periodBudgetCap: baseMonthly * 12,
    };
  }

  if (preset === "custom") {
    let days = 30;
    if (customStart && customEnd) {
      const startMs = parseLocalYmdToMs(customStart);
      const endMs = parseLocalYmdToMs(customEnd);
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
        days = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
      }
    }
    const label =
      customStart || customEnd
        ? `${customStart || "..."} → ${customEnd || "..."}`
        : "Custom range";
    return {
      shortLabel: `${days}D`,
      cardSuffix: "Custom",
      periodDescription: label,
      periodBudgetCap: Math.round((baseMonthly * days) / 30),
    };
  }

  // Lifetime ("all")
  const activeDates = transactions
    .filter((t) => !t.pendingDelete && t.timestamp)
    .map((t) => t.timestamp.slice(0, 10))
    .sort();
  let lifetimeMonths = 1;
  let sinceLabel = "All recorded entries";
  if (activeDates.length > 0) {
    const earliest = activeDates[0];
    sinceLabel = `Since ${earliest}`;
    const earliestMs = parseLocalYmdToMs(earliest);
    if (Number.isFinite(earliestMs)) {
      const diffDays = Math.max(
        1,
        Math.round((todayLocalMs - earliestMs) / 86400000) + 1
      );
      lifetimeMonths = Math.max(1, Math.ceil(diffDays / 30));
    }
  }

  return {
    shortLabel: "Lifetime",
    cardSuffix: "Lifetime",
    periodDescription: sinceLabel,
    periodBudgetCap: baseMonthly * lifetimeMonths,
  };
}
