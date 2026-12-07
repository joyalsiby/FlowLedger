use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Transaction {
    pub id: String,
    pub timestamp: String,
    pub amount: f64,
    pub raw_expression: Option<String>,
    pub currency: String,
    pub tx_type: String, // "Expense" | "Income" | "OtherIn" | "OtherOut" | "BillSettlement"
    pub source_id: Option<String>,
    pub source_name: String,
    pub category_id: Option<String>,
    pub category_name: String,
    pub category_color: String,
    pub payment_method_id: Option<String>,
    pub payment_method_name: String,
    pub payment_method_group: String, // "Standard" | "CreditCard" | "PayLater"
    pub settles_method_id: Option<String>,
    pub settles_method_name: Option<String>,
    pub subscription_id: Option<String>,
    pub notes: String,
    pub created_by: String,
    pub pending_delete: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveTransactionInput {
    pub id: Option<String>,
    pub timestamp: String,
    pub amount: f64,
    pub raw_expression: Option<String>,
    pub currency: Option<String>,
    pub tx_type: String,
    pub source_name: String,
    pub category_id: Option<String>,
    pub category_name: Option<String>,
    pub payment_method_id: Option<String>,
    pub payment_method_name: Option<String>,
    pub settles_method_id: Option<String>,
    pub settles_method_name: Option<String>,
    pub subscription_id: Option<String>,
    pub notes: Option<String>,
    pub created_by: Option<String>,
    pub create_subscription: Option<CreateSubscriptionInline>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSubscriptionInline {
    pub frequency: String,
    pub custom_interval_days: Option<i64>,
    pub next_due_date: String,
    pub mode: String, // "AutoLog" | "RemindConfirm"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Source {
    pub id: String,
    pub name: String,
    pub default_category_id: Option<String>,
    pub default_category_name: Option<String>,
    pub last_payment_method_id: Option<String>,
    pub last_payment_method_name: Option<String>,
    pub is_archived: bool,
    pub tx_count: i64,
    pub total_spent: f64,
    pub total_income: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: String,
    pub name: String,
    pub kind: String, // "Expense" | "Income" | "Both"
    pub color: String,
    pub icon: String,
    pub monthly_budget: Option<f64>,
    pub current_month_spent: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PaymentMethod {
    pub id: String,
    pub name: String,
    pub method_group: String, // "Standard" | "CreditCard" | "PayLater"
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CardDueSummary {
    pub payment_method_id: String,
    pub payment_method_name: String,
    pub method_group: String,
    pub total_spent: f64,
    pub total_settled: f64,
    pub total_refunded: f64,
    pub outstanding_due: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubscriptionRule {
    pub id: String,
    pub source_id: Option<String>,
    pub source_name: String,
    pub category_id: Option<String>,
    pub category_name: String,
    pub payment_method_id: Option<String>,
    pub payment_method_name: String,
    pub amount: f64,
    pub frequency: String,
    pub custom_interval_days: Option<i64>,
    pub next_due_date: String,
    pub mode: String, // "AutoLog" | "RemindConfirm"
    pub is_active: bool,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentAuditEntry {
    pub id: String,
    pub timestamp: String,
    pub agent_name: String,
    pub action_type: String,
    pub summary: String,
    pub undo_payload_json: String,
    pub is_reverted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub storage_folder: String,
    pub default_currency: String,
    pub theme: String,
    pub density: String,
    pub overall_monthly_budget: Option<f64>,
    pub global_hotkey: String,
    pub agent_api_enabled: bool,
    pub agent_api_port: u16,
    pub agent_api_token: Option<String>,
    pub require_delete_confirmation: bool,
    pub sample_data_loaded: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FullDatabaseSnapshot {
    pub transactions: Vec<Transaction>,
    pub sources: Vec<Source>,
    pub categories: Vec<Category>,
    pub payment_methods: Vec<PaymentMethod>,
    pub card_dues: Vec<CardDueSummary>,
    pub subscriptions: Vec<SubscriptionRule>,
    pub audit_log: Vec<AgentAuditEntry>,
    pub settings: AppSettings,
}
