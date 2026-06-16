import { describe, it, expect, vi } from 'vitest';
import {
  annotateUsersWithStatus,
  computeValidationSummary,
  mergeVerificationResults,
  filterUnavailableFollowing,
  formatVerifyNetworkError,
  getVerifyHealthUrl,
  verifyUsernames,
} from './verifyInactive.js';
import { computeNotFollowingBack } from './igData.js';

describe('formatVerifyNetworkError', () => {
  const api = 'http://localhost:3001/verify-usernames';

  it('returns null for unrelated errors', () => {
    expect(formatVerifyNetworkError(new Error('HTTP 500: boom'), api)).toBeNull();
  });

  it('explains mixed content when page is https and API is http', () => {
    const orig = window.location;
    delete window.location;
    window.location = new URL('https://example.github.io/InstagramChecker/');
    try {
      const out = formatVerifyNetworkError(new Error('Failed to fetch'), api);
      expect(out).toContain('HTTPS');
      expect(out).toContain('mixed content');
    } finally {
      window.location = orig;
    }
  });

  it('explains unreachable server for http page and Failed to fetch', () => {
    const orig = window.location;
    delete window.location;
    window.location = new URL('http://127.0.0.1:5173/');
    try {
      const out = formatVerifyNetworkError(new Error('Failed to fetch'), api);
      expect(out).toContain(api);
      expect(out).toContain('Cannot reach');
    } finally {
      window.location = orig;
    }
  });

  it('matches Load failed (Safari)', () => {
    expect(formatVerifyNetworkError(new Error('Load failed'), api)).toContain('Cannot reach');
  });

  it('explains same-origin dev path when API URL is relative', () => {
    const out = formatVerifyNetworkError(new Error('Failed to fetch'), '/verify-usernames');
    expect(out).toContain('/verify-usernames');
    expect(out).toContain('Vite proxies');
  });
});

describe('mergeVerificationResults', () => {
  it('never replaces non-unknown with unknown', () => {
    const prev = { a: { status: 'active' }, b: { status: 'unavailable', reason: '404' } };
    const batch = { a: { status: 'unknown', reason: 'timeout' }, b: { status: 'unknown' } };
    const merged = mergeVerificationResults(prev, batch);
    expect(merged.a.status).toBe('active');
    expect(merged.b.status).toBe('unavailable');
  });

  it('upgrades unknown to active from a later pass', () => {
    const prev = { c: { status: 'unknown', reason: 'login_wall' } };
    const batch = { c: { status: 'active' } };
    const merged = mergeVerificationResults(prev, batch);
    expect(merged.c.status).toBe('active');
  });
});

describe('filterUnavailableFollowing', () => {
  it('excludes unavailable users for follow-back comparison', () => {
    const following = [{ value: 'a' }, { value: 'b' }, { value: 'c' }];
    const followers = [{ value: 'a' }, { value: 'b' }];
    const verificationResults = {
      a: { status: 'active' },
      b: { status: 'unavailable', reason: '404' },
      c: { status: 'active' },
    };
    const filtered = filterUnavailableFollowing(following, verificationResults);
    const notBack = computeNotFollowingBack(followers, filtered);
    expect(filtered.map((u) => u.value).sort()).toEqual(['a', 'c']);
    expect(notBack.map((u) => u.value)).toEqual(['c']);
  });

  it('returns original list when verification is empty', () => {
    const following = [{ value: 'x' }];
    expect(filterUnavailableFollowing(following, {})).toEqual(following);
  });
});

describe('computeValidationSummary', () => {
  it('returns empty details when verification never ran', () => {
    const users = [
      { value: 'user1', href: 'x' },
      { value: 'user2', href: 'y' },
    ];
    const result = computeValidationSummary(users, {});
    expect(result.unavailableCount).toBe(0);
    expect(result.unknownCount).toBe(0);
    expect(result.unavailableDetails).toEqual([]);
    expect(result.unknownDetails).toEqual([]);
  });

  it('returns empty details when verificationResults is null', () => {
    const users = [{ value: 'a' }];
    const result = computeValidationSummary(users, null);
    expect(result.unavailableCount).toBe(0);
    expect(result.unknownCount).toBe(0);
    expect(result.unavailableDetails).toEqual([]);
    expect(result.unknownDetails).toEqual([]);
  });

  it('categorizes unavailable and unknown correctly', () => {
    const users = [
      { value: 'active_user' },
      { value: 'unavailable_user' },
      { value: 'unknown_user' },
    ];
    const verificationResults = {
      active_user: { status: 'active' },
      unavailable_user: { status: 'unavailable', reason: '404' },
      unknown_user: { status: 'unknown', reason: 'login_wall' },
    };
    const result = computeValidationSummary(users, verificationResults);
    expect(result.unavailableCount).toBe(1);
    expect(result.unknownCount).toBe(1);
    expect(result.unavailableDetails).toEqual([{ username: 'unavailable_user', reason: '404' }]);
    expect(result.unknownDetails).toEqual([{ username: 'unknown_user', reason: 'login_wall' }]);
  });

  it('adjusted count formula: only unavailable are subtracted', () => {
    const users = [
      { value: 'a' },
      { value: 'b' },
      { value: 'c' },
      { value: 'd' },
    ];
    const verificationResults = {
      a: { status: 'active' },
      b: { status: 'unavailable', reason: '404' },
      c: { status: 'unknown', reason: 'timeout' },
      d: { status: 'unavailable', reason: 'profile_unavailable_text' },
    };
    const summary = computeValidationSummary(users, verificationResults);
    const rawCount = users.length;
    const adjustedCount = rawCount - summary.unavailableCount;
    expect(adjustedCount).toBe(2);
    expect(summary.unknownCount).toBe(1);
    expect(summary.unavailableCount).toBe(2);
  });
});

describe('annotateUsersWithStatus', () => {
  it('adds availabilityStatus and availabilityReason to each user', () => {
    const users = [{ value: 'alice' }, { value: 'bob' }];
    const verificationResults = {
      alice: { status: 'active' },
      bob: { status: 'unavailable', reason: '404' },
    };
    const result = annotateUsersWithStatus(users, verificationResults);
    expect(result[0].availabilityStatus).toBe('active');
    expect(result[0].availabilityReason).toBeUndefined();
    expect(result[1].availabilityStatus).toBe('unavailable');
    expect(result[1].availabilityReason).toBe('404');
  });

  it('uses unknown when verification results are empty', () => {
    const users = [{ value: 'x' }];
    const result = annotateUsersWithStatus(users, {});
    expect(result[0].availabilityStatus).toBe('unknown');
    expect(result[0].availabilityReason).toBe('not_verified');
  });

  it('normalizes legacy inactive string to unavailable', () => {
    const users = [{ value: 'legacy_user' }];
    const verificationResults = { legacy_user: 'inactive' };
    const result = annotateUsersWithStatus(users, verificationResults);
    expect(result[0].availabilityStatus).toBe('unavailable');
  });

  it('handles mixed object and string payloads', () => {
    const users = [{ value: 'a' }, { value: 'b' }];
    const verificationResults = {
      a: { status: 'active' },
      b: 'inactive',
    };
    const result = annotateUsersWithStatus(users, verificationResults);
    expect(result[0].availabilityStatus).toBe('active');
    expect(result[1].availabilityStatus).toBe('unavailable');
  });

  it('looks up by lowercase key', () => {
    const users = [{ value: 'Alice' }];
    const verificationResults = { alice: { status: 'unavailable', reason: '404' } };
    const result = annotateUsersWithStatus(users, verificationResults);
    expect(result[0].availabilityStatus).toBe('unavailable');
  });
});

describe('getVerifyHealthUrl', () => {
  it('derives /health from same-origin verify path', () => {
    expect(getVerifyHealthUrl()).toMatch(/\/health$/);
  });
});

describe('verifyUsernames early exit', () => {
  it('stops when adjusted count matches instagram count', async () => {
    const fetchMock = vi.fn(async (_url, init) => {
      const body = JSON.parse(init.body);
      const results = {};
      for (const u of body.usernames) {
        results[u] = u === 'ghost' ? { status: 'unavailable', reason: 'empty_profile_shell' } : { status: 'active' };
      }
      return { ok: true, json: async () => results };
    });
    vi.stubGlobal('fetch', fetchMock);

    const merged = await verifyUsernames(['ghost', 'a', 'b', 'c'], undefined, {
      stopWhenAdjustedMatches: { exportCount: 4, instagramCount: 3 },
    });

    expect(merged.ghost.status).toBe('unavailable');
    expect(fetchMock.mock.calls.length).toBe(1);

    vi.unstubAllGlobals();
  });
});

describe('computeValidationSummary with missing usernames', () => {
  it('counts missing keys as unknown with missing_from_response', () => {
    const users = [{ value: 'a' }, { value: 'b' }, { value: 'c' }];
    const verificationResults = { a: { status: 'unavailable', reason: '404' } };
    const result = computeValidationSummary(users, verificationResults);
    expect(result.unavailableCount).toBe(1);
    expect(result.unknownCount).toBe(2);
    expect(result.unavailableDetails).toEqual([{ username: 'a', reason: '404' }]);
    expect(result.unknownDetails).toEqual(
      expect.arrayContaining([
        { username: 'b', reason: 'missing_from_response' },
        { username: 'c', reason: 'missing_from_response' },
      ])
    );
  });
});

describe('verifyUsernames rate limit', () => {
  it('retries once on HTTP 429 using Retry-After', async () => {
    vi.useFakeTimers();
    let callCount = 0;
    const fetchMock = vi.fn(async () => {
      callCount += 1;
      if (callCount === 1) {
        return {
          ok: false,
          status: 429,
          statusText: 'Too Many Requests',
          headers: { get: (name) => (name === 'Retry-After' ? '1' : null) },
          json: async () => ({}),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ alice: { status: 'active' } }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const promise = verifyUsernames(['alice']);
    await vi.advanceTimersByTimeAsync(1000);
    const merged = await promise;

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(merged.alice.status).toBe('active');

    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});
