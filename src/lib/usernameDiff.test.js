import { describe, it, expect } from 'vitest';
import { diffFollowerSnapshot } from './usernameDiff.js';

describe('diffFollowerSnapshot', () => {
  it('detects unfollowers and new followers', () => {
    const diff = diffFollowerSnapshot(
      ['alice', 'bob'],
      [{ value: 'alice' }, { value: 'carol' }],
    );
    expect(diff.unfollowedYou.map((u) => u.value)).toEqual(['bob']);
    expect(diff.newFollowers.map((u) => u.value)).toEqual(['carol']);
  });

  it('returns empty diff for identical sets', () => {
    const followers = [{ value: 'a' }, { value: 'b' }];
    const diff = diffFollowerSnapshot(['a', 'b'], followers);
    expect(diff.unfollowedYou).toHaveLength(0);
    expect(diff.newFollowers).toHaveLength(0);
  });
});
