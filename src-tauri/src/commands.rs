use crate::agent_api::{
    start_controllable_agent_server, stop_controllable_agent_server, AgentBridgeStatus,
    AgentServerController,
};
use crate::db::*;
use crate::mirror::{write_mirrors_now, MirrorCoordinator};
use crate::models::*;
use crate::seed::{clear_sample_data, load_sample_data};
use chrono::{Duration, Local, NaiveDate};
use rusqlite::params;
use std::fs;
use std::path::PathBuf;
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
        self.storage_folder.lock().unwrap().clone()
    }

    pub fn trigger_mirror(&self) {
        let folder = self.current_folder();
        self.mirror.schedule_mirror(folder);
    }
}

#[tauri::command]
pub fn get_app_snapshot(state: State<'_, AppState>) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    let _ = process_due_auto_subscriptions(&conn);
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
    {
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        let mut created_ids = Vec::new();
        let mut descs = Vec::new();
        for item in &mut items {
            if let Some(ref agent) = agent_name {
                item.created_by = Some(format!("agent:{}", agent));
            }
            let id = upsert_transaction(&tx, item).map_err(|e| e.to_string())?;
            created_ids.push(id);
            descs.push(format!("₹{:.2} ({})", item.amount, item.source_name));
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
            let _ = tx.execute(
                "INSERT INTO agent_audit_log (id, timestamp, agent_name, action_type, summary, undo_payload_json, is_reverted)
                 VALUES (?1, ?2, ?3, 'batch_create', ?4, ?5, 0)",
                params![audit_id, now_ts, agent, summary, undo_json],
            );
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
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    for id in ids {
        conn.execute("DELETE FROM transactions WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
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
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    for id in &ids {
        if let Some(ref cid) = category_id {
            conn.execute(
                "UPDATE transactions SET category_id = ?1 WHERE id = ?2",
                params![cid, id],
            )
            .map_err(|e| e.to_string())?;
        }
        if let Some(ref pmid) = payment_method_id {
            conn.execute(
                "UPDATE transactions SET payment_method_id = ?1 WHERE id = ?2",
                params![pmid, id],
            )
            .map_err(|e| e.to_string())?;
        }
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
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE sources SET name = ?1, default_category_id = ?2, last_payment_method_id = ?3 WHERE id = ?4",
        params![new_name.trim(), default_category_id, last_payment_method_id, id],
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
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE transactions SET source_id = ?1 WHERE source_id = ?2",
        params![into_id, from_id],
    )
    .map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE subscriptions SET source_id = ?1 WHERE source_id = ?2",
        params![into_id, from_id],
    )
    .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM sources WHERE id = ?1", params![from_id])
        .map_err(|e| e.to_string())?;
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
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM sources WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_unused_sources(
    state: State<'_, AppState>,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    conn.execute(
        "DELETE FROM sources WHERE id NOT IN (
            SELECT DISTINCT source_id FROM transactions WHERE source_id IS NOT NULL AND pending_delete = 0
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
        params![cat_id, name.trim(), kind, color, icon, monthly_budget],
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
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM payment_methods WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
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
        params![
            pm_id,
            name.trim(),
            method_group,
            if is_active { 1 } else { 0 }
        ],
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
                ).map_err(|e| e.to_string())?;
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
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    log_subscription_occurrence(&conn, &id).map_err(|e| e.to_string())?;
    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

pub fn advance_due_date(current_due: &str, frequency: &str, custom_days: Option<i64>) -> String {
    let base = NaiveDate::parse_from_str(current_due, "%Y-%m-%d")
        .unwrap_or_else(|_| Local::now().date_naive());
    let next = match frequency {
        "Weekly" => base + Duration::days(7),
        "Quarterly" => base + Duration::days(90),
        "Yearly" => base + Duration::days(365),
        "CustomDays" => base + Duration::days(custom_days.unwrap_or(30).max(1)),
        _ => base + Duration::days(30), // Monthly
    };
    next.format("%Y-%m-%d").to_string()
}

pub fn log_subscription_occurrence(conn: &rusqlite::Connection, sub_id: &str) -> rusqlite::Result<()> {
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
    let tx_note = if notes.is_empty() {
        format!("Recurring subscription ({})", freq)
    } else {
        notes
    };

    conn.execute(
        "INSERT INTO transactions (
            id, timestamp, amount, currency, tx_type, source_id, category_id,
            payment_method_id, subscription_id, notes, created_by, pending_delete
        ) VALUES (?1, ?2, ?3, 'INR', 'Expense', ?4, ?5, ?6, ?7, ?8, 'subscription', 0)",
        params![tx_id, now_ts, amount, source_id, category_id, pm_id, sub_id, tx_note],
    )?;

    let updated_due = advance_due_date(&next_due, &freq, custom_days);
    conn.execute(
        "UPDATE subscriptions SET next_due_date = ?1 WHERE id = ?2",
        params![updated_due, sub_id],
    )?;

    Ok(())
}

pub fn process_due_auto_subscriptions(conn: &rusqlite::Connection) -> rusqlite::Result<usize> {
    let today = Local::now().format("%Y-%m-%d").to_string();
    let mut stmt = conn.prepare(
        "SELECT id FROM subscriptions
         WHERE is_active = 1 AND mode = 'AutoLog' AND next_due_date <= ?1",
    )?;
    let due_ids: Vec<String> = stmt
        .query_map(params![today], |r| r.get(0))?
        .filter_map(|r| r.ok())
        .collect();

    for sub_id in &due_ids {
        let _ = log_subscription_occurrence(conn, sub_id);
    }
    Ok(due_ids.len())
}

#[tauri::command]
pub fn update_settings(
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    set_setting(&conn, "default_currency", &settings.default_currency).map_err(|e| e.to_string())?;
    set_setting(&conn, "theme", &settings.theme).map_err(|e| e.to_string())?;
    set_setting(&conn, "density", &settings.density).map_err(|e| e.to_string())?;
    if let Some(b) = settings.overall_monthly_budget {
        set_setting(&conn, "overall_monthly_budget", &b.to_string()).map_err(|e| e.to_string())?;
    } else {
        let _ = conn.execute(
            "DELETE FROM app_settings WHERE key = 'overall_monthly_budget'",
            [],
        );
    }
    set_setting(&conn, "global_hotkey", &settings.global_hotkey).map_err(|e| e.to_string())?;
    set_setting(
        &conn,
        "agent_api_enabled",
        if settings.agent_api_enabled {
            "true"
        } else {
            "false"
        },
    )
    .map_err(|e| e.to_string())?;
    set_setting(
        &conn,
        "agent_api_port",
        &settings.agent_api_port.to_string(),
    )
    .map_err(|e| e.to_string())?;
    set_setting(
        &conn,
        "require_delete_confirmation",
        if settings.require_delete_confirmation {
            "true"
        } else {
            "false"
        },
    )
    .map_err(|e| e.to_string())?;

    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn migrate_storage_folder(
    state: State<'_, AppState>,
    new_folder_path: String,
) -> Result<FullDatabaseSnapshot, String> {
    let old_folder = state.current_folder();
    let new_folder = PathBuf::from(new_folder_path.trim());
    if new_folder == old_folder {
        let conn = open_db(&old_folder).map_err(|e| e.to_string())?;
        return load_full_snapshot(&conn, &old_folder).map_err(|e| e.to_string());
    }

    fs::create_dir_all(&new_folder).map_err(|e| e.to_string())?;

    // 1. Flush WAL checkpoint on existing DB
    {
        let old_conn = open_db(&old_folder).map_err(|e| e.to_string())?;
        old_conn
            .execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
            .map_err(|e| e.to_string())?;
    }

    // 2. Copy database and mirror files
    let old_db = old_folder.join("expenses.db");
    let new_db = new_folder.join("expenses.db");
    if old_db.exists() {
        fs::copy(&old_db, &new_db).map_err(|e| e.to_string())?;
    }

    // 3. Verify integrity on the migrated DB
    let new_conn = open_db(&new_folder).map_err(|e| e.to_string())?;
    let integrity: String = new_conn
        .query_row("PRAGMA integrity_check;", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if integrity.to_lowercase() != "ok" {
        return Err(format!("Database integrity check failed: {}", integrity));
    }

    // 4. Persist new bootstrap config & write mirrors immediately
    set_configured_storage_folder(&new_folder).map_err(|e| e.to_string())?;
    {
        let mut lock = state.storage_folder.lock().unwrap();
        *lock = new_folder.clone();
    }
    let _ = write_mirrors_now(&new_folder);

    load_full_snapshot(&new_conn, &new_folder).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn toggle_sample_data(
    state: State<'_, AppState>,
    enable: bool,
) -> Result<FullDatabaseSnapshot, String> {
    let folder = state.current_folder();
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
    if enable {
        load_sample_data(&conn).map_err(|e| e.to_string())?;
    } else {
        clear_sample_data(&conn).map_err(|e| e.to_string())?;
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
    let conn = open_db(&folder).map_err(|e| e.to_string())?;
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

    if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&undo_json) {
        if let Some(ids) = parsed.get("createdIds").and_then(|v| v.as_array()) {
            for id_val in ids {
                if let Some(tx_id) = id_val.as_str() {
                    let _ = conn.execute("DELETE FROM transactions WHERE id = ?1", params![tx_id]);
                }
            }
        }
        if let Some(flagged_ids) = parsed.get("flaggedDeleteIds").and_then(|v| v.as_array()) {
            for id_val in flagged_ids {
                if let Some(tx_id) = id_val.as_str() {
                    let _ = conn.execute(
                        "UPDATE transactions SET pending_delete = 0 WHERE id = ?1",
                        params![tx_id],
                    );
                }
            }
        }
    }

    conn.execute(
        "UPDATE agent_audit_log SET is_reverted = 1 WHERE id = ?1",
        params![audit_id],
    )
    .map_err(|e| e.to_string())?;

    state.trigger_mirror();
    load_full_snapshot(&conn, &folder).map_err(|e| e.to_string())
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

    // Automatic safety snapshot before restore
    let db_file = folder.join("expenses.db");
    if db_file.exists() {
        let safety_name = format!(
            "pre_restore_backup_{}.db",
            Local::now().format("%Y%m%d_%H%M%S")
        );
        let _ = fs::copy(&db_file, folder.join(safety_name));
    }

    let mut conn = open_db(&folder).map_err(|e| e.to_string())?;
    {
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        if mode == "replace" {
            tx.execute_batch(
                "DELETE FROM transactions;
                 DELETE FROM subscriptions;
                 DELETE FROM sources;",
            )
            .map_err(|e| e.to_string())?;
        }

        for cat in &snapshot.categories {
            tx.execute(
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
            )
            .map_err(|e| e.to_string())?;
        }

        for pm in &snapshot.payment_methods {
            tx.execute(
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
            )
            .map_err(|e| e.to_string())?;
        }

        for item in &snapshot.transactions {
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
        }

        tx.commit().map_err(|e| e.to_string())?;
    }

    state.trigger_mirror();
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
    let target_port = port.unwrap_or_else(|| *state.agent_controller.port.lock().unwrap());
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
    if !trimmed.starts_with("https://") {
        return Err("Only https:// URLs can be opened externally.".into());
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
        || url.starts_with("https://objects.githubusercontent.com/")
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

#[tauri::command]
pub async fn download_app_update(
    app: AppHandle,
    url: String,
    file_name: String,
    expected_size: Option<u64>,
) -> Result<String, String> {
    let trimmed_url = url.trim().to_string();
    if !is_allowed_update_url(&trimmed_url) {
        return Err("Update URL must point to an official FlowLedger GitHub Release asset.".into());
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

        let mut cmd = std::process::Command::new("curl.exe");
        cmd.args([
            "-fL",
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
                            use std::io::Read;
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
                        ((downloaded.saturating_mul(100)) / total_bytes).min(99) as u8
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
        let raw_path = canonical_file.to_string_lossy().to_string();
        let launch_path = raw_path.strip_prefix(r"\\?\").unwrap_or(&raw_path);
        if lower.ends_with(".msi") {
            std::process::Command::new("msiexec")
                .args(["/i", launch_path])
                .spawn()
                .map_err(|e| format!("Failed to launch MSI installer: {}", e))?;
        } else {
            std::process::Command::new(launch_path)
                .spawn()
                .map_err(|e| format!("Failed to launch FlowLedger installer: {}", e))?;
        }
    }

    let app_handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(450));
        app_handle.exit(0);
    });

    Ok(())
}
