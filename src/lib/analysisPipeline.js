// lib/analysisPipeline.js
// Shared follow-back analysis for export and live-collect ingestion paths.

import {
  computeNotFollowingBack,
  computeYouDontFollowBack,
  computeMutuals,
  applySort,
} from './igData.js';
import {
  verifyUsernames,
  annotateUsersWithStatus,
  computeValidationSummary,
  filterUnavailableFollowing,
  VERIFY_USERNAMES_MAX,
  VERIFY_MAX_PASSES,
} from './verifyInactive.js';
import {
  buildExportDiagnostics,
  computeMutualsForCompare,
} from './exportDiagnostics.js';
import { computeEtaSeconds } from './reconcileEta.js';

/**
 * Whether background auto-reconcile should run after instant export results.
 * @param {Object} params
 * @returns {{ run: boolean, skipReason?: string }}
 */
export function shouldAutoReconcile({
  sourceMeta = { mode: 'export' },
  followingCount = 0,
  verifyMode = 'auto',
  serverOk = false,
  serverMessage = null,
}) {
  if (sourceMeta.mode === 'live') {
    return { run: false, skipReason: 'live_mode' };
  }
  if (verifyMode === 'export-only') {
    return { run: false, skipReason: 'export_only' };
  }
  if (followingCount > VERIFY_USERNAMES_MAX) {
    return { run: false, skipReason: 'list_too_large' };
  }
  if (!serverOk) {
    const isMixedContent =
      serverMessage?.includes('mixed content') || serverMessage?.includes('HTTPS');
    return { run: false, skipReason: isMixedContent ? 'mixed_content' : 'server_offline' };
  }
  return { run: true };
}

async function runVerification(users, progressBase, progressSpan, label, onProgress, verifyOptions = {}) {
  const usernames = users.map((u) => u.value);
  return verifyUsernames(
    usernames,
    (info) => {
      const frac =
        (info.pass - 1) / VERIFY_MAX_PASSES +
        (info.current / Math.max(info.total, 1)) / VERIFY_MAX_PASSES;
      const pct = progressBase + Math.round(frac * progressSpan);
      const etaSeconds = computeEtaSeconds(info);
      onProgress?.({
        percent: Math.min(pct, progressBase + progressSpan),
        label: `${label}: Pass ${info.pass}/${VERIFY_MAX_PASSES} — ${info.unknownsRemaining} uncertain remaining`,
        pass: info.pass,
        passTotal: info.passTotal,
        current: info.current,
        total: info.total,
        unknownsRemaining: info.unknownsRemaining,
        etaSeconds,
        unavailableAdded: info.unavailableAdded,
      });
    },
    verifyOptions,
  );
}

/**
 * Pure compute: diffs, diagnostics, and Results payload from parsed lists.
 * @param {Object} params
 * @returns {Object}
 */
export function computeAnalysisResults({
  followers,
  following: followingInput,
  sort = '',
  verifyProfiles = false,
  verifyFollowers = false,
  followingVerificationResults = {},
  followerVerificationResults = {},
  sourceMeta = { mode: 'export' },
  ingestDiagnostics = {},
  instagramFollowersCount = null,
  instagramFollowingCount = null,
  reconcileStatus = 'none',
  reconcileSkipReason = null,
  reconcileError = null,
}) {
  let following = [...followingInput];

  following = annotateUsersWithStatus(following, followingVerificationResults);
  const followersAnnotated = annotateUsersWithStatus(followers, followerVerificationResults);

  const followingForCompare = filterUnavailableFollowing(following, followingVerificationResults);
  const followersForCompare = filterUnavailableFollowing(followersAnnotated, followerVerificationResults);

  const verifyRan = Object.keys(followingVerificationResults).length > 0;
  const verifyFollowersRan = Object.keys(followerVerificationResults).length > 0;

  const followersForDiff = verifyFollowersRan ? followersForCompare : followers;
  const followingForDiff = verifyRan ? followingForCompare : following;

  let notFollowingBack = computeNotFollowingBack(followersForDiff, followingForDiff);
  let youDontFollowBack = computeYouDontFollowBack(followersForDiff, following);
  const mutuals = computeMutuals(followersForDiff, followingForDiff);
  const mutualsForCompare = computeMutualsForCompare(followersForDiff, followingForDiff);

  notFollowingBack = applySort(notFollowingBack, sort);
  youDontFollowBack = applySort(youDontFollowBack, sort);
  const mutualsSorted = applySort(mutuals, sort);

  const rawFollowersCount = followers.length;
  const rawFollowingCount = following.length;
  const followingValidationSummary = computeValidationSummary(following, followingVerificationResults);
  const followerValidationSummary = computeValidationSummary(followersAnnotated, followerVerificationResults);
  const adjustedFollowingCount = rawFollowingCount - followingValidationSummary.unavailableCount;
  const adjustedFollowersCount = rawFollowersCount - followerValidationSummary.unavailableCount;

  const diagnostics = buildExportDiagnostics({
    ...ingestDiagnostics,
    followers,
    following,
    followingForCompare,
    followersForCompare,
    notFollowingBack,
    youDontFollowBack,
    mutuals: mutualsForCompare,
    instagramFollowersCount,
    instagramFollowingCount,
    exportDate: sourceMeta.exportDate || null,
    sourceMeta,
    collectionStats: ingestDiagnostics.collectionStats || null,
    followingValidationSummary: verifyRan ? followingValidationSummary : null,
  });

  return {
    total: notFollowingBack.length,
    notFollowingBack,
    youDontFollowBackTotal: youDontFollowBack.length,
    youDontFollowBack,
    mutualsTotal: mutuals.length,
    mutuals: mutualsSorted,
    followersCount: verifyFollowersRan && verifyProfiles ? adjustedFollowersCount : rawFollowersCount,
    followingCount: verifyRan && verifyProfiles ? adjustedFollowingCount : rawFollowingCount,
    rawFollowersCount,
    rawFollowingCount,
    adjustedFollowingCount,
    adjustedFollowersCount,
    validationSummary: followingValidationSummary,
    followerValidationSummary,
    unavailableAccounts: followingValidationSummary.unavailableDetails,
    unknownAccounts: followingValidationSummary.unknownDetails,
    unavailableFollowerAccounts: followerValidationSummary.unavailableDetails,
    unknownFollowerAccounts: followerValidationSummary.unknownDetails,
    diagnostics,
    exportDate: sourceMeta.exportDate || null,
    instagramFollowersCount,
    instagramFollowingCount,
    verifyRan,
    verifyFollowersRan,
    followerFileCount: sourceMeta.followerFileCount ?? 0,
    sourceMeta,
    collectionStats: ingestDiagnostics.collectionStats || null,
    appliedSort: sort,
    reconcileStatus,
    reconcileSkipReason,
    reconcileError,
  };
}

function assertNonEmptyLists(followers, followingInput, sourceMeta) {
  if (!followers?.length) {
    throw new Error(
      sourceMeta.mode === 'live'
        ? 'No followers were collected. Try logging in again or use export upload.'
        : 'Could not extract followers from the uploaded file. Expected format: followers_1.json (array format)',
    );
  }
  if (!followingInput?.length) {
    throw new Error(
      sourceMeta.mode === 'live'
        ? 'No following accounts were collected. Try logging in again or use export upload.'
        : 'Could not extract following from the uploaded file. Expected format: following.json (object with relationships_following key)',
    );
  }
}

/**
 * Run verification (blocking), then compute results. Used by live-collect and CLI scripts.
 * @param {Object} params
 * @returns {Promise<Object>}
 */
export async function runAnalysisPipeline({
  followers,
  following: followingInput,
  sort = '',
  verifyProfiles = false,
  verifyFollowers = false,
  onProgress,
  sourceMeta = { mode: 'export' },
  ingestDiagnostics = {},
  instagramFollowersCount = null,
  instagramFollowingCount = null,
  reconcileStatus = 'none',
  reconcileSkipReason = null,
}) {
  assertNonEmptyLists(followers, followingInput, sourceMeta);

  const following = [...followingInput];
  onProgress?.({ percent: 50, label: 'Analyzing…' });

  let followingVerificationResults = {};
  let followerVerificationResults = {};
  const verifyTotal =
    (verifyProfiles ? following.length : 0) + (verifyProfiles && verifyFollowers ? followers.length : 0);

  if (verifyProfiles && verifyTotal > VERIFY_USERNAMES_MAX) {
    throw new Error(
      `Profile verification is limited to ${VERIFY_USERNAMES_MAX.toLocaleString()} accounts per run. ` +
        `You selected ${verifyTotal.toLocaleString()} accounts to verify.`,
    );
  }

  const verifyOptions =
    instagramFollowingCount != null &&
    !Number.isNaN(instagramFollowingCount) &&
    following.length > instagramFollowingCount
      ? { stopWhenAdjustedMatches: { exportCount: following.length, instagramCount: instagramFollowingCount } }
      : {};

  let reconcileError = null;

  if (verifyProfiles) {
    try {
      followingVerificationResults = await runVerification(
        following,
        50,
        verifyFollowers ? 12 : 25,
        'Following',
        onProgress,
        verifyOptions,
      );
      if (verifyFollowers) {
        followerVerificationResults = await runVerification(
          followers,
          62,
          13,
          'Followers',
          onProgress,
        );
      }
    } catch (verifyErr) {
      const msg = verifyErr instanceof Error ? verifyErr.message : String(verifyErr);
      console.warn('[Verify] Skipping verification:', msg);
      reconcileError = msg;
    }
  }

  onProgress?.({ percent: 75, label: 'Computing results…' });

  const data = computeAnalysisResults({
    followers,
    following: followingInput,
    sort,
    verifyProfiles: verifyProfiles && Object.keys(followingVerificationResults).length > 0,
    verifyFollowers: verifyFollowers && Object.keys(followerVerificationResults).length > 0,
    followingVerificationResults,
    followerVerificationResults,
    sourceMeta,
    ingestDiagnostics,
    instagramFollowersCount,
    instagramFollowingCount,
    reconcileStatus: verifyProfiles
      ? reconcileError
        ? 'failed'
        : Object.keys(followingVerificationResults).length > 0
          ? 'complete'
          : reconcileStatus
      : reconcileStatus,
    reconcileSkipReason,
    reconcileError,
  });

  onProgress?.({ percent: 100, label: 'Done' });
  return data;
}

/**
 * Background reconcile: verify following (and optionally followers), return updated payload.
 * @param {Object} params
 * @returns {Promise<Object>}
 */
export async function reconcileAnalysisResults({
  baseData,
  followers,
  following,
  sort,
  verifyFollowers = false,
  instagramFollowersCount = null,
  instagramFollowingCount = null,
  sourceMeta,
  ingestDiagnostics,
  onProgress,
  signal,
  onPartialUpdate,
}) {
  const verifyOptions =
    instagramFollowingCount != null &&
    !Number.isNaN(instagramFollowingCount) &&
    following.length > instagramFollowingCount
      ? { stopWhenAdjustedMatches: { exportCount: following.length, instagramCount: instagramFollowingCount } }
      : {};

  let followingVerificationResults = {};
  let followerVerificationResults = {};

  const emitPartial = () => {
    if (!onPartialUpdate) return;
    onPartialUpdate(
      computeAnalysisResults({
        followers,
        following,
        sort,
        verifyProfiles: Object.keys(followingVerificationResults).length > 0,
        verifyFollowers: Object.keys(followerVerificationResults).length > 0,
        followingVerificationResults,
        followerVerificationResults,
        sourceMeta,
        ingestDiagnostics,
        instagramFollowersCount,
        instagramFollowingCount,
        reconcileStatus: 'running',
      }),
    );
  };

  try {
    followingVerificationResults = await runVerification(
      following,
      10,
      verifyFollowers ? 45 : 80,
      'Aligning with Instagram',
      (info) => {
        onProgress?.(info);
        if (info.unavailableAdded?.length) emitPartial();
      },
      { ...verifyOptions, signal },
    );
    if (verifyFollowers) {
      followerVerificationResults = await runVerification(
        followers,
        55,
        35,
        'Verifying followers',
        onProgress,
        { signal },
      );
    }
  } catch (err) {
    if (err?.name === 'AbortError' || signal?.aborted) {
      throw err;
    }
    const msg = err instanceof Error ? err.message : String(err);
    return computeAnalysisResults({
      followers,
      following,
      sort,
      verifyProfiles: false,
      sourceMeta,
      ingestDiagnostics,
      instagramFollowersCount,
      instagramFollowingCount,
      reconcileStatus: 'failed',
      reconcileError: msg,
    });
  }

  return computeAnalysisResults({
    followers,
    following,
    sort,
    verifyProfiles: true,
    verifyFollowers: verifyFollowers && Object.keys(followerVerificationResults).length > 0,
    followingVerificationResults,
    followerVerificationResults,
    sourceMeta,
    ingestDiagnostics,
    instagramFollowersCount,
    instagramFollowingCount,
    reconcileStatus: 'complete',
  });
}
