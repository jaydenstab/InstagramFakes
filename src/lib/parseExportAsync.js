import { extractUsersWithStats, dedupeByUsernameWithStats } from './igData.js';

let workerInstance = null;

function getWorker() {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    workerInstance = new Worker(new URL('../workers/parseExport.worker.js', import.meta.url), {
      type: 'module',
    });
  }
  return workerInstance;
}

function parseOnMainThread(followersTexts, followingText, followerNames, followingName) {
  const followerPerFile = [];
  const followerAccum = [];
  for (let i = 0; i < followersTexts.length; i += 1) {
    const stats = extractUsersWithStats(followersTexts[i]);
    followerPerFile.push({
      name: followerNames?.[i] || `followers_${i + 1}.json`,
      rawEntries: stats.rawEntries,
      extracted: stats.users.length,
      skipped: stats.skipped,
    });
    followerAccum.push(...stats.users);
  }
  const { users: followers, removed: followersDedupRemoved } = dedupeByUsernameWithStats(followerAccum);
  const followingStats = extractUsersWithStats(followingText);
  const { users: following, removed: followingDedupRemoved } = dedupeByUsernameWithStats(followingStats.users);
  return {
    followers,
    following,
    followerPerFile,
    followingPerFile: {
      name: followingName || 'following.json',
      rawEntries: followingStats.rawEntries,
      extracted: followingStats.users.length,
      skipped: followingStats.skipped,
    },
    followersDedupRemoved,
    followingDedupRemoved,
  };
}

/**
 * Parse export JSON in a Web Worker when available, else main thread.
 * @param {Object} params
 * @param {unknown[]} params.followersTexts
 * @param {unknown} params.followingText
 * @param {string[]} [params.followerNames]
 * @param {string} [params.followingName]
 */
export function parseExportAsync({ followersTexts, followingText, followerNames, followingName }) {
  const worker = getWorker();
  if (!worker) {
    return Promise.resolve(
      parseOnMainThread(followersTexts, followingText, followerNames, followingName),
    );
  }

  const id = `${Date.now()}-${Math.random()}`;

  return new Promise((resolve, reject) => {
    const onMessage = (event) => {
      if (event.data?.id !== id) return;
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      if (event.data.ok) resolve(event.data.result);
      else reject(new Error(event.data.error || 'Worker parse failed'));
    };
    const onError = (err) => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      reject(err);
    };
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    worker.postMessage({
      id,
      type: 'parseFiles',
      payload: { followersTexts, followingText, followerNames, followingName },
    });
  });
}
