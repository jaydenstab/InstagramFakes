import { diffFollowerSnapshot } from './usernameDiff.js';
import { normUsername } from './usernameNorm.js';
import { saveSnapshotToDb, loadSnapshotFromDb, clearSnapshotDb } from './resultSessionDb.js';
import { readSnapshotFromFs, writeSnapshotToFs } from './tauriSnapshot.js';
import { isTauriApp } from './tauriBridge.js';

export const UNFOLLOW_TRACKING_KEY = 'igchecker_unfollow_tracking';
export const SNAPSHOT_TTL_MS = 90 * 24 * 60 * 60 * 1000;
export const SNAPSHOT_DB_KEY = 'followerSnapshot';

/**
 * @returns {boolean}
 */
export function isUnfollowTrackingEnabled() {
  try {
    return localStorage.getItem(UNFOLLOW_TRACKING_KEY) !== '0';
  } catch {
    return true;
  }
}

/**
 * @param {boolean} enabled
 */
export function setUnfollowTrackingEnabled(enabled) {
  try {
    if (enabled) {
      localStorage.removeItem(UNFOLLOW_TRACKING_KEY);
    } else {
      localStorage.setItem(UNFOLLOW_TRACKING_KEY, '0');
    }
  } catch {
    /* ignore */
  }
}

/**
 * @param {Array<{ value: string }>} followers
 * @param {{ mode: string, exportDate?: string, collectedAt?: string }} sourceMeta
 * @returns {Promise<object|null>}
 */
export async function saveFollowerSnapshot(followers, sourceMeta = {}) {
  if (!isUnfollowTrackingEnabled() || !Array.isArray(followers) || followers.length === 0) {
    return null;
  }
  const snapshot = {
    savedAt: new Date().toISOString(),
    mode: sourceMeta.mode || 'export',
    followers: followers.map((u) => normUsername(u.value)).filter(Boolean),
    followersCount: followers.length,
    exportDate: sourceMeta.exportDate || null,
    collectedAt: sourceMeta.collectedAt || null,
  };
  await saveSnapshotToDb(snapshot);
  if (await isTauriApp()) {
    await writeSnapshotToFs(snapshot);
  }
  return snapshot;
}

/**
 * @returns {Promise<object|null>}
 */
export async function loadFollowerSnapshot() {
  if (await isTauriApp()) {
    const fsRow = await readSnapshotFromFs();
    if (fsRow?.followers?.length && fsRow.savedAt) {
      if (Date.now() - new Date(fsRow.savedAt).getTime() > SNAPSHOT_TTL_MS) {
        await clearSnapshotDb();
        return null;
      }
      return fsRow;
    }
  }

  const row = await loadSnapshotFromDb();
  if (!row?.followers?.length || !row.savedAt) return null;
  if (Date.now() - new Date(row.savedAt).getTime() > SNAPSHOT_TTL_MS) {
    await clearSnapshotDb();
    return null;
  }
  return row;
}

/**
 * Build unfollowSinceLastCheck payload for results.
 * @param {Array<{ value: string }>} currentFollowers
 * @param {{ mode: string }} sourceMeta
 */
export async function buildUnfollowSinceLastCheck(currentFollowers, sourceMeta = {}) {
  if (!isUnfollowTrackingEnabled() || sourceMeta.mode === 'compare') {
    return null;
  }
  if (!Array.isArray(currentFollowers) || currentFollowers.length === 0) {
    return null;
  }

  const prev = await loadFollowerSnapshot();
  if (!prev) {
    return {
      unfollowedYou: [],
      newFollowers: [],
      since: null,
      isFirstRun: true,
      unfollowedYouTotal: 0,
      newFollowersTotal: 0,
    };
  }

  const diff = diffFollowerSnapshot(prev.followers, currentFollowers);
  return {
    unfollowedYou: diff.unfollowedYou,
    newFollowers: diff.newFollowers,
    since: prev.savedAt,
    isFirstRun: false,
    unfollowedYouTotal: diff.unfollowedYou.length,
    newFollowersTotal: diff.newFollowers.length,
    prevFollowersCount: diff.prevCount,
    newFollowersCount: diff.newCount,
  };
}

/**
 * Attach unfollow diff and persist new snapshot after a successful run.
 * @param {object} data - analysis results payload
 * @param {Array<{ value: string }>} followers
 */
export async function enrichWithUnfollowTracking(data, followers) {
  if (!data || data.sourceMeta?.mode === 'compare') return data;

  const unfollowSinceLastCheck = await buildUnfollowSinceLastCheck(followers, data.sourceMeta);
  await saveFollowerSnapshot(followers, data.sourceMeta);

  if (!unfollowSinceLastCheck) return data;
  return { ...data, unfollowSinceLastCheck };
}
