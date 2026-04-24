import { describe, it, expect } from 'vitest';
import {
  annotateUsersWithStatus,
  computeValidationSummary,
  mergeVerificationResults,
  filterUnavailableFollowing,
} from './verifyInactive.js';
import { computeNotFollowingBack } from './igData.js';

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
