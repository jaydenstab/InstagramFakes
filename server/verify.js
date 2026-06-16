// server/verify.js
// Backend service to verify Instagram profile availability
import express from 'express';
import cors from 'cors';
import { createVerifyCache } from './verifyCache.js';
import { probeInstagramProfile } from './igProbe.js';
import { mockProfileStatus } from './verifyMock.js';

const USE_MOCK = process.env.VERIFY_MOCK === '1';

const app = express();
const PORT = process.env.PORT || 3001;
const BATCH_SIZE = 20;

const CONCURRENCY = Math.max(1, Number(process.env.VERIFY_CONCURRENCY) || 4);
const MAX_FETCH_ATTEMPTS = Math.max(1, Number(process.env.VERIFY_MAX_ATTEMPTS) || 3);
const DAILY_RATE_LIMIT = Math.max(100, Number(process.env.VERIFY_RATE_LIMIT_DAILY) || 2000);
const USERNAME_PATTERN = /^[a-zA-Z0-9._]{1,30}$/;

const CORS_ORIGINS = (
  process.env.CORS_ORIGINS ||
  'https://jaydenstab.github.io,http://localhost:5173,http://127.0.0.1:5173'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const verifyCache = createVerifyCache();

/** @type {Map<string, { count: number, resetAt: number }>} */
const ipDailyCounts = new Map();

function checkRateLimit(ip, batchSize) {
  const now = Date.now();
  let entry = ipDailyCounts.get(ip);
  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + 24 * 60 * 60 * 1000 };
    ipDailyCounts.set(ip, entry);
  }
  if (entry.count + batchSize > DAILY_RATE_LIMIT) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  entry.count += batchSize;
  return { allowed: true };
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || CORS_ORIGINS.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
  }),
);
app.use(express.json({ limit: '64kb' }));

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * @param {string} username
 * @returns {Promise<{ status: string, reason?: string }>}
 */
async function checkProfileStatus(username) {
  const cacheKey = username.toLowerCase();
  const cached = verifyCache.get(cacheKey);
  if (cached) {
    // Re-probe legacy generic_title unknowns — now classified as unavailable ghost follows.
    const staleGenericShell = cached.status === 'unknown' && cached.reason === 'generic_title';
    if (!staleGenericShell) {
      return { status: cached.status, reason: cached.reason };
    }
  }

  const result = USE_MOCK
    ? mockProfileStatus(username)
    : await probeInstagramProfile(username, { maxAttempts: MAX_FETCH_ATTEMPTS });
  verifyCache.set(cacheKey, {
    status: result.status,
    reason: result.reason,
    checkedAt: Date.now(),
  });
  return result;
}

/**
 * @template T
 * @param {T[]} items
 * @param {number} concurrency
 * @param {(item: T, index: number) => Promise<void>} fn
 */
async function runPool(items, concurrency, fn) {
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      await fn(items[i], i);
      await sleep(100 + Math.random() * 200);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
}

/**
 * @param {string[]} usernames
 * @returns {Promise<Record<string, { status: string, reason?: string }>>}
 */
async function processBatch(usernames) {
  const results = {};

  await runPool(usernames, CONCURRENCY, async (username) => {
    const outcome = await checkProfileStatus(username);
    results[username] = outcome;
  });

  return results;
}

app.post('/verify-usernames', async (req, res) => {
  try {
    const { usernames } = req.body;

    if (!Array.isArray(usernames) || usernames.length === 0) {
      return res.status(400).json({
        error: 'Invalid request. Expected array of usernames.',
      });
    }

    if (usernames.length > BATCH_SIZE) {
      return res.status(413).json({
        error: `Too many usernames. Maximum ${BATCH_SIZE} per request.`,
      });
    }

    for (const username of usernames) {
      if (typeof username !== 'string' || !USERNAME_PATTERN.test(username)) {
        return res.status(400).json({
          error: `Invalid username: ${String(username).slice(0, 32)}`,
        });
      }
    }

    const clientIp =
      req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const rate = checkRateLimit(clientIp, usernames.length);
    if (!rate.allowed) {
      res.set('Retry-After', String(rate.retryAfterSec));
      return res.status(429).json({
        error: 'Rate limit exceeded. Try again later.',
        retryAfterSec: rate.retryAfterSec,
      });
    }

    console.log(`[Verify] Processing ${usernames.length} usernames (concurrency=${CONCURRENCY})...`);
    const startTime = Date.now();

    const results = await processBatch(usernames);

    const duration = Date.now() - startTime;
    const unavailableCount = Object.values(results).filter((r) => r?.status === 'unavailable').length;
    const unknownCount = Object.values(results).filter((r) => r?.status === 'unknown').length;

    console.log(
      `[Verify] Completed in ${duration}ms. Unavailable: ${unavailableCount}, Unknown: ${unknownCount}/${usernames.length}`,
    );

    res.json(results);
  } catch (error) {
    console.error('[Verify] Error:', error);
    res.status(500).json({
      error: 'Internal server error while verifying usernames.',
      message: error.message,
    });
  }
});

app.get('/health', (req, res) => {
  const s = verifyCache.stats();
  res.json({
    status: 'ok',
    cacheSize: s.size,
    cacheByStatus: s.byStatus,
    cachePath: s.cachePath,
    concurrency: CONCURRENCY,
    maxFetchAttempts: MAX_FETCH_ATTEMPTS,
  });
});

process.on('beforeExit', () => {
  try {
    verifyCache.persist();
  } catch {
    /* ignore */
  }
});

const server = app.listen(PORT, () => {
  console.log(`[Verify Server] Running on http://localhost:${PORT}`);
  console.log(
    `[Verify Server] Batch size: ${BATCH_SIZE}, concurrency: ${CONCURRENCY}, max fetch attempts: ${MAX_FETCH_ATTEMPTS}`,
  );
  if (process.env.VERIFY_MOCK === '1') {
    console.log('[Verify Server] VERIFY_MOCK=1 — using fixture responses (no Instagram fetch)');
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `[Verify Server] Port ${PORT} is already in use. Stop the other process or run: lsof -ti :${PORT} | xargs kill -9`,
    );
  } else {
    console.error('[Verify Server] Failed to start:', err.message);
  }
  process.exit(1);
});
