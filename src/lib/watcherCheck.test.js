import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runWatcherCheck, buildWatcherResultsPayload } from './watcherCheck.js';
import * as collectApi from './collectApi.js';
import * as followerSnapshot from './followerSnapshot.js';

vi.mock('./collectApi.js', () => ({
  startCollectJob: vi.fn(),
  waitForCollectJob: vi.fn(),
  fetchCollectResult: vi.fn(),
}));

vi.mock('./followerSnapshot.js', () => ({
  isUnfollowTrackingEnabled: vi.fn(() => true),
  buildUnfollowSinceLastCheck: vi.fn(),
  saveFollowerSnapshot: vi.fn(),
}));

describe('watcherCheck', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    collectApi.startCollectJob.mockResolvedValue({ jobId: 'job-1' });
    collectApi.waitForCollectJob.mockResolvedValue({ phase: 'done' });
    collectApi.fetchCollectResult.mockResolvedValue({
      followers: [{ value: 'alice' }, { value: 'bob' }],
    });
    followerSnapshot.buildUnfollowSinceLastCheck.mockResolvedValue({
      unfollowedYou: [{ value: 'ghost' }],
      isFirstRun: false,
      unfollowedYouTotal: 1,
    });
    followerSnapshot.saveFollowerSnapshot.mockResolvedValue({});
  });

  it('collects followers only and diffs before saving snapshot', async () => {
    const callOrder = [];
    followerSnapshot.buildUnfollowSinceLastCheck.mockImplementation(async () => {
      callOrder.push('diff');
      return {
        unfollowedYou: [{ value: 'ghost' }],
        isFirstRun: false,
        unfollowedYouTotal: 1,
      };
    });
    followerSnapshot.saveFollowerSnapshot.mockImplementation(async () => {
      callOrder.push('save');
      return {};
    });

    const result = await runWatcherCheck();

    expect(collectApi.startCollectJob).toHaveBeenCalledWith('followers');
    expect(callOrder).toEqual(['diff', 'save']);
    expect(result.followersCount).toBe(2);
    expect(result.unfollowSinceLastCheck.unfollowedYouTotal).toBe(1);
  });

  it('buildWatcherResultsPayload maps watcher output for Results', () => {
    const payload = buildWatcherResultsPayload({
      followersCount: 100,
      unfollowSinceLastCheck: { unfollowedYouTotal: 2, isFirstRun: false },
    });
    expect(payload.sourceMeta.watcherOnly).toBe(true);
    expect(payload.unfollowSinceLastCheck.unfollowedYouTotal).toBe(2);
    expect(payload.reconcileStatus).toBe('skipped');
  });

  it('skips when tracking disabled', async () => {
    followerSnapshot.isUnfollowTrackingEnabled.mockReturnValue(false);
    const result = await runWatcherCheck();
    expect(result.skipped).toBe(true);
    expect(collectApi.startCollectJob).not.toHaveBeenCalled();
  });
});
