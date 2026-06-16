import { describe, it, expect } from 'vitest';
import {
  extractUsers,
  extractUsersWithStats,
  dedupeByUsername,
  dedupeByUsernameWithStats,
  computeNotFollowingBack,
  computeYouDontFollowBack,
  computeMutuals,
  applySort,
} from './igData.js';
import {
  detectFollowerFileGaps,
  explainInstagramDelta,
  buildExportDiagnostics,
} from './exportDiagnostics.js';
import { filterUnavailableFollowing } from './verifyInactive.js';

describe('extractUsers', () => {
  it('extracts from followers array format', () => {
    const json = [
      {
        string_list_data: [{ value: 'user1', href: 'https://www.instagram.com/user1', timestamp: 1000 }],
      },
      {
        string_list_data: [{ value: 'user2', href: 'https://www.instagram.com/user2', timestamp: 2000 }],
      },
    ];
    const result = extractUsers(json);
    expect(result).toHaveLength(2);
    expect(result[0].value).toBe('user1');
    expect(result[1].value).toBe('user2');
  });

  it('extracts from following object format', () => {
    const json = {
      relationships_following: [
        { title: 'alice', string_list_data: [{ href: 'https://www.instagram.com/_u/alice', timestamp: 1000 }] },
        { title: 'bob', string_list_data: [{ href: 'https://www.instagram.com/_u/bob', timestamp: 2000 }] },
      ],
    };
    const result = extractUsers(json);
    expect(result).toHaveLength(2);
    expect(result[0].value).toBe('alice');
    expect(result[1].value).toBe('bob');
  });

  it('throws on empty array', () => {
    expect(() => extractUsers([])).toThrow();
  });

  it('throws on null', () => {
    expect(() => extractUsers(null)).toThrow();
  });
});

describe('extractUsersWithStats', () => {
  it('reports raw entries and skipped rows', () => {
    const json = [
      { string_list_data: [{ value: 'ok', href: 'https://www.instagram.com/ok' }] },
      { string_list_data: [{ value: '', href: '' }] },
      null,
    ];
    const { users, rawEntries, skipped } = extractUsersWithStats(json);
    expect(users).toHaveLength(1);
    expect(rawEntries).toBe(3);
    expect(skipped).toBe(2);
  });
});

describe('dedupeByUsername', () => {
  it('removes duplicates by normalized username', () => {
    const list = [
      { value: 'user1', href: 'x', timestamp: 0 },
      { value: 'USER1', href: 'y', timestamp: 1 },
      { value: 'user2', href: 'z', timestamp: 2 },
    ];
    const result = dedupeByUsername(list);
    expect(result).toHaveLength(2);
    expect(result[0].value).toBe('user1');
    expect(result[1].value).toBe('user2');
  });

  it('returns empty array unchanged', () => {
    expect(dedupeByUsername([])).toEqual([]);
  });
});

describe('dedupeByUsernameWithStats', () => {
  it('reports removed count', () => {
    const { users, removed } = dedupeByUsernameWithStats([
      { value: 'a' },
      { value: 'A' },
    ]);
    expect(users).toHaveLength(1);
    expect(removed).toBe(1);
  });
});

describe('computeNotFollowingBack', () => {
  it('returns users in following but not in followers', () => {
    const followers = [{ value: 'a' }, { value: 'b' }];
    const following = [{ value: 'a' }, { value: 'b' }, { value: 'c' }];
    const result = computeNotFollowingBack(followers, following);
    expect(result).toHaveLength(1);
    expect(result[0].value).toBe('c');
  });

  it('returns empty when everyone follows back', () => {
    const followers = [{ value: 'a' }, { value: 'b' }];
    const following = [{ value: 'a' }, { value: 'b' }];
    expect(computeNotFollowingBack(followers, following)).toHaveLength(0);
  });
});

describe('computeYouDontFollowBack', () => {
  it('returns users in followers but not in following', () => {
    const followers = [{ value: 'a' }, { value: 'b' }, { value: 'c' }];
    const following = [{ value: 'a' }, { value: 'b' }];
    const result = computeYouDontFollowBack(followers, following);
    expect(result).toHaveLength(1);
    expect(result[0].value).toBe('c');
  });

  it('uses full following so deactivated follows are not listed as youDontFollowBack', () => {
    const followers = [{ value: 'fan' }];
    const following = [{ value: 'fan' }, { value: 'dead' }];
    const verificationResults = { dead: { status: 'unavailable', reason: '404' } };
    const followingForCompare = filterUnavailableFollowing(following, verificationResults);
    expect(computeNotFollowingBack(followers, followingForCompare)).toHaveLength(0);
    expect(computeYouDontFollowBack(followers, following)).toHaveLength(0);
    expect(computeYouDontFollowBack(followers, followingForCompare)).toHaveLength(0);
  });
});

describe('computeMutuals', () => {
  it('returns intersection of followers and following', () => {
    const followers = [{ value: 'a' }, { value: 'b' }, { value: 'c' }];
    const following = [{ value: 'b' }, { value: 'c' }, { value: 'd' }];
    const mutuals = computeMutuals(followers, following);
    expect(mutuals.map((u) => u.value).sort()).toEqual(['b', 'c']);
  });
});

describe('applySort', () => {
  const users = [
    { value: 'zebra', timestamp: 100 },
    { value: 'alpha', timestamp: 300 },
    { value: 'beta', timestamp: 200 },
  ];

  it('sorts asc by username', () => {
    const result = applySort(users, 'asc');
    expect(result.map((u) => u.value)).toEqual(['alpha', 'beta', 'zebra']);
  });

  it('sorts desc by username', () => {
    const result = applySort(users, 'desc');
    expect(result.map((u) => u.value)).toEqual(['zebra', 'beta', 'alpha']);
  });

  it('sorts earliest by timestamp', () => {
    const result = applySort(users, 'earliest');
    expect(result[0].value).toBe('zebra');
  });

  it('sorts latest by timestamp', () => {
    const result = applySort(users, 'latest');
    expect(result[0].value).toBe('alpha');
  });

  it('returns unchanged for empty or invalid sort', () => {
    expect(applySort(users, '')).toEqual(users);
    expect(applySort(users, 'invalid')).toEqual(users);
  });
});

describe('detectFollowerFileGaps', () => {
  it('detects missing indices', () => {
    const result = detectFollowerFileGaps([
      { name: 'followers_1.json' },
      { name: 'followers_3.json' },
    ]);
    expect(result.missing).toEqual([2]);
    expect(result.message).toContain('followers_2.json');
  });

  it('returns no message for contiguous files', () => {
    const result = detectFollowerFileGaps([{ name: 'followers_1.json' }, { name: 'followers_2.json' }]);
    expect(result.message).toBeNull();
  });
});

describe('explainInstagramDelta', () => {
  it('explains higher export count', () => {
    const msg = explainInstagramDelta(400, 390, 'followers');
    expect(msg).toContain('more');
  });

  it('explains lower export count', () => {
    const msg = explainInstagramDelta(380, 400, 'following');
    expect(msg).toContain('fewer');
  });
});

describe('buildExportDiagnostics mathCheck', () => {
  it('mutuals plus notFollowingBack equals followingForCompare length', () => {
    const followers = [{ value: 'a' }, { value: 'b' }, { value: 'x' }];
    const following = [{ value: 'a' }, { value: 'b' }, { value: 'c' }];
    const followingForCompare = following;
    const notFollowingBack = computeNotFollowingBack(followers, followingForCompare);
    const youDontFollowBack = computeYouDontFollowBack(followers, following);
    const mutuals = computeMutuals(followers, followingForCompare);

    const diag = buildExportDiagnostics({
      followers,
      following,
      followingForCompare,
      notFollowingBack,
      youDontFollowBack,
      mutuals,
    });

    expect(diag.mathCheck.followingMathOk).toBe(true);
    expect(diag.mathCheck.followersMathOk).toBe(true);
    expect(diag.mutualsCount).toBe(2);
  });
});
