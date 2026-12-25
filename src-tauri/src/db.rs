use crate::models::*;
use chrono::Local;
use rusqlite::{params, Connection, Result};
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

pub fn currency_symbol(code: &str) -> &'static str {
    match code.trim().to_ascii_uppercase().as_str() {
        "USD" => "$",
        "EUR" => "€",
        "GBP" => "£",
        "AED" => "AED ",
        _ => "₹",
    }
}

fn migrate_legacy_appdata_if_needed(new_dir: &Path, legacy_dir: &Path) {
    if !legacy_dir.exists() || new_dir == legacy_dir {
        return;
    }
    let has_new_db = new_dir.join("expenses.db").exists();
    let has_new_cfg = new_dir.join("bootstrap_config.json").exists();
    if has_new_db || has_new_cfg {
        return;
    }

    let _ = fs::create_dir_all(new_dir);

    let legacy_cfg = legacy_dir.join("bootstrap_config.json");
    if let Ok(raw) = fs::read_to_string(&legacy_cfg) {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&raw) {
            if let Some(folder) = json.get("storageFolder").and_then(|v| v.as_str()) {
                let p = PathBuf::from(folder);
                if p != legacy_dir && fs::create_dir_all(&p).is_ok() {
                    let _ = fs::copy(&legacy_cfg, new_dir.join("bootstrap_config.json"));
                    return;
                }
            }
        }
    }

    for fname in [
        "expenses.db",
        "expenses.db-wal",
        "expenses.db-shm",
        "expenses_mirror.json",
        "expenses_mirror.csv",
    ] {
        let src = legacy_dir.join(fname);
        let dst = new_dir.join(fname);
        if src.exists() && !dst.exists() {
            let _ = fs::copy(&src, &dst);
        }
    }
}

pub fn get_default_app_dir() -> PathBuf {
    let base = dirs::data_dir().unwrap_or_else(|| PathBuf::from("."));
    let app_dir = base.join("FlowLedger");
    let legacy_dir = base.join("ExpenseCalculator");
    migrate_legacy_appdata_if_needed(&app_dir, &legacy_dir);
    let _ = fs::create_dir_all(&app_dir);
    app_dir
}

pub fn get_bootstrap_config_path() -> PathBuf {
    get_default_app_dir().join("bootstrap_config.json")
}

pub fn get_configured_storage_folder() -> PathBuf {
    let cfg_path = get_bootstrap_config_path();
    if let Ok(raw) = fs::read_to_string(&cfg_path) {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&raw) {
            if let Some(folder) = json.get("storageFolder").and_then(|v| v.as_str()) {
                let p = PathBuf::from(folder);
                if fs::create_dir_all(&p).is_ok() {
                    return p;
                }
            }
        }
    }
    get_default_app_dir()
}

pub fn set_configured_storage_folder(new_folder: &Path) -> std::io::Result<()> {
    fs::create_dir_all(new_folder)?;
    let cfg_path = get_bootstrap_config_path();
    let payload = serde_json::json!({
        "storageFolder": new_folder.to_string_lossy()
    });
    fs::write(cfg_path, serde_json::to_string_pretty(&payload).unwrap())
}

pub fn open_db(storage_folder: &Path) -> Result<Connection> {
    let _ = fs::create_dir_all(storage_folder);
    let db_path = storage_folder.join("expenses.db");
    let conn = Connection::open(db_path)?;
    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA synchronous = NORMAL;
         PRAGMA foreign_keys = ON;
         PRAGMA busy_timeout = 5000;",
    )?;
    init_schema(&conn)?;
    Ok(conn)
}

fn ensure_column_exists(conn: &Connection, table: &str, column: &str, col_def: &str) -> Result<()> {
    let mut stmt = conn.prepare(&format!("PRAGMA table_info({})", table))?;
    let existing: Vec<String> = stmt
        .query_map([], |r| r.get::<_, String>(1))?
        .filter_map(|r| r.ok())
        .collect();
    if !existing.iter().any(|c| c.eq_ignore_ascii_case(column)) {
        conn.execute_batch(&format!(
            "ALTER TABLE {} ADD COLUMN {} {};",
            table, column, col_def
        ))?;
    }
    Ok(())
}

pub fn init_schema(conn: &Connection) -> Result<()> {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS categories (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE COLLATE NOCASE,
            kind TEXT NOT NULL DEFAULT 'Expense',
            color TEXT NOT NULL DEFAULT '#6366f1',
            icon TEXT NOT NULL DEFAULT 'Tag',
            monthly_budget REAL
        );

        CREATE TABLE IF NOT EXISTS payment_methods (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE COLLATE NOCASE,
            method_group TEXT NOT NULL DEFAULT 'Standard',
            is_active INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS sources (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE COLLATE NOCASE,
            default_category_id TEXT,
            last_payment_method_id TEXT,
            is_archived INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY(default_category_id) REFERENCES categories(id) ON DELETE SET NULL,
            FOREIGN KEY(last_payment_method_id) REFERENCES payment_methods(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS subscriptions (
            id TEXT PRIMARY KEY,
            source_id TEXT,
            category_id TEXT,
            payment_method_id TEXT,
            amount REAL NOT NULL,
            frequency TEXT NOT NULL DEFAULT 'Monthly',
            custom_interval_days INTEGER,
            next_due_date TEXT NOT NULL,
            mode TEXT NOT NULL DEFAULT 'RemindConfirm',
            is_active INTEGER NOT NULL DEFAULT 1,
            notes TEXT NOT NULL DEFAULT '',
            FOREIGN KEY(source_id) REFERENCES sources(id) ON DELETE SET NULL,
            FOREIGN KEY(category_id) REFERENCES categories(id) ON DELETE SET NULL,
            FOREIGN KEY(payment_method_id) REFERENCES payment_methods(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS transactions (
            id TEXT PRIMARY KEY,
            timestamp TEXT NOT NULL,
            amount REAL NOT NULL,
            raw_expression TEXT,
            currency TEXT NOT NULL DEFAULT 'INR',
            tx_type TEXT NOT NULL DEFAULT 'Expense',
            source_id TEXT,
            category_id TEXT,
            payment_method_id TEXT,
            settles_method_id TEXT,
            subscription_id TEXT,
            notes TEXT NOT NULL DEFAULT '',
            created_by TEXT NOT NULL DEFAULT 'user',
            pending_delete INTEGER NOT NULL DEFAULT 0,
            source_fallback TEXT,
            pm_fallback TEXT,
            FOREIGN KEY(source_id) REFERENCES sources(id) ON DELETE SET NULL,
            FOREIGN KEY(category_id) REFERENCES categories(id) ON DELETE SET NULL,
            FOREIGN KEY(payment_method_id) REFERENCES payment_methods(id) ON DELETE SET NULL,
            FOREIGN KEY(settles_method_id) REFERENCES payment_methods(id) ON DELETE SET NULL
        );

        CREATE INDEX IF NOT EXISTS idx_tx_timestamp ON transactions(timestamp DESC);
        CREATE INDEX IF NOT EXISTS idx_tx_type ON transactions(tx_type);
        CREATE INDEX IF NOT EXISTS idx_tx_source ON transactions(source_id);
        CREATE INDEX IF NOT EXISTS idx_tx_category ON transactions(category_id);
        CREATE INDEX IF NOT EXISTS idx_tx_payment ON transactions(payment_method_id);
        CREATE INDEX IF NOT EXISTS idx_tx_settles ON transactions(settles_method_id);
        CREATE INDEX IF NOT EXISTS idx_tx_pending ON transactions(pending_delete);

        CREATE TABLE IF NOT EXISTS agent_audit_log (
            id TEXT PRIMARY KEY,
            timestamp TEXT NOT NULL,
            agent_name TEXT NOT NULL,
            action_type TEXT NOT NULL,
            summary TEXT NOT NULL,
            undo_payload_json TEXT NOT NULL,
            is_reverted INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        ",
    )?;

    // Schema v1 migration: preserve original source/payment names if a source or instrument is later deleted
    ensure_column_exists(conn, "transactions", "source_fallback", "TEXT")?;
    ensure_column_exists(conn, "transactions", "pm_fallback", "TEXT")?;
    conn.execute_batch("PRAGMA user_version = 1;")?;

    seed_defaults_if_empty(conn)?;
    ensure_agent_api_token(conn);
    Ok(())
}

fn seed_defaults_if_empty(conn: &Connection) -> Result<()> {
    let cat_count: i64 = conn.query_row("SELECT COUNT(*) FROM categories", [], |r| r.get(0))?;
    if cat_count == 0 {
        let default_categories = [
            ("cat-food", "Food & Dining", "Expense", "#f97316", "Utensils", Some(8000.0)),
            ("cat-groceries", "Groceries", "Expense", "#10b981", "ShoppingBag", Some(6000.0)),
            ("cat-shopping", "Shopping", "Expense", "#8b5cf6", "ShoppingCart", Some(7000.0)),
            ("cat-transport", "Travel & Commute", "Expense", "#06b6d4", "Car", Some(4000.0)),
            ("cat-bills", "Utilities & Bills", "Expense", "#eab308", "Zap", Some(5000.0)),
            ("cat-rent", "Rent & Housing", "Expense", "#6366f1", "Home", Some(18000.0)),
            ("cat-subs", "Subscriptions", "Expense", "#ec4899", "Repeat", Some(2000.0)),
            ("cat-health", "Health & Fitness", "Expense", "#14b8a6", "HeartPulse", Some(3000.0)),
            ("cat-salary", "Salary & Freelance", "Income", "#22c55e", "Briefcase", None),
            ("cat-invest", "Interest & Returns", "Income", "#16a34a", "TrendingUp", None),
            ("cat-transfer", "Transfers & Refunds", "Both", "#64748b", "ArrowLeftRight", None),
            ("cat-settlement", "Bill Settlement", "Both", "#3b82f6", "CreditCard", None),
        ];
        for (id, name, kind, color, icon, budget) in default_categories {
            conn.execute(
                "INSERT OR IGNORE INTO categories (id, name, kind, color, icon, monthly_budget)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![id, name, kind, color, icon, budget],
            )?;
        }
    }

    let pm_count: i64 = conn.query_row("SELECT COUNT(*) FROM payment_methods", [], |r| r.get(0))?;
    if pm_count == 0 {
        let default_methods = [
            ("pm-upi", "UPI", "Standard"),
            ("pm-cc-generic", "Credit Card", "CreditCard"),
            ("pm-pl-generic", "Pay Later", "PayLater"),
            ("pm-debit", "Debit Card", "Standard"),
            ("pm-cash", "Cash", "Standard"),
            ("pm-bank", "Bank Transfer", "Standard"),
            ("pm-autodebit", "Subscription / Auto-Debit", "Standard"),
        ];
        for (id, name, group) in default_methods {
            conn.execute(
                "INSERT OR IGNORE INTO payment_methods (id, name, method_group, is_active)
                 VALUES (?1, ?2, ?3, 1)",
                params![id, name, group],
            )?;
        }
    }
    Ok(())
}

pub fn load_full_snapshot(conn: &Connection, storage_folder: &Path) -> Result<FullDatabaseSnapshot> {
    load_full_snapshot_internal(conn, storage_folder, false)
}

pub fn load_backup_snapshot(conn: &Connection, storage_folder: &Path) -> Result<FullDatabaseSnapshot> {
    load_full_snapshot_internal(conn, storage_folder, true)
}

fn load_full_snapshot_internal(
    conn: &Connection,
    storage_folder: &Path,
    include_all_audit: bool,
) -> Result<FullDatabaseSnapshot> {
    let current_month_prefix = Local::now().format("%Y-%m").to_string();

    // 1. Categories
    let mut cat_stmt = conn.prepare(
        "SELECT c.id, c.name, c.kind, c.color, c.icon, c.monthly_budget,
                COALESCE((
                    SELECT SUM(t.amount)
                    FROM transactions t
                    WHERE t.category_id = c.id
                      AND t.tx_type = 'Expense'
                      AND t.pending_delete = 0
                      AND substr(t.timestamp, 1, 7) = ?1
                ), 0.0) AS current_month_spent
         FROM categories c
         ORDER BY c.name ASC",
    )?;
    let categories = cat_stmt
        .query_map(params![current_month_prefix], |row| {
            Ok(Category {
                id: row.get(0)?,
                name: row.get(1)?,
                kind: row.get(2)?,
                color: row.get(3)?,
                icon: row.get(4)?,
                monthly_budget: row.get(5)?,
                current_month_spent: (row.get::<_, f64>(6)? * 100.0).round() / 100.0,
            })
        })?
        .collect::<Result<Vec<_>>>()?;

    // 2. Payment Methods
    let mut pm_stmt = conn.prepare(
        "SELECT id, name, method_group, is_active FROM payment_methods ORDER BY
         CASE method_group WHEN 'Standard' THEN 1 WHEN 'CreditCard' THEN 2 ELSE 3 END, name ASC",
    )?;
    let payment_methods = pm_stmt
        .query_map([], |row| {
            Ok(PaymentMethod {
                id: row.get(0)?,
                name: row.get(1)?,
                method_group: row.get(2)?,
                is_active: row.get::<_, i64>(3)? != 0,
            })
        })?
        .collect::<Result<Vec<_>>>()?;

    // 3. Sources
    let mut src_stmt = conn.prepare(
        "SELECT s.id, s.name, s.default_category_id, c.name,
                s.last_payment_method_id, pm.name, s.is_archived,
                COALESCE((SELECT COUNT(*) FROM transactions t WHERE t.source_id = s.id AND t.pending_delete = 0), 0),
                COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.source_id = s.id AND t.tx_type = 'Expense' AND t.pending_delete = 0), 0.0),
                COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.source_id = s.id AND t.tx_type = 'Income' AND t.pending_delete = 0), 0.0)
         FROM sources s
         LEFT JOIN categories c ON s.default_category_id = c.id
         LEFT JOIN payment_methods pm ON s.last_payment_method_id = pm.id
         ORDER BY s.name ASC",
    )?;
    let sources = src_stmt
        .query_map([], |row| {
            Ok(Source {
                id: row.get(0)?,
                name: row.get(1)?,
                default_category_id: row.get(2)?,
                default_category_name: row.get(3)?,
                last_payment_method_id: row.get(4)?,
                last_payment_method_name: row.get(5)?,
                is_archived: row.get::<_, i64>(6)? != 0,
                tx_count: row.get(7)?,
                total_spent: (row.get::<_, f64>(8)? * 100.0).round() / 100.0,
                total_income: (row.get::<_, f64>(9)? * 100.0).round() / 100.0,
            })
        })?
        .collect::<Result<Vec<_>>>()?;

    // 4. Transactions (preserves deleted source/instrument names via source_fallback / pm_fallback)
    let mut tx_stmt = conn.prepare(
        "SELECT t.id, t.timestamp, t.amount, t.raw_expression, t.currency, t.tx_type,
                t.source_id, COALESCE(s.name, t.source_fallback, 'General'),
                t.category_id, COALESCE(c.name, 'Uncategorized'), COALESCE(c.color, '#64748b'),
                t.payment_method_id, COALESCE(pm.name, t.pm_fallback, 'Removed Instrument'), COALESCE(pm.method_group, 'Standard'),
                t.settles_method_id, spm.name,
                t.subscription_id, t.notes, t.created_by, t.pending_delete
         FROM transactions t
         LEFT JOIN sources s ON t.source_id = s.id
         LEFT JOIN categories c ON t.category_id = c.id
         LEFT JOIN payment_methods pm ON t.payment_method_id = pm.id
         LEFT JOIN payment_methods spm ON t.settles_method_id = spm.id
         ORDER BY t.timestamp DESC, t.rowid DESC",
    )?;
    let transactions = tx_stmt
        .query_map([], |row| {
            Ok(Transaction {
                id: row.get(0)?,
                timestamp: row.get(1)?,
                amount: row.get(2)?,
                raw_expression: row.get(3)?,
                currency: row.get(4)?,
                tx_type: row.get(5)?,
                source_id: row.get(6)?,
                source_name: row.get(7)?,
                category_id: row.get(8)?,
                category_name: row.get(9)?,
                category_color: row.get(10)?,
                payment_method_id: row.get(11)?,
                payment_method_name: row.get(12)?,
                payment_method_group: row.get(13)?,
                settles_method_id: row.get(14)?,
                settles_method_name: row.get(15)?,
                subscription_id: row.get(16)?,
                notes: row.get(17)?,
                created_by: row.get(18)?,
                pending_delete: row.get::<_, i64>(19)? != 0,
            })
        })?
        .collect::<Result<Vec<_>>>()?;

    // 5. Card & Pay Later Unsettled Dues (chronological running balance, floored at 0 per settlement/refund)
    let mut card_dues = Vec::new();
    for pm in &payment_methods {
        if pm.method_group == "CreditCard" || pm.method_group == "PayLater" {
            let mut total_spent = 0.0_f64;
            let mut total_settled = 0.0_f64;
            let mut total_refunded = 0.0_f64;
            let mut outstanding_due = 0.0_f64;

            // `transactions` is ordered DESC (timestamp DESC, rowid DESC), so `.rev()` is chronological ASC.
            for tx in transactions.iter().rev() {
                if tx.pending_delete {
                    continue;
                }
                let pm_matches = tx.payment_method_id.as_deref() == Some(pm.id.as_str());
                let settles_matches = tx.settles_method_id.as_deref() == Some(pm.id.as_str())
                    || (tx.settles_method_id.is_none() && pm_matches);

                if tx.tx_type == "Expense" && pm_matches {
                    total_spent += tx.amount;
                    outstanding_due += tx.amount;
                } else if tx.tx_type == "BillSettlement" && settles_matches {
                    total_settled += tx.amount;
                    outstanding_due = (outstanding_due - tx.amount).max(0.0);
                } else if tx.tx_type == "OtherIn" && pm_matches {
                    total_refunded += tx.amount;
                    outstanding_due = (outstanding_due - tx.amount).max(0.0);
                }
            }

            card_dues.push(CardDueSummary {
                payment_method_id: pm.id.clone(),
                payment_method_name: pm.name.clone(),
                method_group: pm.method_group.clone(),
                total_spent: (total_spent * 100.0).round() / 100.0,
                total_settled: (total_settled * 100.0).round() / 100.0,
                total_refunded: (total_refunded * 100.0).round() / 100.0,
                outstanding_due: (outstanding_due * 100.0).round() / 100.0,
            });
        }
    }

    // 6. Subscriptions
    let mut sub_stmt = conn.prepare(
        "SELECT sub.id, sub.source_id, COALESCE(s.name, 'Subscription'),
                sub.category_id, COALESCE(c.name, 'Subscriptions'),
                sub.payment_method_id, COALESCE(pm.name, 'UPI'),
                sub.amount, sub.frequency, sub.custom_interval_days,
                sub.next_due_date, sub.mode, sub.is_active, sub.notes
         FROM subscriptions sub
         LEFT JOIN sources s ON sub.source_id = s.id
         LEFT JOIN categories c ON sub.category_id = c.id
         LEFT JOIN payment_methods pm ON sub.payment_method_id = pm.id
         ORDER BY sub.next_due_date ASC",
    )?;
    let subscriptions = sub_stmt
        .query_map([], |row| {
            Ok(SubscriptionRule {
                id: row.get(0)?,
                source_id: row.get(1)?,
                source_name: row.get(2)?,
                category_id: row.get(3)?,
                category_name: row.get(4)?,
                payment_method_id: row.get(5)?,
                payment_method_name: row.get(6)?,
                amount: row.get(7)?,
                frequency: row.get(8)?,
                custom_interval_days: row.get(9)?,
                next_due_date: row.get(10)?,
                mode: row.get(11)?,
                is_active: row.get::<_, i64>(12)? != 0,
                notes: row.get(13)?,
            })
        })?
        .collect::<Result<Vec<_>>>()?;

    // 7. Agent Audit Log (all entries for backups/mirrors; latest 100 for live UI)
    let audit_sql = if include_all_audit {
        "SELECT id, timestamp, agent_name, action_type, summary, undo_payload_json, is_reverted
         FROM agent_audit_log
         ORDER BY timestamp DESC"
    } else {
        "SELECT id, timestamp, agent_name, action_type, summary, undo_payload_json, is_reverted
         FROM agent_audit_log
         ORDER BY timestamp DESC LIMIT 100"
    };
    let mut audit_stmt = conn.prepare(audit_sql)?;
    let audit_log = audit_stmt
        .query_map([], |row| {
            Ok(AgentAuditEntry {
                id: row.get(0)?,
                timestamp: row.get(1)?,
                agent_name: row.get(2)?,
                action_type: row.get(3)?,
                summary: row.get(4)?,
                undo_payload_json: row.get(5)?,
                is_reverted: row.get::<_, i64>(6)? != 0,
            })
        })?
        .collect::<Result<Vec<_>>>()?;

    // 8. Settings
    let settings = load_settings(conn, storage_folder)?;

    Ok(FullDatabaseSnapshot {
        transactions,
        sources,
        categories,
        payment_methods,
        card_dues,
        subscriptions,
        audit_log,
        settings,
    })
}

pub fn get_setting(conn: &Connection, key: &str) -> Option<String> {
    conn.query_row(
        "SELECT value FROM app_settings WHERE key = ?1",
        params![key],
        |r| r.get(0),
    )
    .ok()
}

pub fn set_setting(conn: &Connection, key: &str, value: &str) -> Result<()> {
    conn.execute(
        "INSERT INTO app_settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;
    Ok(())
}

pub fn ensure_agent_api_token(conn: &Connection) -> String {
    if let Some(existing) = get_setting(conn, "agent_api_token") {
        let trimmed = existing.trim().to_string();
        if !trimmed.is_empty() {
            return trimmed;
        }
    }
    let token = format!("fl_{}", Uuid::new_v4().simple());
    let _ = set_setting(conn, "agent_api_token", &token);
    token
}

pub fn load_settings(conn: &Connection, storage_folder: &Path) -> Result<AppSettings> {
    let default_currency = get_setting(conn, "default_currency").unwrap_or_else(|| "INR".into());
    let theme = get_setting(conn, "theme").unwrap_or_else(|| "dark".into());
    let density = get_setting(conn, "density").unwrap_or_else(|| "comfortable".into());
    let overall_monthly_budget = get_setting(conn, "overall_monthly_budget")
        .and_then(|v| v.parse::<f64>().ok());
    let global_hotkey =
        get_setting(conn, "global_hotkey").unwrap_or_else(|| "CommandOrControl+Alt+E".into());
    let agent_api_enabled = get_setting(conn, "agent_api_enabled")
        .map(|v| v != "false")
        .unwrap_or(true);
    let agent_api_port = get_setting(conn, "agent_api_port")
        .and_then(|v| v.parse::<u16>().ok())
        .unwrap_or(7420);
    let agent_api_token = Some(ensure_agent_api_token(conn));
    let require_delete_confirmation = get_setting(conn, "require_delete_confirmation")
        .map(|v| v != "false")
        .unwrap_or(true);
    let sample_data_loaded = get_setting(conn, "sample_data_loaded")
        .map(|v| v == "true")
        .unwrap_or(false);

    Ok(AppSettings {
        storage_folder: storage_folder.to_string_lossy().to_string(),
        default_currency,
        theme,
        density,
        overall_monthly_budget,
        global_hotkey,
        agent_api_enabled,
        agent_api_port,
        agent_api_token,
        require_delete_confirmation,
        sample_data_loaded,
    })
}

fn category_exists(conn: &Connection, id: &str) -> bool {
    conn.query_row("SELECT 1 FROM categories WHERE id = ?1", params![id], |_| Ok(()))
        .is_ok()
}

fn pm_exists(conn: &Connection, id: &str) -> bool {
    conn.query_row(
        "SELECT 1 FROM payment_methods WHERE id = ?1",
        params![id],
        |_| Ok(()),
    )
    .is_ok()
}

fn fallback_category_id(conn: &Connection) -> Option<String> {
    if category_exists(conn, "cat-food") {
        return Some("cat-food".to_string());
    }
    conn.query_row("SELECT id FROM categories ORDER BY name ASC LIMIT 1", [], |r| r.get(0))
        .ok()
}

fn fallback_pm_id(conn: &Connection) -> Option<String> {
    if pm_exists(conn, "pm-upi") {
        return Some("pm-upi".to_string());
    }
    conn.query_row(
        "SELECT id FROM payment_methods WHERE is_active = 1 ORDER BY name ASC LIMIT 1",
        [],
        |r| r.get(0),
    )
    .or_else(|_| {
        conn.query_row(
            "SELECT id FROM payment_methods ORDER BY name ASC LIMIT 1",
            [],
            |r| r.get(0),
        )
    })
    .ok()
}

pub fn upsert_transaction(conn: &Connection, input: &SaveTransactionInput) -> Result<String> {
    // Check if we are updating an existing transaction so edits don't overwrite Source auto-fill defaults
    let is_existing_tx = input
        .id
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(|id| {
            conn.query_row("SELECT 1 FROM transactions WHERE id = ?1", params![id], |_| Ok(()))
                .is_ok()
        })
        .unwrap_or(false);

    // 1. Resolve or create Category (FK-safe: verify explicit IDs exist)
    let resolved_category_id: Option<String> = if let Some(ref cid) = input.category_id {
        let t = cid.trim();
        if !t.is_empty() && category_exists(conn, t) {
            Some(t.to_string())
        } else {
            None
        }
    } else if let Some(ref cname) = input.category_name {
        let trimmed = cname.trim();
        if trimmed.is_empty() {
            None
        } else {
            match conn.query_row(
                "SELECT id FROM categories WHERE name = ?1 COLLATE NOCASE",
                params![trimmed],
                |r| r.get(0),
            ) {
                Ok(id) => Some(id),
                Err(_) => {
                    let new_id = format!("cat-{}", Uuid::new_v4());
                    conn.execute(
                        "INSERT INTO categories (id, name, kind, color, icon) VALUES (?1, ?2, 'Both', '#6366f1', 'Tag')",
                        params![new_id, trimmed],
                    )?;
                    Some(new_id)
                }
            }
        }
    } else {
        None
    };

    // 2. Resolve or create Payment Method (FK-safe: verify explicit IDs exist)
    let resolved_pm_id: Option<String> = if let Some(ref pid) = input.payment_method_id {
        let t = pid.trim();
        if !t.is_empty() && pm_exists(conn, t) {
            Some(t.to_string())
        } else {
            None
        }
    } else if let Some(ref pname) = input.payment_method_name {
        let trimmed = pname.trim();
        if trimmed.is_empty() {
            fallback_pm_id(conn)
        } else {
            match conn.query_row(
                "SELECT id FROM payment_methods WHERE name = ?1 COLLATE NOCASE",
                params![trimmed],
                |r| r.get(0),
            ) {
                Ok(id) => Some(id),
                Err(_) => {
                    let new_id = format!("pm-{}", Uuid::new_v4());
                    let lower = trimmed.to_lowercase();
                    let group = if lower.contains("credit")
                        || (lower.contains("card") && !lower.contains("debit"))
                    {
                        "CreditCard"
                    } else if lower.contains("pay later")
                        || lower.contains("bnpl")
                        || lower.contains("postpaid")
                    {
                        "PayLater"
                    } else {
                        "Standard"
                    };
                    conn.execute(
                        "INSERT INTO payment_methods (id, name, method_group, is_active) VALUES (?1, ?2, ?3, 1)",
                        params![new_id, trimmed, group],
                    )?;
                    Some(new_id)
                }
            }
        }
    } else {
        None
    };

    // 3. Resolve or create Source + inherit defaults if category/method wasn't explicitly specified
    let source_trimmed = input.source_name.trim();
    let source_label = if source_trimmed.is_empty() {
        "General"
    } else {
        source_trimmed
    };

    let (source_id, saved_cat_id, saved_pm_id): (String, Option<String>, Option<String>) =
        match conn.query_row(
            "SELECT id, default_category_id, last_payment_method_id FROM sources WHERE name = ?1 COLLATE NOCASE",
            params![source_label],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        ) {
            Ok(tuple) => tuple,
            Err(_) => {
                let new_src_id = format!("src-{}", Uuid::new_v4());
                let init_cat = resolved_category_id.clone().or_else(|| fallback_category_id(conn));
                let init_pm = resolved_pm_id.clone().or_else(|| fallback_pm_id(conn));
                conn.execute(
                    "INSERT INTO sources (id, name, default_category_id, last_payment_method_id, is_archived)
                     VALUES (?1, ?2, ?3, ?4, 0)",
                    params![new_src_id, source_label, init_cat, init_pm],
                )?;
                (new_src_id, init_cat, init_pm)
            }
        };

    let final_cat_id = resolved_category_id
        .or(saved_cat_id)
        .or_else(|| fallback_category_id(conn));
    let final_pm_id = resolved_pm_id
        .or(saved_pm_id)
        .or_else(|| fallback_pm_id(conn));

    // Only update Source's default category/method on newly logged transactions (not historical edits)
    if !is_existing_tx {
        conn.execute(
            "UPDATE sources
             SET default_category_id = COALESCE(?1, default_category_id),
                 last_payment_method_id = COALESCE(?2, last_payment_method_id),
                 is_archived = 0
             WHERE id = ?3",
            params![final_cat_id, final_pm_id, source_id],
        )?;
    }

    // 4. Resolve optional settles_method_id (for BillSettlement, FK-safe)
    let final_settles_id: Option<String> = if let Some(ref sid) = input.settles_method_id {
        let t = sid.trim();
        if !t.is_empty() && pm_exists(conn, t) {
            Some(t.to_string())
        } else {
            None
        }
    } else if let Some(ref sname) = input.settles_method_name {
        let trimmed = sname.trim();
        if trimmed.is_empty() {
            None
        } else {
            conn.query_row(
                "SELECT id FROM payment_methods WHERE name = ?1 COLLATE NOCASE",
                params![trimmed],
                |r| r.get(0),
            )
            .ok()
        }
    } else {
        None
    };

    // 5. Optional inline subscription creation
    let mut linked_sub_id = input.subscription_id.clone();
    if let Some(ref sub_cfg) = input.create_subscription {
        let new_sub_id = format!("sub-{}", Uuid::new_v4());
        conn.execute(
            "INSERT INTO subscriptions (id, source_id, category_id, payment_method_id, amount, frequency, custom_interval_days, next_due_date, mode, is_active, notes)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 1, ?10)",
            params![
                new_sub_id,
                source_id,
                final_cat_id,
                final_pm_id,
                input.amount,
                sub_cfg.frequency,
                sub_cfg.custom_interval_days,
                sub_cfg.next_due_date,
                sub_cfg.mode,
                input.notes.clone().unwrap_or_default()
            ],
        )?;
        linked_sub_id = Some(new_sub_id);
    }

    let tx_id = input
        .id
        .clone()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| format!("tx-{}", Uuid::new_v4()));

    let currency = input
        .currency
        .clone()
        .filter(|s| !s.trim().is_empty())
        .or_else(|| get_setting(conn, "default_currency"))
        .unwrap_or_else(|| "INR".to_string());
    let notes = input.notes.clone().unwrap_or_default();
    let created_by = input
        .created_by
        .clone()
        .unwrap_or_else(|| "user".to_string());

    conn.execute(
        "INSERT INTO transactions (
            id, timestamp, amount, raw_expression, currency, tx_type,
            source_id, category_id, payment_method_id, settles_method_id,
            subscription_id, notes, created_by, pending_delete
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, 0)
        ON CONFLICT(id) DO UPDATE SET
            timestamp = excluded.timestamp,
            amount = excluded.amount,
            raw_expression = excluded.raw_expression,
            currency = excluded.currency,
            tx_type = excluded.tx_type,
            source_id = excluded.source_id,
            category_id = excluded.category_id,
            payment_method_id = excluded.payment_method_id,
            settles_method_id = excluded.settles_method_id,
            subscription_id = excluded.subscription_id,
            notes = excluded.notes",
        params![
            tx_id,
            input.timestamp,
            input.amount,
            input.raw_expression,
            currency,
            input.tx_type,
            source_id,
            final_cat_id,
            final_pm_id,
            final_settles_id,
            linked_sub_id,
            notes,
            created_by
        ],
    )?;

    Ok(tx_id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn schema_creates_indexes_and_chronological_card_dues_work() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
        init_schema(&conn).unwrap();

        // Deleting cat-food must NOT break inserting new transactions without categoryId
        conn.execute("DELETE FROM categories WHERE id = 'cat-food'", []).unwrap();

        // Pre-app settlement should floor at 0 (never create negative credit buffer)
        upsert_transaction(
            &conn,
            &SaveTransactionInput {
                id: None,
                timestamp: "2026-01-01T10:00".into(),
                amount: 5000.0,
                raw_expression: None,
                currency: Some("INR".into()),
                tx_type: "BillSettlement".into(),
                source_name: "Credit Card Bill".into(),
                category_id: Some("cat-settlement".into()),
                category_name: None,
                payment_method_id: Some("pm-upi".into()),
                payment_method_name: None,
                settles_method_id: Some("pm-cc-generic".into()),
                settles_method_name: None,
                subscription_id: None,
                notes: None,
                created_by: None,
                create_subscription: None,
            },
        )
        .unwrap();

        // Subsequent spend of 1200 on Credit Card -> due must be 1200 (not 0)
        upsert_transaction(
            &conn,
            &SaveTransactionInput {
                id: None,
                timestamp: "2026-01-05T12:00".into(),
                amount: 1200.0,
                raw_expression: None,
                currency: Some("INR".into()),
                tx_type: "Expense".into(),
                source_name: "City Bistro".into(),
                category_id: None,
                category_name: None,
                payment_method_id: Some("pm-cc-generic".into()),
                payment_method_name: None,
                settles_method_id: None,
                settles_method_name: None,
                subscription_id: None,
                notes: None,
                created_by: None,
                create_subscription: None,
            },
        )
        .unwrap();

        // Refund of 200 on Credit Card -> due must be 1000
        upsert_transaction(
            &conn,
            &SaveTransactionInput {
                id: None,
                timestamp: "2026-01-06T12:00".into(),
                amount: 200.0,
                raw_expression: None,
                currency: Some("INR".into()),
                tx_type: "OtherIn".into(),
                source_name: "City Bistro".into(),
                category_id: None,
                category_name: None,
                payment_method_id: Some("pm-cc-generic".into()),
                payment_method_name: None,
                settles_method_id: None,
                settles_method_name: None,
                subscription_id: None,
                notes: None,
                created_by: None,
                create_subscription: None,
            },
        )
        .unwrap();

        let snap = load_full_snapshot(&conn, Path::new(".")).unwrap();
        let cc = snap
            .card_dues
            .iter()
            .find(|d| d.payment_method_id == "pm-cc-generic")
            .unwrap();
        assert_eq!(cc.outstanding_due, 1000.0);
        assert!(!snap.payment_methods.iter().any(|p| p.id == "pm-hdfc-cc" || p.id == "pm-amazon-pl"));
    }
}
