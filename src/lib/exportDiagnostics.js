// lib/exportDiagnostics.js
// Diagnostics for Instagram export parsing and count reconciliation.

import { computeMutuals } from './igData.js';

const FOLLOWERS_FILE_RE = /followers_(\d+)\.json$/i;

/**
 * Detect gaps in followers_N.json file indices.
 * @param {Array<{ name: string }>|Array<File>|string[]} files
 * @returns {{ indices: number[], missing: number[], message: string|null }}
 */
export function detectFollowerFileGaps(files) {
  const indices = [];
  for (const file of files || []) {
    const name = typeof file === 'string' ? file : file?.name;
    if (!name) continue;
    const match = name.match(FOLLOWERS_FILE_RE);
    if (match) indices.push(Number(match[1]));
  }

  if (indices.length === 0) {
    return { indices: [], missing: [], message: null };
  }

  indices.sort((a, b) => a - b);
  const max = indices[indices.length - 1];
  const present = new Set(indices);
  const missing = [];
  for (let i = 1; i <= max; i += 1) {
    if (!present.has(i)) missing.push(i);
  }

  let message = null;
  if (missing.length > 0) {
    const missingNames = missing.map((n) => `followers_${n}.json`).join(', ');
    message =
      `You uploaded ${indices.map((n) => `followers_${n}.json`).join(', ')} but not ${missingNames}. ` +
      'Follower count may be too low — upload every followers_*.json file from your export.';
  }

  return { indices, missing, message };
}

/**
 * Explain export vs Instagram app count delta.
 * @param {number} exportCount
 * @param {number|null|undefined} instagramCount
 * @param {'followers'|'following'} type
 * @returns {string|null}
 */
export function explainInstagramDelta(exportCount, instagramCount, type) {
  if (instagramCount == null || Number.isNaN(instagramCount)) return null;
  const delta = exportCount - instagramCount;
  if (delta === 0) {
    return `Export matches your Instagram ${type} count.`;
  }
  if (delta > 0) {
    return (
      `Export has ${delta.toLocaleString()} more ${type} than Instagram. ` +
      'Deactivated or deleted accounts often stay in exports but are hidden from your profile count. Re-export or enable verification.'
    );
  }
  return (
    `Export has ${Math.abs(delta).toLocaleString()} fewer ${type} than Instagram. ` +
    'You may be missing export files, or your export is outdated — request a fresh download from Instagram.'
  );
}

/**
 * Build a full diagnostics report after parsing and comparison.
 * @param {Object} params
 * @returns {Object}
 */
export function buildExportDiagnostics({
  followerPerFile = [],
  followingPerFile = null,
  followersDedupRemoved = 0,
  followingDedupRemoved = 0,
  followers = [],
  following = [],
  followingForCompare = [],
  followersForCompare = [],
  notFollowingBack = [],
  youDontFollowBack = [],
  mutuals = [],
  followerFileGaps = { indices: [], missing: [], message: null },
  instagramFollowersCount = null,
  instagramFollowingCount = null,
  exportDate = null,
  sourceMeta = { mode: 'export' },
  collectionStats = null,
  followingValidationSummary = null,
}) {
  const mutualsCount = mutuals.length;
  const followingCompareLen = followingForCompare.length;
  const followersCompareLen = followersForCompare.length || followers.length;

  const mathCheck = {
    mutualsPlusNotFollowingBack: mutualsCount + notFollowingBack.length,
    followingForCompareLength: followingCompareLen,
    followingMathOk: mutualsCount + notFollowingBack.length === followingCompareLen,
    mutualsPlusYouDontFollowBack: mutualsCount + youDontFollowBack.length,
    followersLength: followersCompareLen,
    followersMathOk: mutualsCount + youDontFollowBack.length === followersCompareLen,
  };

  const isLive = sourceMeta?.mode === 'live';
  const countNote = isLive
    ? 'Live collect reads lists directly from Instagram while you are logged in. Counts should match the app unless collection was partial or interrupted.'
    : "Instagram's profile count often excludes deactivated accounts still listed in your export. Re-export or enable verification to align.";

  const followingDelta =
    instagramFollowingCount != null && !Number.isNaN(instagramFollowingCount)
      ? following.length - instagramFollowingCount
      : null;
  const likelyExcludedFollowing =
    followingValidationSummary?.unavailableCount > 0
      ? followingValidationSummary.unavailableDetails
      : followingDelta != null &&
          followingDelta > 0 &&
          followingValidationSummary?.unavailableCount === followingDelta
        ? followingValidationSummary.unavailableDetails
        : [];

  let followingExplanation = explainInstagramDelta(
    following.length,
    instagramFollowingCount,
    'following',
  );
  if (likelyExcludedFollowing.length > 0) {
    followingExplanation +=
      ` Verification identified ${likelyExcludedFollowing.length} account(s) in your export that Instagram likely excludes from your profile count.`;
  }

  return {
    perFile: isLive
      ? null
      : {
          followers: followerPerFile,
          following: followingPerFile,
        },
    dedupRemoved: isLive
      ? null
      : {
          followers: followersDedupRemoved,
          following: followingDedupRemoved,
        },
    followerFileGaps: isLive ? { indices: [], missing: [], message: null } : followerFileGaps,
    collectionStats: isLive ? collectionStats : null,
    sourceMeta,
    mutualsCount,
    mathCheck,
    instagramCompare: {
      followers: {
        export: followers.length,
        instagram: instagramFollowersCount,
        delta:
          instagramFollowersCount != null && !Number.isNaN(instagramFollowersCount)
            ? followers.length - instagramFollowersCount
            : null,
        explanation: explainInstagramDelta(followers.length, instagramFollowersCount, 'followers'),
      },
      following: {
        export: following.length,
        instagram: instagramFollowingCount,
        delta: followingDelta,
        explanation: followingExplanation,
        likelyExcluded: likelyExcludedFollowing,
      },
    },
    exportDate: isLive ? sourceMeta.collectedAt || null : exportDate,
    countNote,
  };
}

/**
 * Compute mutuals using followingForCompare (for not-following-back math) by default.
 * @param {Array} followers
 * @param {Array} followingForCompare
 * @returns {Array}
 */
export function computeMutualsForCompare(followers, followingForCompare) {
  return computeMutuals(followers, followingForCompare);
}
