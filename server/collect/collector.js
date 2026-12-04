import {
  COLLECT_SCROLL_DELAY_MS,
  COLLECT_MAX_RUNTIME_MS,
  COLLECT_DOM_FALLBACK,
  COLLECT_STALE_SCROLLS,
  INSTAGRAM_ORIGIN,
  SELECTORS,
} from './constants.js';
import {
  launchPersistentContext,
  isLoggedIn,
  shutdownBrowser,
  setActiveOperation,
  exportStorageState,
  syncStorageStateIfLoggedIn,
} from './sessionManager.js';
import { hasValidStorageSession } from './cookieStore.js';
import {
  collectViaApi,
  shouldUseApiFirst,
  shouldFallbackToPlaywright,
} from './igApiClient.js';
import {
  parseFriendshipResponse,
  parseUsernamesFromHrefs,
  dedupeUsers,
} from './parseFriendship.js';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function resolveOwnUsername(page) {
  await page.goto(`${INSTAGRAM_ORIGIN}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sleep(2000);

  const fromLink = await page.evaluate(() => {
    const profile = document.querySelector('a[href*="/accounts/edit"]') ||
      document.querySelector('header a[href^="/"][href$="/"]');
    if (!profile) return null;
    const href = profile.getAttribute('href') || '';
    const parts = href.split('/').filter(Boolean);
    if (parts[0] === 'accounts') return null;
    return parts[0] || null;
  });
  if (fromLink) return fromLink;

  const match = page.url().match(/instagram\.com\/([^/?#]+)/);
  if (match && !['accounts', 'explore', 'direct', 'reels'].includes(match[1])) {
    return match[1];
  }

  throw new Error('Could not determine your Instagram username. Open your profile in the browser window and retry.');
}

async function attachGraphqlTap(page, accumulator) {
  const handler = async (response) => {
    const url = response.url();
    if (!url.includes('/graphql') && !url.includes('friendships')) return;
    try {
      const text = await response.text();
      const users = parseFriendshipResponse(text);
      if (users.length) accumulator.push(...users);
    } catch {
      /* ignore parse errors */
    }
  };
  page.on('response', handler);
  return () => page.off('response', handler);
}

async function scrapeDialogLinks(page) {
  const hrefs = await page.$$eval(SELECTORS.dialogLinks, (anchors) =>
    anchors.map((a) => a.getAttribute('href')).filter(Boolean),
  );
  return parseUsernamesFromHrefs(hrefs);
}

/**
 * @param {import('playwright').Page} page
 * @param {'followers'|'following'} listType
 * @param {(count: number) => void} onProgress
 * @param {() => boolean} [isCancelled]
 */
async function collectList(page, username, listType, onProgress, isCancelled = () => false) {
  const profileUrl = `${INSTAGRAM_ORIGIN}/${username}/`;
  await page.goto(profileUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sleep(1500);

  const linkSelector = listType === 'followers' ? SELECTORS.followersLink : SELECTORS.followingLink;
  const link = page.locator(linkSelector).first();
  await link.click({ timeout: 15000 });
  await page.waitForSelector(SELECTORS.dialog, { timeout: 15000 });
  await sleep(1000);

  const accumulator = [];
  const detach = await attachGraphqlTap(page, accumulator);

  let stale = 0;
  let lastCount = 0;
  const started = Date.now();

  try {
    while (Date.now() - started < COLLECT_MAX_RUNTIME_MS) {
      if (isCancelled()) {
        throw Object.assign(new Error('Job cancelled'), { code: 'cancelled' });
      }
      if (COLLECT_DOM_FALLBACK) {
        const domUsers = await scrapeDialogLinks(page);
        accumulator.push(...domUsers);
      }

      const merged = dedupeUsers(accumulator);
      onProgress(merged.length);

      if (merged.length === lastCount) {
        stale += 1;
      } else {
        stale = 0;
        lastCount = merged.length;
      }

      if (stale >= COLLECT_STALE_SCROLLS) break;

      const dialog = page.locator(SELECTORS.dialog).first();
      await dialog.evaluate((el) => {
        const scrollable =
          el.querySelector('div[style*="overflow"]') ||
          el.querySelector('div._aano') ||
          el;
        scrollable.scrollTop = scrollable.scrollHeight;
      });
      await sleep(COLLECT_SCROLL_DELAY_MS);
    }
  } finally {
    detach();
  }

  const result = dedupeUsers(accumulator);
  if (COLLECT_DOM_FALLBACK && result.length === 0) {
    return scrapeDialogLinks(page);
  }
  return result;
}

function finishJob(jobStore, jobId, started, followers, following, partial = false, method = 'api') {
  const durationMs = Date.now() - started;
  jobStore.update(jobId, {
    phase: 'done',
    result: {
      followers,
      following,
      collectedAt: new Date().toISOString(),
      stats: {
        durationMs,
        followersFetched: followers.length,
        followingFetched: following.length,
        partial,
        method,
      },
    },
    partial,
  });
}

async function runApiCollect(jobStore, jobId, lists, started) {
  const job = jobStore.get(jobId);
  const isCancelled = () => {
    const j = jobStore.get(jobId);
    return j?.phase === 'error' && j?.error?.code === 'cancelled';
  };

  jobStore.update(jobId, { phase: 'collecting_followers' });

  const { followers, following } = await collectViaApi(lists, {
    onFollowersProgress: (count) => {
      jobStore.update(jobId, { progress: { ...job.progress, followers: count } });
    },
    onFollowingProgress: (count) => {
      jobStore.update(jobId, {
        progress: { ...jobStore.get(jobId).progress, following: count },
      });
    },
    isCancelled,
  });

  const durationMs = Date.now() - started;
  const partial = durationMs >= COLLECT_MAX_RUNTIME_MS - 1000;
  finishJob(jobStore, jobId, started, followers, following, partial, 'api');
}

async function runPlaywrightCollect(jobStore, jobId, lists, started) {
  const job = jobStore.get(jobId);
  const context = await launchPersistentContext({ headless: false, forceNew: false });
  const page = context.pages()[0] || (await context.newPage());

  const loggedIn = await isLoggedIn(page);
  if (!loggedIn) {
    jobStore.update(jobId, {
      phase: 'error',
      error: { code: 'not_logged_in', message: 'Not logged in. Use Log in to Instagram first.' },
    });
    return;
  }

  await exportStorageState();

  const username = await resolveOwnUsername(page);
  let followers = [];
  let following = [];

  const isCancelled = () => {
    const j = jobStore.get(jobId);
    return j?.phase === 'error' && j?.error?.code === 'cancelled';
  };

  if (lists === 'both' || lists === 'followers') {
    jobStore.update(jobId, { phase: 'collecting_followers' });
    followers = await collectList(page, username, 'followers', (count) => {
      jobStore.update(jobId, { progress: { ...job.progress, followers: count } });
    }, isCancelled);
  }

  if (isCancelled()) {
    throw Object.assign(new Error('Job cancelled'), { code: 'cancelled' });
  }

  if (lists === 'both' || lists === 'following') {
    jobStore.update(jobId, { phase: 'collecting_following' });
    following = await collectList(page, username, 'following', (count) => {
      jobStore.update(jobId, {
        progress: { ...jobStore.get(jobId).progress, following: count },
      });
    }, isCancelled);
  }

  const durationMs = Date.now() - started;
  const partial = durationMs >= COLLECT_MAX_RUNTIME_MS - 1000;
  finishJob(jobStore, jobId, started, followers, following, partial, 'playwright');
}

/**
 * Run a collection job.
 * @param {object} jobStore
 * @param {string} jobId
 * @param {'both'|'followers'|'following'} lists
 */
export async function runCollectJob(jobStore, jobId, lists = 'both') {
  const job = jobStore.get(jobId);
  if (!job) return;

  const started = Date.now();
  setActiveOperation('collect');
  jobStore.update(jobId, { phase: 'login_check' });

  let usedPlaywright = false;

  try {
    if (!hasValidStorageSession()) {
      await syncStorageStateIfLoggedIn();
    }

    if (shouldUseApiFirst() && hasValidStorageSession()) {
      try {
        await runApiCollect(jobStore, jobId, lists, started);
        return;
      } catch (err) {
        if (!shouldFallbackToPlaywright(err)) {
          throw err;
        }
        console.warn('[Collect] API collect failed, falling back to Playwright:', err.message);
      }
    }

    usedPlaywright = true;
    await runPlaywrightCollect(jobStore, jobId, lists, started);
  } catch (err) {
    jobStore.update(jobId, {
      phase: 'error',
      error: {
        code: err.code || 'collect_failed',
        message: err.message || 'Collection failed',
      },
    });
  } finally {
    jobStore.clearActive();
    setActiveOperation('none');
    if (usedPlaywright) {
      await shutdownBrowser();
    }
  }
}
