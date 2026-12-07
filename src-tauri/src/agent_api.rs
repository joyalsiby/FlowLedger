use crate::db::{ensure_agent_api_token, load_full_snapshot, open_db, upsert_transaction};
use crate::mirror::MirrorCoordinator;
use crate::models::SaveTransactionInput;
use chrono::Local;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use std::io::Read;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tiny_http::{Header, Method, Response, Server};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentBridgeStatus {
    pub running: bool,
    pub port: u16,
    pub url: String,
    pub started_at: Option<String>,
    pub storage_folder: String,
    pub token: Option<String>,
}

#[derive(Clone)]
pub struct AgentServerController {
    pub is_running: Arc<AtomicBool>,
    pub port: Arc<Mutex<u16>>,
    pub started_at: Arc<Mutex<Option<String>>>,
}

impl AgentServerController {
    pub fn new(initial_port: u16) -> Self {
        Self {
            is_running: Arc::new(AtomicBool::new(false)),
            port: Arc::new(Mutex::new(initial_port)),
            started_at: Arc::new(Mutex::new(None)),
        }
    }

    pub fn status(&self, storage_folder: &PathBuf) -> AgentBridgeStatus {
        let p = *self.port.lock().unwrap();
        let running = self.is_running.load(Ordering::SeqCst);
        let token = open_db(storage_folder)
            .ok()
            .map(|c| ensure_agent_api_token(&c));
        AgentBridgeStatus {
            running,
            port: p,
            url: format!("http://127.0.0.1:{}", p),
            started_at: self.started_at.lock().unwrap().clone(),
            storage_folder: storage_folder.to_string_lossy().to_string(),
            token,
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AgentLogPayload {
    agent_name: Option<String>,
    transactions: Vec<SaveTransactionInput>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AgentDeleteRequestPayload {
    agent_name: Option<String>,
    transaction_ids: Vec<String>,
    reason: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentResponse<T: Serialize> {
    ok: bool,
    message: String,
    data: Option<T>,
}

pub fn start_controllable_agent_server(
    controller: AgentServerController,
    app_handle: AppHandle,
    storage_folder: Arc<Mutex<PathBuf>>,
    mirror: MirrorCoordinator,
    port: u16,
) -> Result<AgentBridgeStatus, String> {
    if controller.is_running.load(Ordering::SeqCst) {
        let dir = storage_folder.lock().unwrap().clone();
        return Ok(controller.status(&dir));
    }

    let bind_addr = format!("127.0.0.1:{}", port);
    let server = Server::http(&bind_addr)
        .map_err(|e| format!("Failed to bind agent bridge on {}: {}", bind_addr, e))?;

    {
        *controller.port.lock().unwrap() = port;
        *controller.started_at.lock().unwrap() = Some(Local::now().to_rfc3339());
        controller.is_running.store(true, Ordering::SeqCst);
    }

    let ctrl_clone = controller.clone();
    let folder_clone = storage_folder.clone();

    std::thread::spawn(move || {
        while ctrl_clone.is_running.load(Ordering::SeqCst) {
            let mut request = match server.recv_timeout(Duration::from_millis(400)) {
                Ok(Some(req)) => req,
                Ok(None) => continue,
                Err(_) => break,
            };

            if !ctrl_clone.is_running.load(Ordering::SeqCst) {
                break;
            }

            let cors_headers = vec![
                Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap(),
                Header::from_bytes(
                    &b"Access-Control-Allow-Methods"[..],
                    &b"GET, POST, PUT, DELETE, OPTIONS"[..],
                )
                .unwrap(),
                Header::from_bytes(
                    &b"Access-Control-Allow-Headers"[..],
                    &b"Content-Type, Authorization, X-Agent-Token, X-Agent-Name"[..],
                )
                .unwrap(),
                Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap(),
            ];

            if *request.method() == Method::Options {
                let mut resp = Response::from_string("{}");
                for h in cors_headers {
                    resp.add_header(h);
                }
                let _ = request.respond(resp);
                continue;
            }

            let url = request.url().to_string();
            let method = request.method().clone();
            let provided_token = request
                .headers()
                .iter()
                .find_map(|h| {
                    if h.field.equiv("Authorization") {
                        let v = h.value.as_str().trim();
                        if v.len() > 7 && v[..7].eq_ignore_ascii_case("bearer ") {
                            return Some(v[7..].trim().to_string());
                        }
                    } else if h.field.equiv("X-Agent-Token") {
                        return Some(h.value.as_str().trim().to_string());
                    }
                    None
                });

            let mut body_str = String::new();
            let _ = request.as_reader().read_to_string(&mut body_str);

            let current_dir = folder_clone.lock().unwrap().clone();
            let expected_token = open_db(&current_dir)
                .ok()
                .map(|c| ensure_agent_api_token(&c));

            if method != Method::Get {
                let authorized = match (&expected_token, &provided_token) {
                    (Some(exp), Some(prov)) => exp == prov,
                    (None, _) => true,
                    _ => false,
                };
                if !authorized {
                    let unauth_json = serde_json::json!({
                        "ok": false,
                        "message": "Unauthorized: Valid Authorization: Bearer <token> or X-Agent-Token header is required for local HTTP mutations."
                    })
                    .to_string();
                    let mut resp = Response::from_string(unauth_json).with_status_code(401);
                    for h in cors_headers {
                        resp.add_header(h);
                    }
                    let _ = request.respond(resp);
                    continue;
                }
            }

            let result_json = handle_agent_route(
                &method,
                &url,
                &body_str,
                &current_dir,
                &mirror,
                &app_handle,
            );

            let mut resp = Response::from_string(result_json);
            for h in cors_headers {
                resp.add_header(h);
            }
            let _ = request.respond(resp);
        }
        ctrl_clone.is_running.store(false, Ordering::SeqCst);
    });

    let dir = storage_folder.lock().unwrap().clone();
    Ok(controller.status(&dir))
}

pub fn stop_controllable_agent_server(
    controller: &AgentServerController,
    storage_folder: &PathBuf,
) -> AgentBridgeStatus {
    controller.is_running.store(false, Ordering::SeqCst);
    *controller.started_at.lock().unwrap() = None;
    controller.status(storage_folder)
}

fn handle_agent_route(
    method: &Method,
    url: &str,
    body: &str,
    storage_folder: &PathBuf,
    mirror: &MirrorCoordinator,
    app_handle: &AppHandle,
) -> String {
    let conn = match open_db(storage_folder) {
        Ok(c) => c,
        Err(e) => {
            return serde_json::json!({ "ok": false, "message": e.to_string() }).to_string();
        }
    };

    match (method, url) {
        (&Method::Get, "/api/health")
        | (&Method::Get, "/api/context")
        | (&Method::Get, "/api/snapshot") => match load_full_snapshot(&conn, storage_folder) {
            Ok(snap) => serde_json::to_string(&AgentResponse {
                ok: true,
                message: "Snapshot loaded".into(),
                data: Some(snap),
            })
            .unwrap_or_default(),
            Err(e) => serde_json::json!({ "ok": false, "message": e.to_string() }).to_string(),
        },

        (&Method::Post, "/api/agent/transactions") | (&Method::Post, "/api/agent/log") => {
            let payload: AgentLogPayload = match serde_json::from_str(body) {
                Ok(p) => p,
                Err(e) => {
                    return serde_json::json!({
                        "ok": false,
                        "message": format!("Invalid payload: {}", e)
                    })
                    .to_string();
                }
            };

            let agent_name = payload
                .agent_name
                .unwrap_or_else(|| "antigravity".to_string());
            let mut created_ids = Vec::new();
            let mut descriptions = Vec::new();

            for mut item in payload.transactions {
                item.created_by = Some(format!("agent:{}", agent_name));
                if item.timestamp.trim().is_empty() {
                    item.timestamp = Local::now().format("%Y-%m-%dT%H:%M").to_string();
                }
                match upsert_transaction(&conn, &item) {
                    Ok(tx_id) => {
                        created_ids.push(tx_id);
                        descriptions.push(format!("₹{:.2} ({})", item.amount, item.source_name));
                    }
                    Err(e) => {
                        return serde_json::json!({ "ok": false, "message": e.to_string() })
                            .to_string();
                    }
                }
            }

            let summary = format!(
                "[{}] Logged {} item(s): {}",
                agent_name,
                created_ids.len(),
                descriptions.join(", ")
            );
            let undo_json = serde_json::json!({ "createdIds": created_ids }).to_string();
            let audit_id = format!("audit-{}", Uuid::new_v4());
            let now_ts = Local::now().format("%Y-%m-%dT%H:%M:%S").to_string();

            let _ = conn.execute(
                "INSERT INTO agent_audit_log (id, timestamp, agent_name, action_type, summary, undo_payload_json, is_reverted)
                 VALUES (?1, ?2, ?3, 'batch_create', ?4, ?5, 0)",
                params![audit_id, now_ts, agent_name, summary, undo_json],
            );

            mirror.schedule_mirror(storage_folder.clone());
            let _ = app_handle.emit("agent-data-changed", &summary);

            let snap = load_full_snapshot(&conn, storage_folder).ok();
            serde_json::to_string(&AgentResponse {
                ok: true,
                message: summary,
                data: snap,
            })
            .unwrap_or_default()
        }

        (&Method::Post, "/api/agent/delete-request") => {
            let payload: AgentDeleteRequestPayload = match serde_json::from_str(body) {
                Ok(p) => p,
                Err(e) => {
                    return serde_json::json!({
                        "ok": false,
                        "message": format!("Invalid delete request: {}", e)
                    })
                    .to_string();
                }
            };

            let agent_name = payload
                .agent_name
                .unwrap_or_else(|| "antigravity".to_string());
            for tx_id in &payload.transaction_ids {
                let _ = conn.execute(
                    "UPDATE transactions SET pending_delete = 1 WHERE id = ?1",
                    params![tx_id],
                );
            }

            let summary = format!(
                "[{}] Requested deletion of {} transaction(s) — awaiting confirmation in desktop app ({})",
                agent_name,
                payload.transaction_ids.len(),
                payload.reason.unwrap_or_else(|| "User request via chat".into())
            );
            let undo_json =
                serde_json::json!({ "flaggedDeleteIds": payload.transaction_ids }).to_string();
            let audit_id = format!("audit-{}", Uuid::new_v4());
            let now_ts = Local::now().format("%Y-%m-%dT%H:%M:%S").to_string();

            let _ = conn.execute(
                "INSERT INTO agent_audit_log (id, timestamp, agent_name, action_type, summary, undo_payload_json, is_reverted)
                 VALUES (?1, ?2, ?3, 'request_delete', ?4, ?5, 0)",
                params![audit_id, now_ts, agent_name, summary, undo_json],
            );

            let _ = app_handle.emit("agent-data-changed", &summary);
            let snap = load_full_snapshot(&conn, storage_folder).ok();
            serde_json::to_string(&AgentResponse {
                ok: true,
                message: summary,
                data: snap,
            })
            .unwrap_or_default()
        }

        _ => serde_json::json!({
            "ok": false,
            "message": format!("Unknown endpoint: {} {}", method, url)
        })
        .to_string(),
    }
}
