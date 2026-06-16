import { describe, it, expect } from 'vitest';
import { escapeCsvCell } from './utils.js';

describe('escapeCsvCell', () => {
  it('wraps plain text in quotes', () => {
    expect(escapeCsvCell('hello')).toBe('"hello"');
  });

  it('doubles internal double quotes', () => {
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
  });

  it('handles null and undefined as empty string', () => {
    expect(escapeCsvCell(null)).toBe('""');
    expect(escapeCsvCell(undefined)).toBe('""');
  });

  it('stringifies numbers', () => {
    expect(escapeCsvCell(42)).toBe('"42"');
  });
});
