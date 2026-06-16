import fs from 'fs';
import { chromium } from 'playwright';
import { COLLECT_SESSION_DIR, INSTAGRAM_ORIGIN } from './constants.js';

let browser = null;
let context = null;

/** @type {'none' | 'login' | 'collect'} */
let activeOperation = 'none';

export function getSessionDir() {
  return COLLECT_SESSION_DIR;
}

export function getActiveOperation() {
  return activeOperation;
}

export function setActiveOperation(op) {
  activeOperation = op;
}

export async function ensureSessionDir() {
  fs.mkdirSync(COLLECT_SESSION_DIR, { recursive: true });
}

export async function getContext() {
  await ensureSessionDir();
  if (!browser) {
    browser = await chromium.launch({
      headless: false,
      args: ['--disable-blink-features=AutomationControlled'],
    });
  }
  if (!context) {
    context = await browser.newContext({
      userDataDir: undefined,
      storageState: undefined,
      viewport: { width: 1280, height: 900 },
    });
  }
  return context;
}

/**
 * Launch persistent context for login (cookies saved to disk).
 */
export async function launchPersistentContext() {
  await ensureSessionDir();
  if (context) {
    await context.close().catch(() => {});
    context = null;
  }
  if (browser) {
    await browser.close().catch(() => {});
    browser = null;
  }
  context = await chromium.launchPersistentContext(COLLECT_SESSION_DIR, {
    headless: false,
    viewport: { width: 1280, height: 900 },
    args: ['--disable-blink-features=AutomationControlled'],
  });
  browser = context.browser();
  return context;
}

export async function getPage() {
  const ctx = context || (await launchPersistentContext());
  const pages = ctx.pages();
  if (pages.length > 0) return pages[0];
  return ctx.newPage();
}

/**
 * Check login from an existing page without navigation when possible.
 * @param {import('playwright').Page} page
 */
export async function isLoggedIn(page) {
  const cookies = await page.context().cookies(INSTAGRAM_ORIGIN);
  const hasSession = cookies.some((c) => c.name === 'sessionid' && c.value);
  if (!hasSession) {
    const url = page.url();
    if (url.includes('/accounts/login')) return false;
    await page.goto(INSTAGRAM_ORIGIN, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(2000);
    const afterCookies = await page.context().cookies(INSTAGRAM_ORIGIN);
    const afterSession = afterCookies.some((c) => c.name === 'sessionid' && c.value);
    const afterUrl = page.url();
    if (afterUrl.includes('/accounts/login')) return false;
    return Boolean(afterSession);
  }
  const url = page.url();
  if (url.includes('/accounts/login')) return false;
  return true;
}

/**
 * Lightweight session check: reuse live context, or headless probe without disrupting login/collect.
 * @returns {Promise<boolean>}
 */
export async function checkSessionLoggedIn() {
  if (context && activeOperation !== 'none') {
    try {
      const page = context.pages()[0] || (await context.newPage());
      const cookies = await page.context().cookies(INSTAGRAM_ORIGIN);
      return cookies.some((c) => c.name === 'sessionid' && c.value);
    } catch {
      return false;
    }
  }

  if (context) {
    try {
      const page = context.pages()[0] || (await context.newPage());
      return await isLoggedIn(page);
    } catch {
      return false;
    } finally {
      if (activeOperation === 'none') {
        await shutdownBrowser();
      }
    }
  }

  try {
    await ensureSessionDir();
    const probe = await chromium.launchPersistentContext(COLLECT_SESSION_DIR, {
      headless: true,
      viewport: { width: 1280, height: 900 },
      args: ['--disable-blink-features=AutomationControlled'],
    });
    try {
      const page = probe.pages()[0] || (await probe.newPage());
      const cookies = await page.context().cookies(INSTAGRAM_ORIGIN);
      if (cookies.some((c) => c.name === 'sessionid' && c.value)) {
        const url = page.url();
        if (!url || url === 'about:blank') {
          await page.goto(INSTAGRAM_ORIGIN, { waitUntil: 'domcontentloaded', timeout: 30000 });
          await page.waitForTimeout(1500);
        }
        if (page.url().includes('/accounts/login')) return false;
        return true;
      }
      return false;
    } finally {
      await probe.close().catch(() => {});
    }
  } catch {
    return false;
  }
}

export async function openLoginPage() {
  setActiveOperation('login');
  const ctx = await launchPersistentContext();
  const page = ctx.pages()[0] || (await ctx.newPage());
  await page.goto(`${INSTAGRAM_ORIGIN}/accounts/login/`, { waitUntil: 'domcontentloaded' });
  return page;
}

export async function closeSession() {
  setActiveOperation('none');
  if (context) {
    await context.close().catch(() => {});
    context = null;
  }
  if (browser) {
    await browser.close().catch(() => {});
    browser = null;
  }
  if (fs.existsSync(COLLECT_SESSION_DIR)) {
    fs.rmSync(COLLECT_SESSION_DIR, { recursive: true, force: true });
  }
}

export async function shutdownBrowser() {
  if (activeOperation !== 'none') return;
  if (context) {
    await context.close().catch(() => {});
    context = null;
  }
  if (browser) {
    await browser.close().catch(() => {});
    browser = null;
  }
}

export async function forceShutdownBrowser() {
  setActiveOperation('none');
  if (context) {
    await context.close().catch(() => {});
    context = null;
  }
  if (browser) {
    await browser.close().catch(() => {});
    browser = null;
  }
}
