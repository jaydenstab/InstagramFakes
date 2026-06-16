const DB_NAME = 'igchecker-verify-cache';
const STORE = 'profiles';
const DB_VERSION = 1;

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const TTL_ACTIVE = 7 * DAY;
const TTL_UNAVAILABLE = 30 * DAY;
const TTL_UNKNOWN = 6 * HOUR;

/** @type {Promise<IDBDatabase|null>|null} */
let dbPromise = null;

function ttlForStatus(status) {
  if (status === 'active') return TTL_ACTIVE;
  if (status === 'unavailable') return TTL_UNAVAILABLE;
  return TTL_UNKNOWN;
}

function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            db.createObjectStore(STORE, { keyPath: 'username' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

/**
 * @param {string} username
 * @returns {Promise<{ status: string, reason?: string }|null>}
 */
export async function getCachedProfile(username) {
  const db = await openDb();
  if (!db) return null;
  const key = username.toLowerCase();

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const store = tx.objectStore(STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        const row = req.result;
        if (!row?.status || typeof row.checkedAt !== 'number') {
          resolve(null);
          return;
        }
        if (Date.now() - row.checkedAt > ttlForStatus(row.status)) {
          resolve(null);
          return;
        }
        resolve({ status: row.status, reason: row.reason });
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * @param {Record<string, { status: string, reason?: string }>} results
 */
export async function putCachedProfiles(results) {
  const db = await openDb();
  if (!db || !results) return;

  try {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const now = Date.now();
    for (const [username, result] of Object.entries(results)) {
      if (!result?.status) continue;
      store.put({
        username: username.toLowerCase(),
        status: result.status,
        reason: result.reason,
        checkedAt: now,
      });
    }
  } catch {
    /* quota or private browsing — degrade to network-only */
  }
}

/**
 * Split usernames into cache hits and misses.
 * @param {string[]} usernames
 * @returns {Promise<{ cached: Record<string, { status: string, reason?: string }>, missing: string[] }>}
 */
export async function partitionByCache(usernames) {
  /** @type {Record<string, { status: string, reason?: string }>} */
  const cached = {};
  const missing = [];

  for (const username of usernames) {
    const hit = await getCachedProfile(username);
    const key = username.toLowerCase();
    if (hit) {
      cached[key] = hit;
    } else {
      missing.push(username);
    }
  }

  return { cached, missing };
}
