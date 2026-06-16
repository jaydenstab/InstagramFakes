/**
 * Detect Tauri desktop shell and invoke Rust commands when available.
 */

let tauriInvoke = null;

async function loadInvoke() {
  if (tauriInvoke) return tauriInvoke;
  try {
    const mod = await import('@tauri-apps/api/core');
    tauriInvoke = mod.invoke;
    return tauriInvoke;
  } catch {
    return null;
  }
}

export async function isTauriApp() {
  const invoke = await loadInvoke();
  return Boolean(invoke);
}

export async function tauriInvokeCommand(cmd, args = {}) {
  const invoke = await loadInvoke();
  if (!invoke) return null;
  return invoke(cmd, args);
}
