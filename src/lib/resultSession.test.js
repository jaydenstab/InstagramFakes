import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  saveResultSession,
  loadResultSession,
  clearResultSession,
  RESULTS_KEY,
  META_KEY,
  SCHEMA_VERSION,
  MAX_BYTES,
  TTL_MS,
  formatRelativeDate,
} from './resultSession.js';

function makePayload(overrides = {}) {
  return {
    total: 2,
    notFollowingBack: [{ value: 'alice' }, { value: 'bob' }],
    youDontFollowBackTotal: 0,
    youDontFollowBack: [],
    mutualsTotal: 1,
    mutuals: [{ value: 'carol' }],
    rawFollowersCount: 3,
    rawFollowingCount: 3,
    sourceMeta: { mode: 'export', followerFileCount: 1 },
    appliedSort: '',
    ...overrides,
  };
}

describe('resultSession', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('saves and loads a full session', async () => {
    const data = makePayload();
    const { saved, partial } = await saveResultSession(data);
    expect(saved).toBe(true);
    expect(partial).toBe(false);

    const loaded = loadResultSession();
    expect(loaded).not.toBeNull();
    expect(loaded.partial).toBe(false);
    expect(loaded.data.total).toBe(2);
    expect(loaded.data.notFollowingBack).toHaveLength(2);
  });

  it('clears corrupt JSON and returns null', () => {
    localStorage.setItem(RESULTS_KEY, '{not json');
    localStorage.setItem(META_KEY, JSON.stringify({ date: new Date().toISOString() }));
    expect(loadResultSession()).toBeNull();
    expect(localStorage.getItem(RESULTS_KEY)).toBeNull();
  });

  it('returns null for expired sessions', async () => {
    const data = makePayload();
    await saveResultSession(data);
    const envelope = JSON.parse(localStorage.getItem(RESULTS_KEY));
    envelope.savedAt = new Date(Date.now() - TTL_MS - 1000).toISOString();
    localStorage.setItem(RESULTS_KEY, JSON.stringify(envelope));
    expect(loadResultSession()).toBeNull();
  });

  it('returns partial metadata when payload exceeds size limit', async () => {
    const hugeList = Array.from({ length: 5000 }, (_, i) => ({ value: `user_${i}` }));
    const data = makePayload({ notFollowingBack: hugeList, total: hugeList.length });
    const serialized = JSON.stringify({ version: SCHEMA_VERSION, savedAt: new Date().toISOString(), data });
    if (serialized.length <= MAX_BYTES) {
      vi.spyOn(JSON, 'stringify').mockImplementationOnce(() => 'x'.repeat(MAX_BYTES + 1));
    }

    const { partial } = await saveResultSession(data);
    expect(partial).toBe(true);

    const loaded = loadResultSession();
    expect(loaded?.partial).toBe(true);
    expect(loaded?.data).toBeNull();
    expect(loaded?.metadata?.notFollowingBackCount).toBe(hugeList.length);
  });

  it('clearResultSession removes stored keys', () => {
    saveResultSession(makePayload());
    clearResultSession();
    expect(localStorage.getItem(RESULTS_KEY)).toBeNull();
    expect(localStorage.getItem(META_KEY)).toBeNull();
  });

  it('formatRelativeDate handles recent dates', () => {
    expect(formatRelativeDate(new Date().toISOString())).toBe('today');
  });
});
