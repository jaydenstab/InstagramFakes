import { describe, it, expect, vi } from 'vitest';
import { readAllFilesFromEntry } from './readDroppedEntries.js';

describe('readAllFilesFromEntry', () => {
  it('reads a single file entry with relative path', async () => {
    const mockFile = new File(['{}'], 'following.json', { type: 'application/json' });
    const entry = {
      isFile: true,
      isDirectory: false,
      file: (success) => success(mockFile),
    };
    const files = await readAllFilesFromEntry(entry, 'connections/following.json');
    expect(files).toHaveLength(1);
    expect(files[0].name).toBe('following.json');
    expect(files[0].webkitRelativePath).toBe('connections/following.json');
  });

  it('recursively reads directory entries', async () => {
    const mockFile = new File(['[]'], 'followers_1.json', { type: 'application/json' });
    const fileEntry = {
      isFile: true,
      isDirectory: false,
      name: 'followers_1.json',
      file: (success) => success(mockFile),
    };
    const reader = {
      readEntries: vi
        .fn()
        .mockImplementationOnce((cb) => cb([fileEntry]))
        .mockImplementationOnce((cb) => cb([])),
    };
    const dirEntry = {
      isFile: false,
      isDirectory: true,
      name: 'Testing',
      createReader: () => reader,
    };
    const files = await readAllFilesFromEntry(dirEntry, 'Testing');
    expect(files).toHaveLength(1);
    expect(files[0].webkitRelativePath).toBe('Testing/followers_1.json');
  });
});
