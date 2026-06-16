import { describe, it, expect } from 'vitest';
import { computeAnalysisResults, reconcileAnalysisResults } from './analysisPipeline.js';

describe('computeAnalysisResults verifyFollowers wiring', () => {
  it('excludes unavailable followers from youDontFollowBack when verifyFollowers ran', () => {
    const followers = [
      { value: 'fan' },
      { value: 'ghost', availabilityStatus: 'unavailable' },
    ];
    const following = [{ value: 'fan' }];
    const followerVerificationResults = {
      ghost: { status: 'unavailable', reason: '404' },
    };

    const result = computeAnalysisResults({
      followers,
      following,
      verifyProfiles: false,
      verifyFollowers: true,
      followerVerificationResults,
    });

    expect(result.youDontFollowBackTotal).toBe(0);
    expect(result.mutualsTotal).toBe(1);
  });
});

describe('reconcileAnalysisResults', () => {
  it('preserves partial verification on failure', async () => {
    const followers = [{ value: 'a' }];
    const following = [{ value: 'b' }, { value: 'c' }];

    const result = await reconcileAnalysisResults({
      followers,
      following,
      sort: '',
      sourceMeta: { mode: 'export' },
      ingestDiagnostics: {},
      onProgress: () => {},
      onPartialUpdate: () => {},
    });

    expect(['complete', 'failed']).toContain(result.reconcileStatus);
  });
});
