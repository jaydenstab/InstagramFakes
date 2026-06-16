import { extractUsersWithStats, dedupeByUsernameWithStats } from '../lib/igData.js';

self.onmessage = (event) => {
  const { id, type, payload } = event.data || {};

  try {
    if (type === 'parseFiles') {
      const { followersTexts, followingText } = payload;
      const followerPerFile = [];
      const followerAccum = [];

      for (let i = 0; i < followersTexts.length; i += 1) {
        const stats = extractUsersWithStats(followersTexts[i]);
        followerPerFile.push({
          name: payload.followerNames?.[i] || `followers_${i + 1}.json`,
          rawEntries: stats.rawEntries,
          extracted: stats.users.length,
          skipped: stats.skipped,
        });
        followerAccum.push(...stats.users);
      }

      const { users: followers, removed: followersDedupRemoved } = dedupeByUsernameWithStats(followerAccum);
      const followingStats = extractUsersWithStats(followingText);
      const { users: following, removed: followingDedupRemoved } = dedupeByUsernameWithStats(
        followingStats.users,
      );

      self.postMessage({
        id,
        ok: true,
        result: {
          followers,
          following,
          followerPerFile,
          followingPerFile: {
            name: payload.followingName || 'following.json',
            rawEntries: followingStats.rawEntries,
            extracted: followingStats.users.length,
            skipped: followingStats.skipped,
          },
          followersDedupRemoved,
          followingDedupRemoved,
        },
      });
    } else {
      throw new Error(`Unknown worker message type: ${type}`);
    }
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
