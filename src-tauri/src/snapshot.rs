use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FollowerSnapshot {
    pub saved_at: String,
    pub mode: String,
    pub followers: Vec<String>,
    pub followers_count: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub export_date: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub collected_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UnfollowDiff {
    pub since: Option<String>,
    pub until: String,
    pub unfollowed_you: Vec<String>,
    pub new_followers: Vec<String>,
    pub is_first_run: bool,
}

pub fn snapshot_path() -> PathBuf {
    let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
    home.join(".igchecker").join("follower-snapshot.json")
}

pub fn load_snapshot() -> Option<FollowerSnapshot> {
    let path = snapshot_path();
    let raw = fs::read_to_string(&path).ok()?;
    serde_json::from_str(&raw).ok()
}

pub fn save_snapshot(snapshot: &FollowerSnapshot) -> Result<(), String> {
    let path = snapshot_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(snapshot).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| e.to_string())
}

pub fn diff_followers(prev: &[String], current: &[String]) -> (Vec<String>, Vec<String>) {
    let prev_set: HashSet<&str> = prev.iter().map(String::as_str).collect();
    let curr_set: HashSet<&str> = current.iter().map(String::as_str).collect();

    let unfollowed: Vec<String> = prev
        .iter()
        .filter(|u| !curr_set.contains(u.as_str()))
        .cloned()
        .collect();

    let new_followers: Vec<String> = current
        .iter()
        .filter(|u| !prev_set.contains(u.as_str()))
        .cloned()
        .collect();

    (unfollowed, new_followers)
}

pub fn build_diff(current: &[String]) -> UnfollowDiff {
    let until = chrono::Utc::now().to_rfc3339();
    if let Some(prev) = load_snapshot() {
        let (unfollowed_you, new_followers) = diff_followers(&prev.followers, current);
        return UnfollowDiff {
            since: Some(prev.saved_at.clone()),
            until,
            unfollowed_you,
            new_followers,
            is_first_run: false,
        };
    }
    UnfollowDiff {
        since: None,
        until,
        unfollowed_you: vec![],
        new_followers: vec![],
        is_first_run: true,
    }
}
