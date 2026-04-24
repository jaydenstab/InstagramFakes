// server/igProbe.js — Instagram profile HTML fetch with retries (testable)
import fetch from 'node-fetch';
import { classifyProfileResponse } from './classify.js';

export const REQUEST_TIMEOUT_MS = 15000;

export const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
];

export function usernameSeed(u) {
  let h = 0;
  const s = String(u);
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function jitter(baseMs) {
  return baseMs + Math.floor(Math.random() * 400);
}

export function parseRetryAfter(header) {
  if (!header) return null;
  const sec = parseInt(header, 10);
  if (!Number.isNaN(sec)) return sec * 1000;
  const d = Date.parse(header);
  if (!Number.isNaN(d)) return Math.max(0, d - Date.now());
  return null;
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function buildHeaders(userAgent) {
  return {
    'User-Agent': userAgent,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    Referer: 'https://www.instagram.com/',
    'Cache-Control': 'no-cache',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'same-origin',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1',
  };
}

export function toPublicClassification(result) {
  const { retryable: _r, ...rest } = result;
  return rest;
}

const DEFAULT_BACKOFF_MS = [500, 1500, 4000];

/**
 * @param {string} username
 * @param {object} [opts]
 * @param {typeof fetch} [opts.fetchImpl]
 * @param {number} [opts.maxAttempts]
 * @param {number[]} [opts.backoffMs]
 */
export async function probeInstagramProfile(username, opts = {}) {
  const fetchImpl = opts.fetchImpl || fetch;
  const maxAttempts = Math.max(1, opts.maxAttempts ?? 3);
  const backoffMs = opts.backoffMs || DEFAULT_BACKOFF_MS;

  const url = `https://www.instagram.com/${encodeURIComponent(username)}/`;
  const seed = usernameSeed(username);
  let lastPublic = { status: 'unknown', reason: 'fetch_error' };

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const ua = USER_AGENTS[(seed + attempt) % USER_AGENTS.length];

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      const response = await fetchImpl(url, {
        method: 'GET',
        headers: buildHeaders(ua),
        redirect: 'follow',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.status === 429) {
        const wait =
          parseRetryAfter(response.headers?.get?.('retry-after')) ??
          backoffMs[Math.min(attempt, backoffMs.length - 1)];
        await sleep(jitter(wait));
        continue;
      }

      if (response.status >= 500) {
        await sleep(jitter(backoffMs[Math.min(attempt, backoffMs.length - 1)]));
        continue;
      }

      const html = await response.text();
      const classified = classifyProfileResponse(response.status, html, username, {
        finalUrl: response.url || url,
      });
      lastPublic = toPublicClassification(classified);

      const shouldRetry = classified.retryable === true && attempt < maxAttempts - 1;

      if (!shouldRetry) {
        return lastPublic;
      }

      await sleep(jitter(backoffMs[Math.min(attempt, backoffMs.length - 1)]));
    } catch (error) {
      const isAbort = error.name === 'AbortError';
      lastPublic = {
        status: 'unknown',
        reason: isAbort ? 'timeout' : 'fetch_error',
      };
      if (attempt >= maxAttempts - 1) {
        return lastPublic;
      }
      await sleep(jitter(backoffMs[Math.min(attempt, backoffMs.length - 1)]));
    }
  }

  return lastPublic;
}
