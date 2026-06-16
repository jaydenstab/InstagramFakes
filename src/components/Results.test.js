/**
 * Tests for Results data flow: raw count preserved, only unavailable subtracted,
 * unknown accounts remain included. Logic is validated via the data shape
 * that Results receives from the analysis pipeline.
 */
import { describe, it, expect } from 'vitest';
import { computeValidationSummary } from '../lib/verifyInactive.js';

describe('Results data flow', () => {
  it('preserves raw count and only subtracts confirmed unavailable', () => {
    const following = [
      { value: 'a' },
      { value: 'b' },
      { value: 'c' },
      { value: 'd' },
    ];
    const verificationResults = {
      a: { status: 'active' },
      b: { status: 'unavailable', reason: '404' },
      c: { status: 'unknown', reason: 'login_wall' },
      d: { status: 'unavailable', reason: '404' },
    };
    const summary = computeValidationSummary(following, verificationResults);
    const rawFollowingCount = following.length;
    const adjustedFollowingCount = rawFollowingCount - summary.unavailableCount;

    expect(rawFollowingCount).toBe(4);
    expect(summary.unavailableCount).toBe(2);
    expect(summary.unknownCount).toBe(1);
    expect(adjustedFollowingCount).toBe(2);
  });

  it('keeps unknown accounts in main count', () => {
    const following = [{ value: 'x' }];
    const verificationResults = { x: { status: 'unknown', reason: 'timeout' } };
    const summary = computeValidationSummary(following, verificationResults);
    const adjustedFollowingCount = following.length - summary.unavailableCount;

    expect(summary.unavailableCount).toBe(0);
    expect(summary.unknownCount).toBe(1);
    expect(adjustedFollowingCount).toBe(1);
  });

  it('returns raw count when verification fails', () => {
    const following = [{ value: 'a' }, { value: 'b' }];
    const verificationResults = {};
    const summary = computeValidationSummary(following, verificationResults);
    const adjustedFollowingCount = following.length - summary.unavailableCount;

    expect(summary.unavailableCount).toBe(0);
    expect(summary.unknownCount).toBe(0);
    expect(adjustedFollowingCount).toBe(2);
  });
});
