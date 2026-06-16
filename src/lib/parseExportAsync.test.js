import { describe, it, expect } from 'vitest';
import { extractUsersWithStats, dedupeByUsernameWithStats } from './igData.js';

describe('parseExport main-thread path', () => {
  it('merges multiple follower files and dedupes', () => {
    const file1 = [{ string_list_data: [{ value: 'alice', href: 'https://instagram.com/alice/', timestamp: 1 }] }];
    const file2 = [{ string_list_data: [{ value: 'bob', href: 'https://instagram.com/bob/', timestamp: 2 }] }];
    const following = {
      relationships_following: [{ title: 'alice', string_list_data: [{ href: 'https://instagram.com/_u/alice' }] }],
    };

    const f1 = extractUsersWithStats(file1).users;
    const f2 = extractUsersWithStats(file2).users;
    const { users: followers, removed } = dedupeByUsernameWithStats([...f1, ...f2]);
    const { users: followingUsers } = dedupeByUsernameWithStats(extractUsersWithStats(following).users);

    expect(followers.map((u) => u.value).sort()).toEqual(['alice', 'bob']);
    expect(removed).toBe(0);
    expect(followingUsers).toHaveLength(1);
    expect(followingUsers[0].value).toBe('alice');
  });
});
