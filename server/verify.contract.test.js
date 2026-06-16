import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const PORT = 3099;
const BASE = `http://127.0.0.1:${PORT}`;

/** @type {import('child_process').ChildProcess|null} */
let serverProc = null;

async function waitForHealth(maxMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const res = await fetch(`${BASE}/health`);
      if (res.ok) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Verify server did not start');
}

beforeAll(async () => {
  serverProc = spawn(process.execPath, ['server/verify.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(PORT), VERIFY_MOCK: '1' },
    stdio: 'pipe',
  });
  await waitForHealth();
}, 15000);

afterAll(async () => {
  if (serverProc && !serverProc.killed) {
    serverProc.kill('SIGTERM');
  }
});

describe('verify API contract', () => {
  it('GET /health returns ok', async () => {
    const res = await fetch(`${BASE}/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
  });

  it('POST /verify-usernames returns status map', async () => {
    const res = await fetch(`${BASE}/verify-usernames`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usernames: ['laylayhh.h', 'someone_active'] }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body['laylayhh.h']?.status).toBe('unavailable');
    expect(body['someone_active']?.status).toBe('active');
  });

  it('POST empty usernames returns 400', async () => {
    const res = await fetch(`${BASE}/verify-usernames`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usernames: [] }),
    });
    expect(res.status).toBe(400);
  });

  it('POST oversized batch returns 413', async () => {
    const usernames = Array.from({ length: 21 }, (_, i) => `user${i}`);
    const res = await fetch(`${BASE}/verify-usernames`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usernames }),
    });
    expect(res.status).toBe(413);
  });
});
