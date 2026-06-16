/**
 * @param {string} value
 * @returns {number | null}
 */
export function parseIgCountInput(value) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  return Number.isNaN(n) ? null : n;
}

/**
 * @param {{
 *   preview?: { followersCount: number; followingCount: number } | null;
 *   instagramFollowersCount?: string;
 *   instagramFollowingCount?: string;
 *   verifyMode?: string;
 * }} opts
 * @returns {string | null}
 */
export function buildIgCompareHint(opts) {
  const igFollowers = parseIgCountInput(opts.instagramFollowersCount ?? '');
  const igFollowing = parseIgCountInput(opts.instagramFollowingCount ?? '');

  if (igFollowers == null && igFollowing == null) return null;

  const parts = [];
  if (igFollowers != null && igFollowing != null) {
    parts.push(
      `Will compare export to Instagram: ${igFollowers.toLocaleString()} followers · ${igFollowing.toLocaleString()} following`,
    );
  } else if (igFollowers != null) {
    parts.push(`Will compare export to Instagram: ${igFollowers.toLocaleString()} followers`);
  } else {
    parts.push(`Will compare export to Instagram: ${igFollowing.toLocaleString()} following`);
  }

  const preview = opts.preview;
  if (preview) {
    const deltas = [];
    if (igFollowers != null && Math.abs(preview.followersCount - igFollowers) >= 1) {
      deltas.push(`${preview.followersCount.toLocaleString()} followers`);
    }
    if (igFollowing != null && Math.abs(preview.followingCount - igFollowing) >= 1) {
      deltas.push(`${preview.followingCount.toLocaleString()} following`);
    }
    if (deltas.length > 0) {
      parts.push(
        `Export shows ${deltas.join(' and ')} — we'll explain any gap in results.`,
      );
    }
  }

  if (opts.verifyMode === 'export-only') {
    parts.push('Verification skipped — comparison uses export totals only.');
  }

  return parts.join(' ');
}

/**
 * @param {object} data - results payload
 * @returns {{ message: string; variant: 'info' | 'warning' } | null}
 */
export function buildIgMismatchBanner(data) {
  const diag = data?.diagnostics;
  const compare = diag?.instagramCompare;
  if (!compare) return null;

  const hasIgInput =
    data.instagramFollowersCount != null || data.instagramFollowingCount != null;
  if (!hasIgInput) return null;

  const followersDelta = compare.followers?.delta;
  const followingDelta = compare.following?.delta;
  const hasMismatch =
    (followersDelta != null && followersDelta !== 0) ||
    (followingDelta != null && followingDelta !== 0);
  if (!hasMismatch) return null;

  const lines = [];
  if (compare.followers?.explanation) lines.push(compare.followers.explanation);
  if (compare.following?.explanation) lines.push(compare.following.explanation);

  const excluded = compare.following?.likelyExcluded?.length ?? 0;
  if (excluded > 0) {
    lines.unshift(
      `${excluded} account(s) in your export may be excluded from Instagram's following count.`,
    );
  }

  const maxDelta = Math.max(
    Math.abs(followersDelta ?? 0),
    Math.abs(followingDelta ?? 0),
  );

  return {
    message: lines.filter(Boolean).join(' '),
    variant: maxDelta > 5 ? 'warning' : 'info',
  };
}
