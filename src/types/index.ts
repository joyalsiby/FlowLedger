export type TransactionType =
  | "Expense"
  | "Income"
  | "OtherIn"
  | "OtherOut"
  | "BillSettlement";

export type PaymentMethodGroup = "Standard" | "CreditCard" | "PayLater";

export type SubscriptionFrequency =
  | "Weekly"
  | "Monthly"
  | "Quarterly"
  | "Yearly"
  | "CustomDays";

export type SubscriptionMode = "AutoLog" | "RemindConfirm";

export interface Transaction {
  id: string;
  timestamp: string; // YYYY-MM-DDTHH:mm
  amount: number;
  rawExpression?: string | null;
  currency: string;
  txType: TransactionType;
  sourceId?: string | null;
  sourceName: string;
  categoryId?: string | null;
  categoryName: string;
  categoryColor: string;
  paymentMethodId?: string | null;
  paymentMethodName: string;
  paymentMethodGroup: PaymentMethodGroup;
  settlesMethodId?: string | null;
  settlesMethodName?: string | null;
  subscriptionId?: string | null;
  notes: string;
  createdBy: string;
  pendingDelete: boolean;
}

export interface CreateSubscriptionInline {
  frequency: SubscriptionFrequency;
  customIntervalDays?: number | null;
  nextDueDate: string;
  mode: SubscriptionMode;
}

export interface SaveTransactionInput {
  id?: string | null;
  timestamp: string;
  amount: number;
  rawExpression?: string | null;
  currency?: string;
  txType: TransactionType;
  sourceName: string;
  categoryId?: string | null;
  categoryName?: string | null;
  paymentMethodId?: string | null;
  paymentMethodName?: string | null;
  settlesMethodId?: string | null;
  settlesMethodName?: string | null;
  subscriptionId?: string | null;
  notes?: string;
  createdBy?: string;
  createSubscription?: CreateSubscriptionInline | null;
}

export interface Source {
  id: string;
  name: string;
  defaultCategoryId?: string | null;
  defaultCategoryName?: string | null;
  lastPaymentMethodId?: string | null;
  lastPaymentMethodName?: string | null;
  isArchived: boolean;
  txCount: number;
  totalSpent: number;
  totalIncome: number;
}

export interface Category {
  id: string;
  name: string;
  kind: "Expense" | "Income" | "Both";
  color: string;
  icon: string;
  monthlyBudget?: number | null;
  currentMonthSpent: number;
}

export interface PaymentMethod {
  id: string;
  name: string;
  methodGroup: PaymentMethodGroup;
  isActive: boolean;
}

export interface CardDueSummary {
  paymentMethodId: string;
  paymentMethodName: string;
  methodGroup: PaymentMethodGroup;
  totalSpent: number;
  totalSettled: number;
  totalRefunded: number;
  outstandingDue: number;
}

export interface SubscriptionRule {
  id: string;
  sourceId?: string | null;
  sourceName: string;
  categoryId?: string | null;
  categoryName: string;
  paymentMethodId?: string | null;
  paymentMethodName: string;
  amount: number;
  frequency: SubscriptionFrequency;
  customIntervalDays?: number | null;
  nextDueDate: string;
  mode: SubscriptionMode;
  isActive: boolean;
  notes: string;
}

export interface AgentAuditEntry {
  id: string;
  timestamp: string;
  agentName: string;
  actionType: string;
  summary: string;
  undoPayloadJson: string;
  isReverted: boolean;
}

export interface AppSettings {
  storageFolder: string;
  defaultCurrency: string;
  theme: "light" | "dark" | "system";
  density: "comfortable" | "compact";
  overallMonthlyBudget?: number | null;
  globalHotkey: string;
  agentApiEnabled: boolean;
  agentApiPort: number;
  agentApiToken?: string;
  requireDeleteConfirmation: boolean;
  sampleDataLoaded: boolean;
}

export interface FullDatabaseSnapshot {
  transactions: Transaction[];
  sources: Source[];
  categories: Category[];
  paymentMethods: PaymentMethod[];
  cardDues: CardDueSummary[];
  subscriptions: SubscriptionRule[];
  auditLog: AgentAuditEntry[];
  settings: AppSettings;
}

export type DateRangePreset =
  | "all"
  | "today"
  | "week"
  | "month"
  | "year"
  | "custom";

export interface LedgerFilters {
  search: string;
  datePreset: DateRangePreset;
  customStartDate: string;
  customEndDate: string;
  txType: string; // "ALL" | TransactionType
  categoryId: string; // "ALL" | id
  sourceName: string; // "ALL" | name
  paymentMethodId: string; // "ALL" | id
  subscriptionsOnly: boolean;
}

export type NavTab =
  | "dashboard"
  | "subscriptions"
  | "sources"
  | "analytics"
  | "export"
  | "agents"
  | "settings";
