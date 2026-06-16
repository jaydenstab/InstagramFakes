import { describe, it, expect, vi, beforeEach } from 'vitest';
import { demoAssetUrl } from './loadDemoExport.js';

describe('loadDemoExport', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  it('builds URL with BASE_URL prefix', () => {
    expect(demoAssetUrl('followers_1.json')).toContain('demo/followers_1.json');
  });
});
