use crate::agent_api::{
    start_controllable_agent_server, stop_controllable_agent_server, AgentBridgeStatus,
    AgentServerController,
};
use crate::db::*;
use crate::mirror::{write_mirrors_from_conn_to_dir, write_mirrors_now, MirrorCoordinator};
use crate::models::*;
use crate::seed::{clear_sample_data, load_sample_data};
use chrono::{Datelike, Duration, Local, NaiveDate};
use rusqlite::params;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, State};
use uuid::Uuid;

pub struct AppState {
    pub storage_folder: Arc<Mutex<PathBuf>>,
    pub mirror: MirrorCoordinator,
    pub agent_controller: AgentServerController,
}

impl AppState {
    pub fn current_folder(&self) -> PathBuf {
        self.storage_folder
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    pub fn trigger_mirror(&self) {
        let folder = self.current_folder();
        self.mirror.schedule_mirror(folder);
    }
}

#[tauri::command]
pub fn get_app_snapshot(state: State<'_, AppState>) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let mut conn = open_db(&folder).map_err(|e| e.to_string())?;
    let logged = process_due_auto_subscriptions(&mut conn).unwrap_or(0);
    if logged > 0 {
        state.trigger_mirror();
    }
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_transaction(
    state: State<'_, AppState>,
    input: SaveTransactionInput,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    upsert_transaction(&conn, &input).map_err(|e| e.to_string())?;
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn batch_save_transactions(
    state: State<'_, AppState>,
    mut items: Vec<SaveTransactionInput>,
    agent_name: Option<String>,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let mut conn = open_db(&folder).map_err(|e| e.to_string())?;
    let default_curr = get_setting(&conn, "default_currency").unwrap_or_else(|| "INR".into());
    {
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        let mut created_ids = Vec::new();
        let mut descs = Vec::new();
        for item in &mut items {
            if let Some(ref agent) = agent_name {
                item.created_by = Some(format!("agent:{}", agent));
            }
            let sym = currency_symbol(item.currency.as_deref().unwrap_or(&default_curr));
            let id = upsert_transaction(&tx, item).map_err(|e| e.to_string())?;
            created_ids.push(id);
            descs.push(format!("{}{:.2} ({})", sym, item.amount, item.source_name));
        }
        if let Some(ref agent) = agent_name {
            let summary = format!(
                "[{}] Logged {} item(s): {}",
                agent,
                created_ids.len(),
                descs.join(", ")
            );
            let undo_json = serde_json::json!({ "createdIds": created_ids }).to_string();
            let audit_id = format!("audit-{}", Uuid::new_v4());
            let now_ts = Local::now().format("%Y-%m-%dT%H:%M:%S").to_string();
            tx.execute(
                "INSERT INTO agent_audit_log (id, timestamp, agent_name, action_type, summary, undo_payload_json, is_reverted)
                 VALUES (?1, ?2, ?3, 'batch_create', ?4, ?5, 0)",
                params![audit_id, now_ts, agent, summary, undo_json],
            )
            .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())?;
    }
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_transaction(
    state: State<'_, AppState>,
    id: String,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM transactions WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn batch_delete_transactions(
    state: State<'_, AppState>,
    ids: Vec<String>,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let mut conn = open_db(&folder).map_err(|e| e.to_string())?;
    {
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        for id in ids {
            tx.execute("DELETE FROM transactions WHERE id = ?1", params![id])
                .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())?;
    }
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn batch_update_transactions(
    state: State<'_, AppState>,
    ids: Vec<String>,
    category_id: Option<String>,
    payment_method_id: Option<String>,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let mut conn = open_db(&folder).map_err(|e| e.to_string())?;
    {
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        for id in &ids {
            if let Some(ref cid) = category_id {
                tx.execute(
                    "UPDATE transactions SET category_id = ?1 WHERE id = ?2",
                    params![cid, id],
                )
                .map_err(|e| e.to_string())?;
            }
            if let Some(ref pmid) = payment_method_id {
                tx.execute(
                    "UPDATE transactions SET payment_method_id = ?1 WHERE id = ?2",
                    params![pmid, id],
                )
                .map_err(|e| e.to_string())?;
            }
        }
        tx.commit().map_err(|e| e.to_string())?;
    }
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn approve_agent_delete(
    state: State<'_, AppState>,
    id: String,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM transactions WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn reject_agent_delete(
    state: State<'_, AppState>,
    id: String,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE transactions SET pending_delete = 0 WHERE id = ?1",
        params![id],
    )
    .map_err(|e| e.to_string())?;
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn rename_source(
    state: State<'_, AppState>,
    id: String,
    new_name: String,
    default_category_id: Option<String>,
    last_payment_method_id: Option<String>,
) -> Result<FullDatabaseSnapshot, String> {
    let trimmed = new_name.trim();
    if trimmed.is_empty() {
        return Err("Source name cannot be empty.".into());
    }
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE sources SET name = ?1, default_category_id = ?2, last_payment_method_id = ?3 WHERE id = ?4",
        params![trimmed, default_category_id, last_payment_method_id, id],
    )
    .map_err(|e| e.to_string())?;
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn merge_sources(
    state: State<'_, AppState>,
    from_id: String,
    into_id: String,
) -> Result<FullDatabaseSnapshot, String> {
    if from_id == into_id {
        return Err("Cannot merge a source into itself".into());
    }
    let folder = state.current_folder();
    let mut conn = open_db(&folder).map_err(|e| e.to_string())?;
    {
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        tx.execute(
            "UPDATE transactions SET source_id = ?1 WHERE source_id = ?2",
            params![into_id, from_id],
        )
        .map_err(|e| e.to_string())?;
        tx.execute(
            "UPDATE subscriptions SET source_id = ?1 WHERE source_id = ?2",
            params![into_id, from_id],
        )
        .map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM sources WHERE id = ?1", params![from_id])
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
    }
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn toggle_archive_source(
    state: State<'_, AppState>,
    id: String,
    is_archived: bool,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE sources SET is_archived = ?1 WHERE id = ?2",
        params![if is_archived { 1 } else { 0 }, id],
    )
    .map_err(|e| e.to_string())?;
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_source(
    state: State<'_, AppState>,
    id: String,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let mut conn = open_db(&folder).map_err(|e| e.to_string())?;
    {
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        // Preserve original source name on historical transactions before ON DELETE SET NULL
        tx.execute(
            "UPDATE transactions
             SET source_fallback = COALESCE(source_fallback, (SELECT name FROM sources WHERE id = ?1))
             WHERE source_id = ?1",
            params![id],
        )
        .map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM sources WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
    }
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_unused_sources(
    state: State<'_, AppState>,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    // Include pending_delete rows so rejecting a pending agent delete never orphans its source
    conn.execute(
        "DELETE FROM sources WHERE id NOT IN (
            SELECT DISTINCT source_id FROM transactions WHERE source_id IS NOT NULL
         ) AND id NOT IN (
            SELECT DISTINCT source_id FROM subscriptions WHERE source_id IS NOT NULL
         )",
        [],
    )
    .map_err(|e| e.to_string())?;
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_category(
    state: State<'_, AppState>,
    id: Option<String>,
    name: String,
    kind: String,
    color: String,
    icon: String,
    monthly_budget: Option<f64>,
) -> Result<FullDatabaseSnapshot, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Category name cannot be empty.".into());
    }
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    let cat_id = id.unwrap_or_else(|| format!("cat-{}", Uuid::new_v4()));
    conn.execute(
        "INSERT INTO categories (id, name, kind, color, icon, monthly_budget)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            kind = excluded.kind,
            color = excluded.color,
            icon = excluded.icon,
            monthly_budget = excluded.monthly_budget",
        params![cat_id, trimmed, kind, color, icon, monthly_budget],
    )
    .map_err(|e| e.to_string())?;
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_category(
    state: State<'_, AppState>,
    id: String,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM categories WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_payment_method(
    state: State<'_, AppState>,
    id: String,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let mut conn = open_db(&folder).map_err(|e| e.to_string())?;
    {
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        // Preserve original instrument name on historical transactions before ON DELETE SET NULL
        tx.execute(
            "UPDATE transactions
             SET pm_fallback = COALESCE(pm_fallback, (SELECT name FROM payment_methods WHERE id = ?1))
             WHERE payment_method_id = ?1",
            params![id],
        )
        .map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM payment_methods WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
    }
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_payment_method(
    state: State<'_, AppState>,
    id: Option<String>,
    name: String,
    method_group: String,
    is_active: bool,
) -> Result<FullDatabaseSnapshot, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Payment instrument name cannot be empty.".into());
    }
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    let pm_id = id.unwrap_or_else(|| format!("pm-{}", Uuid::new_v4()));
    conn.execute(
        "INSERT INTO payment_methods (id, name, method_group, is_active)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            method_group = excluded.method_group,
            is_active = excluded.is_active",
        params![pm_id, trimmed, method_group, if is_active { 1 } else { 0 }],
    )
    .map_err(|e| e.to_string())?;
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_subscription(
    state: State<'_, AppState>,
    sub: SubscriptionRule,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    let sub_id = if sub.id.trim().is_empty() {
        format!("sub-{}", Uuid::new_v4())
    } else {
        sub.id.clone()
    };

    // Resolve source by name if source_id is empty
    let source_id: Option<String> = if sub.source_id.as_ref().map(|s| !s.is_empty()).unwrap_or(false)
    {
        sub.source_id.clone()
    } else {
        let sname = sub.source_name.trim();
        match conn.query_row(
            "SELECT id FROM sources WHERE name = ?1 COLLATE NOCASE",
            params![sname],
            |r| r.get(0),
        ) {
            Ok(id) => Some(id),
            Err(_) => {
                let nid = format!("src-{}", Uuid::new_v4());
                conn.execute(
                    "INSERT INTO sources (id, name, default_category_id, last_payment_method_id, is_archived) VALUES (?1, ?2, ?3, ?4, 0)",
                    params![nid, sname, sub.category_id, sub.payment_method_id],
                )
                .map_err(|e| e.to_string())?;
                Some(nid)
            }
        }
    };

    conn.execute(
        "INSERT INTO subscriptions (
            id, source_id, category_id, payment_method_id, amount,
            frequency, custom_interval_days, next_due_date, mode, is_active, notes
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
        ON CONFLICT(id) DO UPDATE SET
            source_id = excluded.source_id,
            category_id = excluded.category_id,
            payment_method_id = excluded.payment_method_id,
            amount = excluded.amount,
            frequency = excluded.frequency,
            custom_interval_days = excluded.custom_interval_days,
            next_due_date = excluded.next_due_date,
            mode = excluded.mode,
            is_active = excluded.is_active,
            notes = excluded.notes",
        params![
            sub_id,
            source_id,
            sub.category_id,
            sub.payment_method_id,
            sub.amount,
            sub.frequency,
            sub.custom_interval_days,
            sub.next_due_date,
            sub.mode,
            if sub.is_active { 1 } else { 0 },
            sub.notes
        ],
    )
    .map_err(|e| e.to_string())?;

    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_subscription(
    state: State<'_, AppState>,
    id: String,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM subscriptions WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn trigger_subscription_now(
    state: State<'_, AppState>,
    id: String,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let mut conn = open_db(&folder).map_err(|e| e.to_string())?;
    {
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        log_subscription_occurrence(&tx, &id).map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
    }
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

fn days_in_month(year: i32, month: u32) -> u32 {
    let next_month = if month == 12 {
        NaiveDate::from_ymd_opt(year + 1, 1, 1)
    } else {
        NaiveDate::from_ymd_opt(year, month + 1, 1)
    };
    next_month
        .and_then(|d| d.pred_opt())
        .map(|d| d.day())
        .unwrap_or(28)
}

fn add_calendar_months(date: NaiveDate, add_months: i32) -> NaiveDate {
    let total_months = (date.year() * 12 + (date.month() as i32 - 1)) + add_months;
    let target_year = total_months.div_euclid(12);
    let target_month = (total_months.rem_euclid(12) + 1) as u32;
    let clamped_day = date.day().min(days_in_month(target_year, target_month));
    NaiveDate::from_ymd_opt(target_year, target_month, clamped_day).unwrap_or(date)
}

pub fn advance_due_date(current_due: &str, frequency: &str, custom_days: Option<i64>) -> String {
    let base = NaiveDate::parse_from_str(current_due, "%Y-%m-%d")
        .unwrap_or_else(|_| Local::now().date_naive());
    let next = match frequency {
        "Weekly" => base + Duration::days(7),
        "Quarterly" => add_calendar_months(base, 3),
        "Yearly" => add_calendar_months(base, 12),
        "CustomDays" => base + Duration::days(custom_days.unwrap_or(30).max(1)),
        _ => add_calendar_months(base, 1), // Monthly (exact calendar month, clamped for 28/29/30/31)
    };
    next.format("%Y-%m-%d").to_string()
}

pub fn log_subscription_occurrence(
    conn: &rusqlite::Connection,
    sub_id: &str,
) -> rusqlite::Result<()> {
    let (source_id, category_id, pm_id, amount, freq, custom_days, next_due, notes): (
        Option<String>,
        Option<String>,
        Option<String>,
        f64,
        String,
        Option<i64>,
        String,
        String,
    ) = conn.query_row(
        "SELECT source_id, category_id, payment_method_id, amount, frequency, custom_interval_days, next_due_date, notes
         FROM subscriptions WHERE id = ?1",
        params![sub_id],
        |r| {
            Ok((
                r.get(0)?,
                r.get(1)?,
                r.get(2)?,
                r.get(3)?,
                r.get(4)?,
                r.get(5)?,
                r.get(6)?,
                r.get(7)?,
            ))
        },
    )?;

    let tx_id = format!("tx-{}", Uuid::new_v4());
    let now_ts = Local::now().format("%Y-%m-%dT%H:%M").to_string();
    let currency = get_setting(conn, "default_currency").unwrap_or_else(|| "INR".into());
    let tx_note = if notes.is_empty() {
        format!("Recurring subscription ({})", freq)
    } else {
        notes
    };

    conn.execute(
        "INSERT INTO transactions (
            id, timestamp, amount, currency, tx_type, source_id, category_id,
            payment_method_id, subscription_id, notes, created_by, pending_delete
        ) VALUES (?1, ?2, ?3, ?4, 'Expense', ?5, ?6, ?7, ?8, ?9, 'subscription', 0)",
        params![
            tx_id, now_ts, amount, currency, source_id, category_id, pm_id, sub_id, tx_note
        ],
    )?;

    let updated_due = advance_due_date(&next_due, &freq, custom_days);
    conn.execute(
        "UPDATE subscriptions SET next_due_date = ?1 WHERE id = ?2",
        params![updated_due, sub_id],
    )?;

    Ok(())
}

pub fn process_due_auto_subscriptions(
    conn: &mut rusqlite::Connection,
) -> rusqlite::Result<usize> {
    let today = Local::now().format("%Y-%m-%d").to_string();
    let due_ids: Vec<String> = {
        let mut stmt = conn.prepare(
            "SELECT id FROM subscriptions
             WHERE is_active = 1 AND mode = 'AutoLog' AND next_due_date <= ?1",
        )?;
        let ids: Vec<String> = stmt
            .query_map(params![today], |r| r.get(0))?
            .filter_map(|r| r.ok())
            .collect();
        ids
    };

    if due_ids.is_empty() {
        return Ok(0);
    }

    let tx = conn.transaction()?;
    for sub_id in &due_ids {
        log_subscription_occurrence(&tx, sub_id)?;
    }
    tx.commit()?;
    Ok(due_ids.len())
}

#[tauri::command]
pub fn update_settings(
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let mut conn = open_db(&folder).map_err(|e| e.to_string())?;
    {
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        set_setting(&tx, "default_currency", &settings.default_currency)
            .map_err(|e| e.to_string())?;
        set_setting(&tx, "theme", &settings.theme).map_err(|e| e.to_string())?;
        set_setting(&tx, "density", &settings.density).map_err(|e| e.to_string())?;
        if let Some(b) = settings.overall_monthly_budget {
            set_setting(&tx, "overall_monthly_budget", &b.to_string())
                .map_err(|e| e.to_string())?;
        } else {
            tx.execute(
                "DELETE FROM app_settings WHERE key = 'overall_monthly_budget'",
                [],
            )
            .map_err(|e| e.to_string())?;
        }
        set_setting(&tx, "global_hotkey", &settings.global_hotkey).map_err(|e| e.to_string())?;
        set_setting(
            &tx,
            "agent_api_enabled",
            if settings.agent_api_enabled {
                "true"
            } else {
                "false"
            },
        )
        .map_err(|e| e.to_string())?;
        set_setting(&tx, "agent_api_port", &settings.agent_api_port.to_string())
            .map_err(|e| e.to_string())?;
        set_setting(
            &tx,
            "require_delete_confirmation",
            if settings.require_delete_confirmation {
                "true"
            } else {
                "false"
            },
        )
        .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
    }

    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

/// Non-destructive folder switch:
/// - Flushes and preserves the previous folder's vault completely untouched.
/// - Opens the target folder's existing `expenses.db` if present, or initializes a fresh empty vault if empty.
/// - Never copies or overwrites data between folders.
fn switch_to_storage_folder_impl(
    state: &AppState,
    new_folder_path: &str,
) -> Result<FullDatabaseSnapshot, String> {
    let old_folder = state.current_folder();
    let trimmed = new_folder_path
        .trim()
        .trim_matches(|c| c == '"' || c == '\'')
        .trim();
    if trimmed.is_empty() {
        return Err("Target storage folder path cannot be empty.".into());
    }
    let new_folder = PathBuf::from(trimmed);
    if new_folder == old_folder {
        let mut conn = open_db(&old_folder).map_err(|e| e.to_string())?;
        let _ = process_due_auto_subscriptions(&mut conn);
        return load_full_snapshot(&conn, &old_folder).map_err(|e| e.to_string());
    }

    state.mirror.cancel_pending();

    // 1. Cleanly flush WAL & mirrors on the previous folder so all prior data stays intact there
    if old_folder.join("expenses.db").exists() {
        if let Ok(old_conn) = open_db(&old_folder) {
            let _ = write_mirrors_from_conn_to_dir(&old_conn, &old_folder, &old_folder);
            let _ = old_conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        }
    }

    // 2. Ensure destination folder exists, then open existing DB or initialize a fresh empty DB
    fs::create_dir_all(&new_folder).map_err(|e| e.to_string())?;
    let mut new_conn = open_db(&new_folder).map_err(|e| {
        format!(
            "Could not open FlowLedger database in '{}': {}",
            new_folder.display(),
            e
        )
    })?;

    // 3. Verify integrity before committing the folder switch
    let integrity: String = new_conn
        .query_row("PRAGMA integrity_check;", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if integrity.to_lowercase() != "ok" {
        return Err(format!("Database integrity check failed: {}", integrity));
    }

    // 4. Persist active storage folder in bootstrap_config.json & AppState
    set_configured_storage_folder(&new_folder).map_err(|e| e.to_string())?;
    {
        let mut lock = state
            .storage_folder
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        *lock = new_folder.clone();
    }

    let _ = process_due_auto_subscriptions(&mut new_conn);
    let _ = write_mirrors_from_conn_to_dir(&new_conn, &new_folder, &new_folder);

    load_full_snapshot(&new_conn, &new_folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn switch_storage_folder(
    state: State<'_, AppState>,
    new_folder_path: String,
) -> Result<FullDatabaseSnapshot, String> {
    switch_to_storage_folder_impl(&state, &new_folder_path)
}

#[tauri::command]
pub fn migrate_storage_folder(
    state: State<'_, AppState>,
    new_folder_path: String,
) -> Result<FullDatabaseSnapshot, String> {
    switch_to_storage_folder_impl(&state, &new_folder_path)
}

#[tauri::command]
pub fn toggle_sample_data(
    state: State<'_, AppState>,
    enable: bool,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let mut conn = open_db(&folder).map_err(|e| e.to_string())?;
    {
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        if enable {
            load_sample_data(&tx).map_err(|e| e.to_string())?;
        } else {
            clear_sample_data(&tx).map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())?;
    }
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn revert_agent_audit(
    state: State<'_, AppState>,
    audit_id: String,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let mut conn = open_db(&folder).map_err(|e| e.to_string())?;
    let (undo_json, is_reverted): (String, i64) = conn
        .query_row(
            "SELECT undo_payload_json, is_reverted FROM agent_audit_log WHERE id = ?1",
            params![audit_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .map_err(|e| e.to_string())?;

    if is_reverted != 0 {
        return Err("This agent action has already been reverted.".into());
    }

    {
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&undo_json) {
            if let Some(ids) = parsed.get("createdIds").and_then(|v| v.as_array()) {
                for id_val in ids {
                    if let Some(tx_id) = id_val.as_str() {
                        tx.execute("DELETE FROM transactions WHERE id = ?1", params![tx_id])
                            .map_err(|e| e.to_string())?;
                    }
                }
            }
            if let Some(flagged_ids) = parsed.get("flaggedDeleteIds").and_then(|v| v.as_array()) {
                for id_val in flagged_ids {
                    if let Some(tx_id) = id_val.as_str() {
                        tx.execute(
                            "UPDATE transactions SET pending_delete = 0 WHERE id = ?1",
                            params![tx_id],
                        )
                        .map_err(|e| e.to_string())?;
                    }
                }
            }
        }

        tx.execute(
            "UPDATE agent_audit_log SET is_reverted = 1 WHERE id = ?1",
            params![audit_id],
        )
        .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
    }

    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

pub fn restore_snapshot_into_conn(
    conn: &mut rusqlite::Connection,
    snapshot: &FullDatabaseSnapshot,
    mode: &str,
) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    if mode == "replace" {
        tx.execute_batch(
            "DELETE FROM transactions;
             DELETE FROM subscriptions;
             DELETE FROM sources;
             DELETE FROM agent_audit_log;",
        )
        .map_err(|e| e.to_string())?;
        if !snapshot.categories.is_empty() {
            tx.execute("DELETE FROM categories", [])
                .map_err(|e| e.to_string())?;
        }
        if !snapshot.payment_methods.is_empty() {
            tx.execute("DELETE FROM payment_methods", [])
                .map_err(|e| e.to_string())?;
        }
    }

    // 1. Categories
    for cat in &snapshot.categories {
        let _ = tx.execute(
            "INSERT INTO categories (id, name, kind, color, icon, monthly_budget)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                kind = excluded.kind,
                color = excluded.color,
                icon = excluded.icon,
                monthly_budget = excluded.monthly_budget",
            params![
                cat.id,
                cat.name,
                cat.kind,
                cat.color,
                cat.icon,
                cat.monthly_budget
            ],
        );
    }

    // 2. Payment Methods
    for pm in &snapshot.payment_methods {
        let _ = tx.execute(
            "INSERT INTO payment_methods (id, name, method_group, is_active)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                method_group = excluded.method_group,
                is_active = excluded.is_active",
            params![
                pm.id,
                pm.name,
                pm.method_group,
                if pm.is_active { 1 } else { 0 }
            ],
        );
    }

    // 3. Sources (preserve archived state and defaults)
    for src in &snapshot.sources {
        let valid_cat = src.default_category_id.as_deref().filter(|cid| {
            tx.query_row("SELECT 1 FROM categories WHERE id = ?1", params![cid], |_| Ok(()))
                .is_ok()
        });
        let valid_pm = src.last_payment_method_id.as_deref().filter(|pid| {
            tx.query_row(
                "SELECT 1 FROM payment_methods WHERE id = ?1",
                params![pid],
                |_| Ok(()),
            )
            .is_ok()
        });
        let _ = tx.execute(
            "INSERT INTO sources (id, name, default_category_id, last_payment_method_id, is_archived)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                default_category_id = excluded.default_category_id,
                last_payment_method_id = excluded.last_payment_method_id,
                is_archived = excluded.is_archived",
            params![
                src.id,
                src.name,
                valid_cat,
                valid_pm,
                if src.is_archived { 1 } else { 0 }
            ],
        );
    }

    // 4. Subscriptions
    for sub in &snapshot.subscriptions {
        let valid_src = sub.source_id.as_deref().filter(|sid| {
            tx.query_row("SELECT 1 FROM sources WHERE id = ?1", params![sid], |_| Ok(()))
                .is_ok()
        });
        let valid_cat = sub.category_id.as_deref().filter(|cid| {
            tx.query_row("SELECT 1 FROM categories WHERE id = ?1", params![cid], |_| Ok(()))
                .is_ok()
        });
        let valid_pm = sub.payment_method_id.as_deref().filter(|pid| {
            tx.query_row(
                "SELECT 1 FROM payment_methods WHERE id = ?1",
                params![pid],
                |_| Ok(()),
            )
            .is_ok()
        });
        tx.execute(
            "INSERT INTO subscriptions (
                id, source_id, category_id, payment_method_id, amount,
                frequency, custom_interval_days, next_due_date, mode, is_active, notes
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
            ON CONFLICT(id) DO UPDATE SET
                source_id = excluded.source_id,
                category_id = excluded.category_id,
                payment_method_id = excluded.payment_method_id,
                amount = excluded.amount,
                frequency = excluded.frequency,
                custom_interval_days = excluded.custom_interval_days,
                next_due_date = excluded.next_due_date,
                mode = excluded.mode,
                is_active = excluded.is_active,
                notes = excluded.notes",
            params![
                sub.id,
                valid_src,
                valid_cat,
                valid_pm,
                sub.amount,
                sub.frequency,
                sub.custom_interval_days,
                sub.next_due_date,
                sub.mode,
                if sub.is_active { 1 } else { 0 },
                sub.notes
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    // 5. Transactions (lossless: preserves exact IDs, pending_delete, and source_fallback / pm_fallback)
    let has_full_sources = !snapshot.sources.is_empty() || mode == "replace";
    for item in &snapshot.transactions {
        if has_full_sources {
            let resolved_src_id: Option<String> = item
                .source_id
                .as_deref()
                .filter(|sid| {
                    tx.query_row("SELECT 1 FROM sources WHERE id = ?1", params![sid], |_| Ok(()))
                        .is_ok()
                })
                .map(String::from)
                .or_else(|| {
                    tx.query_row(
                        "SELECT id FROM sources WHERE name = ?1 COLLATE NOCASE",
                        params![item.source_name.trim()],
                        |r| r.get::<_, String>(0),
                    )
                    .ok()
                });
            let source_fallback: Option<String> = if resolved_src_id.is_none() {
                let s = item.source_name.trim();
                if s.is_empty() { None } else { Some(s.to_string()) }
            } else {
                None
            };

            let resolved_cat_id: Option<String> = item
                .category_id
                .as_deref()
                .filter(|cid| {
                    tx.query_row("SELECT 1 FROM categories WHERE id = ?1", params![cid], |_| Ok(()))
                        .is_ok()
                })
                .map(String::from)
                .or_else(|| {
                    tx.query_row(
                        "SELECT id FROM categories WHERE name = ?1 COLLATE NOCASE",
                        params![item.category_name.trim()],
                        |r| r.get::<_, String>(0),
                    )
                    .ok()
                });

            let resolved_pm_id: Option<String> = item
                .payment_method_id
                .as_deref()
                .filter(|pid| {
                    tx.query_row(
                        "SELECT 1 FROM payment_methods WHERE id = ?1",
                        params![pid],
                        |_| Ok(()),
                    )
                    .is_ok()
                })
                .map(String::from)
                .or_else(|| {
                    tx.query_row(
                        "SELECT id FROM payment_methods WHERE name = ?1 COLLATE NOCASE",
                        params![item.payment_method_name.trim()],
                        |r| r.get::<_, String>(0),
                    )
                    .ok()
                });
            let pm_fallback: Option<String> = if resolved_pm_id.is_none() {
                let p = item.payment_method_name.trim();
                if p.is_empty() { None } else { Some(p.to_string()) }
            } else {
                None
            };

            let resolved_settles_id: Option<String> = item
                .settles_method_id
                .as_deref()
                .filter(|sid| {
                    tx.query_row(
                        "SELECT 1 FROM payment_methods WHERE id = ?1",
                        params![sid],
                        |_| Ok(()),
                    )
                    .is_ok()
                })
                .map(String::from)
                .or_else(|| {
                    item.settles_method_name.as_deref().and_then(|sname| {
                        tx.query_row(
                            "SELECT id FROM payment_methods WHERE name = ?1 COLLATE NOCASE",
                            params![sname.trim()],
                            |r| r.get::<_, String>(0),
                        )
                        .ok()
                    })
                });

            tx.execute(
                "INSERT INTO transactions (
                    id, timestamp, amount, raw_expression, currency, tx_type,
                    source_id, category_id, payment_method_id, settles_method_id,
                    subscription_id, notes, created_by, pending_delete, source_fallback, pm_fallback
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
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
                    notes = excluded.notes,
                    created_by = excluded.created_by,
                    pending_delete = excluded.pending_delete,
                    source_fallback = excluded.source_fallback,
                    pm_fallback = excluded.pm_fallback",
                params![
                    item.id,
                    item.timestamp,
                    item.amount,
                    item.raw_expression,
                    item.currency,
                    item.tx_type,
                    resolved_src_id,
                    resolved_cat_id,
                    resolved_pm_id,
                    resolved_settles_id,
                    item.subscription_id,
                    item.notes,
                    item.created_by,
                    if item.pending_delete { 1 } else { 0 },
                    source_fallback,
                    pm_fallback,
                ],
            )
            .map_err(|e| e.to_string())?;
        } else {
            let input = SaveTransactionInput {
                id: Some(item.id.clone()),
                timestamp: item.timestamp.clone(),
                amount: item.amount,
                raw_expression: item.raw_expression.clone(),
                currency: Some(item.currency.clone()),
                tx_type: item.tx_type.clone(),
                source_name: item.source_name.clone(),
                category_id: item.category_id.clone(),
                category_name: Some(item.category_name.clone()),
                payment_method_id: item.payment_method_id.clone(),
                payment_method_name: Some(item.payment_method_name.clone()),
                settles_method_id: item.settles_method_id.clone(),
                settles_method_name: item.settles_method_name.clone(),
                subscription_id: item.subscription_id.clone(),
                notes: Some(item.notes.clone()),
                created_by: Some(item.created_by.clone()),
                create_subscription: None,
            };
            upsert_transaction(&tx, &input).map_err(|e| e.to_string())?;
            if item.pending_delete {
                tx.execute(
                    "UPDATE transactions SET pending_delete = 1 WHERE id = ?1",
                    params![item.id],
                )
                .map_err(|e| e.to_string())?;
            }
        }
    }

    // Re-apply archived flags from backup sources
    for src in &snapshot.sources {
        if src.is_archived {
            let _ = tx.execute(
                "UPDATE sources SET is_archived = 1 WHERE id = ?1",
                params![src.id],
            );
        }
    }

    // 6. Agent Audit Log
    for entry in &snapshot.audit_log {
        tx.execute(
            "INSERT INTO agent_audit_log (id, timestamp, agent_name, action_type, summary, undo_payload_json, is_reverted)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(id) DO UPDATE SET
                timestamp = excluded.timestamp,
                agent_name = excluded.agent_name,
                action_type = excluded.action_type,
                summary = excluded.summary,
                undo_payload_json = excluded.undo_payload_json,
                is_reverted = excluded.is_reverted",
            params![
                entry.id,
                entry.timestamp,
                entry.agent_name,
                entry.action_type,
                entry.summary,
                entry.undo_payload_json,
                if entry.is_reverted { 1 } else { 0 }
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    // 7. Safe App Settings (never overwrite local storage_folder or agent_api_token)
    if mode == "replace" {
        let s = &snapshot.settings;
        set_setting(&tx, "default_currency", &s.default_currency).map_err(|e| e.to_string())?;
        set_setting(&tx, "theme", &s.theme).map_err(|e| e.to_string())?;
        set_setting(&tx, "density", &s.density).map_err(|e| e.to_string())?;
        if let Some(b) = s.overall_monthly_budget {
            set_setting(&tx, "overall_monthly_budget", &b.to_string())
                .map_err(|e| e.to_string())?;
        } else {
            let _ = tx.execute(
                "DELETE FROM app_settings WHERE key = 'overall_monthly_budget'",
                [],
            );
        }
        set_setting(&tx, "global_hotkey", &s.global_hotkey).map_err(|e| e.to_string())?;
        set_setting(
            &tx,
            "agent_api_enabled",
            if s.agent_api_enabled { "true" } else { "false" },
        )
        .map_err(|e| e.to_string())?;
        set_setting(&tx, "agent_api_port", &s.agent_api_port.to_string())
            .map_err(|e| e.to_string())?;
        set_setting(
            &tx,
            "require_delete_confirmation",
            if s.require_delete_confirmation {
                "true"
            } else {
                "false"
            },
        )
        .map_err(|e| e.to_string())?;
        set_setting(
            &tx,
            "sample_data_loaded",
            if s.sample_data_loaded { "true" } else { "false" },
        )
        .map_err(|e| e.to_string())?;
    }

    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

fn create_safety_backup_in_folder(folder: &Path) -> Result<(), String> {
    let db_file = folder.join("expenses.db");
    if !db_file.exists() {
        return Ok(());
    }
    let pre_conn = open_db(folder).map_err(|e| e.to_string())?;
    let _ = pre_conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
    let safety_path = folder.join(format!(
        "pre_restore_backup_{}.db",
        Local::now().format("%Y%m%d_%H%M%S")
    ));
    let _ = fs::remove_file(&safety_path);
    if pre_conn
        .execute("VACUUM INTO ?1", params![safety_path.to_string_lossy().to_string()])
        .is_err()
    {
        drop(pre_conn);
        fs::copy(&db_file, &safety_path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn is_sqlite_file(path: &Path) -> bool {
    let mut header = [0u8; 16];
    if let Ok(mut f) = fs::File::open(path) {
        if f.read_exact(&mut header).is_ok() {
            return &header == b"SQLite format 3\0";
        }
    }
    false
}

fn validate_sqlite_backup_db(temp_db_path: &Path) -> Result<(), String> {
    let conn = rusqlite::Connection::open(temp_db_path)
        .map_err(|e| format!("Could not open SQLite backup: {}", e))?;
    let integrity: String = conn
        .query_row("PRAGMA integrity_check;", [], |r| r.get(0))
        .map_err(|e| format!("Backup integrity check failed: {}", e))?;
    if integrity.to_lowercase() != "ok" {
        return Err(format!("SQLite backup integrity check failed: {}", integrity));
    }
    for required in ["transactions", "categories", "payment_methods"] {
        let exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
                params![required],
                |r| r.get(0),
            )
            .unwrap_or(0);
        if exists == 0 {
            return Err(format!(
                "Selected SQLite database is not a valid FlowLedger vault (missing '{}' table).",
                required
            ));
        }
    }
    Ok(())
}

pub fn create_vault_backup_in_dir(
    active_folder: &Path,
    format: &str,
    target_path: &str,
) -> Result<String, String> {
    let trimmed = target_path
        .trim()
        .trim_matches(|c| c == '"' || c == '\'')
        .trim();
    if trimmed.is_empty() {
        return Err("Backup destination path cannot be empty.".into());
    }

    let conn = open_db(active_folder).map_err(|e| e.to_string())?;
    let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");

    match format {
        "folder" => {
            let parent = PathBuf::from(trimmed);
            fs::create_dir_all(&parent).map_err(|e| e.to_string())?;
            let folder_name = format!(
                "FlowLedger-Backup-{}",
                Local::now().format("%Y-%m-%d_%H%M%S")
            );
            let backup_dir = parent.join(folder_name);
            fs::create_dir_all(&backup_dir).map_err(|e| e.to_string())?;

            let db_dest = backup_dir.join("expenses.db");
            let _ = fs::remove_file(&db_dest);
            conn.execute(
                "VACUUM INTO ?1",
                params![db_dest.to_string_lossy().to_string()],
            )
            .map_err(|e| format!("Failed to write SQLite database backup: {}", e))?;

            write_mirrors_from_conn_to_dir(&conn, active_folder, &backup_dir)?;
            Ok(backup_dir.to_string_lossy().to_string())
        }
        "db" => {
            let mut dest = PathBuf::from(trimmed);
            if dest.extension().and_then(|s| s.to_str()).map(|s| s.to_ascii_lowercase()).as_deref() != Some("db") {
                dest.set_extension("db");
            }
            if let Some(parent) = dest.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let _ = fs::remove_file(&dest);
            let _ = fs::remove_file(format!("{}-wal", dest.to_string_lossy()));
            let _ = fs::remove_file(format!("{}-shm", dest.to_string_lossy()));
            conn.execute(
                "VACUUM INTO ?1",
                params![dest.to_string_lossy().to_string()],
            )
            .map_err(|e| format!("Failed to export SQLite database: {}", e))?;
            Ok(dest.to_string_lossy().to_string())
        }
        "json" => {
            let mut dest = PathBuf::from(trimmed);
            if dest.extension().and_then(|s| s.to_str()).map(|s| s.to_ascii_lowercase()).as_deref() != Some("json") {
                dest.set_extension("json");
            }
            if let Some(parent) = dest.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let mut snapshot =
                load_backup_snapshot(&conn, active_folder).map_err(|e| e.to_string())?;
            snapshot.settings.agent_api_token = None;
            let json_str = serde_json::to_string_pretty(&snapshot).map_err(|e| e.to_string())?;
            fs::write(&dest, json_str).map_err(|e| e.to_string())?;
            Ok(dest.to_string_lossy().to_string())
        }
        _ => Err(format!("Unsupported backup format '{}'.", format)),
    }
}

pub fn restore_vault_backup_into_folder(
    active_folder: &Path,
    source_path: &str,
    source_kind: &str, // "file" | "folder"
    mode: &str,        // "merge" | "replace"
) -> Result<FullDatabaseSnapshot, String> {
    let trimmed = source_path
        .trim()
        .trim_matches(|c| c == '"' || c == '\'')
        .trim();
    if trimmed.is_empty() {
        return Err("Backup source path cannot be empty.".into());
    }
    let src = PathBuf::from(trimmed);
    if !src.exists() {
        return Err(format!("Backup source '{}' was not found.", src.display()));
    }

    // Resolve actual artifact file (.db or .json)
    let resolved_file: PathBuf = if source_kind == "folder" || src.is_dir() {
        let db_candidate = src.join("expenses.db");
        let mirror_json = src.join("expenses_mirror.json");
        if db_candidate.is_file() {
            db_candidate
        } else if mirror_json.is_file() {
            mirror_json
        } else {
            // Check for a single .db or .json file inside the folder
            let mut db_files = Vec::new();
            let mut json_files = Vec::new();
            if let Ok(entries) = fs::read_dir(&src) {
                for entry in entries.flatten() {
                    let p = entry.path();
                    if !p.is_file() {
                        continue;
                    }
                    match p
                        .extension()
                        .and_then(|s| s.to_str())
                        .map(|s| s.to_ascii_lowercase())
                        .as_deref()
                    {
                        Some("db") => db_files.push(p),
                        Some("json") => json_files.push(p),
                        _ => {}
                    }
                }
            }
            if let Some(p) = db_files.into_iter().next() {
                p
            } else if let Some(p) = json_files.into_iter().next() {
                p
            } else {
                return Err(
                    "Selected folder does not contain expenses.db or expenses_mirror.json.".into(),
                );
            }
        }
    } else {
        src
    };

    let ext = resolved_file
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();

    if ext == "db" || is_sqlite_file(&resolved_file) {
        // Copy source .db into temp file so we never touch or mutate the user's backup file
        let tmp_db = std::env::temp_dir().join(format!(
            "flowledger_restore_{}.db",
            Uuid::new_v4().simple()
        ));
        fs::copy(&resolved_file, &tmp_db)
            .map_err(|e| format!("Failed to read SQLite backup file: {}", e))?;

        let restore_result: Result<FullDatabaseSnapshot, String> = (|| {
            validate_sqlite_backup_db(&tmp_db)?;
            create_safety_backup_in_folder(active_folder)?;

            if mode == "replace" {
                let existing_token = open_db(active_folder)
                    .ok()
                    .and_then(|c| get_setting(&c, "agent_api_token"))
                    .filter(|t| !t.trim().is_empty());

                // Produce a clean standalone copy via VACUUM INTO from the validated temp DB
                let staged = active_folder.join(format!(
                    "expenses_restore_stage_{}.db",
                    Uuid::new_v4().simple()
                ));
                {
                    let src_conn = rusqlite::Connection::open(&tmp_db)
                        .map_err(|e| format!("Failed to open backup DB: {}", e))?;
                    src_conn
                        .execute("VACUUM INTO ?1", params![staged.to_string_lossy().to_string()])
                        .map_err(|e| format!("Failed to stage SQLite backup: {}", e))?;
                }

                let live_db = active_folder.join("expenses.db");
                let _ = fs::remove_file(active_folder.join("expenses.db-wal"));
                let _ = fs::remove_file(active_folder.join("expenses.db-shm"));
                if fs::rename(&staged, &live_db).is_err() {
                    fs::copy(&staged, &live_db).map_err(|e| e.to_string())?;
                    let _ = fs::remove_file(&staged);
                }

                let conn = open_db(active_folder).map_err(|e| e.to_string())?;
                if let Some(tok) = existing_token {
                    let _ = set_setting(&conn, "agent_api_token", &tok);
                }
                let _ = write_mirrors_from_conn_to_dir(&conn, active_folder, active_folder);
                load_full_snapshot(&conn, active_folder).map_err(|e| e.to_string())
            } else {
                // Merge mode: read complete 7-table snapshot from backup DB and merge atomically
                let backup_snap = {
                    let src_conn = rusqlite::Connection::open(&tmp_db)
                        .map_err(|e| format!("Failed to open backup DB: {}", e))?;
                    init_schema(&src_conn).map_err(|e| e.to_string())?;
                    load_backup_snapshot(&src_conn, active_folder).map_err(|e| e.to_string())?
                };
                let mut conn = open_db(active_folder).map_err(|e| e.to_string())?;
                restore_snapshot_into_conn(&mut conn, &backup_snap, "merge")?;
                let _ = write_mirrors_from_conn_to_dir(&conn, active_folder, active_folder);
                load_full_snapshot(&conn, active_folder).map_err(|e| e.to_string())
            }
        })();

        let _ = fs::remove_file(&tmp_db);
        let _ = fs::remove_file(format!("{}-wal", tmp_db.to_string_lossy()));
        let _ = fs::remove_file(format!("{}-shm", tmp_db.to_string_lossy()));
        restore_result
    } else {
        let raw_json = fs::read_to_string(&resolved_file)
            .map_err(|e| format!("Failed to read JSON backup file: {}", e))?;
        let snapshot: FullDatabaseSnapshot =
            serde_json::from_str(&raw_json).map_err(|e| format!("Invalid backup JSON: {}", e))?;
        create_safety_backup_in_folder(active_folder)?;
        let mut conn = open_db(active_folder).map_err(|e| e.to_string())?;
        restore_snapshot_into_conn(&mut conn, &snapshot, mode)?;
        let _ = write_mirrors_from_conn_to_dir(&conn, active_folder, active_folder);
        load_full_snapshot(&conn, active_folder).map_err(|e| e.to_string())
    }
}

fn decode_base64_bytes(input: &str) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity((input.len() * 3) / 4);
    let mut buf: u32 = 0;
    let mut bits: u8 = 0;
    for b in input.bytes() {
        let val: u8 = match b {
            b'A'..=b'Z' => b - b'A',
            b'a'..=b'z' => b - b'a' + 26,
            b'0'..=b'9' => b - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            b'=' => break,
            b' ' | b'\n' | b'\r' | b'\t' => continue,
            _ => return Err("Invalid base64 payload.".into()),
        };
        buf = (buf << 6) | (val as u32);
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(((buf >> bits) & 0xFF) as u8);
        }
    }
    Ok(out)
}

#[tauri::command]
pub fn save_export_file(file_path: String, content_base64: String) -> Result<String, String> {
    let trimmed = file_path
        .trim()
        .trim_matches(|c| c == '"' || c == '\'')
        .trim();
    if trimmed.is_empty() {
        return Err("Export file path cannot be empty.".into());
    }
    let dest = PathBuf::from(trimmed);
    let ext = dest
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    if !matches!(ext.as_str(), "csv" | "xlsx" | "pdf" | "json" | "db") {
        return Err(format!("Unsupported export file extension '.{}'.", ext));
    }
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let bytes = decode_base64_bytes(&content_base64)?;
    fs::write(&dest, &bytes).map_err(|e| format!("Failed to write export file: {}", e))?;
    Ok(dest.to_string_lossy().to_string())
}

#[tauri::command]
pub fn create_vault_backup(
    state: State<'_, AppState>,
    format: String,
    target_path: String,
) -> Result<String, String> {
    let folder = state.current_folder();
    create_vault_backup_in_dir(&folder, &format, &target_path)
}

#[tauri::command]
pub fn restore_vault_backup(
    state: State<'_, AppState>,
    source_path: String,
    source_kind: String,
    mode: String,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    state.mirror.cancel_pending();
    restore_vault_backup_into_folder(&folder, &source_path, &source_kind, &mode)
}

#[tauri::command]
pub fn restore_json_backup(
    state: State<'_, AppState>,
    backup_json: String,
    mode: String, // "merge" | "replace"
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let snapshot: FullDatabaseSnapshot =
        serde_json::from_str(&backup_json).map_err(|e| format!("Invalid backup JSON: {}", e))?;

    create_safety_backup_in_folder(&folder)?;

    let mut conn = open_db(&folder).map_err(|e| e.to_string())?;
    restore_snapshot_into_conn(&mut conn, &snapshot, &mode)?;

    let _ = write_mirrors_from_conn_to_dir(&conn, &folder, &folder);
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn export_skill_to_path(
    state: State<'_, AppState>,
    target_dir: String,
    skill_markdown: String,
) -> Result<String, String> {
    let base = if target_dir.trim().is_empty() {
        state.current_folder().join("agent-skill")
    } else {
        PathBuf::from(target_dir.trim())
    };
    fs::create_dir_all(&base).map_err(|e| e.to_string())?;
    let skill_path = base.join("SKILL.md");
    fs::write(&skill_path, skill_markdown).map_err(|e| e.to_string())?;
    Ok(skill_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn get_agent_bridge_status(state: State<'_, AppState>) -> Result<AgentBridgeStatus, String> {
    let folder = state.current_folder();
    Ok(state.agent_controller.status(&folder))
}

#[tauri::command]
pub fn start_agent_bridge(
    app: AppHandle,
    state: State<'_, AppState>,
    port: Option<u16>,
) -> Result<AgentBridgeStatus, String> {
    let target_port = port.unwrap_or_else(|| {
        *state
            .agent_controller
            .port
            .lock()
            .unwrap_or_else(|e| e.into_inner())
    });
    start_controllable_agent_server(
        state.agent_controller.clone(),
        app,
        state.storage_folder.clone(),
        state.mirror.clone(),
        target_port,
    )
}

#[tauri::command]
pub fn stop_agent_bridge(state: State<'_, AppState>) -> Result<AgentBridgeStatus, String> {
    let folder = state.current_folder();
    Ok(stop_controllable_agent_server(
        &state.agent_controller,
        &folder,
    ))
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://")
        || trimmed
            .chars()
            .any(|c| c.is_whitespace() || c.is_control() || c == '"' || c == '\'')
    {
        return Err("Only clean https:// URLs can be opened externally.".into());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", trimmed])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateDownloadProgress {
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub percent: u8,
    pub phase: String,
}

fn is_allowed_update_url(url: &str) -> bool {
    url.starts_with("https://github.com/joyalsiby/FlowLedger/releases/download/")
        && !url
            .chars()
            .any(|c| c.is_whitespace() || c.is_control() || c == '"' || c == '\'')
}

fn sanitize_installer_filename(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains("..")
    {
        return Err("Invalid installer filename.".into());
    }
    let clean: String = trimmed
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '.' || *c == '-' || *c == '_')
        .collect();
    let lower = clean.to_ascii_lowercase();
    if !(lower.ends_with(".exe") || lower.ends_with(".msi")) {
        return Err("Only .exe and .msi installer packages are supported.".into());
    }
    Ok(clean)
}

fn resolve_curl_executable() -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        if let Ok(sys_root) = std::env::var("SystemRoot") {
            let candidate = PathBuf::from(sys_root).join("System32").join("curl.exe");
            if candidate.exists() {
                return candidate;
            }
        }
        PathBuf::from("curl.exe")
    }
    #[cfg(not(target_os = "windows"))]
    {
        PathBuf::from("curl")
    }
}

/// Pure-Rust FIPS 180-4 SHA-256 implementation (zero external crate dependency) for installer verification.
fn sha256_bytes(data: &[u8]) -> [u8; 32] {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
        0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
        0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
        0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
        0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
        0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
        0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
        0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
        0xc67178f2,
    ];
    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
        0x5be0cd19,
    ];

    let bit_len = (data.len() as u64).wrapping_mul(8);
    let mut msg = Vec::with_capacity(((data.len() + 9 + 63) / 64) * 64);
    msg.extend_from_slice(data);
    msg.push(0x80);
    while (msg.len() % 64) != 56 {
        msg.push(0x00);
    }
    msg.extend_from_slice(&bit_len.to_be_bytes());

    for chunk in msg.chunks_exact(64) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([
                chunk[i * 4],
                chunk[i * 4 + 1],
                chunk[i * 4 + 2],
                chunk[i * 4 + 3],
            ]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }
        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh] = h;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = hh
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);

            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }
        h[0] = h[0].wrapping_add(a);
        h[1] = h[1].wrapping_add(b);
        h[2] = h[2].wrapping_add(c);
        h[3] = h[3].wrapping_add(d);
        h[4] = h[4].wrapping_add(e);
        h[5] = h[5].wrapping_add(f);
        h[6] = h[6].wrapping_add(g);
        h[7] = h[7].wrapping_add(hh);
    }

    let mut out = [0u8; 32];
    for (i, word) in h.iter().enumerate() {
        out[i * 4..i * 4 + 4].copy_from_slice(&word.to_be_bytes());
    }
    out
}

fn sha256_file_hex(path: &Path) -> Result<String, String> {
    let bytes = fs::read(path).map_err(|e| format!("Failed to read installer for checksum: {}", e))?;
    let digest = sha256_bytes(&bytes);
    let mut hex = String::with_capacity(64);
    for b in digest {
        hex.push_str(&format!("{:02x}", b));
    }
    Ok(hex)
}

fn parse_expected_sha256(checksums_text: &str, target_filename: &str) -> Option<String> {
    let target_lower = target_filename.to_ascii_lowercase();
    for line in checksums_text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let mut parts = trimmed.split_whitespace();
        let hash = parts.next()?;
        let fname = parts.next()?.trim_start_matches('*');
        if fname.to_ascii_lowercase() == target_lower
            && hash.len() == 64
            && hash.chars().all(|c| c.is_ascii_hexdigit())
        {
            return Some(hash.to_ascii_lowercase());
        }
    }
    None
}

fn derive_checksum_url(asset_url: &str) -> Option<String> {
    let idx = asset_url.rfind('/')?;
    Some(format!("{}/SHA256SUMS.txt", &asset_url[..idx]))
}

fn fetch_text_https(url: &str) -> Result<String, String> {
    let curl = resolve_curl_executable();
    let mut cmd = std::process::Command::new(curl);
    cmd.args([
        "-fL",
        "--proto",
        "=https",
        "--proto-redir",
        "=https",
        "--max-redirs",
        "5",
        "--retry",
        "1",
        "--connect-timeout",
        "10",
        "--max-time",
        "15",
        "-sS",
        url,
    ]);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let out = cmd
        .output()
        .map_err(|e| format!("Failed to fetch HTTPS resource: {}", e))?;
    if !out.status.success() {
        return Err(format!(
            "Could not download {}: {}",
            url,
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }
    Ok(String::from_utf8_lossy(&out.stdout).to_string())
}

fn extract_release_tag_from_url(effective_url: &str) -> Option<String> {
    let trimmed = effective_url.trim();
    let marker = "/releases/tag/";
    let idx = trimmed.find(marker)?;
    let rest = &trimmed[idx + marker.len()..];
    let raw_tag = rest
        .split(&['/', '?', '#'][..])
        .next()
        .unwrap_or("")
        .trim();
    if raw_tag.is_empty()
        || !raw_tag
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_')
    {
        return None;
    }
    Some(raw_tag.to_string())
}

fn parse_sha256_asset_names(checksums_text: &str) -> Vec<String> {
    let mut names = Vec::new();
    for line in checksums_text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let mut parts = trimmed.split_whitespace();
        let hash = match parts.next() {
            Some(h) => h,
            None => continue,
        };
        let fname = match parts.next() {
            Some(f) => f.trim_start_matches('*'),
            None => continue,
        };
        if hash.len() == 64
            && hash.chars().all(|c| c.is_ascii_hexdigit())
            && sanitize_installer_filename(fname).is_ok()
        {
            names.push(fname.to_string());
        }
    }
    names
}

fn resolve_latest_release_tag() -> Result<String, String> {
    let curl = resolve_curl_executable();
    let null_sink = if cfg!(target_os = "windows") {
        "NUL"
    } else {
        "/dev/null"
    };
    let mut cmd = std::process::Command::new(curl);
    cmd.args([
        "-sS",
        "-I",
        "-L",
        "--proto",
        "=https",
        "--proto-redir",
        "=https",
        "--max-redirs",
        "5",
        "--connect-timeout",
        "10",
        "--max-time",
        "15",
        "-o",
        null_sink,
        "-w",
        "%{url_effective}",
        "https://github.com/joyalsiby/FlowLedger/releases/latest",
    ]);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let out = cmd
        .output()
        .map_err(|e| format!("Failed to reach GitHub Releases: {}", e))?;
    if !out.status.success() {
        return Err(format!(
            "Could not reach GitHub Releases: {}",
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }
    let effective_url = String::from_utf8_lossy(&out.stdout).trim().to_string();
    extract_release_tag_from_url(&effective_url)
        .ok_or_else(|| "No published GitHub release found yet.".to_string())
}

/// Checks the latest FlowLedger release via GitHub Release CDN assets & web redirect
/// (completely bypassing the 60 req/hr unauthenticated `api.github.com` rate limit).
#[tauri::command]
pub async fn check_latest_github_release() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        // 1. Primary (zero rate limit): static `latest.json` published alongside each release
        let latest_json_url =
            "https://github.com/joyalsiby/FlowLedger/releases/latest/download/latest.json";
        if let Ok(raw_json) = fetch_text_https(latest_json_url) {
            if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&raw_json) {
                let has_tag = parsed
                    .get("tag_name")
                    .and_then(|v| v.as_str())
                    .map(|s| !s.trim().is_empty())
                    .unwrap_or(false);
                if has_tag {
                    return Ok(raw_json);
                }
            }
        }

        // 2. Fallback (zero rate limit): follow `/releases/latest` redirect + `SHA256SUMS.txt`
        let tag = resolve_latest_release_tag()?;
        let version = tag.trim_start_matches(['v', 'V']).to_string();
        let base_dl = format!(
            "https://github.com/joyalsiby/FlowLedger/releases/download/{}",
            tag
        );
        let checksum_url = format!("{}/SHA256SUMS.txt", base_dl);
        let mut installer_names = fetch_text_https(&checksum_url)
            .ok()
            .map(|txt| parse_sha256_asset_names(&txt))
            .unwrap_or_default();

        if installer_names.is_empty() {
            installer_names.push(format!("FlowLedger-v{}-x64-setup.exe", version));
            installer_names.push(format!("FlowLedger-v{}-x64.msi", version));
        }

        let mut assets: Vec<serde_json::Value> = installer_names
            .into_iter()
            .map(|name| {
                serde_json::json!({
                    "name": name,
                    "browser_download_url": format!("{}/{}", base_dl, name),
                    "size": 0
                })
            })
            .collect();

        assets.push(serde_json::json!({
            "name": "SHA256SUMS.txt",
            "browser_download_url": checksum_url,
            "size": 0
        }));

        let payload = serde_json::json!({
            "tag_name": tag,
            "version": version,
            "name": format!("FlowLedger v{}", version),
            "published_at": "",
            "html_url": format!("https://github.com/joyalsiby/FlowLedger/releases/tag/{}", tag),
            "body": "",
            "assets": assets,
            "source": "redirect"
        });

        Ok(payload.to_string())
    })
    .await
    .map_err(|e| format!("Update check task failed: {}", e))?
}

#[tauri::command]
pub async fn download_app_update(
    app: AppHandle,
    url: String,
    file_name: String,
    expected_size: Option<u64>,
    checksum_url: Option<String>,
) -> Result<String, String> {
    let trimmed_url = url.trim().to_string();
    if !is_allowed_update_url(&trimmed_url) {
        return Err("Update URL must point to an official FlowLedger GitHub Release asset.".into());
    }
    let resolved_checksum_url = checksum_url
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| derive_checksum_url(&trimmed_url));

    if let Some(ref c_url) = resolved_checksum_url {
        if !is_allowed_update_url(c_url) {
            return Err("Checksum URL must point to an official FlowLedger GitHub Release asset.".into());
        }
    }

    let safe_name = sanitize_installer_filename(&file_name)?;
    let total_bytes = expected_size.unwrap_or(0);

    tauri::async_runtime::spawn_blocking(move || {
        let updates_dir = std::env::temp_dir().join("FlowLedger-Updates");
        fs::create_dir_all(&updates_dir).map_err(|e| e.to_string())?;

        let final_path = updates_dir.join(&safe_name);
        let part_path = updates_dir.join(format!("{}.part", safe_name));
        let _ = fs::remove_file(&part_path);

        let _ = app.emit(
            "update-download-progress",
            UpdateDownloadProgress {
                downloaded_bytes: 0,
                total_bytes,
                percent: 0,
                phase: "downloading".into(),
            },
        );

        let curl = resolve_curl_executable();
        let mut cmd = std::process::Command::new(curl);
        cmd.args([
            "-fL",
            "--proto",
            "=https",
            "--proto-redir",
            "=https",
            "--max-redirs",
            "5",
            "--retry",
            "2",
            "--connect-timeout",
            "20",
            "-sS",
            "-o",
            &part_path.to_string_lossy(),
            &trimmed_url,
        ])
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::piped());

        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Could not start Windows downloader (curl.exe): {}", e))?;

        loop {
            match child.try_wait() {
                Ok(Some(status)) => {
                    if !status.success() {
                        let _ = fs::remove_file(&part_path);
                        let mut err_text = String::new();
                        if let Some(mut stderr) = child.stderr.take() {
                            let _ = stderr.read_to_string(&mut err_text);
                        }
                        let msg = err_text.trim();
                        return Err(if msg.is_empty() {
                            format!("Download failed with exit status {}.", status)
                        } else {
                            format!("Download failed: {}", msg)
                        });
                    }
                    break;
                }
                Ok(None) => {
                    let downloaded = fs::metadata(&part_path).map(|m| m.len()).unwrap_or(0);
                    let pct = if total_bytes > 0 {
                        ((downloaded.saturating_mul(100)) / total_bytes).min(98) as u8
                    } else {
                        0
                    };
                    let _ = app.emit(
                        "update-download-progress",
                        UpdateDownloadProgress {
                            downloaded_bytes: downloaded,
                            total_bytes,
                            percent: pct,
                            phase: "downloading".into(),
                        },
                    );
                    std::thread::sleep(std::time::Duration::from_millis(120));
                }
                Err(e) => {
                    let _ = fs::remove_file(&part_path);
                    return Err(format!("Download monitor error: {}", e));
                }
            }
        }

        let final_size = fs::metadata(&part_path).map(|m| m.len()).unwrap_or(0);
        if final_size < 65_536 {
            let _ = fs::remove_file(&part_path);
            return Err("Downloaded update package appears incomplete. Please retry.".into());
        }

        // Verify SHA-256 checksum against official release SHA256SUMS.txt
        let _ = app.emit(
            "update-download-progress",
            UpdateDownloadProgress {
                downloaded_bytes: final_size,
                total_bytes: final_size.max(total_bytes),
                percent: 99,
                phase: "verifying".into(),
            },
        );

        let checksum_url_str = resolved_checksum_url
            .ok_or_else(|| "Missing SHA256SUMS.txt URL for integrity verification.".to_string())?;
        let checksum_body = fetch_text_https(&checksum_url_str).inspect_err(|_| {
            let _ = fs::remove_file(&part_path);
        })?;
        let expected_hash = parse_expected_sha256(&checksum_body, &safe_name).ok_or_else(|| {
            let _ = fs::remove_file(&part_path);
            format!(
                "SHA256SUMS.txt does not contain a checksum entry for {}.",
                safe_name
            )
        })?;
        let actual_hash = sha256_file_hex(&part_path).inspect_err(|_| {
            let _ = fs::remove_file(&part_path);
        })?;

        if actual_hash != expected_hash {
            let _ = fs::remove_file(&part_path);
            return Err(format!(
                "Installer SHA-256 verification failed (expected {}, got {}). Refusing to install.",
                expected_hash, actual_hash
            ));
        }

        let _ = fs::remove_file(&final_path);
        fs::rename(&part_path, &final_path).map_err(|e| e.to_string())?;

        let _ = app.emit(
            "update-download-progress",
            UpdateDownloadProgress {
                downloaded_bytes: final_size,
                total_bytes: final_size.max(total_bytes),
                percent: 100,
                phase: "ready".into(),
            },
        );

        Ok(final_path.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| format!("Update download task failed: {}", e))?
}

#[tauri::command]
pub fn install_downloaded_update(
    app: AppHandle,
    state: State<'_, AppState>,
    installer_path: String,
) -> Result<(), String> {
    let updates_dir = std::env::temp_dir().join("FlowLedger-Updates");
    let canonical_dir = fs::canonicalize(&updates_dir)
        .map_err(|_| "Update staging directory does not exist.".to_string())?;
    let canonical_file = fs::canonicalize(installer_path.trim())
        .map_err(|_| "Downloaded installer file was not found.".to_string())?;

    if !canonical_file.starts_with(&canonical_dir) {
        return Err("Refusing to execute installer outside FlowLedger-Updates.".into());
    }

    let lower = canonical_file
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !(lower.ends_with(".exe") || lower.ends_with(".msi")) {
        return Err("Installer must be an .exe or .msi package.".into());
    }

    // Flush SQLite mirrors and stop local HTTP agent bridge before exiting for in-place upgrade
    let folder = state.current_folder();
    let _ = write_mirrors_now(&folder);
    let _ = stop_controllable_agent_server(&state.agent_controller, &folder);

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        const CREATE_NEW_PROCESS_GROUP: u32 = 0x00000200;

        let raw_path = canonical_file.to_string_lossy().to_string();
        let launch_path = raw_path.strip_prefix(r"\\?\").unwrap_or(&raw_path);
        // Wait briefly so FlowLedger & WebView2 exit completely and release file locks before NSIS/MSI starts
        let ps_script = if lower.ends_with(".msi") {
            "Start-Sleep -Milliseconds 1200; Start-Process -FilePath 'msiexec.exe' -ArgumentList @('/i', $env:FL_INSTALLER_PATH)"
        } else {
            "Start-Sleep -Milliseconds 1200; Start-Process -FilePath $env:FL_INSTALLER_PATH"
        };
        std::process::Command::new("powershell.exe")
            .args([
                "-NoProfile",
                "-WindowStyle",
                "Hidden",
                "-Command",
                ps_script,
            ])
            .env("FL_INSTALLER_PATH", launch_path)
            .creation_flags(CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP)
            .spawn()
            .map_err(|e| format!("Failed to schedule FlowLedger installer launch: {}", e))?;
    }

    let app_handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(150));
        app_handle.exit(0);
    });

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sha256_matches_nist_vectors() {
        let hex = |b: &[u8]| {
            sha256_bytes(b)
                .iter()
                .map(|x| format!("{:02x}", x))
                .collect::<String>()
        };
        assert_eq!(
            hex(b""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        assert_eq!(
            hex(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn advance_due_date_uses_calendar_months_and_clamps() {
        assert_eq!(advance_due_date("2026-01-31", "Monthly", None), "2026-02-28");
        assert_eq!(advance_due_date("2024-01-31", "Monthly", None), "2024-02-29");
        assert_eq!(advance_due_date("2026-01-15", "Quarterly", None), "2026-04-15");
        assert_eq!(advance_due_date("2024-02-29", "Yearly", None), "2025-02-28");
        assert_eq!(advance_due_date("2026-03-01", "Weekly", None), "2026-03-08");
        assert_eq!(advance_due_date("2026-03-01", "CustomDays", Some(10)), "2026-03-11");
    }

    #[test]
    fn update_url_allowlist_and_checksum_parsing() {
        assert!(is_allowed_update_url(
            "https://github.com/joyalsiby/FlowLedger/releases/download/v1.0.200/FlowLedger-v1.0.200-x64-setup.exe"
        ));
        assert!(!is_allowed_update_url(
            "https://objects.githubusercontent.com/some-other-repo/evil.exe"
        ));
        let sums = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  FlowLedger-v1.0.200-x64-setup.exe\n";
        assert_eq!(
            parse_expected_sha256(sums, "FlowLedger-v1.0.200-x64-setup.exe").as_deref(),
            Some("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
        );
        assert_eq!(
            extract_release_tag_from_url(
                "https://github.com/joyalsiby/FlowLedger/releases/tag/v1.0.510"
            )
            .as_deref(),
            Some("v1.0.510")
        );
        assert_eq!(
            extract_release_tag_from_url(
                "https://github.com/joyalsiby/FlowLedger/releases"
            ),
            None
        );
        assert_eq!(
            parse_sha256_asset_names(sums),
            vec!["FlowLedger-v1.0.200-x64-setup.exe".to_string()]
        );
    }

    #[test]
    fn restore_json_backup_replace_preserves_subscriptions_and_sources() {
        let mut conn = rusqlite::Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
        init_schema(&conn).unwrap();

        let original = FullDatabaseSnapshot {
            transactions: vec![],
            sources: vec![Source {
                id: "src-1".into(),
                name: "Streaming Plan".into(),
                default_category_id: Some("cat-subs".into()),
                default_category_name: Some("Subscriptions".into()),
                last_payment_method_id: Some("pm-cc-generic".into()),
                last_payment_method_name: Some("Credit Card".into()),
                is_archived: true,
                tx_count: 0,
                total_spent: 0.0,
                total_income: 0.0,
            }],
            categories: load_full_snapshot(&conn, Path::new(".")).unwrap().categories,
            payment_methods: load_full_snapshot(&conn, Path::new("."))
                .unwrap()
                .payment_methods,
            card_dues: vec![],
            subscriptions: vec![SubscriptionRule {
                id: "sub-1".into(),
                source_id: Some("src-1".into()),
                source_name: "Streaming Plan".into(),
                category_id: Some("cat-subs".into()),
                category_name: "Subscriptions".into(),
                payment_method_id: Some("pm-cc-generic".into()),
                payment_method_name: "Credit Card".into(),
                amount: 649.0,
                frequency: "Monthly".into(),
                custom_interval_days: None,
                next_due_date: "2026-12-20".into(),
                mode: "AutoLog".into(),
                is_active: true,
                notes: "Monthly Plan".into(),
            }],
            audit_log: vec![],
            settings: load_settings(&conn, Path::new(".")).unwrap(),
        };

        restore_snapshot_into_conn(&mut conn, &original, "replace").unwrap();
        let restored = load_full_snapshot(&conn, Path::new(".")).unwrap();
        assert_eq!(restored.subscriptions.len(), 1);
        assert_eq!(restored.subscriptions[0].id, "sub-1");
        assert_eq!(restored.sources.len(), 1);
        assert!(restored.sources[0].is_archived);
    }

    #[test]
    fn decode_base64_and_multi_format_backup_restore_round_trip() {
        assert_eq!(decode_base64_bytes("SGVsbG8=").unwrap(), b"Hello");

        let base = std::env::temp_dir().join(format!("fl-rust-backup-{}", Uuid::new_v4().simple()));
        let vault_a = base.join("vault_a");
        let backup_root = base.join("backups");
        let vault_b = base.join("vault_b");
        fs::create_dir_all(&vault_a).unwrap();
        fs::create_dir_all(&backup_root).unwrap();
        fs::create_dir_all(&vault_b).unwrap();

        {
            let conn = open_db(&vault_a).unwrap();
            upsert_transaction(
                &conn,
                &SaveTransactionInput {
                    id: Some("tx-r1".into()),
                    timestamp: "2026-07-01T14:15".into(),
                    amount: 750.0,
                    raw_expression: Some("500 + 250".into()),
                    currency: Some("USD".into()),
                    tx_type: "Expense".into(),
                    source_name: "Rust Test Shop".into(),
                    category_id: Some("cat-food".into()),
                    category_name: None,
                    payment_method_id: Some("pm-cc-generic".into()),
                    payment_method_name: None,
                    settles_method_id: None,
                    settles_method_name: None,
                    subscription_id: None,
                    notes: Some("Round trip test".into()),
                    created_by: Some("user".into()),
                    create_subscription: None,
                },
            )
            .unwrap();
            set_setting(&conn, "default_currency", "USD").unwrap();
        }

        let folder_backup =
            create_vault_backup_in_dir(&vault_a, "folder", &backup_root.to_string_lossy()).unwrap();
        assert!(Path::new(&folder_backup).join("expenses.db").exists());
        assert!(Path::new(&folder_backup).join("expenses_mirror.json").exists());
        assert!(Path::new(&folder_backup).join("expenses_mirror.csv").exists());

        let db_backup = create_vault_backup_in_dir(
            &vault_a,
            "db",
            &backup_root.join("single.db").to_string_lossy(),
        )
        .unwrap();
        let json_backup = create_vault_backup_in_dir(
            &vault_a,
            "json",
            &backup_root.join("single.json").to_string_lossy(),
        )
        .unwrap();

        // Restore from folder (replace)
        let snap1 =
            restore_vault_backup_into_folder(&vault_b, &folder_backup, "folder", "replace")
                .unwrap();
        assert_eq!(snap1.transactions.len(), 1);
        assert_eq!(snap1.transactions[0].id, "tx-r1");
        assert_eq!(snap1.settings.default_currency, "USD");

        // Restore from .db (merge) and .json (replace)
        let snap2 =
            restore_vault_backup_into_folder(&vault_b, &db_backup, "file", "merge").unwrap();
        assert_eq!(snap2.transactions.len(), 1);

        let snap3 =
            restore_vault_backup_into_folder(&vault_b, &json_backup, "file", "replace").unwrap();
        assert_eq!(snap3.transactions.len(), 1);
        assert_eq!(snap3.settings.default_currency, "USD");

        let _ = fs::remove_dir_all(&base);
    }
}
