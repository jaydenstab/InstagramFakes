#!/usr/bin/env node
/**
 * Start verify-server and Vite dev server together.
 * Usage: npm run dev:full [-- --open]
 */
import { spawn, execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const VERIFY_PORT = 3001;
const VITE_PORT = 5173;
const openBrowser = process.argv.includes('--open');

const children = [];
const isUnix = process.platform !== 'win32';

function pidsOnPort(port) {
  if (!isUnix) return [];
  try {
    const out = execSync(`lsof -ti :${port}`, { encoding: 'utf8' }).trim();
    if (!out) return [];
    return out.split('\n').filter(Boolean).map((p) => Number(p));
  } catch {
    return [];
  }
}

function processCmdline(pid) {
  if (!isUnix) return '';
  try {
    return execSync(`ps -p ${pid} -o command=`, { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

function shouldKillPid(pid, port, label) {
  const cmd = processCmdline(pid);
  if (!cmd) return false;
  if (port === VERIFY_PORT) {
    return cmd.includes('verify.js') || cmd.includes('verify-server');
  }
  if (port === VITE_PORT) {
    return cmd.includes('vite') || label === 'vite';
  }
  return false;
}

function freePort(port, label) {
  if (!isUnix) {
    console.warn(`[dev:full] Skipping port cleanup on ${process.platform} — free port ${port} manually if needed.`);
    return;
  }
  const pids = pidsOnPort(port).filter((pid) => shouldKillPid(pid, port, label));
  if (pids.length === 0) return;
  console.log(`[dev:full] Freeing port ${port} (${label}) — stopping PID(s): ${pids.join(', ')}`);
  for (const pid of pids) {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      /* already gone */
    }
  }
  execSync('sleep 0.5');
  for (const pid of pidsOnPort(port).filter((pid) => shouldKillPid(pid, port, label))) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      /* ignore */
    }
  }
}

async function waitForHealth(maxMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${VERIFY_PORT}/health`);
      if (res.ok) return true;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}

function spawnProc(label, command, args) {
  const child = spawn(command, args, {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  });
  child.on('exit', (code, signal) => {
    if (signal) {
      console.log(`[dev:full] ${label} stopped (${signal})`);
    } else if (code !== 0 && code != null) {
      console.error(`[dev:full] ${label} exited with code ${code}`);
    }
    shutdown(code ?? 1);
  });
  children.push(child);
  return child;
}

let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(code), 300);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

freePort(VERIFY_PORT, 'verify-server');
freePort(VITE_PORT, 'vite');

console.log('[dev:full] Starting verify-server (port 3001) and Vite (port 5173)…');
console.log('[dev:full] Press Ctrl+C to stop both.\n');

spawnProc('verify-server', process.execPath, ['server/verify.js']);
spawnProc('vite', process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js')]);

waitForHealth().then((ok) => {
  if (ok) {
    console.log('\n[dev:full] Ready — verify: http://localhost:3001/health · app: http://localhost:5173/\n');
    if (openBrowser && isUnix) {
      spawn('open', ['http://localhost:5173/'], { stdio: 'ignore' });
    }
  } else {
    console.warn('[dev:full] Warning: verify server health check timed out (port 3001).');
  }
});
