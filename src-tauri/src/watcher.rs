use crate::snapshot::{build_diff, save_snapshot, FollowerSnapshot, UnfollowDiff};
use chrono::Timelike;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::thread;
use std::time::Duration;

const DEFAULT_INTERVAL_HOURS: u64 = 12;
const COLLECT_BASE: &str = "http://127.0.0.1:3002/collect";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatcherSettings {
    pub enabled: bool,
    pub interval_hours: u64,
    pub notify_on_unfollow: bool,
    pub notify_on_new_follower: bool,
    pub quiet_hours_start: u8,
    pub quiet_hours_end: u8,
    pub max_names_in_notification: usize,
}

impl Default for WatcherSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            interval_hours: DEFAULT_INTERVAL_HOURS,
            notify_on_unfollow: true,
            notify_on_new_follower: false,
            quiet_hours_start: 22,
            quiet_hours_end: 8,
            max_names_in_notification: 3,
        }
    }
}

pub fn settings_path() -> PathBuf {
    let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
    home.join(".igchecker").join("watcher-settings.json")
}

pub fn load_settings() -> WatcherSettings {
    let path = settings_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(s) = serde_json::from_str(&raw) {
            return s;
        }
    }
    WatcherSettings::default()
}

pub fn save_settings(settings: &WatcherSettings) -> Result<(), String> {
    let path = settings_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| e.to_string())
}

fn is_quiet_hours(settings: &WatcherSettings) -> bool {
    let hour = chrono::Local::now().hour() as u8;
    let start = settings.quiet_hours_start;
    let end = settings.quiet_hours_end;
    if start < end {
        hour >= start && hour < end
    } else {
        hour >= start || hour < end
    }
}

#[derive(Debug, Deserialize)]
struct CollectHealth {
    logged_in: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct JobStart {
    job_id: String,
}

#[derive(Debug, Deserialize)]
struct JobStatus {
    phase: String,
    error: Option<serde_json::Value>,
}

#[derive(Debug, Deserialize)]
struct CollectResult {
    followers: Option<Vec<FollowerUser>>,
}

#[derive(Debug, Deserialize)]
struct FollowerUser {
    value: String,
}

fn collect_fetch<T: serde::de::DeserializeOwned>(
    method: &str,
    path: &str,
    body: Option<&str>,
) -> Result<T, String> {
    let url = format!("{COLLECT_BASE}{path}");
    let response = match method {
        "GET" => ureq::get(&url).call(),
        "POST" => ureq::post(&url)
            .set("Content-Type", "application/json")
            .send_string(body.unwrap_or("{}")),
        "DELETE" => ureq::delete(&url).call(),
        _ => return Err("unsupported method".into()),
    }
    .map_err(|e| e.to_string())?;

    if response.status() != 200 {
        return Err(format!("HTTP {}", response.status()));
    }
    let text = response.into_string().map_err(|e| e.to_string())?;
    serde_json::from_str(&text).map_err(|e| e.to_string())
}

pub fn run_watcher_collect() -> Result<UnfollowDiff, String> {
    let health: CollectHealth = collect_fetch("GET", "/health", None)?;
    if health.logged_in != Some(true) {
        return Err("NOT_LOGGED_IN".into());
    }

    let start: JobStart = collect_fetch("POST", "/start", Some(r#"{"lists":"followers"}"#))?;
    let job_id = start.job_id;
    let timeout = Duration::from_secs(1_230);
    let poll = Duration::from_millis(1500);
    let started = std::time::Instant::now();

    loop {
        if started.elapsed() > timeout {
            let _ = ureq::delete(&format!("{COLLECT_BASE}/job/{job_id}")).call();
            return Err("Collection timed out".into());
        }

        let status: JobStatus = collect_fetch("GET", &format!("/status/{job_id}"), None)?;
        match status.phase.as_str() {
            "done" => break,
            "error" => {
                let msg = status
                    .error
                    .and_then(|e| e.get("message").and_then(|m| m.as_str()).map(String::from))
                    .unwrap_or_else(|| "Collection failed".into());
                return Err(msg);
            }
            _ => thread::sleep(poll),
        }
    }

    let result: CollectResult = collect_fetch("GET", &format!("/result/{job_id}"), None)?;
    let followers: Vec<String> = result
        .followers
        .unwrap_or_default()
        .into_iter()
        .map(|u| u.value.to_lowercase())
        .filter(|s| !s.is_empty())
        .collect();

    if followers.is_empty() {
        return Err("No followers collected".into());
    }

    let diff = build_diff(&followers);
    let snapshot = FollowerSnapshot {
        saved_at: diff.until.clone(),
        mode: "live".into(),
        followers: followers.clone(),
        followers_count: followers.len(),
        export_date: None,
        collected_at: Some(diff.until.clone()),
    };
    save_snapshot(&snapshot)?;

    Ok(diff)
}

pub fn format_notification_body(diff: &UnfollowDiff, settings: &WatcherSettings) -> Option<String> {
    if is_quiet_hours(settings) {
        return None;
    }

    let mut parts = vec![];

    if settings.notify_on_unfollow && !diff.unfollowed_you.is_empty() {
        let names: Vec<&str> = diff
            .unfollowed_you
            .iter()
            .take(settings.max_names_in_notification)
            .map(String::as_str)
            .collect();
        let extra = diff.unfollowed_you.len().saturating_sub(names.len());
        let mut line = format!("{} unfollowed you", diff.unfollowed_you.len());
        if !names.is_empty() {
            line.push_str(&format!(": {}", names.join(", ")));
        }
        if extra > 0 {
            line.push_str(&format!(" (+{extra} more)"));
        }
        parts.push(line);
    }

    if settings.notify_on_new_follower && !diff.new_followers.is_empty() {
        parts.push(format!("{} new follower(s)", diff.new_followers.len()));
    }

    if parts.is_empty() {
        None
    } else {
        Some(parts.join(". "))
    }
}

pub fn spawn_scheduler(app: tauri::AppHandle) {
    thread::spawn(move || {
        let mut last_check = std::time::Instant::now()
            .checked_sub(Duration::from_secs(3600))
            .unwrap_or_else(std::time::Instant::now);

        loop {
            thread::sleep(Duration::from_secs(60));

            let cfg = load_settings();
            if !cfg.enabled {
                continue;
            }

            let interval_secs = cfg.interval_hours.max(1) * 3600;
            if last_check.elapsed().as_secs() < interval_secs {
                continue;
            }

            match run_watcher_collect() {
                Ok(diff) => {
                    last_check = std::time::Instant::now();
                    if let Some(body) = format_notification_body(&diff, &cfg) {
                        use tauri_plugin_notification::NotificationExt;
                        let _ = app
                            .notification()
                            .builder()
                            .title("Instagram Checker")
                            .body(body)
                            .show();
                    }
                }
                Err(e) if e == "NOT_LOGGED_IN" => {
                    use tauri_plugin_notification::NotificationExt;
                    let _ = app
                        .notification()
                        .builder()
                        .title("Instagram Checker")
                        .body("Session expired — open the app to log in again.")
                        .show();
                }
                Err(e) => {
                    eprintln!("[Watcher] Check failed: {e}");
                }
            }
        }
    });
}

#[tauri::command]
pub fn get_watcher_settings() -> WatcherSettings {
    load_settings()
}

#[tauri::command]
pub fn set_watcher_settings(settings: WatcherSettings) -> Result<(), String> {
    save_settings(&settings)
}

#[tauri::command]
pub fn read_follower_snapshot_fs() -> Option<FollowerSnapshot> {
    crate::snapshot::load_snapshot()
}

#[tauri::command]
pub fn write_follower_snapshot_fs(snapshot: FollowerSnapshot) -> Result<(), String> {
    save_snapshot(&snapshot)
}

#[tauri::command]
pub fn run_watcher_check_now() -> Result<UnfollowDiff, String> {
    run_watcher_collect()
}
