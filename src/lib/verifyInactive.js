// lib/verifyInactive.js
// Client-side helper to verify Instagram profile availability via backend probe

const VERIFY_API_URL =
  import.meta.env?.VITE_VERIFY_API_URL || 'http://localhost:3001/verify-usernames';
const BATCH_SIZE = 20;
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
 */

/**
 * Verify multiple usernames in batches, with multiple passes re-probing unknowns.
 * @param {string[]} usernames
 * @param {(payload: VerifyProgressPayload) => void} [onProgress]
 * @returns {Promise<Record<string, { status: string, reason?: string }>>}
 */
export async function verifyUsernames(usernames, onProgress) {
  if (!Array.isArray(usernames) || usernames.length === 0) {
    return {};
  }

  /** @type {Record<string, { status: string, reason?: string }>} */
  let merged = {};

  for (let pass = 1; pass <= VERIFY_MAX_PASSES; pass++) {
    const targets = pass === 1 ? usernames : usernamesStillUnknown(usernames, merged);

    if (pass > 1 && targets.length === 0) {
      break;
    }

    const delayMs = batchDelayForPass(pass);

    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const batch = targets.slice(i, i + BATCH_SIZE);

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

        const response = await fetch(VERIFY_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ usernames: batch }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
        }

        const batchResults = await response.json();
        merged = mergeVerificationResults(merged, batchResults);
      } catch (error) {
        if (error.name === 'AbortError') {
          throw new Error('Request timeout. The verification service may be slow or unavailable.');
        }
        console.error(`[Verify] Error processing batch (pass ${pass}):`, error);
        throw new Error(`Failed to verify usernames: ${error.message}`);
      }

      const unknownsRemaining = countUnknownUsernames(usernames, merged);

      if (onProgress) {
        onProgress({
          pass,
          passTotal: VERIFY_MAX_PASSES,
          current: Math.min(i + BATCH_SIZE, targets.length),
          total: targets.length,
          unknownsRemaining,
        });
      }

      if (i + BATCH_SIZE < targets.length) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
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
