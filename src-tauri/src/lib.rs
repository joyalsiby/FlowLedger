pub mod agent_api;
pub mod commands;
pub mod db;
pub mod mirror;
pub mod models;
pub mod seed;

use agent_api::{
    start_controllable_agent_server, stop_controllable_agent_server, AgentServerController,
};
use commands::*;
use db::{get_configured_storage_folder, load_settings, open_db};
use mirror::{write_mirrors_now, MirrorCoordinator};
use std::sync::{Arc, Mutex};
use tauri::{Emitter, Manager};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_folder = get_configured_storage_folder();
    let (port, auto_start, hotkey) = {
        if let Ok(mut conn) = open_db(&initial_folder) {
            if let Err(err) = process_due_auto_subscriptions(&mut conn) {
                eprintln!("[FlowLedger] Auto-subscription check failed: {}", err);
            }
            load_settings(&conn, &initial_folder)
                .map(|s| (s.agent_api_port, s.agent_api_enabled, s.global_hotkey))
                .unwrap_or((7420, true, "CommandOrControl+Alt+E".to_string()))
        } else {
            (7420, true, "CommandOrControl+Alt+E".to_string())
        }
    };
    if let Err(err) = write_mirrors_now(&initial_folder) {
        eprintln!("[FlowLedger] Startup mirror write failed: {}", err);
    }

    let mirror_coord = MirrorCoordinator::new();
    let shared_folder = Arc::new(Mutex::new(initial_folder));
    let agent_controller = AgentServerController::new(port);

    let setup_controller = agent_controller.clone();
    let setup_folder = shared_folder.clone();
    let setup_mirror = mirror_coord.clone();

    let exit_folder = shared_folder.clone();
    let exit_controller = agent_controller.clone();
    let exit_mirror = mirror_coord.clone();

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.unminimize();
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                        let _ = app.emit("focus-quick-add", ());
                    }
                })
                .build(),
        )
        .manage(AppState {
            storage_folder: shared_folder,
            mirror: mirror_coord,
            agent_controller,
        })
        .setup(move |app| {
            // Register configured global shortcut (default Ctrl+Alt+E)
            if !hotkey.trim().is_empty() {
                use tauri_plugin_global_shortcut::GlobalShortcutExt;
                if let Err(err) = app.global_shortcut().register(hotkey.as_str()) {
                    eprintln!(
                        "[FlowLedger] Could not register global hotkey '{}': {}",
                        hotkey, err
                    );
                }
            }

            if auto_start {
                let handle = app.handle().clone();
                if let Err(err) = start_controllable_agent_server(
                    setup_controller,
                    handle,
                    setup_folder,
                    setup_mirror,
                    port,
                ) {
                    eprintln!("[FlowLedger] Auto-start agent bridge failed: {}", err);
                }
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
            switch_storage_folder,
            migrate_storage_folder,
            toggle_sample_data,
            revert_agent_audit,
            restore_json_backup,
            create_vault_backup,
            restore_vault_backup,
            save_export_file,
            export_skill_to_path,
            get_agent_bridge_status,
            start_agent_bridge,
            stop_agent_bridge,
            open_external_url,
            check_latest_github_release,
            download_app_update,
            install_downloaded_update,
        ])
        .build(tauri::generate_context!())
        .expect("error while building FlowLedger Tauri application");

    app.run(move |_app_handle, event| {
        if matches!(event, tauri::RunEvent::Exit) {
            exit_mirror.cancel_pending();
            let folder = exit_folder
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .clone();
            let _ = stop_controllable_agent_server(&exit_controller, &folder);
            let _ = write_mirrors_now(&folder);
        }
    });
}
