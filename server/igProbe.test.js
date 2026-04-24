import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  probeInstagramProfile,
  parseRetryAfter,
  buildHeaders,
  usernameSeed,
} from './igProbe.js';

describe('parseRetryAfter', () => {
  it('parses seconds', () => {
    expect(parseRetryAfter('3')).toBe(3000);
  });

  it('returns null for empty', () => {
    expect(parseRetryAfter(null)).toBe(null);
    expect(parseRetryAfter('')).toBe(null);
  });
});

describe('buildHeaders', () => {
  it('includes User-Agent and Referer', () => {
    const h = buildHeaders('TestUA/1.0');
    expect(h['User-Agent']).toBe('TestUA/1.0');
    expect(h.Referer).toBe('https://www.instagram.com/');
  });
});

describe('usernameSeed', () => {
  it('is stable for same input', () => {
    expect(usernameSeed('abc')).toBe(usernameSeed('abc'));
  });
});

describe('probeInstagramProfile', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('retries on 429 then classifies 200 HTML', async () => {
    const html =
      '<html><head><title>User (@retryuser) • Instagram</title></head></html>';
    let calls = 0;
    const fetchImpl = vi.fn().mockImplementation(() => {
      calls++;
      if (calls === 1) {
        return Promise.resolve({
          status: 429,
          headers: { get: () => '0' },
          text: async () => '',
          url: 'https://www.instagram.com/retryuser/',
        });
      }
      return Promise.resolve({
        status: 200,
        headers: { get: () => null },
        text: async () => html,
        url: 'https://www.instagram.com/retryuser/',
      });
    });

    const p = probeInstagramProfile('retryuser', { fetchImpl, maxAttempts: 3 });
    await vi.runAllTimersAsync();
    const result = await p;

    expect(result.status).toBe('active');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('retries after HTTP 500 then classifies success', async () => {
    const html = '<html><head><title>U (@u500) • Instagram</title></head></html>';
    let calls = 0;
    const fetchImpl = vi.fn().mockImplementation(() => {
      calls++;
      if (calls === 1) {
        return Promise.resolve({
          status: 500,
          headers: { get: () => null },
          text: async () => '',
          url: 'https://www.instagram.com/u500/',
        });
      }
      return Promise.resolve({
        status: 200,
        headers: { get: () => null },
        text: async () => html,
        url: 'https://www.instagram.com/u500/',
      });
    });

    const p = probeInstagramProfile('u500', { fetchImpl, maxAttempts: 3 });
    await vi.runAllTimersAsync();
    const result = await p;

    expect(result.status).toBe('active');
    expect(calls).toBe(2);
    const agents = fetchImpl.mock.calls.map((c) => c[1].headers['User-Agent']);
    expect(new Set(agents).size).toBeGreaterThanOrEqual(1);
  });
});
