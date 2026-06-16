import { describe, it, expect, vi } from 'vitest';
import {
  runAnalysisPipeline,
  computeAnalysisResults,
  shouldAutoReconcile,
} from './analysisPipeline.js';

vi.mock('./verifyInactive.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    verifyUsernames: vi.fn(async () => ({})),
  };
});

describe('shouldAutoReconcile', () => {
  it('runs for export mode when server is online and auto mode', () => {
    expect(shouldAutoReconcile({ followingCount: 100, verifyMode: 'auto', serverOk: true })).toEqual({
      run: true,
    });
  });

  it('skips for live mode', () => {
    expect(
      shouldAutoReconcile({
        sourceMeta: { mode: 'live' },
        followingCount: 100,
        verifyMode: 'auto',
        serverOk: true,
      }),
    ).toEqual({ run: false, skipReason: 'live_mode' });
  });

  it('skips for export-only mode', () => {
    expect(
      shouldAutoReconcile({ followingCount: 100, verifyMode: 'export-only', serverOk: true }),
    ).toEqual({ run: false, skipReason: 'export_only' });
  });

  it('skips when server offline', () => {
    expect(
      shouldAutoReconcile({ followingCount: 100, verifyMode: 'auto', serverOk: false }),
    ).toEqual({ run: false, skipReason: 'server_offline' });
  });

  it('skips when list too large', () => {
    expect(
      shouldAutoReconcile({ followingCount: 3000, verifyMode: 'auto', serverOk: true }),
    ).toEqual({ run: false, skipReason: 'list_too_large' });
  });
});

describe('computeAnalysisResults', () => {
  const followers = [{ value: 'a' }, { value: 'b' }, { value: 'c' }];
  const following = [{ value: 'a' }, { value: 'b' }, { value: 'd' }];

  it('returns expected diff lists without verification', () => {
    const data = computeAnalysisResults({
      followers,
      following,
      sourceMeta: { mode: 'export', followerFileCount: 1 },
      ingestDiagnostics: {
        followerPerFile: [{ name: 'followers_1.json', rawEntries: 3, extracted: 3, skipped: 0 }],
        followingPerFile: { name: 'following.json', rawEntries: 3, extracted: 3, skipped: 0 },
        followerFileGaps: { indices: [1], missing: [], message: null },
      },
    });

    expect(data.total).toBe(1);
    expect(data.notFollowingBack[0].value).toBe('d');
    expect(data.reconcileStatus).toBe('none');
  });

  it('excludes unavailable following from not-following-back when verified', () => {
    const data = computeAnalysisResults({
      followers,
      following,
      verifyProfiles: true,
      followingVerificationResults: {
        d: { status: 'unavailable', reason: 'empty_profile_shell' },
      },
      sourceMeta: { mode: 'export' },
      ingestDiagnostics: {},
    });

    expect(data.total).toBe(0);
    expect(data.adjustedFollowingCount).toBe(2);
    expect(data.followingCount).toBe(2);
  });
});

describe('runAnalysisPipeline', () => {
  const followers = [{ value: 'a' }, { value: 'b' }, { value: 'c' }];
  const following = [{ value: 'a' }, { value: 'b' }, { value: 'd' }];

  it('returns expected diff lists for export mode', async () => {
    const data = await runAnalysisPipeline({
      followers,
      following,
      sourceMeta: { mode: 'export', followerFileCount: 1 },
      ingestDiagnostics: {
        followerPerFile: [{ name: 'followers_1.json', rawEntries: 3, extracted: 3, skipped: 0 }],
        followingPerFile: { name: 'following.json', rawEntries: 3, extracted: 3, skipped: 0 },
        followerFileGaps: { indices: [1], missing: [], message: null },
      },
    });

    expect(data.total).toBe(1);
    expect(data.notFollowingBack[0].value).toBe('d');
    expect(data.youDontFollowBackTotal).toBe(1);
    expect(data.mutualsTotal).toBe(2);
    expect(data.sourceMeta.mode).toBe('export');
  });

  it('returns expected diff lists for live mode', async () => {
    const data = await runAnalysisPipeline({
      followers,
      following,
      sourceMeta: { mode: 'live', collectedAt: '2026-06-13T12:00:00.000Z' },
      ingestDiagnostics: {
        collectionStats: { durationMs: 5000, followersFetched: 3, followingFetched: 3, partial: false },
      },
    });

    expect(data.sourceMeta.mode).toBe('live');
    expect(data.collectionStats.followersFetched).toBe(3);
    expect(data.diagnostics.collectionStats).toBeTruthy();
    expect(data.diagnostics.perFile).toBeNull();
  });

  it('throws when followers empty', async () => {
    await expect(
      runAnalysisPipeline({ followers: [], following, sourceMeta: { mode: 'export' } }),
    ).rejects.toThrow(/followers/i);
  });
});
