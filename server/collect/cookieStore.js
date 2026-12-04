import fs from 'fs';
import { STORAGE_STATE_PATH, INSTAGRAM_ORIGIN } from './constants.js';

/**
 * @returns {{ cookies: Array<{ name: string, value: string, domain?: string }> } | null}
 */
export function loadStorageState() {
  try {
    if (!fs.existsSync(STORAGE_STATE_PATH)) return null;
    const raw = fs.readFileSync(STORAGE_STATE_PATH, 'utf8');
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.cookies)) return null;
    return data;
  } catch {
    return null;
  }
}

/**
 * @param {Array<{ name: string, value: string }>} cookies
 */
export function hasSessionCookie(cookies) {
  return cookies.some((c) => c.name === 'sessionid' && c.value);
}

export function hasValidStorageSession() {
  const state = loadStorageState();
  return state ? hasSessionCookie(state.cookies) : false;
}

/**
 * @returns {{ cookieHeader: string, csrfToken: string, userId: string } | null}
 */
export function buildAuthFromStorageState() {
  const state = loadStorageState();
  if (!state?.cookies?.length || !hasSessionCookie(state.cookies)) return null;

  const cookieHeader = state.cookies
    .filter((c) => c.name && c.value)
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');

  const csrf = state.cookies.find((c) => c.name === 'csrftoken')?.value || '';
  const userId = state.cookies.find((c) => c.name === 'ds_user_id')?.value || '';

  if (!cookieHeader) return null;
  return { cookieHeader, csrfToken: csrf, userId };
}

export function deleteStorageState() {
  try {
    if (fs.existsSync(STORAGE_STATE_PATH)) {
      fs.unlinkSync(STORAGE_STATE_PATH);
    }
  } catch {
    /* ignore */
  }
}

/**
 * @param {import('playwright').BrowserContext} context
 */
export async function exportStorageStateFromContext(context) {
  if (!context) return false;
  const dir = STORAGE_STATE_PATH.replace(/[/\\][^/\\]+$/, '');
  fs.mkdirSync(dir, { recursive: true });
  await context.storageState({ path: STORAGE_STATE_PATH });
  return hasValidStorageSession();
}
