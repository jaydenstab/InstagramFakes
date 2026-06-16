// lib/collectApi.js
// Client for local Playwright collect server (port 3002).

/** Match server default COLLECT_MAX_RUNTIME_MS + buffer for client polling. */
export const COLLECT_JOB_MAX_WAIT_MS = 1_230_000;

function computeCollectBaseUrl() {
  const env = typeof import.meta !== 'undefined' ? import.meta.env : undefined;
  const fromEnv = env?.VITE_COLLECT_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  if (env?.DEV) {
    const base = env.BASE_URL || '/';
    return base.endsWith('/') ? `${base}collect` : `${base}/collect`;
  }
  return 'http://127.0.0.1:3002/collect';
}

const COLLECT_BASE = computeCollectBaseUrl();

export function getCollectApiUrl() {
  return COLLECT_BASE;
}

function authHeaders() {
  const env = typeof import.meta !== 'undefined' ? import.meta.env : undefined;
  const token = env?.VITE_COLLECT_API_TOKEN;
  return token ? { 'X-Collect-Token': token } : {};
}

export function formatCollectNetworkError(error, baseUrl = COLLECT_BASE) {
  const msg = error instanceof Error ? error.message : String(error);

  if (
    msg.includes('Executable doesn') ||
    msg.includes('playwright') ||
    msg.includes('browserType.launch')
  ) {
    return (
      'Playwright Chromium is not installed. Run `npx playwright install chromium` once, then restart the collect server.'
    );
  }

  if (msg === 'JOB_BUSY' || msg.includes('already running')) {
    return 'A collection is already running. Wait for it to finish or cancel it.';
  }

  const looksLikeNetworkFailure =
    msg === 'Failed to fetch' ||
    msg === 'Load failed' ||
    msg === 'NetworkError when attempting to fetch resource.' ||
    (typeof TypeError !== 'undefined' && error instanceof TypeError && msg.toLowerCase().includes('fetch'));

  if (!looksLikeNetworkFailure) return null;

  if (baseUrl.startsWith('/')) {
    return (
      `Cannot reach the collect server at ${baseUrl}. ` +
      'Start it with `npm run dev:live` or `npm run collect-server` with `npm run dev` (Vite proxies /collect to port 3002).'
    );
  }

  return (
    `Cannot reach the collect server at ${baseUrl}. ` +
    'Run `npm run dev:live` or `npm run collect-server` on this machine (see COLLECT_SETUP.md).'
  );
}

async function collectFetch(path, options = {}) {
  const url = `${COLLECT_BASE}${path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...options.headers,
    },
    signal: options.signal,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const errMsg = body.error || body.message || `HTTP ${response.status}`;
    if (response.status === 409) {
      throw new Error('JOB_BUSY');
    }
    if (response.status === 401) {
      throw new Error(
        'Collect server unauthorized — set VITE_COLLECT_API_TOKEN to match COLLECT_API_TOKEN (see COLLECT_SETUP.md).',
      );
    }
    throw new Error(errMsg);
  }
  return response.json();
}

export async function fetchCollectHealth(options = {}) {
  return collectFetch('/health', options);
}

export async function startCollectLogin() {
  return collectFetch('/login', { method: 'POST', body: '{}' });
}

export async function startCollectJob(lists = 'both') {
  return collectFetch('/start', { method: 'POST', body: JSON.stringify({ lists }) });
}

export async function fetchCollectStatus(jobId, options = {}) {
  return collectFetch(`/status/${encodeURIComponent(jobId)}`, options);
}

export async function fetchCollectResult(jobId) {
  return collectFetch(`/result/${encodeURIComponent(jobId)}`);
}

export async function cancelCollectJob(jobId) {
  return collectFetch(`/job/${encodeURIComponent(jobId)}`, { method: 'DELETE' });
}

export async function collectLogout() {
  return collectFetch('/logout', { method: 'POST', body: '{}' });
}

/**
 * Poll until job completes or errors.
 * @param {string} jobId
 * @param {(status: object) => void} [onStatus]
 * @param {{ signal?: AbortSignal, maxWaitMs?: number }} [options]
 */
export async function waitForCollectJob(jobId, onStatus, options = {}) {
  const pollMs = 1500;
  const signal = options.signal;
  const maxWaitMs = options.maxWaitMs ?? COLLECT_JOB_MAX_WAIT_MS;
  const startedAt = Date.now();

  for (;;) {
    if (signal?.aborted) {
      try {
        await cancelCollectJob(jobId);
      } catch {
        /* ignore */
      }
      throw new DOMException('Collection cancelled', 'AbortError');
    }

    if (Date.now() - startedAt > maxWaitMs) {
      try {
        await cancelCollectJob(jobId);
      } catch {
        /* ignore */
      }
      throw new Error(
        'Collection timed out. Lists may be incomplete — try again or use export upload.',
      );
    }

    const status = await fetchCollectStatus(jobId, { signal });
    onStatus?.(status);
    if (status.phase === 'done') return status;
    if (status.phase === 'error') {
      throw new Error(status.error?.message || status.error?.code || 'Collection failed');
    }
    await new Promise((r) => setTimeout(r, pollMs));
  }
}
