import { describe, it, expect } from 'vitest';
import { compareExportSnapshots } from './compareExports.js';

describe('compareExportSnapshots', () => {
  it('detects unfollowers and new followers', () => {
    const diff = compareExportSnapshots({
      older: {
        followers: [{ value: 'a' }, { value: 'b' }],
        following: [{ value: 'x' }],
      },
      newer: {
        followers: [{ value: 'a' }, { value: 'c' }],
        following: [{ value: 'x' }, { value: 'y' }],
      },
    });
    expect(diff.unfollowedYou.map((u) => u.value)).toEqual(['b']);
    expect(diff.newFollowers.map((u) => u.value)).toEqual(['c']);
    expect(diff.youNewlyFollowed.map((u) => u.value)).toEqual(['y']);
    expect(diff.youUnfollowed.map((u) => u.value)).toEqual([]);
  });

  it('returns empty diff for identical lists', () => {
    const lists = { followers: [{ value: 'a' }], following: [{ value: 'b' }] };
    const diff = compareExportSnapshots({ older: lists, newer: lists });
    expect(diff.unfollowedYouTotal).toBe(0);
    expect(diff.newFollowersTotal).toBe(0);
  });
});
