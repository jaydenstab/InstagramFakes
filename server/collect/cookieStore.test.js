import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';

const tmpDir = path.join(os.tmpdir(), `igchecker-cookie-test-${process.pid}`);
const storagePath = path.join(tmpDir, 'storage-state.json');

describe('cookieStore', () => {
  let cookieStore;

  beforeEach(async () => {
    vi.resetModules();
    process.env.COLLECT_SESSION_DIR = tmpDir;
    process.env.STORAGE_STATE_PATH = storagePath;
    fs.mkdirSync(tmpDir, { recursive: true });
    cookieStore = await import('./cookieStore.js');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.COLLECT_SESSION_DIR;
    delete process.env.STORAGE_STATE_PATH;
  });

  it('hasValidStorageSession is false when file missing', () => {
    expect(cookieStore.hasValidStorageSession()).toBe(false);
  });

  it('hasValidStorageSession is true when sessionid cookie present', () => {
    fs.writeFileSync(
      storagePath,
      JSON.stringify({
        cookies: [
          { name: 'sessionid', value: 'abc123', domain: '.instagram.com' },
          { name: 'csrftoken', value: 'token', domain: '.instagram.com' },
        ],
      }),
    );
    expect(cookieStore.hasValidStorageSession()).toBe(true);
  });

  it('buildAuthFromStorageState returns headers', () => {
    fs.writeFileSync(
      storagePath,
      JSON.stringify({
        cookies: [
          { name: 'sessionid', value: 'abc', domain: '.instagram.com' },
          { name: 'csrftoken', value: 'csrf', domain: '.instagram.com' },
          { name: 'ds_user_id', value: '999', domain: '.instagram.com' },
        ],
      }),
    );
    const auth = cookieStore.buildAuthFromStorageState();
    expect(auth?.csrfToken).toBe('csrf');
    expect(auth?.userId).toBe('999');
    expect(auth?.cookieHeader).toContain('sessionid=abc');
  });
});
