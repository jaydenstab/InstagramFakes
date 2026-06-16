import { describe, it, expect } from 'vitest';
import { getCollectApiUrl, formatCollectNetworkError } from './collectApi.js';

describe('collectApi', () => {
  it('getCollectApiUrl returns a string path or URL', () => {
    const url = getCollectApiUrl();
    expect(typeof url).toBe('string');
    expect(url.length).toBeGreaterThan(0);
  });

  it('formatCollectNetworkError handles Failed to fetch', () => {
    const msg = formatCollectNetworkError(new TypeError('Failed to fetch'), '/collect');
    expect(msg).toContain('collect server');
  });

  it('formatCollectNetworkError handles JOB_BUSY', () => {
    const msg = formatCollectNetworkError(new Error('JOB_BUSY'));
    expect(msg).toContain('already running');
  });

  it('formatCollectNetworkError handles Playwright missing', () => {
    const msg = formatCollectNetworkError(new Error('browserType.launch: Executable doesn\'t exist'));
    expect(msg).toContain('playwright install chromium');
  });
});
