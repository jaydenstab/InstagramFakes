/**
 * @param {Record<string, unknown>} data
 * @returns {string}
 */
export function formatResultsSummary(data) {
  if (!data) return '';

  const isLive = data.sourceMeta?.mode === 'live';
  const isCompare = data.sourceMeta?.mode === 'compare';
  const reconcileComplete = data.reconcileStatus === 'complete';
  const isReconciling = data.reconcileStatus === 'running';
  const isCancelled = data.reconcileStatus === 'cancelled';
  const showAdjustedFollowing =
    (data.verifyRan || reconcileComplete) && data.adjustedFollowingCount != null;

  const followingCount = showAdjustedFollowing && !isReconciling
    ? data.adjustedFollowingCount
    : data.rawFollowingCount ?? 0;

  let sourceLine;
  if (isLive) {
    const when = data.sourceMeta?.collectedAt
      ? new Date(data.sourceMeta.collectedAt).toLocaleString()
      : 'just now';
    sourceLine = `Source: Live collect · ${when}`;
  } else if (isCompare) {
    sourceLine = 'Source: Compare exports';
  } else {
    const datePart = data.exportDate ? ` · ${data.exportDate}` : '';
    sourceLine = `Source: Export · ${data.followerFileCount ?? 0} file(s)${datePart}`;
  }

  const lines = [
    'Instagram Follow-Back Checker',
    `Not following back: ${data.total ?? 0}`,
    `You don't follow back: ${data.youDontFollowBackTotal ?? 0}`,
    `Mutuals: ${data.mutualsTotal ?? 0}`,
    `Followers: ${(data.rawFollowersCount ?? 0).toLocaleString()} · Following: ${followingCount.toLocaleString()}`,
    sourceLine,
  ];

  if (isCompare) {
    lines[1] = `Unfollowed you: ${data.unfollowedYouTotal ?? data.compareDiff?.unfollowedYouTotal ?? 0}`;
    lines[2] = `New followers: ${data.newFollowersTotal ?? data.compareDiff?.newFollowersTotal ?? 0}`;
    lines[3] = `You unfollowed: ${data.youUnfollowedTotal ?? data.compareDiff?.youUnfollowedTotal ?? 0}`;
    lines.splice(4, 0, `You newly followed: ${data.youNewlyFollowedTotal ?? data.compareDiff?.youNewlyFollowedTotal ?? 0}`);
    lines[5] = `Followers: ${(data.rawFollowersCount ?? 0).toLocaleString()} · Following: ${(data.rawFollowingCount ?? 0).toLocaleString()}`;
    lines[6] = sourceLine;
  }

  const unfollow = data.unfollowSinceLastCheck;
  if (!isCompare && unfollow && !unfollow.isFirstRun) {
    lines.splice(1, 0, `Unfollowed since last check: ${unfollow.unfollowedYouTotal ?? 0}`);
    if ((unfollow.newFollowersTotal ?? 0) > 0) {
      lines.splice(2, 0, `New followers since last check: ${unfollow.newFollowersTotal}`);
    }
  }

  if (isReconciling) {
    lines.push('Alignment with Instagram in progress…');
  } else if (isCancelled) {
    lines.push('Alignment with Instagram was cancelled — counts reflect export.');
  }

  return lines.join('\n');
}
