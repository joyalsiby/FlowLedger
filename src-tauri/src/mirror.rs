use crate::db::{load_full_snapshot, open_db};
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
            let mut lock = self.last_trigger.lock().unwrap();
            *lock = Some(now);
        }
        let trigger_ref = self.last_trigger.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(1500));
            let should_run = {
                let lock = trigger_ref.lock().unwrap();
                lock.map(|t| t == now).unwrap_or(false)
            };
            if should_run {
                let _ = write_mirrors_now(&storage_folder);
            }
        });
    }
}

pub fn write_mirrors_now(storage_folder: &Path) -> Result<(), String> {
    let conn = open_db(storage_folder).map_err(|e| e.to_string())?;
    let snapshot = load_full_snapshot(&conn, storage_folder).map_err(|e| e.to_string())?;

    // 1. Atomic write for expenses_mirror.json
    let json_tmp = storage_folder.join("expenses_mirror.json.tmp");
    let json_final = storage_folder.join("expenses_mirror.json");
    let json_bytes = serde_json::to_vec_pretty(&snapshot).map_err(|e| e.to_string())?;
    {
        let mut f = fs::File::create(&json_tmp).map_err(|e| e.to_string())?;
        f.write_all(&json_bytes).map_err(|e| e.to_string())?;
        f.sync_all().map_err(|e| e.to_string())?;
    }
    fs::rename(&json_tmp, &json_final).map_err(|e| e.to_string())?;

    // 2. Atomic write for expenses_mirror.csv (UTF-8 with BOM for Excel ₹ compatibility)
    let csv_tmp = storage_folder.join("expenses_mirror.csv.tmp");
    let csv_final = storage_folder.join("expenses_mirror.csv");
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
    {
        let mut f = fs::File::create(&csv_tmp).map_err(|e| e.to_string())?;
        f.write_all(&csv_buf).map_err(|e| e.to_string())?;
        f.sync_all().map_err(|e| e.to_string())?;
    }
    fs::rename(&csv_tmp, &csv_final).map_err(|e| e.to_string())?;

    Ok(())
}

fn escape_csv(val: &str) -> String {
    if val.contains(',') || val.contains('"') || val.contains('\n') || val.contains('\r') {
        format!("\"{}\"", val.replace('"', "\"\""))
    } else {
        val.to_string()
    }
}
