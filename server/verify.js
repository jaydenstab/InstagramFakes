// server/verify.js
// Backend service to verify Instagram profile availability
import express from 'express';
import cors from 'cors';
import { createVerifyCache } from './verifyCache.js';
import { probeInstagramProfile } from './igProbe.js';

const app = express();
const PORT = process.env.PORT || 3001;
const BATCH_SIZE = 20;

const CONCURRENCY = Math.max(1, Number(process.env.VERIFY_CONCURRENCY) || 4);
const MAX_FETCH_ATTEMPTS = Math.max(1, Number(process.env.VERIFY_MAX_ATTEMPTS) || 3);

const verifyCache = createVerifyCache();

app.use(cors());
app.use(express.json());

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
    return { status: cached.status, reason: cached.reason };
  }

  const result = await probeInstagramProfile(username, { maxAttempts: MAX_FETCH_ATTEMPTS });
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
      return res.status(400).json({
        error: `Too many usernames. Maximum ${BATCH_SIZE} per request.`,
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

app.listen(PORT, () => {
  console.log(`[Verify Server] Running on http://localhost:${PORT}`);
  console.log(
    `[Verify Server] Batch size: ${BATCH_SIZE}, concurrency: ${CONCURRENCY}, max fetch attempts: ${MAX_FETCH_ATTEMPTS}`,
  );
});
