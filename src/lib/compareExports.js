import { dedupeByUsernameWithStats } from './igData.js';
import { diffUsernameSets, usernameSetFromUsers } from './usernameDiff.js';

/**
 * Compare two export snapshots.
 * @param {{
 *   older: { followers: Array, following: Array };
 *   newer: { followers: Array, following: Array };
 * }} params
 */
export function compareExportSnapshots({ older, newer }) {
  const olderFollowers = dedupeByUsernameWithStats(older.followers || []).users;
  const olderFollowing = dedupeByUsernameWithStats(older.following || []).users;
  const newerFollowers = dedupeByUsernameWithStats(newer.followers || []).users;
  const newerFollowing = dedupeByUsernameWithStats(newer.following || []).users;

  const oldFollowerSet = usernameSetFromUsers(olderFollowers);
  const newFollowerSet = usernameSetFromUsers(newerFollowers);
  const oldFollowingSet = usernameSetFromUsers(olderFollowing);
  const newFollowingSet = usernameSetFromUsers(newerFollowing);

  const unfollowedYou = diffUsernameSets(oldFollowerSet, newFollowerSet, olderFollowers);
  const newFollowers = diffUsernameSets(newFollowerSet, oldFollowerSet, newerFollowers);
  const youUnfollowed = diffUsernameSets(oldFollowingSet, newFollowingSet, olderFollowing);
  const youNewlyFollowed = diffUsernameSets(newFollowingSet, oldFollowingSet, newerFollowing);

  return {
    unfollowedYou,
    newFollowers,
    youUnfollowed,
    youNewlyFollowed,
    unfollowedYouTotal: unfollowedYou.length,
    newFollowersTotal: newFollowers.length,
    youUnfollowedTotal: youUnfollowed.length,
    youNewlyFollowedTotal: youNewlyFollowed.length,
    olderFollowersCount: olderFollowers.length,
    newerFollowersCount: newerFollowers.length,
    olderFollowingCount: olderFollowing.length,
    newerFollowingCount: newerFollowing.length,
  };
}

/**
 * Build Results-compatible payload for compare mode.
 * @param {ReturnType<compareExportSnapshots>} diff
 * @param {object} sourceMeta
 */
export function buildCompareResultsPayload(diff, sourceMeta = {}) {
  return {
    total: diff.unfollowedYouTotal,
    notFollowingBack: diff.unfollowedYou,
    youDontFollowBackTotal: diff.youNewlyFollowedTotal,
    youDontFollowBack: diff.youNewlyFollowed,
    unfollowedYou: diff.unfollowedYou,
    newFollowers: diff.newFollowers,
    youUnfollowed: diff.youUnfollowed,
    youNewlyFollowed: diff.youNewlyFollowed,
    unfollowedYouTotal: diff.unfollowedYouTotal,
    newFollowersTotal: diff.newFollowersTotal,
    youUnfollowedTotal: diff.youUnfollowedTotal,
    youNewlyFollowedTotal: diff.youNewlyFollowedTotal,
    mutualsTotal: 0,
    mutuals: [],
    compareDiff: diff,
    rawFollowersCount: diff.newerFollowersCount,
    rawFollowingCount: diff.newerFollowingCount,
    verifyRan: false,
    verifyFollowersRan: false,
    reconcileStatus: 'skipped',
    reconcileSkipReason: 'compare_mode',
    sourceMeta: { mode: 'compare', ...sourceMeta },
    diagnostics: {},
    appliedSort: '',
  };
}
