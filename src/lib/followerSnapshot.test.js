import { describe, it, expect, vi, beforeEach } from 'vitest';
import { diffFollowerSnapshot } from './usernameDiff.js';
import {
  buildUnfollowSinceLastCheck,
  isUnfollowTrackingEnabled,
  setUnfollowTrackingEnabled,
} from './followerSnapshot.js';
import { loadSnapshotFromDb } from './resultSessionDb.js';

vi.mock('./resultSessionDb.js', () => ({
  saveSnapshotToDb: vi.fn().mockResolvedValue(true),
  loadSnapshotFromDb: vi.fn(),
  clearSnapshotDb: vi.fn(),
}));

describe('followerSnapshot', () => {
  beforeEach(() => {
    vi.mocked(loadSnapshotFromDb).mockReset();
    setUnfollowTrackingEnabled(true);
  });

  it('returns isFirstRun when no prior snapshot', async () => {
    vi.mocked(loadSnapshotFromDb).mockResolvedValue(null);
    const result = await buildUnfollowSinceLastCheck([{ value: 'a' }], { mode: 'export' });
    expect(result?.isFirstRun).toBe(true);
    expect(result?.unfollowedYouTotal).toBe(0);
  });

  it('diffs against prior snapshot', async () => {
    vi.mocked(loadSnapshotFromDb).mockResolvedValue({
      savedAt: new Date(Date.now() - 86400000).toISOString(),
      followers: ['a', 'b'],
    });
    const result = await buildUnfollowSinceLastCheck(
      [{ value: 'a' }, { value: 'c' }],
      { mode: 'export' },
    );
    expect(result?.isFirstRun).toBe(false);
    expect(result?.unfollowedYouTotal).toBe(1);
    expect(result?.unfollowedYou[0].value).toBe('b');
    expect(result?.newFollowersTotal).toBe(1);
  });

  it('skips compare mode', async () => {
    const result = await buildUnfollowSinceLastCheck([{ value: 'a' }], { mode: 'compare' });
    expect(result).toBeNull();
  });

  it('respects opt-out', () => {
    setUnfollowTrackingEnabled(false);
    expect(isUnfollowTrackingEnabled()).toBe(false);
    setUnfollowTrackingEnabled(true);
    expect(isUnfollowTrackingEnabled()).toBe(true);
  });
});

describe('diffFollowerSnapshot normalization', () => {
  it('normalizes case when diffing', () => {
    const diff = diffFollowerSnapshot(['Alice'], [{ value: 'alice' }]);
    expect(diff.unfollowedYou).toHaveLength(0);
  });
});
