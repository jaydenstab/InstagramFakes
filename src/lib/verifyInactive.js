// lib/verifyInactive.js
// Client-side helper to verify Instagram profile availability via backend probe

import { partitionByCache, putCachedProfiles } from './verifyCacheClient.js';

function computeVerifyApiUrl() {
  const env = typeof import.meta !== 'undefined' ? import.meta.env : undefined;
  const fromEnv = env?.VITE_VERIFY_API_URL;
  if (fromEnv) return fromEnv;
  // Vite dev: use same-origin path so fetch works when the UI is opened as http://<LAN-IP>:5173
  // (browser would otherwise call localhost on the client machine, not your dev PC).
  if (env?.DEV) {
    const base = env.BASE_URL || '/';
    return base.endsWith('/') ? `${base}verify-usernames` : `${base}/verify-usernames`;
  }
  return 'http://localhost:3001/verify-usernames';
}

const VERIFY_API_URL = computeVerifyApiUrl();
const BATCH_SIZE = 20;

/** Resolved URL used for POST /verify-usernames (for UI and error hints). */
export function getVerifyApiUrl() {
  return VERIFY_API_URL;
}

/** Resolved URL for GET /health on the verify service. */
export function getVerifyHealthUrl() {
  if (VERIFY_API_URL.endsWith('/verify-usernames')) {
    return VERIFY_API_URL.replace(/\/verify-usernames$/, '/health');
  }
  try {
    const url = new URL(VERIFY_API_URL);
    url.pathname = url.pathname.replace(/\/verify-usernames$/, '/health');
    if (!url.pathname.endsWith('/health')) {
      url.pathname = `${url.pathname.replace(/\/$/, '')}/health`;
    }
    return url.toString();
  } catch {
    return 'http://localhost:3001/health';
  }
}

/**
 * Lightweight reachability check before optional verification.
 * @returns {Promise<{ ok: boolean; message?: string }>}
 */
export async function probeVerifyServer() {
  const healthUrl = getVerifyHealthUrl();
  const pageLocation = typeof window !== 'undefined' ? window.location : null;

  if (pageLocation?.protocol === 'https:' && healthUrl.startsWith('http:')) {
    return {
      ok: false,
      message:
        formatVerifyNetworkError(new TypeError('Failed to fetch'), VERIFY_API_URL) ||
        'Cannot reach the verification server (mixed content).',
    };
  }

  try {
    const response = await fetch(healthUrl, { signal: AbortSignal.timeout(3000) });
    if (!response.ok) {
      return { ok: false, message: `Verification server returned ${response.status}.` };
    }
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      message:
        formatVerifyNetworkError(error, VERIFY_API_URL) ||
        (error instanceof Error ? error.message : 'Cannot reach the verification server.'),
    };
  }
}

/**
 * When fetch() fails before a response (blocked, refused, wrong host), the message is often generic.
 * @param {unknown} error
 * @param {string} apiUrl
 * @returns {string|null} User-facing line, or null if this helper does not apply.
 */
export function formatVerifyNetworkError(error, apiUrl) {
  const msg = error instanceof Error ? error.message : String(error);
  const looksLikeNetworkFailure =
    msg === 'Failed to fetch' ||
    msg === 'Load failed' ||
    msg === 'NetworkError when attempting to fetch resource.' ||
    (typeof TypeError !== 'undefined' && error instanceof TypeError && msg.toLowerCase().includes('fetch'));

  if (!looksLikeNetworkFailure) return null;

  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && apiUrl.startsWith('http:')) {
    return (
      'Cannot reach the verification server: this page is served over HTTPS but the API URL is HTTP, so the browser blocks the request (mixed content). ' +
      'Set VITE_VERIFY_API_URL to an HTTPS verification API, or use local HTTP dev (e.g. npm run dev) with the verify server running.'
    );
  }

  if (apiUrl.startsWith('/')) {
    return (
      `Cannot reach the verification server at ${apiUrl} (same origin as this app). ` +
      'Start the verify service (`npm run verify-server`), keep `npm run dev` running (Vite proxies this path to port 3001), ' +
      'or set VITE_VERIFY_API_URL to a full URL if the API runs elsewhere.'
    );
  }

  return (
    `Cannot reach the verification server at ${apiUrl}. ` +
    'Start the verify service (see project docs), set VITE_VERIFY_API_URL if it runs elsewhere, ' +
    'and remember localhost is always this machine — not your dev server if you opened the app via another hostname or IP.'
  );
}

const REQUEST_TIMEOUT = 60000; // 60 seconds

/** Upper bound on how many accounts we verify in one submit (avoids very long runs). */
export const VERIFY_USERNAMES_MAX = 2500;

/** Number of verification passes (re-probe unknowns on later passes). */
export const VERIFY_MAX_PASSES = 3;

const BATCH_DELAY_PASS1_MS = 500;
const BATCH_DELAY_PASS2_MS = 900;
const BATCH_DELAY_PASS3_MS = 1200;

/**
 * Normalize API result to { status, reason? }
 * Handles both object format { status, reason } and legacy string format
 */
function normalizeResult(result) {
  if (typeof result === 'string') {
    return { status: result === 'inactive' ? 'unavailable' : result, reason: undefined };
  }
  if (result && typeof result === 'object') {
    return { status: result.status || 'unknown', reason: result.reason };
  }
  return { status: 'unknown', reason: undefined };
}

/**
 * Merge batch results into accumulated map. Never replaces a non-unknown status with unknown.
 * When the new status is not unknown, it wins (including correcting a prior terminal).
 * @param {Record<string, unknown>} previous
 * @param {Record<string, unknown>} batch
 */
export function mergeVerificationResults(previous, batch) {
  const merged = { ...previous };
  for (const [username, raw] of Object.entries(batch)) {
    const key = username.toLowerCase();
    const next = normalizeResult(raw);
    const prev = merged[key] != null ? normalizeResult(merged[key]) : null;
    if (!prev) {
      merged[key] = next;
      continue;
    }
    if (next.status === 'unknown') {
      merged[key] = prev;
    } else {
      merged[key] = next;
    }
  }
  return merged;
}

/**
 * Following rows that are confirmed unavailable should not affect follow-back diffs.
 * @param {Array<{ value: string }>} following
 * @param {Record<string, unknown>} verificationResults
 */
export function filterUnavailableFollowing(following, verificationResults) {
  if (!Array.isArray(following) || following.length === 0) return following;
  if (!verificationResults || Object.keys(verificationResults).length === 0) return following;
  return following.filter((u) => {
    const key = u.value?.toLowerCase?.();
    if (!key) return true;
    const r = verificationResults[key];
    if (!r) return true;
    return normalizeResult(r).status !== 'unavailable';
  });
}

function parseRetryAfterMs(retryAfterHeader) {
  if (!retryAfterHeader) return 10000;
  const asNumber = parseInt(retryAfterHeader, 10);
  if (Number.isFinite(asNumber) && asNumber > 0) {
    return Math.min(asNumber * 1000, 120000);
  }
  const asDate = Date.parse(retryAfterHeader);
  if (!Number.isNaN(asDate)) {
    return Math.min(Math.max(asDate - Date.now(), 0), 120000);
  }
  return 10000;
}

/**
 * POST one verify batch; on 429, wait per Retry-After and retry once.
 * @param {string[]} usernames
 * @param {AbortSignal} [signal]
 * @returns {Promise<Record<string, unknown>>}
 */
async function postVerifyBatch(usernames, signal) {
  const doFetch = async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
    if (signal) {
      signal.addEventListener('abort', () => controller.abort(), { once: true });
    }
    try {
      return await fetch(VERIFY_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usernames }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  };

  let response = await doFetch();
  if (response.status === 429) {
    const retryAfter = response.headers.get('Retry-After');
    const waitMs = parseRetryAfterMs(retryAfter);
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    if (signal?.aborted) {
      throw new DOMException('Verification aborted', 'AbortError');
    }
    response = await doFetch();
    if (response.status === 429) {
      const hint = retryAfter
        ? `Instagram verification is rate-limited. Wait ${retryAfter} seconds and use Retry alignment.`
        : 'Instagram verification is rate-limited. Wait a minute and use Retry alignment.';
      throw new Error(hint);
    }
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
  }

  return response.json();
}

function batchDelayForPass(pass) {
  if (pass <= 1) return BATCH_DELAY_PASS1_MS;
  if (pass === 2) return BATCH_DELAY_PASS2_MS;
  return BATCH_DELAY_PASS3_MS;
}

function countUnknownUsernames(usernames, resultsMap) {
  return usernamesStillUnknown(usernames, resultsMap).length;
}

function usernamesStillUnknown(usernames, resultsMap) {
  return usernames.filter((u) => {
    const key = u.toLowerCase();
    const cur = resultsMap[key];
    return !cur || normalizeResult(cur).status === 'unknown';
  });
}

/**
 * @typedef {Object} VerifyProgressPayload
 * @property {number} pass - Current pass (1-based)
 * @property {number} passTotal
 * @property {number} current - Processed count in this pass
 * @property {number} total - Total to process this pass
 * @property {number} unknownsRemaining - Unknown count across all usernames after latest merge
 * @property {Array<{ username: string, reason?: string }>} [unavailableAdded] - Newly confirmed unavailable this batch
 */

function countUnavailableInResults(usernames, resultsMap) {
  return usernames.filter((u) => {
    const cur = resultsMap[u.toLowerCase()];
    return cur && normalizeResult(cur).status === 'unavailable';
  }).length;
}

function shouldStopEarly(usernames, merged, stopWhenAdjustedMatches) {
  if (!stopWhenAdjustedMatches) return false;
  const { exportCount, instagramCount } = stopWhenAdjustedMatches;
  if (instagramCount == null || Number.isNaN(instagramCount)) return false;
  const unavailableCount = countUnavailableInResults(usernames, merged);
  return exportCount - unavailableCount === instagramCount;
}

/**
 * Verify multiple usernames in batches, with multiple passes re-probing unknowns.
 * @param {string[]} usernames
 * @param {(payload: VerifyProgressPayload) => void} [onProgress]
 * @param {{ stopWhenAdjustedMatches?: { exportCount: number, instagramCount: number }, signal?: AbortSignal }} [options]
 * @returns {Promise<Record<string, { status: string, reason?: string }>>}
 */
export async function verifyUsernames(usernames, onProgress, options = {}) {
  if (!Array.isArray(usernames) || usernames.length === 0) {
    return {};
  }

  const { stopWhenAdjustedMatches, signal } = options;

  /** @type {Record<string, { status: string, reason?: string }>} */
  let merged = {};
  let stoppedEarly = false;
  const seenUnavailable = new Set();
  const startedAt = Date.now();
  /** @type {number[]} */
  const batchDurations = [];
  let batchStart = Date.now();

  for (let pass = 1; pass <= VERIFY_MAX_PASSES; pass++) {
    if (signal?.aborted) {
      const err = new DOMException('Verification aborted', 'AbortError');
      throw err;
    }

    const targets = pass === 1 ? usernames : usernamesStillUnknown(usernames, merged);

    if (pass > 1 && targets.length === 0) {
      break;
    }

    const delayMs = batchDelayForPass(pass);

    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      if (signal?.aborted) {
        throw new DOMException('Verification aborted', 'AbortError');
      }

      const batch = targets.slice(i, i + BATCH_SIZE);
      let unavailableAdded = [];

      const { cached: batchCached, missing: batchMissing } = await partitionByCache(batch);
      if (Object.keys(batchCached).length > 0) {
        merged = mergeVerificationResults(merged, batchCached);
      }

      if (batchMissing.length === 0) {
        unavailableAdded = [];
        for (const u of batch) {
          const key = u.toLowerCase();
          const cur = merged[key];
          if (cur && normalizeResult(cur).status === 'unavailable' && !seenUnavailable.has(key)) {
            seenUnavailable.add(key);
            unavailableAdded.push({ username: u, reason: normalizeResult(cur).reason });
          }
        }
        batchDurations.push(Math.max(1, Date.now() - batchStart));
        batchStart = Date.now();
        if (onProgress) {
          onProgress({
            pass,
            passTotal: VERIFY_MAX_PASSES,
            current: Math.min(i + BATCH_SIZE, targets.length),
            total: targets.length,
            unknownsRemaining: countUnknownUsernames(usernames, merged),
            unavailableAdded,
            startedAt,
            batchDurations: [...batchDurations],
          });
        }
        if (shouldStopEarly(usernames, merged, stopWhenAdjustedMatches)) {
          stoppedEarly = true;
          break;
        }
        if (i + BATCH_SIZE < targets.length) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
        continue;
      }

      try {
        const batchResults = await postVerifyBatch(batchMissing, signal);
        merged = mergeVerificationResults(merged, batchResults);
        await putCachedProfiles(batchResults);

        unavailableAdded = [];
        for (const u of batch) {
          const key = u.toLowerCase();
          const cur = merged[key];
          if (cur && normalizeResult(cur).status === 'unavailable' && !seenUnavailable.has(key)) {
            seenUnavailable.add(key);
            unavailableAdded.push({ username: u, reason: normalizeResult(cur).reason });
          }
        }
      } catch (error) {
        if (error.name === 'AbortError') {
          if (signal?.aborted) {
            throw error;
          }
          throw new Error('Request timeout. The verification service may be slow or unavailable.');
        }
        console.error(`[Verify] Error processing batch (pass ${pass}):`, error);
        const networkHint = formatVerifyNetworkError(error, VERIFY_API_URL);
        throw new Error(networkHint || `Failed to verify usernames: ${error.message}`);
      }

      const unknownsRemaining = countUnknownUsernames(usernames, merged);
      batchDurations.push(Math.max(1, Date.now() - batchStart));
      batchStart = Date.now();

      if (onProgress) {
        onProgress({
          pass,
          passTotal: VERIFY_MAX_PASSES,
          current: Math.min(i + BATCH_SIZE, targets.length),
          total: targets.length,
          unknownsRemaining,
          unavailableAdded,
          startedAt,
          batchDurations: [...batchDurations],
        });
      }

      if (shouldStopEarly(usernames, merged, stopWhenAdjustedMatches)) {
        stoppedEarly = true;
        break;
      }

      if (i + BATCH_SIZE < targets.length) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    if (stoppedEarly) {
      break;
    }
  }

  return merged;
}

/**
 * Annotate users with availability status from verification results
 * @param {Array} users - Array of user objects with 'value' property (username)
 * @param {Object} verificationResults - Map of username (lowercase) -> { status, reason? }
 * @returns {Array} Users with .availabilityStatus and .availabilityReason added
 */
export function annotateUsersWithStatus(users, verificationResults) {
  if (!verificationResults || Object.keys(verificationResults).length === 0) {
    return users.map((u) => ({ ...u, availabilityStatus: 'unknown', availabilityReason: 'not_verified' }));
  }

  return users.map((user) => {
    const key = user.value?.toLowerCase?.();
    const result = key ? verificationResults[key] : null;
    const { status, reason } = result
      ? normalizeResult(result)
      : { status: 'unknown', reason: 'not_verified' };
    return { ...user, availabilityStatus: status, availabilityReason: reason };
  });
}

/**
 * Compute validation summary and lists for unavailable/unknown accounts
 * Only includes accounts we actually verified; skips when verification never ran
 * @param {Array} users - Array of user objects (with value)
 * @param {Object} verificationResults - Map of username (lowercase) -> { status, reason? }
 * @returns {{ unavailableCount: number, unknownCount: number, unavailableDetails: Array, unknownDetails: Array }}
 */
export function computeValidationSummary(users, verificationResults) {
  const unavailableDetails = [];
  const unknownDetails = [];

  if (!verificationResults || Object.keys(verificationResults).length === 0) {
    return { unavailableCount: 0, unknownCount: 0, unavailableDetails: [], unknownDetails: [] };
  }

  for (const user of users) {
    const key = user.value?.toLowerCase?.();
    const result = key ? verificationResults[key] : null;
    if (!result) {
      unknownDetails.push({ username: user.value, reason: 'missing_from_response' });
      continue;
    }

    const { status, reason } = normalizeResult(result);
    const entry = { username: user.value, reason: reason || status };

    if (status === 'unavailable') {
      unavailableDetails.push(entry);
    } else if (status === 'unknown') {
      unknownDetails.push(entry);
    }
  }

  return {
    unavailableCount: unavailableDetails.length,
    unknownCount: unknownDetails.length,
    unavailableDetails,
    unknownDetails,
  };
}
