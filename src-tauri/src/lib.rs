pub mod agent_api;
pub mod commands;
pub mod db;
pub mod mirror;
pub mod models;
pub mod seed;

use agent_api::{start_controllable_agent_server, AgentServerController};
use commands::*;
use db::{get_configured_storage_folder, load_settings, open_db};
use mirror::{write_mirrors_now, MirrorCoordinator};
use std::sync::{Arc, Mutex};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_folder = get_configured_storage_folder();
    let (port, auto_start) = {
        if let Ok(conn) = open_db(&initial_folder) {
            let _ = process_due_auto_subscriptions(&conn);
            load_settings(&conn, &initial_folder)
                .map(|s| (s.agent_api_port, s.agent_api_enabled))
                .unwrap_or((7420, true))
        } else {
            (7420, true)
        }
    };
    let _ = write_mirrors_now(&initial_folder);

    let mirror_coord = MirrorCoordinator::new();
    let shared_folder = Arc::new(Mutex::new(initial_folder));
    let agent_controller = AgentServerController::new(port);

    let setup_controller = agent_controller.clone();
    let setup_folder = shared_folder.clone();
    let setup_mirror = mirror_coord.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(AppState {
            storage_folder: shared_folder,
            mirror: mirror_coord,
            agent_controller,
        })
        .setup(move |app| {
            if auto_start {
                let handle = app.handle().clone();
                let _ = start_controllable_agent_server(
                    setup_controller,
                    handle,
                    setup_folder,
                    setup_mirror,
                    port,
                );
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_app_snapshot,
            save_transaction,
            batch_save_transactions,
            delete_transaction,
            batch_delete_transactions,
            batch_update_transactions,
            approve_agent_delete,
            reject_agent_delete,
            rename_source,
            merge_sources,
            toggle_archive_source,
            delete_source,
            delete_unused_sources,
            save_category,
            delete_category,
            save_payment_method,
            delete_payment_method,
            save_subscription,
            delete_subscription,
            trigger_subscription_now,
            update_settings,
            migrate_storage_folder,
            toggle_sample_data,
            revert_agent_audit,
            restore_json_backup,
            export_skill_to_path,
            get_agent_bridge_status,
            start_agent_bridge,
            stop_agent_bridge,
            open_external_url,
            download_app_update,
            install_downloaded_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running FlowLedger Tauri application");
}
