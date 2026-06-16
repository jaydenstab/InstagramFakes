import {
  saveSessionToDb,
  loadSessionFromDb,
  clearSessionDb,
  saveRunContextToDb,
  loadRunContextFromDb,
} from './resultSessionDb.js';

export const RESULTS_KEY = 'igchecker_last_results';
export const META_KEY = 'igchecker_last_analysis';
export const SCHEMA_VERSION = 2;
export const MAX_BYTES = 3_500_000;
export const TTL_MS = 7 * 24 * 60 * 60 * 1000;

function buildMetadata(data) {
  const mode = data.sourceMeta?.mode ?? 'export';
  const meta = {
    date: new Date().toISOString(),
    mode,
    rawFollowersCount: data.rawFollowersCount ?? 0,
    rawFollowingCount: data.rawFollowingCount ?? 0,
    followerFileCount: data.sourceMeta?.followerFileCount ?? 0,
    notFollowingBackCount: data.total ?? data.notFollowingBack?.length ?? 0,
    reconcileStatus: data.reconcileStatus ?? 'none',
    demo: data.sourceMeta?.demo === true,
    reconcileCancelled: data.reconcileStatus === 'cancelled',
  };
  if (mode === 'compare') {
    meta.unfollowedYouCount = data.unfollowedYouTotal ?? data.compareDiff?.unfollowedYouTotal ?? 0;
    meta.newFollowersCount = data.newFollowersTotal ?? data.compareDiff?.newFollowersTotal ?? 0;
    meta.youUnfollowedCount = data.youUnfollowedTotal ?? data.compareDiff?.youUnfollowedTotal ?? 0;
    meta.youNewlyFollowedCount = data.youNewlyFollowedTotal ?? data.compareDiff?.youNewlyFollowedTotal ?? 0;
  }
  if (data.unfollowSinceLastCheck && !data.unfollowSinceLastCheck.isFirstRun) {
    meta.unfollowedSinceLastCheckCount = data.unfollowSinceLastCheck.unfollowedYouTotal ?? 0;
    meta.snapshotSince = data.unfollowSinceLastCheck.since ?? null;
  }
  return meta;
}

function isValidPayload(data) {
  return (
    data &&
    typeof data === 'object' &&
    Array.isArray(data.notFollowingBack) &&
    data.sourceMeta &&
    typeof data.sourceMeta === 'object'
  );
}

function trySetItem(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {import('./analysisPipeline.js').AnalysisResult | Record<string, unknown>} data
 * @returns {Promise<{ saved: boolean; partial: boolean }>}
 */
export async function saveResultSession(data) {
  if (!data || typeof data !== 'object') {
    return { saved: false, partial: false };
  }

  if (data.reconcileStatus === 'running') {
    const metadata = {
      ...buildMetadata(data),
      partial: true,
      reconcileInterrupted: true,
      date: new Date().toISOString(),
    };
    const ok = trySetItem(META_KEY, JSON.stringify(metadata));
    await saveSessionToDb({
      version: SCHEMA_VERSION,
      savedAt: new Date().toISOString(),
      data,
      metadata,
    });
    try {
      localStorage.removeItem(RESULTS_KEY);
    } catch {
      /* ignore */
    }
    return { saved: ok, partial: true };
  }

  if (!isValidPayload(data)) {
    return { saved: false, partial: false };
  }

  const metadata = buildMetadata(data);
  const envelope = {
    version: SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    data,
  };

  const serialized = JSON.stringify(envelope);
  const idbSaved = await saveSessionToDb({ ...envelope, metadata });

  if (serialized.length <= MAX_BYTES) {
    const ok = trySetItem(RESULTS_KEY, serialized) && trySetItem(META_KEY, JSON.stringify(metadata));
    if (ok || idbSaved) return { saved: true, partial: false };
  }

  const partialMeta = { ...metadata, partial: !idbSaved };
  const partialOk = trySetItem(META_KEY, JSON.stringify(partialMeta)) || idbSaved;
  try {
    localStorage.removeItem(RESULTS_KEY);
  } catch {
    /* ignore */
  }
  return { saved: partialOk, partial: !idbSaved || serialized.length > MAX_BYTES };
}

/**
 * @returns {{ data: Record<string, unknown>; savedAt: string; partial: boolean } | null}
 */
export function loadResultSession() {
  let metaRaw;
  let resultsRaw;
  try {
    metaRaw = localStorage.getItem(META_KEY);
    resultsRaw = localStorage.getItem(RESULTS_KEY);
  } catch {
    return null;
  }

  if (!metaRaw) return null;

  let meta;
  try {
    meta = JSON.parse(metaRaw);
  } catch {
    clearResultSession();
    return null;
  }

  if (meta.partial) {
    return {
      data: null,
      savedAt: meta.date,
      partial: true,
      reconcileInterrupted: meta.reconcileInterrupted === true,
      metadata: meta,
    };
  }

  if (!resultsRaw) return null;

  let envelope;
  try {
    envelope = JSON.parse(resultsRaw);
  } catch {
    clearResultSession();
    return null;
  }

  if (envelope.version !== SCHEMA_VERSION && envelope.version !== 1) {
    clearResultSession();
    return null;
  }

  const savedAt = envelope.savedAt;
  if (!savedAt || Date.now() - new Date(savedAt).getTime() > TTL_MS) {
    clearResultSession();
    return null;
  }

  if (!isValidPayload(envelope.data)) {
    clearResultSession();
    return null;
  }

  return {
    data: envelope.data,
    savedAt,
    partial: false,
    metadata: meta,
  };
}

export function clearResultSession() {
  try {
    localStorage.removeItem(RESULTS_KEY);
    localStorage.removeItem(META_KEY);
  } catch {
    /* ignore */
  }
  clearSessionDb();
}

/**
 * Persist export run context for retry alignment after refresh.
 * @param {object} ctx
 * @returns {Promise<boolean>}
 */
export async function saveRunContext(ctx) {
  if (!ctx?.followers?.length || !ctx?.following?.length) return false;
  try {
    const metaRaw = localStorage.getItem(META_KEY);
    const meta = metaRaw ? JSON.parse(metaRaw) : {};
    meta.hasRunContext = true;
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    /* ignore */
  }
  return saveRunContextToDb(ctx);
}

/**
 * @returns {Promise<object | null>}
 */
export async function loadRunContext() {
  return loadRunContextFromDb();
}

/**
 * Load session, preferring IndexedDB when localStorage payload is missing.
 * @returns {Promise<{ data: Record<string, unknown>; savedAt: string; partial: boolean; metadata?: object } | null>}
 */
export async function loadResultSessionAsync() {
  const sync = loadResultSession();
  if (sync?.data) return sync;

  const idb = await loadSessionFromDb();
  if (idb?.data && isValidPayload(idb.data)) {
    return {
      data: idb.data,
      savedAt: idb.savedAt,
      partial: false,
      metadata: idb.metadata,
    };
  }

  if (sync?.partial) return sync;
  return null;
}

/**
 * @param {string} iso
 * @returns {string}
 */
export function formatRelativeDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'recently';

  const diffMs = Date.now() - date.getTime();
  const diffDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  if (diffDays === 0) return 'today';
  if (diffDays === 1) return 'yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
