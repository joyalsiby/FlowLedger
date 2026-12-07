use crate::db::{
    currency_symbol, ensure_agent_api_token, load_full_snapshot, open_db, upsert_transaction,
};
use crate::mirror::MirrorCoordinator;
use crate::models::SaveTransactionInput;
use chrono::Local;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use std::io::Read;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tiny_http::{Header, Method, Response, Server};
use uuid::Uuid;

const MAX_REQUEST_BODY_BYTES: u64 = 5 * 1024 * 1024; // 5 MB cap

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
    pub worker_handle: Arc<Mutex<Option<JoinHandle<()>>>>,
}

impl AgentServerController {
    pub fn new(initial_port: u16) -> Self {
        Self {
            is_running: Arc::new(AtomicBool::new(false)),
            port: Arc::new(Mutex::new(initial_port)),
            started_at: Arc::new(Mutex::new(None)),
            worker_handle: Arc::new(Mutex::new(None)),
        }
    }

    pub fn status(&self, storage_folder: &PathBuf) -> AgentBridgeStatus {
        let p = *self.port.lock().unwrap_or_else(|e| e.into_inner());
        let running = self.is_running.load(Ordering::SeqCst);
        let token = open_db(storage_folder)
            .ok()
            .map(|c| ensure_agent_api_token(&c));
        AgentBridgeStatus {
            running,
            port: p,
            url: format!("http://127.0.0.1:{}", p),
            started_at: self
                .started_at
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .clone(),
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

fn is_allowed_cors_origin(origin: &str) -> bool {
    matches!(
        origin.trim(),
        "http://localhost:1420"
            | "http://127.0.0.1:1420"
            | "http://tauri.localhost"
            | "https://tauri.localhost"
            | "tauri://localhost"
    )
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    let ab = a.as_bytes();
    let bb = b.as_bytes();
    if ab.len() != bb.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in ab.iter().zip(bb.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn build_response_headers(allowed_origin: Option<&str>) -> Vec<Header> {
    let mut headers = vec![
        Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap(),
        Header::from_bytes(&b"Vary"[..], &b"Origin"[..]).unwrap(),
    ];
    if let Some(origin) = allowed_origin {
        if let Ok(h) = Header::from_bytes(&b"Access-Control-Allow-Origin"[..], origin.as_bytes()) {
            headers.push(h);
        }
        headers.push(
            Header::from_bytes(
                &b"Access-Control-Allow-Methods"[..],
                &b"GET, POST, PUT, DELETE, OPTIONS"[..],
            )
            .unwrap(),
        );
        headers.push(
            Header::from_bytes(
                &b"Access-Control-Allow-Headers"[..],
                &b"Content-Type, Authorization, X-Agent-Token, X-Agent-Name"[..],
            )
            .unwrap(),
        );
    }
    headers
}

pub fn start_controllable_agent_server(
    controller: AgentServerController,
    app_handle: AppHandle,
    storage_folder: Arc<Mutex<PathBuf>>,
    mirror: MirrorCoordinator,
    port: u16,
) -> Result<AgentBridgeStatus, String> {
    if controller.is_running.load(Ordering::SeqCst) {
        let dir = storage_folder
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone();
        return Ok(controller.status(&dir));
    }

    // Ensure any previous worker thread has exited cleanly so the port is free
    if let Some(prev) = controller
        .worker_handle
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .take()
    {
        let _ = prev.join();
    }

    let bind_addr = format!("127.0.0.1:{}", port);
    let server = Server::http(&bind_addr)
        .map_err(|e| format!("Failed to bind agent bridge on {}: {}", bind_addr, e))?;

    {
        *controller.port.lock().unwrap_or_else(|e| e.into_inner()) = port;
        *controller
            .started_at
            .lock()
            .unwrap_or_else(|e| e.into_inner()) = Some(Local::now().to_rfc3339());
        controller.is_running.store(true, Ordering::SeqCst);
    }

    let ctrl_clone = controller.clone();
    let folder_clone = storage_folder.clone();

    let handle = std::thread::spawn(move || {
        while ctrl_clone.is_running.load(Ordering::SeqCst) {
            let mut request = match server.recv_timeout(Duration::from_millis(200)) {
                Ok(Some(req)) => req,
                Ok(None) => continue,
                Err(_) => break,
            };

            if !ctrl_clone.is_running.load(Ordering::SeqCst) {
                break;
            }

            let origin_header = request
                .headers()
                .iter()
                .find(|h| h.field.equiv("Origin"))
                .map(|h| h.value.as_str().to_string());
            let allowed_origin = origin_header
                .as_deref()
                .filter(|o| is_allowed_cors_origin(o));

            let cors_headers = build_response_headers(allowed_origin);

            if *request.method() == Method::Options {
                let status = if origin_header.is_some() && allowed_origin.is_none() {
                    403
                } else {
                    200
                };
                let mut resp = Response::from_string("{}").with_status_code(status);
                for h in cors_headers {
                    resp.add_header(h);
                }
                let _ = request.respond(resp);
                continue;
            }

            let url = request.url().to_string();
            let method = request.method().clone();
            let provided_token = request.headers().iter().find_map(|h| {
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

            // Read request body with strict 5 MB size cap
            let mut body_bytes = Vec::new();
            let read_res = request
                .as_reader()
                .take(MAX_REQUEST_BODY_BYTES + 1)
                .read_to_end(&mut body_bytes);
            if read_res.is_err() || (body_bytes.len() as u64) > MAX_REQUEST_BODY_BYTES {
                let err_json = serde_json::json!({
                    "ok": false,
                    "message": "Payload Too Large: request body exceeds 5 MB limit."
                })
                .to_string();
                let mut resp = Response::from_string(err_json).with_status_code(413);
                for h in cors_headers {
                    resp.add_header(h);
                }
                let _ = request.respond(resp);
                continue;
            }
            let body_str = String::from_utf8_lossy(&body_bytes).to_string();

            let current_dir = folder_clone
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .clone();
            let expected_token = open_db(&current_dir)
                .ok()
                .map(|c| ensure_agent_api_token(&c))
                .filter(|t| !t.is_empty());

            // Fail-closed token validation
            let is_authorized = match (&expected_token, &provided_token) {
                (Some(exp), Some(prov)) => constant_time_eq(exp, prov),
                _ => false,
            };

            // Minimal unauthenticated /api/health returns only liveness (no token, path, or ledger data)
            if method == Method::Get && url == "/api/health" && !is_authorized {
                let p = *ctrl_clone.port.lock().unwrap_or_else(|e| e.into_inner());
                let health_json = serde_json::json!({
                    "ok": true,
                    "status": {
                        "running": true,
                        "port": p
                    },
                    "message": "FlowLedger Agent Bridge healthy (authenticate with Bearer token for data & mutations)"
                })
                .to_string();
                let mut resp = Response::from_string(health_json);
                for h in cors_headers {
                    resp.add_header(h);
                }
                let _ = request.respond(resp);
                continue;
            }

            // Require Bearer token for all data reads (/api/context, /api/snapshot) and all mutations
            if !is_authorized {
                let unauth_json = serde_json::json!({
                    "ok": false,
                    "message": "Unauthorized: Valid Authorization: Bearer <token> or X-Agent-Token header is required."
                })
                .to_string();
                let mut resp = Response::from_string(unauth_json).with_status_code(401);
                for h in cors_headers {
                    resp.add_header(h);
                }
                let _ = request.respond(resp);
                continue;
            }

            let (status_code, result_json) = handle_agent_route(
                &method,
                &url,
                &body_str,
                &current_dir,
                &mirror,
                &app_handle,
            );

            let mut resp = Response::from_string(result_json).with_status_code(status_code);
            for h in cors_headers {
                resp.add_header(h);
            }
            let _ = request.respond(resp);
        }
        ctrl_clone.is_running.store(false, Ordering::SeqCst);
    });

    *controller
        .worker_handle
        .lock()
        .unwrap_or_else(|e| e.into_inner()) = Some(handle);

    let dir = storage_folder
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone();
    Ok(controller.status(&dir))
}

pub fn stop_controllable_agent_server(
    controller: &AgentServerController,
    storage_folder: &PathBuf,
) -> AgentBridgeStatus {
    controller.is_running.store(false, Ordering::SeqCst);
    *controller
        .started_at
        .lock()
        .unwrap_or_else(|e| e.into_inner()) = None;

    // Wait cleanly for the server thread to drop the bound TCP socket
    if let Some(handle) = controller
        .worker_handle
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .take()
    {
        let _ = handle.join();
    }

    controller.status(storage_folder)
}

fn load_sanitized_snapshot(
    conn: &rusqlite::Connection,
    storage_folder: &PathBuf,
) -> rusqlite::Result<crate::models::FullDatabaseSnapshot> {
    let mut snap = load_full_snapshot(conn, storage_folder)?;
    // Never expose the local API token back inside HTTP snapshot payloads
    snap.settings.agent_api_token = None;
    Ok(snap)
}

fn handle_agent_route(
    method: &Method,
    url: &str,
    body: &str,
    storage_folder: &PathBuf,
    mirror: &MirrorCoordinator,
    app_handle: &AppHandle,
) -> (u16, String) {
    let mut conn = match open_db(storage_folder) {
        Ok(c) => c,
        Err(e) => {
            return (
                500,
                serde_json::json!({ "ok": false, "message": e.to_string() }).to_string(),
            );
        }
    };

    match (method, url) {
        (&Method::Get, "/api/health")
        | (&Method::Get, "/api/context")
        | (&Method::Get, "/api/snapshot") => match load_sanitized_snapshot(&conn, storage_folder) {
            Ok(snap) => (
                200,
                serde_json::to_string(&AgentResponse {
                    ok: true,
                    message: "Snapshot loaded".into(),
                    data: Some(snap),
                })
                .unwrap_or_default(),
            ),
            Err(e) => (
                500,
                serde_json::json!({ "ok": false, "message": e.to_string() }).to_string(),
            ),
        },

        (&Method::Post, "/api/agent/notify") => {
            let summary = serde_json::from_str::<serde_json::Value>(body)
                .ok()
                .and_then(|v| v.get("message").and_then(|m| m.as_str()).map(String::from))
                .unwrap_or_else(|| "External MCP agent updated ledger".into());
            let _ = app_handle.emit("agent-data-changed", &summary);
            (
                200,
                serde_json::json!({ "ok": true, "message": "Notified" }).to_string(),
            )
        }

        (&Method::Post, "/api/agent/transactions") | (&Method::Post, "/api/agent/log") => {
            let payload: AgentLogPayload = match serde_json::from_str(body) {
                Ok(p) => p,
                Err(e) => {
                    return (
                        400,
                        serde_json::json!({
                            "ok": false,
                            "message": format!("Invalid payload: {}", e)
                        })
                        .to_string(),
                    );
                }
            };

            let agent_name = payload
                .agent_name
                .unwrap_or_else(|| "antigravity".to_string());
            let mut created_ids = Vec::new();
            let mut descriptions = Vec::new();

            let tx_result: Result<String, String> = (|| {
                let tx = conn.transaction().map_err(|e| e.to_string())?;
                for mut item in payload.transactions {
                    item.created_by = Some(format!("agent:{}", agent_name));
                    if item.timestamp.trim().is_empty() {
                        item.timestamp = Local::now().format("%Y-%m-%dT%H:%M").to_string();
                    }
                    let sym = currency_symbol(item.currency.as_deref().unwrap_or("INR"));
                    let tx_id = upsert_transaction(&tx, &item).map_err(|e| e.to_string())?;
                    created_ids.push(tx_id);
                    descriptions.push(format!("{}{:.2} ({})", sym, item.amount, item.source_name));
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

                tx.execute(
                    "INSERT INTO agent_audit_log (id, timestamp, agent_name, action_type, summary, undo_payload_json, is_reverted)
                     VALUES (?1, ?2, ?3, 'batch_create', ?4, ?5, 0)",
                    params![audit_id, now_ts, agent_name, summary, undo_json],
                )
                .map_err(|e| e.to_string())?;

                tx.commit().map_err(|e| e.to_string())?;
                Ok(summary)
            })();

            match tx_result {
                Ok(summary) => {
                    mirror.schedule_mirror(storage_folder.clone());
                    let _ = app_handle.emit("agent-data-changed", &summary);

                    let snap = load_sanitized_snapshot(&conn, storage_folder).ok();
                    (
                        200,
                        serde_json::to_string(&AgentResponse {
                            ok: true,
                            message: summary,
                            data: snap,
                        })
                        .unwrap_or_default(),
                    )
                }
                Err(e) => (
                    400,
                    serde_json::json!({ "ok": false, "message": e }).to_string(),
                ),
            }
        }

        (&Method::Post, "/api/agent/delete-request") => {
            let payload: AgentDeleteRequestPayload = match serde_json::from_str(body) {
                Ok(p) => p,
                Err(e) => {
                    return (
                        400,
                        serde_json::json!({
                            "ok": false,
                            "message": format!("Invalid delete request: {}", e)
                        })
                        .to_string(),
                    );
                }
            };

            let agent_name = payload
                .agent_name
                .unwrap_or_else(|| "antigravity".to_string());

            let tx_result: Result<String, String> = (|| {
                let tx = conn.transaction().map_err(|e| e.to_string())?;
                for tx_id in &payload.transaction_ids {
                    tx.execute(
                        "UPDATE transactions SET pending_delete = 1 WHERE id = ?1",
                        params![tx_id],
                    )
                    .map_err(|e| e.to_string())?;
                }

                let summary = format!(
                    "[{}] Requested deletion of {} transaction(s) — awaiting confirmation in desktop app ({})",
                    agent_name,
                    payload.transaction_ids.len(),
                    payload
                        .reason
                        .unwrap_or_else(|| "User request via chat".into())
                );
                let undo_json =
                    serde_json::json!({ "flaggedDeleteIds": payload.transaction_ids }).to_string();
                let audit_id = format!("audit-{}", Uuid::new_v4());
                let now_ts = Local::now().format("%Y-%m-%dT%H:%M:%S").to_string();

                tx.execute(
                    "INSERT INTO agent_audit_log (id, timestamp, agent_name, action_type, summary, undo_payload_json, is_reverted)
                     VALUES (?1, ?2, ?3, 'request_delete', ?4, ?5, 0)",
                    params![audit_id, now_ts, agent_name, summary, undo_json],
                )
                .map_err(|e| e.to_string())?;

                tx.commit().map_err(|e| e.to_string())?;
                Ok(summary)
            })();

            match tx_result {
                Ok(summary) => {
                    mirror.schedule_mirror(storage_folder.clone());
                    let _ = app_handle.emit("agent-data-changed", &summary);
                    let snap = load_sanitized_snapshot(&conn, storage_folder).ok();
                    (
                        200,
                        serde_json::to_string(&AgentResponse {
                            ok: true,
                            message: summary,
                            data: snap,
                        })
                        .unwrap_or_default(),
                    )
                }
                Err(e) => (
                    500,
                    serde_json::json!({ "ok": false, "message": e }).to_string(),
                ),
            }
        }

        _ => (
            404,
            serde_json::json!({
                "ok": false,
                "message": format!("Unknown endpoint: {} {}", method, url)
            })
            .to_string(),
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::{constant_time_eq, is_allowed_cors_origin};

    #[test]
    fn cors_origin_allowlist_is_strict() {
        assert!(is_allowed_cors_origin("http://localhost:1420"));
        assert!(is_allowed_cors_origin("tauri://localhost"));
        assert!(!is_allowed_cors_origin("https://evil.example"));
        assert!(!is_allowed_cors_origin("http://localhost:1420.evil.com"));
        assert!(!is_allowed_cors_origin("*"));
    }

    #[test]
    fn constant_time_token_comparison() {
        assert!(constant_time_eq("fl_abc123", "fl_abc123"));
        assert!(!constant_time_eq("fl_abc123", "fl_abc124"));
        assert!(!constant_time_eq("fl_abc123", "fl_abc"));
    }
}
