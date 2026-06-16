import { describe, it, expect } from 'vitest';
import { formatResultsSummary } from './formatResultsSummary.js';

describe('formatResultsSummary', () => {
  it('formats export results', () => {
    const text = formatResultsSummary({
      total: 5,
      youDontFollowBackTotal: 2,
      mutualsTotal: 10,
      rawFollowersCount: 100,
      rawFollowingCount: 95,
      followerFileCount: 1,
      exportDate: '2026-06-01',
      sourceMeta: { mode: 'export' },
      reconcileStatus: 'skipped',
    });
    expect(text).toContain('Not following back: 5');
    expect(text).toContain('Source: Export');
  });

  it('notes reconcile in progress', () => {
    const text = formatResultsSummary({
      total: 0,
      youDontFollowBackTotal: 0,
      mutualsTotal: 0,
      rawFollowersCount: 1,
      rawFollowingCount: 2,
      sourceMeta: { mode: 'export' },
      reconcileStatus: 'running',
    });
    expect(text).toContain('Alignment with Instagram in progress');
  });

  it('uses adjusted following when reconcile complete', () => {
    const text = formatResultsSummary({
      total: 1,
      youDontFollowBackTotal: 0,
      mutualsTotal: 0,
      rawFollowersCount: 10,
      rawFollowingCount: 20,
      adjustedFollowingCount: 18,
      verifyRan: true,
      sourceMeta: { mode: 'export' },
      reconcileStatus: 'complete',
    });
    expect(text).toContain('Following: 18');
  });

  it('formats compare mode with four diffs', () => {
    const text = formatResultsSummary({
      sourceMeta: { mode: 'compare' },
      unfollowedYouTotal: 2,
      newFollowersTotal: 1,
      youUnfollowedTotal: 3,
      youNewlyFollowedTotal: 4,
      rawFollowersCount: 10,
      rawFollowingCount: 20,
      reconcileStatus: 'skipped',
    });
    expect(text).toContain('Unfollowed you: 2');
    expect(text).toContain('You unfollowed: 3');
    expect(text).toContain('Compare exports');
  });

  it('includes unfollow since last check', () => {
    const text = formatResultsSummary({
      total: 1,
      youDontFollowBackTotal: 0,
      mutualsTotal: 0,
      rawFollowersCount: 10,
      rawFollowingCount: 10,
      sourceMeta: { mode: 'export' },
      reconcileStatus: 'skipped',
      unfollowSinceLastCheck: {
        isFirstRun: false,
        unfollowedYouTotal: 2,
        newFollowersTotal: 1,
        since: '2026-06-01T00:00:00.000Z',
      },
    });
    expect(text).toContain('Unfollowed since last check: 2');
  });
});
