import {
  startCollectJob,
  waitForCollectJob,
  fetchCollectResult,
} from './collectApi.js';
import {
  buildUnfollowSinceLastCheck,
  saveFollowerSnapshot,
  isUnfollowTrackingEnabled,
} from './followerSnapshot.js';
import { normUsername } from './usernameNorm.js';

/**
 * Lightweight watcher check: collect followers only, diff vs last snapshot, save baseline.
 * @param {{ signal?: AbortSignal, onProgress?: (status: object) => void }} [options]
 */
export async function runWatcherCheck(options = {}) {
  if (!isUnfollowTrackingEnabled()) {
    return { skipped: true, reason: 'tracking_disabled' };
  }

  const { jobId } = await startCollectJob('followers');
  await waitForCollectJob(jobId, options.onProgress, {
    signal: options.signal,
  });
  const result = await fetchCollectResult(jobId);
  const followers = (result.followers || [])
    .map((u) => ({
      value: normUsername(u.value),
      href: u.href,
      timestamp: u.timestamp,
    }))
    .filter((u) => u.value);

  if (followers.length === 0) {
    throw new Error('No followers collected');
  }

  const sourceMeta = { mode: 'live', collectedAt: new Date().toISOString() };
  const unfollowSinceLastCheck = await buildUnfollowSinceLastCheck(followers, sourceMeta);
  await saveFollowerSnapshot(followers, sourceMeta);

  return {
    unfollowSinceLastCheck,
    followersCount: followers.length,
    collectedAt: sourceMeta.collectedAt,
    followers,
  };
}

/**
 * Map watcher check result to minimal Results-compatible payload.
 */
export function buildWatcherResultsPayload(checkResult) {
  const unfollow = checkResult.unfollowSinceLastCheck;
  return {
    sourceMeta: { mode: 'live', watcherOnly: true },
    notFollowingBack: [],
    youDontFollowBack: [],
    mutuals: [],
    notFollowingBackTotal: 0,
    youDontFollowBackTotal: 0,
    mutualsTotal: 0,
    followersCount: checkResult.followersCount,
    followingCount: 0,
    unfollowSinceLastCheck: unfollow,
    appliedSort: '',
    reconcileStatus: 'skipped',
  };
}
