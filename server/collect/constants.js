import os from 'os';
import path from 'path';

export const COLLECT_PORT = Number(process.env.COLLECT_PORT) || 3002;
export const COLLECT_HOST = process.env.COLLECT_HOST || '127.0.0.1';
export const COLLECT_SESSION_DIR =
  process.env.COLLECT_SESSION_DIR || path.join(os.homedir(), '.igchecker', 'session');
export const COLLECT_SCROLL_DELAY_MS = Number(process.env.COLLECT_SCROLL_DELAY_MS) || 1000;
export const COLLECT_MAX_RUNTIME_MS = Number(process.env.COLLECT_MAX_RUNTIME_MS) || 1_200_000;
export const COLLECT_DOM_FALLBACK = process.env.COLLECT_DOM_FALLBACK === '1';
export const COLLECT_API_TOKEN = process.env.COLLECT_API_TOKEN || '';
export const COLLECT_STALE_SCROLLS = Number(process.env.COLLECT_STALE_SCROLLS) || 5;
export const COLLECT_API_FIRST = process.env.COLLECT_API_FIRST !== '0';
export const COLLECT_PLAYWRIGHT_ONLY = process.env.COLLECT_PLAYWRIGHT_ONLY === '1';
export const INSTAGRAM_ORIGIN = 'https://www.instagram.com';
export const STORAGE_STATE_PATH =
  process.env.STORAGE_STATE_PATH || path.join(COLLECT_SESSION_DIR, 'storage-state.json');

/** Instagram web app id (public, used by browser clients). */
export const IG_WEB_APP_ID = '936619743392459';

export const SELECTORS = {
  followersLink: 'a[href*="/followers/"]',
  followingLink: 'a[href*="/following/"]',
  dialog: 'div[role="dialog"]',
  dialogList: 'div[role="dialog"] div[style*="overflow"]',
  dialogLinks: 'div[role="dialog"] a[href*="/"]',
};
