import { describe, it, expect } from 'vitest';
import { buildIgCompareHint, buildIgMismatchBanner, parseIgCountInput } from './igCountHint.js';

describe('parseIgCountInput', () => {
  it('returns null for empty or invalid', () => {
    expect(parseIgCountInput('')).toBeNull();
    expect(parseIgCountInput('abc')).toBeNull();
  });

  it('accepts zero', () => {
    expect(parseIgCountInput('0')).toBe(0);
  });
});

describe('buildIgCompareHint', () => {
  it('returns null when no IG counts', () => {
    expect(buildIgCompareHint({})).toBeNull();
  });

  it('builds partial hint for one count', () => {
    expect(buildIgCompareHint({ instagramFollowersCount: '412' })).toContain('412 followers');
  });

  it('appends export delta when preview differs', () => {
    const hint = buildIgCompareHint({
      instagramFollowersCount: '400',
      instagramFollowingCount: '396',
      preview: { followersCount: 412, followingCount: 396 },
    });
    expect(hint).toContain('412 followers');
    expect(hint).toContain('explain any gap');
  });

  it('mentions export-only mode', () => {
    const hint = buildIgCompareHint({
      instagramFollowingCount: '100',
      verifyMode: 'export-only',
    });
    expect(hint).toContain('Verification skipped');
  });
});

describe('buildIgMismatchBanner', () => {
  it('returns null without IG input', () => {
    expect(
      buildIgMismatchBanner({
        diagnostics: { instagramCompare: { followers: { delta: 5 } } },
      }),
    ).toBeNull();
  });

  it('returns warning for large delta', () => {
    const result = buildIgMismatchBanner({
      instagramFollowingCount: 396,
      diagnostics: {
        instagramCompare: {
          followers: { delta: 0, explanation: 'Followers match.' },
          following: { delta: 10, explanation: 'Export has more following.' },
        },
      },
    });
    expect(result?.variant).toBe('warning');
    expect(result?.message).toContain('Export has more following');
  });
});
