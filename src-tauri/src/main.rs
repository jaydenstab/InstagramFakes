// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod sidecar;
mod snapshot;
mod watcher;

use sidecar::{poll_sidecar_health, resolve_project_root, spawn_collect_server, spawn_verify_server, Sidecars};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, RunEvent};
use tauri_plugin_notification::NotificationExt;

fn kill_sidecars(app: &tauri::AppHandle) {
    if let Some(state) = app.try_state::<Sidecars>() {
        state.kill_all();
    }
}

fn build_tray(app: &tauri::AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let check_now = MenuItem::with_id(app, "check_now", "Check now", true, None::<&str>)?;
    let pause = MenuItem::with_id(app, "pause_watching", "Pause watching", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&check_now, &pause, &quit])?;

    let _tray = TrayIconBuilder::new()
        .icon(app.default_window_icon().unwrap().clone())
        .menu(&menu)
        .tooltip("Instagram Checker")
        .on_menu_event(|app, event| match event.id.as_ref() {
            "check_now" => {
                let handle = app.clone();
                std::thread::spawn(move || match watcher::run_watcher_collect() {
                    Ok(diff) => {
                        let cfg = watcher::load_settings();
                        if let Some(body) = watcher::format_notification_body(&diff, &cfg) {
                            let _ = handle
                                .notification()
                                .builder()
                                .title("Instagram Checker")
                                .body(body)
                                .show();
                        }
                        let _ = handle.emit("watcher-check-complete", &diff);
                    }
                    Err(e) => {
                        let _ = handle.emit("watcher-check-error", e);
                    }
                });
            }
            "pause_watching" => {
                let mut cfg = watcher::load_settings();
                cfg.enabled = false;
                let _ = watcher::save_settings(&cfg);
            }
            "quit" => {
                kill_sidecars(app);
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                if let Some(window) = tray.app_handle().get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
        })
        .build(app)?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            watcher::get_watcher_settings,
            watcher::set_watcher_settings,
            watcher::read_follower_snapshot_fs,
            watcher::write_follower_snapshot_fs,
            watcher::run_watcher_check_now,
        ])
        .setup(|app| {
            let root = resolve_project_root();
            println!("[Tauri] Project root: {}", root.display());

            let verify = spawn_verify_server(&root);
            let collect = spawn_collect_server(&root);
            app.manage(Sidecars::new(verify, collect));

            std::thread::spawn(poll_sidecar_health);

            watcher::spawn_scheduler(app.handle().clone());

            if let Err(e) = build_tray(app.handle()) {
                eprintln!("[Tauri] Tray setup failed: {e}");
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|app, event| {
            if let RunEvent::ExitRequested { .. } = event {
                kill_sidecars(app);
            }
        });
}

fn main() {
    run();
}
