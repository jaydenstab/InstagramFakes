// server/verifyCache.js — persistent JSON cache with per-status TTL and debounced flush
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DEFAULT_PATH = path.join(__dirname, '.cache', 'verify-cache.json');

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

export function createVerifyCache(options = {}) {
  const cachePath = options.cachePath || process.env.VERIFY_CACHE_PATH || DEFAULT_PATH;
  const ttlActive = Number(process.env.VERIFY_TTL_ACTIVE_MS) || 7 * DAY;
  const ttlUnavailable = Number(process.env.VERIFY_TTL_UNAVAILABLE_MS) || 30 * DAY;
  const ttlUnknown = Number(process.env.VERIFY_TTL_UNKNOWN_MS) || 6 * HOUR;

  /** @type {Map<string, { status: string, reason?: string, checkedAt: number }>} */
  const hot = new Map();
  let flushTimer = null;
  let writeCountSinceFlush = 0;
  const FLUSH_EVERY_MS = 5000;
  const FLUSH_EVERY_WRITES = 50;

  function ttlForStatus(status) {
    if (status === 'active') return ttlActive;
    if (status === 'unavailable') return ttlUnavailable;
    return ttlUnknown;
  }

  function load() {
    try {
      const dir = path.dirname(cachePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      if (!fs.existsSync(cachePath)) return;
      const raw = fs.readFileSync(cachePath, 'utf8');
      const data = JSON.parse(raw);
      if (data && typeof data === 'object') {
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === 'object' && v.status && typeof v.checkedAt === 'number') {
            hot.set(k, { status: v.status, reason: v.reason, checkedAt: v.checkedAt });
          }
        }
      }
    } catch (e) {
      console.warn('[VerifyCache] Could not load cache:', e.message);
    }
  }

  function persist() {
    try {
      const dir = path.dirname(cachePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const obj = Object.fromEntries(hot);
      const tmp = `${cachePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(obj), 'utf8');
      fs.renameSync(tmp, cachePath);
    } catch (e) {
      console.warn('[VerifyCache] Could not persist cache:', e.message);
    }
  }

  function scheduleFlush() {
    writeCountSinceFlush++;
    if (writeCountSinceFlush >= FLUSH_EVERY_WRITES) {
      writeCountSinceFlush = 0;
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      persist();
      return;
    }
    if (!flushTimer) {
      flushTimer = setTimeout(() => {
        flushTimer = null;
        writeCountSinceFlush = 0;
        persist();
      }, FLUSH_EVERY_MS);
    }
  }

  function get(key) {
    const k = key.toLowerCase();
    const entry = hot.get(k);
    if (!entry) return null;
    const ttl = ttlForStatus(entry.status);
    if (Date.now() - entry.checkedAt > ttl) {
      hot.delete(k);
      scheduleFlush();
      return null;
    }
    return { ...entry };
  }

  function set(key, entry) {
    const k = key.toLowerCase();
    hot.set(k, {
      status: entry.status,
      reason: entry.reason,
      checkedAt: entry.checkedAt ?? Date.now(),
    });
    scheduleFlush();
  }

  function stats() {
    const now = Date.now();
    const byStatus = { active: 0, unavailable: 0, unknown: 0 };
    let pruned = false;
    for (const [k, e] of [...hot.entries()]) {
      const ttl = ttlForStatus(e.status);
      if (now - e.checkedAt > ttl) {
        hot.delete(k);
        pruned = true;
        continue;
      }
      if (byStatus[e.status] !== undefined) byStatus[e.status]++;
      else byStatus.unknown++;
    }
    if (pruned) scheduleFlush();
    return { size: hot.size, byStatus, cachePath };
  }

  load();

  return { get, set, persist, stats, ttlForStatus };
}
