import { describe, it, expect } from 'vitest';
import { assessExportSize, WARN_TOTAL_BYTES, BLOCK_TOTAL_BYTES } from './exportPreflight.js';

function mockFile(size, name = 'test.json') {
  return { size, name };
}

describe('assessExportSize', () => {
  it('returns ok for small files', () => {
    const result = assessExportSize({
      followerFiles: [mockFile(1000)],
      followingFile: mockFile(500),
    });
    expect(result.level).toBe('ok');
  });

  it('warns when total bytes exceed threshold', () => {
    const result = assessExportSize({
      followerFiles: [mockFile(WARN_TOTAL_BYTES + 1)],
      followingFile: mockFile(1000),
    });
    expect(result.level).toBe('warn');
    expect(result.messages.length).toBeGreaterThan(0);
  });

  it('blocks when total bytes exceed block threshold', () => {
    const result = assessExportSize({
      followerFiles: [mockFile(BLOCK_TOTAL_BYTES + 1)],
      followingFile: null,
    });
    expect(result.level).toBe('block');
  });

  it('skips when skip flag set', () => {
    expect(assessExportSize({ skip: true }).level).toBe('ok');
  });

  it('warns on high row count from preview', () => {
    const result = assessExportSize({
      followerFiles: [mockFile(1000)],
      followingFile: mockFile(1000),
      preview: { followersCount: 30000, followingCount: 25000 },
    });
    expect(result.level).toBe('warn');
  });
});
