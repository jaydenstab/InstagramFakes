#!/usr/bin/env node
/**
 * Start verify-server, collect-server, and Vite dev server together.
 * Usage: npm run dev:live [-- --open]
 */
import { spawn, execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const VERIFY_PORT = 3001;
const COLLECT_PORT = 3002;
const VITE_PORT = 5173;
const openBrowser = process.argv.includes('--open');
const LOG_PREFIX = '[dev:live]';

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
  if (port === COLLECT_PORT) {
    return cmd.includes('collect/index.js') || cmd.includes('collect-server');
  }
  if (port === VITE_PORT) {
    return cmd.includes('vite') || label === 'vite';
  }
  return false;
}

function freePort(port, label) {
  if (!isUnix) {
    console.warn(`${LOG_PREFIX} Skipping port cleanup on ${process.platform} — free port ${port} manually if needed.`);
    return;
  }
  const pids = pidsOnPort(port).filter((pid) => shouldKillPid(pid, port, label));
  if (pids.length === 0) return;
  console.log(`${LOG_PREFIX} Freeing port ${port} (${label}) — stopping PID(s): ${pids.join(', ')}`);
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

async function waitForUrl(url, maxMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const res = await fetch(url);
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
      console.log(`${LOG_PREFIX} ${label} stopped (${signal})`);
    } else if (code !== 0 && code != null) {
      console.error(`${LOG_PREFIX} ${label} exited with code ${code}`);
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
freePort(COLLECT_PORT, 'collect-server');
freePort(VITE_PORT, 'vite');

console.log(`${LOG_PREFIX} Starting verify (3001), collect (3002), and Vite (5173)…`);
console.log(`${LOG_PREFIX} Press Ctrl+C to stop all.\n`);

spawnProc('verify-server', process.execPath, ['server/verify.js']);
spawnProc('collect-server', process.execPath, ['server/collect/index.js']);
spawnProc('vite', process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js')]);

Promise.all([
  waitForUrl(`http://127.0.0.1:${VERIFY_PORT}/health`),
  waitForUrl(`http://127.0.0.1:${COLLECT_PORT}/collect/health`),
]).then(([verifyOk, collectOk]) => {
  if (verifyOk && collectOk) {
    console.log(
      `\n${LOG_PREFIX} Ready — verify: http://localhost:3001/health · collect: http://localhost:3002/collect/health · app: http://localhost:5173/\n`,
    );
    if (openBrowser && isUnix) {
      spawn('open', ['http://localhost:5173/'], { stdio: 'ignore' });
    }
  } else {
    if (!verifyOk) console.warn(`${LOG_PREFIX} Warning: verify health check timed out (port ${VERIFY_PORT}).`);
    if (!collectOk) console.warn(`${LOG_PREFIX} Warning: collect health check timed out (port ${COLLECT_PORT}).`);
  }
});
