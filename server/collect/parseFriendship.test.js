import { describe, it, expect } from 'vitest';
import { parseFriendshipResponse, dedupeUsers, normalizeUsername } from './parseFriendship.js';
import { createJobStore } from './jobStore.js';

const FIXTURE = {
  data: {
    user: {
      edge_followed_by: {
        count: 2,
        edges: [
          { node: { username: 'alice', id: '1' } },
          { node: { username: 'bob', id: '2' } },
        ],
      },
    },
  },
};

describe('parseFriendship', () => {
  it('parses edge_followed_by nodes', () => {
    const users = parseFriendshipResponse(FIXTURE);
    expect(users.map((u) => u.value).sort()).toEqual(['alice', 'bob']);
  });

  it('dedupes users', () => {
    const list = [
      { value: 'alice', href: 'x', timestamp: 0 },
      { value: 'ALICE', href: 'y', timestamp: 1 },
    ];
    expect(dedupeUsers(list)).toHaveLength(1);
  });

  it('normalizeUsername lowercases', () => {
    expect(normalizeUsername('@Alice')).toBe('alice');
  });
});

describe('jobStore', () => {
  it('blocks second active job', () => {
    const store = createJobStore();
    store.create();
    expect(() => store.create()).toThrow(/already running/i);
  });

  it('tracks job lifecycle', () => {
    const store = createJobStore();
    const job = store.create();
    store.update(job.id, { phase: 'done' });
    expect(store.get(job.id).phase).toBe('done');
  });
});
