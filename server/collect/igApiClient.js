import fetch from 'node-fetch';
import {
  COLLECT_MAX_RUNTIME_MS,
  COLLECT_API_FIRST,
  COLLECT_PLAYWRIGHT_ONLY,
  INSTAGRAM_ORIGIN,
  IG_WEB_APP_ID,
} from './constants.js';
import { buildAuthFromStorageState, hasValidStorageSession } from './cookieStore.js';
import { dedupeUsers, normalizeUsername } from './parseFriendship.js';
import { USER_AGENTS } from '../igProbe.js';

export const API_ERROR = {
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  API_UNAVAILABLE: 'API_UNAVAILABLE',
  RATE_LIMITED: 'RATE_LIMITED',
};

const PAGE_SIZE = 50;
const REQUEST_DELAY_MS = 400;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export function shouldUseApiFirst() {
  if (COLLECT_PLAYWRIGHT_ONLY) return false;
  return COLLECT_API_FIRST;
}

export function shouldFallbackToPlaywright(err) {
  const code = err?.code;
  return (
    code === API_ERROR.SESSION_EXPIRED ||
    code === API_ERROR.API_UNAVAILABLE ||
    code === API_ERROR.RATE_LIMITED
  );
}

/**
 * @param {object} body
 * @returns {Array<{ value: string, href: string, timestamp: number }>}
 */
export function usersFromFriendshipV1(body) {
  const users = body?.users;
  if (!Array.isArray(users)) return [];
  const ts = Math.floor(Date.now() / 1000);
  const rows = users
    .map((u) => {
      const value = normalizeUsername(u?.username);
      if (!value) return null;
      return {
        value,
        href: `${INSTAGRAM_ORIGIN}/${value}/`,
        timestamp: ts,
      };
    })
    .filter(Boolean);
  return dedupeUsers(rows);
}

function buildHeaders(auth, referer) {
  return {
    'User-Agent': USER_AGENTS[0],
    Accept: '*/*',
    'Accept-Language': 'en-US,en;q=0.9',
    'X-IG-App-ID': IG_WEB_APP_ID,
    'X-Requested-With': 'XMLHttpRequest',
    'X-CSRFToken': auth.csrfToken,
    Cookie: auth.cookieHeader,
    Referer: referer,
  };
}

async function apiGet(path, auth, referer) {
  const url = `${INSTAGRAM_ORIGIN}${path}`;
  const res = await fetch(url, {
    headers: buildHeaders(auth, referer),
    timeout: 30000,
  });

  if (res.status === 401 || res.status === 403) {
    const err = new Error('Instagram session expired or unauthorized');
    err.code = API_ERROR.SESSION_EXPIRED;
    throw err;
  }

  if (res.status === 429) {
    const err = new Error('Instagram rate limited requests');
    err.code = API_ERROR.RATE_LIMITED;
    throw err;
  }

  if (!res.ok) {
    const err = new Error(`Instagram API HTTP ${res.status}`);
    err.code = API_ERROR.API_UNAVAILABLE;
    throw err;
  }

  const body = await res.json();
  if (body?.message === 'checkpoint_required' || body?.require_login) {
    const err = new Error('Instagram checkpoint or login required');
    err.code = API_ERROR.SESSION_EXPIRED;
    throw err;
  }

  if (body?.status === 'fail') {
    const err = new Error(body?.message || 'Instagram API request failed');
    err.code = API_ERROR.API_UNAVAILABLE;
    throw err;
  }

  return body;
}

async function resolveUserId(auth) {
  if (auth.userId) return auth.userId;

  const body = await apiGet('/api/v1/accounts/edit/web_form_data/', auth, `${INSTAGRAM_ORIGIN}/`);
  const id = body?.form_data?.username
    ? body?.form_data?.user_id || body?.form_data?.id
    : null;
  if (id) return String(id);

  const err = new Error('Could not resolve Instagram user id from session');
  err.code = API_ERROR.API_UNAVAILABLE;
  throw err;
}

/**
 * @param {'followers'|'following'} listType
 * @param {string} userId
 * @param {object} auth
 * @param {(count: number) => void} onProgress
 * @param {() => boolean} isCancelled
 */
async function paginateFriendshipList(listType, userId, auth, onProgress, isCancelled) {
  const segment = listType === 'followers' ? 'followers' : 'following';
  const referer = `${INSTAGRAM_ORIGIN}/`;
  let maxId = '';
  const accumulator = [];
  const started = Date.now();

  while (Date.now() - started < COLLECT_MAX_RUNTIME_MS) {
    if (isCancelled()) {
      throw Object.assign(new Error('Job cancelled'), { code: 'cancelled' });
    }

    const qs = new URLSearchParams({
      count: String(PAGE_SIZE),
      search_surface: 'follow_list_page',
    });
    if (maxId) qs.set('max_id', maxId);

    const body = await apiGet(
      `/api/v1/friendships/${userId}/${segment}/?${qs.toString()}`,
      auth,
      referer,
    );

    const pageUsers = usersFromFriendshipV1(body);
    if (pageUsers.length === 0 && accumulator.length === 0 && !maxId) {
      const err = new Error('Instagram returned no users for friendship list');
      err.code = API_ERROR.API_UNAVAILABLE;
      throw err;
    }

    accumulator.push(...pageUsers);
    onProgress(dedupeUsers(accumulator).length);

    if (!body.next_max_id) break;
    maxId = String(body.next_max_id);
    await sleep(REQUEST_DELAY_MS);
  }

  return dedupeUsers(accumulator);
}

/**
 * Collect followers/following via HTTP API (no Playwright).
 * @param {'both'|'followers'|'following'} lists
 * @param {{ onFollowersProgress?: (n: number) => void, onFollowingProgress?: (n: number) => void, isCancelled?: () => boolean }} callbacks
 */
export async function collectViaApi(lists, callbacks = {}) {
  if (!hasValidStorageSession()) {
    const err = new Error('No saved Instagram session');
    err.code = API_ERROR.SESSION_EXPIRED;
    throw err;
  }

  const auth = buildAuthFromStorageState();
  if (!auth) {
    const err = new Error('Invalid storage session');
    err.code = API_ERROR.SESSION_EXPIRED;
    throw err;
  }

  const userId = await resolveUserId(auth);
  const isCancelled = callbacks.isCancelled || (() => false);

  let followers = [];
  let following = [];

  if (lists === 'both' || lists === 'followers') {
    followers = await paginateFriendshipList(
      'followers',
      userId,
      auth,
      callbacks.onFollowersProgress || (() => {}),
      isCancelled,
    );
  }

  if (isCancelled()) {
    throw Object.assign(new Error('Job cancelled'), { code: 'cancelled' });
  }

  if (lists === 'both' || lists === 'following') {
    following = await paginateFriendshipList(
      'following',
      userId,
      auth,
      callbacks.onFollowingProgress || (() => {}),
      isCancelled,
    );
  }

  return { followers, following, userId };
}
