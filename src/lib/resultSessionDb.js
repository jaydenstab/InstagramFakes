import { SCHEMA_VERSION, TTL_MS } from './resultSession.js';

const DB_NAME = 'igchecker-sessions';
const STORE = 'results';
const DB_VERSION = 1;
const SESSION_KEY = 'latest';
const RUN_CONTEXT_KEY = 'runContext';
const SNAPSHOT_KEY = 'followerSnapshot';

/** @type {Promise<IDBDatabase|null>|null} */
let dbPromise = null;

function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            db.createObjectStore(STORE, { keyPath: 'id' });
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
 * @param {{ version: number; savedAt: string; data: object; metadata: object }} envelope
 * @returns {Promise<boolean>}
 */
export async function saveSessionToDb(envelope) {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ id: SESSION_KEY, ...envelope });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

/**
 * @returns {Promise<{ version: number; savedAt: string; data: object; metadata: object } | null>}
 */
export async function loadSessionFromDb() {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(SESSION_KEY);
      req.onsuccess = () => {
        const row = req.result;
        if (!row?.data || !row.savedAt) {
          resolve(null);
          return;
        }
        if (Date.now() - new Date(row.savedAt).getTime() > TTL_MS) {
          resolve(null);
          return;
        }
        if (row.version !== SCHEMA_VERSION && row.version !== 1) {
          resolve(null);
          return;
        }
        resolve(row);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function clearSessionDb() {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    store.delete(SESSION_KEY);
    store.delete(RUN_CONTEXT_KEY);
    store.delete(SNAPSHOT_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * @param {object} ctx - lastRunContext from useAnalysisRun
 * @returns {Promise<boolean>}
 */
export async function saveRunContextToDb(ctx) {
  const db = await openDb();
  if (!db || !ctx) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({
        id: RUN_CONTEXT_KEY,
        savedAt: new Date().toISOString(),
        ctx,
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

/**
 * @returns {Promise<object | null>}
 */
export async function loadRunContextFromDb() {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(RUN_CONTEXT_KEY);
      req.onsuccess = () => {
        const row = req.result;
        if (!row?.ctx || !row.savedAt) {
          resolve(null);
          return;
        }
        if (Date.now() - new Date(row.savedAt).getTime() > TTL_MS) {
          resolve(null);
          return;
        }
        resolve(row.ctx);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function isSessionDbAvailable() {
  const db = await openDb();
  return !!db;
}

/**
 * @param {object} snapshot
 * @returns {Promise<boolean>}
 */
export async function saveSnapshotToDb(snapshot) {
  const db = await openDb();
  if (!db || !snapshot) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ id: SNAPSHOT_KEY, ...snapshot });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

/**
 * @returns {Promise<object|null>}
 */
export async function loadSnapshotFromDb() {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(SNAPSHOT_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function clearSnapshotDb() {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(SNAPSHOT_KEY);
  } catch {
    /* ignore */
  }
}
