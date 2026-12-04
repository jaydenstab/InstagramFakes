import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  usersFromFriendshipV1,
  shouldFallbackToPlaywright,
  API_ERROR,
} from './igApiClient.js';

const tmpDir = path.join(os.tmpdir(), `igchecker-api-test-${process.pid}`);
const storagePath = path.join(tmpDir, 'storage-state.json');

describe('igApiClient', () => {
  it('usersFromFriendshipV1 maps users', () => {
    const users = usersFromFriendshipV1({
      users: [{ username: 'Alice' }, { username: 'bob' }],
      status: 'ok',
    });
    expect(users.map((u) => u.value).sort()).toEqual(['alice', 'bob']);
  });

  it('shouldUseApiFirst respects env', async () => {
    vi.resetModules();
    vi.stubEnv('COLLECT_PLAYWRIGHT_ONLY', '1');
    const mod = await import('./igApiClient.js');
    expect(mod.shouldUseApiFirst()).toBe(false);

    vi.resetModules();
    vi.stubEnv('COLLECT_PLAYWRIGHT_ONLY', '0');
    vi.stubEnv('COLLECT_API_FIRST', '0');
    const mod2 = await import('./igApiClient.js');
    expect(mod2.shouldUseApiFirst()).toBe(false);
    vi.unstubAllEnvs();
  });

  it('shouldFallbackToPlaywright for session errors', () => {
    const err = new Error('expired');
    err.code = API_ERROR.SESSION_EXPIRED;
    expect(shouldFallbackToPlaywright(err)).toBe(true);
    expect(shouldFallbackToPlaywright(new Error('other'))).toBe(false);
  });
});

describe('igApiClient collectViaApi', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    process.env.COLLECT_SESSION_DIR = tmpDir;
    process.env.STORAGE_STATE_PATH = storagePath;
    fs.mkdirSync(tmpDir, { recursive: true });
    fs.writeFileSync(
      storagePath,
      JSON.stringify({
        cookies: [
          { name: 'sessionid', value: 's1' },
          { name: 'csrftoken', value: 'csrf' },
          { name: 'ds_user_id', value: '42' },
        ],
      }),
    );
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.COLLECT_SESSION_DIR;
    delete process.env.STORAGE_STATE_PATH;
    vi.doUnmock('node-fetch');
  });

  it('paginates friendship lists', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          users: [{ username: 'user1' }],
          next_max_id: 'cursor1',
          status: 'ok',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          users: [{ username: 'user2' }],
          status: 'ok',
        }),
      });

    vi.doMock('node-fetch', () => ({ default: fetchMock }));

    const { collectViaApi } = await import('./igApiClient.js');
    const result = await collectViaApi('followers', {
      onFollowersProgress: () => {},
    });

    expect(result.followers.map((u) => u.value).sort()).toEqual(['user1', 'user2']);
    expect(fetchMock.mock.calls.length).toBe(2);
    vi.doUnmock('node-fetch');
  });
});
