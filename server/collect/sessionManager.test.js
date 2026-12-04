import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';

const tmpDir = path.join(os.tmpdir(), `igchecker-session-test-${process.pid}`);
const storagePath = path.join(tmpDir, 'storage-state.json');

describe('sessionManager checkSessionLoggedIn', () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.COLLECT_SESSION_DIR = tmpDir;
    process.env.STORAGE_STATE_PATH = storagePath;
    fs.mkdirSync(tmpDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.COLLECT_SESSION_DIR;
    delete process.env.STORAGE_STATE_PATH;
  });

  it('returns true from storage-state.json without launching a browser', async () => {
    fs.writeFileSync(
      storagePath,
      JSON.stringify({
        cookies: [{ name: 'sessionid', value: 'sess', domain: '.instagram.com' }],
      }),
    );

    const { checkSessionLoggedIn } = await import('./sessionManager.js');
    await expect(checkSessionLoggedIn()).resolves.toBe(true);
  });

  it('returns false when no session on disk and no live context', async () => {
    vi.doMock('playwright', () => ({
      chromium: {
        launchPersistentContext: vi.fn().mockRejectedValue(new Error('no browser in unit test')),
      },
    }));
    const { checkSessionLoggedIn } = await import('./sessionManager.js');
    const result = await checkSessionLoggedIn();
    expect(result).toBe(false);
    vi.doUnmock('playwright');
  });
});

describe('sessionManager activeOperation', () => {
  it('tracks login and collect operations', async () => {
    const { getActiveOperation, setActiveOperation } = await import('./sessionManager.js');
    expect(getActiveOperation()).toBe('none');
    setActiveOperation('login');
    expect(getActiveOperation()).toBe('login');
    setActiveOperation('collect');
    expect(getActiveOperation()).toBe('collect');
    setActiveOperation('none');
    expect(getActiveOperation()).toBe('none');
  });
});
