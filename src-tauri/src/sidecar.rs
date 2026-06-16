use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

pub struct Sidecars {
    pub verify: Mutex<Option<Child>>,
    pub collect: Mutex<Option<Child>>,
}

impl Sidecars {
    pub fn new(verify: Option<Child>, collect: Option<Child>) -> Self {
        Self {
            verify: Mutex::new(verify),
            collect: Mutex::new(collect),
        }
    }

    pub fn kill_all(&self) {
        if let Ok(mut guard) = self.collect.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
            }
        }
        if let Ok(mut guard) = self.verify.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
            }
        }
    }
}

pub fn which_node() -> &'static str {
    if cfg!(windows) {
        "node.exe"
    } else {
        "node"
    }
}

/// Resolve repo root for dev (`server/verify.js` exists) or walk up from executable.
pub fn resolve_project_root() -> PathBuf {
    if let Ok(cwd) = std::env::current_dir() {
        if cwd.join("server").join("verify.js").is_file() {
            return cwd;
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        let mut dir = exe.parent().map(Path::to_path_buf);
        for _ in 0..6 {
            if let Some(ref d) = dir {
                if d.join("server").join("verify.js").is_file() {
                    return d.clone();
                }
                dir = d.parent().map(Path::to_path_buf);
            } else {
                break;
            }
        }
    }
    std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

pub fn spawn_verify_server(root: &Path) -> Option<Child> {
    Command::new(which_node())
        .arg("server/verify.js")
        .env("PORT", "3001")
        .current_dir(root)
        .spawn()
        .ok()
}

pub fn spawn_collect_server(root: &Path) -> Option<Child> {
    Command::new(which_node())
        .arg("server/collect/index.js")
        .env("COLLECT_PORT", "3002")
        .env("COLLECT_HOST", "127.0.0.1")
        .current_dir(root)
        .spawn()
        .ok()
}

pub fn wait_for_health(url: &str, timeout: Duration) -> bool {
    let started = Instant::now();
    while started.elapsed() < timeout {
        if ureq::get(url).call().map(|r| r.status() == 200).unwrap_or(false) {
            return true;
        }
        thread::sleep(Duration::from_millis(200));
    }
    false
}

pub fn poll_sidecar_health() {
    const TIMEOUT: Duration = Duration::from_secs(30);
    let verify_ok = wait_for_health("http://127.0.0.1:3001/health", TIMEOUT);
    let collect_ok = wait_for_health("http://127.0.0.1:3002/collect/health", TIMEOUT);
    if !verify_ok {
        eprintln!("[Tauri] Warning: verify server health check timed out (port 3001)");
    }
    if !collect_ok {
        eprintln!("[Tauri] Warning: collect server health check timed out (port 3002)");
    }
    if verify_ok && collect_ok {
        println!("[Tauri] Sidecars ready — verify :3001, collect :3002");
    }
}
