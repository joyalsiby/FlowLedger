use crate::db::{load_backup_snapshot, open_db};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

#[derive(Clone)]
pub struct MirrorCoordinator {
    last_trigger: Arc<Mutex<Option<Instant>>>,
}

impl MirrorCoordinator {
    pub fn new() -> Self {
        Self {
            last_trigger: Arc::new(Mutex::new(None)),
        }
    }

    /// Debounces writes by 1.5 seconds and atomically writes `expenses_mirror.json` and `expenses_mirror.csv`.
    pub fn schedule_mirror(&self, storage_folder: PathBuf) {
        let now = Instant::now();
        {
            let mut lock = self.last_trigger.lock().unwrap_or_else(|e| e.into_inner());
            *lock = Some(now);
        }
        let trigger_ref = self.last_trigger.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(1500));
            let should_run = {
                let lock = trigger_ref.lock().unwrap_or_else(|e| e.into_inner());
                lock.map(|t| t == now).unwrap_or(false)
            };
            if should_run {
                if let Err(err) = write_mirrors_now(&storage_folder) {
                    eprintln!("[FlowLedger] Mirror write failed: {}", err);
                }
            }
        });
    }

    pub fn cancel_pending(&self) {
        let mut lock = self.last_trigger.lock().unwrap_or_else(|e| e.into_inner());
        *lock = None;
    }
}

fn atomic_replace_file(tmp_path: &Path, final_path: &Path, bytes: &[u8]) -> Result<(), String> {
    {
        let mut f = fs::File::create(tmp_path).map_err(|e| e.to_string())?;
        f.write_all(bytes).map_err(|e| e.to_string())?;
        f.sync_all().map_err(|e| e.to_string())?;
    }

    // Retry rename briefly for Windows cloud-sync (OneDrive / Google Drive) transient locks
    let mut last_err = None;
    for attempt in 0..3 {
        match fs::rename(tmp_path, final_path) {
            Ok(()) => return Ok(()),
            Err(e) => {
                last_err = Some(e);
                if attempt < 2 {
                    std::thread::sleep(Duration::from_millis(120));
                }
            }
        }
    }

    // Fallback: direct overwrite if rename was blocked on Windows, then clean up .tmp
    if fs::write(final_path, bytes).is_ok() {
        let _ = fs::remove_file(tmp_path);
        return Ok(());
    }

    Err(last_err
        .map(|e| e.to_string())
        .unwrap_or_else(|| "Failed to replace mirror file".to_string()))
}

pub fn write_mirrors_from_conn_to_dir(
    conn: &rusqlite::Connection,
    storage_folder: &Path,
    output_dir: &Path,
) -> Result<(), String> {
    fs::create_dir_all(output_dir).map_err(|e| e.to_string())?;
    let mut snapshot = load_backup_snapshot(conn, storage_folder).map_err(|e| e.to_string())?;

    // Never persist the local HTTP Bearer token into plaintext JSON mirror files
    snapshot.settings.agent_api_token = None;

    // 1. Atomic write for expenses_mirror.json
    let json_tmp = output_dir.join("expenses_mirror.json.tmp");
    let json_final = output_dir.join("expenses_mirror.json");
    let json_bytes = serde_json::to_vec_pretty(&snapshot).map_err(|e| e.to_string())?;
    atomic_replace_file(&json_tmp, &json_final, &json_bytes)?;

    // 2. Atomic write for expenses_mirror.csv (UTF-8 with BOM for Excel ₹ compatibility)
    let csv_tmp = output_dir.join("expenses_mirror.csv.tmp");
    let csv_final = output_dir.join("expenses_mirror.csv");
    let mut csv_buf = Vec::new();
    // UTF-8 BOM
    csv_buf.extend_from_slice(&[0xEF, 0xBB, 0xBF]);
    writeln!(
        &mut csv_buf,
        "ID,Date & Time,Type,Source,Category,Amount,Currency,Expression,Payment Method,Settles Account,Notes,Created By"
    )
    .map_err(|e| e.to_string())?;

    for tx in &snapshot.transactions {
        if tx.pending_delete {
            continue;
        }
        writeln!(
            &mut csv_buf,
            "{},{},{},{},{},{:.2},{},{},{},{},{},{}",
            escape_csv(&tx.id),
            escape_csv(&tx.timestamp),
            escape_csv(&tx.tx_type),
            escape_csv(&tx.source_name),
            escape_csv(&tx.category_name),
            tx.amount,
            escape_csv(&tx.currency),
            escape_csv(tx.raw_expression.as_deref().unwrap_or("")),
            escape_csv(&tx.payment_method_name),
            escape_csv(tx.settles_method_name.as_deref().unwrap_or("")),
            escape_csv(&tx.notes),
            escape_csv(&tx.created_by),
        )
        .map_err(|e| e.to_string())?;
    }
    atomic_replace_file(&csv_tmp, &csv_final, &csv_buf)?;

    Ok(())
}

pub fn write_mirrors_now(storage_folder: &Path) -> Result<(), String> {
    let conn = open_db(storage_folder).map_err(|e| e.to_string())?;
    write_mirrors_from_conn_to_dir(&conn, storage_folder, storage_folder)
}

/// Neutralizes CSV formula injection (Excel DDE/formula execution) and quotes special characters.
pub fn escape_csv(val: &str) -> String {
    let trimmed_start = val.trim_start_matches(' ');
    let needs_formula_guard = trimmed_start
        .chars()
        .next()
        .map(|c| matches!(c, '=' | '+' | '-' | '@' | '\t' | '\r'))
        .unwrap_or(false);

    let guarded = if needs_formula_guard {
        format!("'{}", val)
    } else {
        val.to_string()
    };

    if guarded.contains(',')
        || guarded.contains('"')
        || guarded.contains('\n')
        || guarded.contains('\r')
    {
        format!("\"{}\"", guarded.replace('"', "\"\""))
    } else {
        guarded
    }
}

#[cfg(test)]
mod tests {
    use super::escape_csv;

    #[test]
    fn guards_formula_injection_and_quotes() {
        assert_eq!(escape_csv("=SUM(A1:A2)"), "'=SUM(A1:A2)");
        assert_eq!(escape_csv("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
        assert_eq!(escape_csv("@HYPERLINK(\"http://x\")"), "\"'@HYPERLINK(\"\"http://x\"\")\"");
        assert_eq!(escape_csv("City Bistro, Downtown"), "\"City Bistro, Downtown\"");
        assert_eq!(escape_csv("Plain Merchant"), "Plain Merchant");
    }
}
