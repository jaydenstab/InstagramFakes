import { tauriInvokeCommand, isTauriApp } from './tauriBridge.js';

/**
 * Read follower snapshot from ~/.igchecker/follower-snapshot.json via Tauri.
 * @returns {Promise<object|null>}
 */
export async function readSnapshotFromFs() {
  if (!(await isTauriApp())) return null;
  try {
    return await tauriInvokeCommand('read_follower_snapshot_fs');
  } catch {
    return null;
  }
}

/**
 * Write follower snapshot to filesystem (desktop + background watcher).
 * @param {object} snapshot
 */
export async function writeSnapshotToFs(snapshot) {
  if (!(await isTauriApp())) return false;
  try {
    await tauriInvokeCommand('write_follower_snapshot_fs', { snapshot });
    return true;
  } catch {
    return false;
  }
}

/**
 * @returns {Promise<object|null>}
 */
export async function getWatcherSettings() {
  if (!(await isTauriApp())) return null;
  try {
    return await tauriInvokeCommand('get_watcher_settings');
  } catch {
    return null;
  }
}

/**
 * @param {object} settings
 */
export async function saveWatcherSettings(settings) {
  if (!(await isTauriApp())) return false;
  try {
    await tauriInvokeCommand('set_watcher_settings', { settings });
    return true;
  } catch {
    return false;
  }
}

/**
 * Run watcher check via Rust (desktop tray / background).
 * @returns {Promise<object|null>}
 */
export async function runTauriWatcherCheck() {
  if (!(await isTauriApp())) return null;
  try {
    return await tauriInvokeCommand('run_watcher_check_now');
  } catch {
    return null;
  }
}
