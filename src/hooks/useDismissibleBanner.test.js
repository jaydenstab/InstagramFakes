import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDismissibleBanner } from './useDismissibleBanner.js';

describe('useDismissibleBanner', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('starts not dismissed', () => {
    const { result } = renderHook(() => useDismissibleBanner('test-key'));
    expect(result.current.dismissed).toBe(false);
  });

  it('persists dismiss to sessionStorage', () => {
    const { result } = renderHook(() => useDismissibleBanner('test-key'));
    act(() => {
      result.current.dismiss();
    });
    expect(result.current.dismissed).toBe(true);
    expect(sessionStorage.getItem('igchecker-dismiss-test-key')).toBe('1');
  });

  it('reads dismissed state from sessionStorage on mount', () => {
    sessionStorage.setItem('igchecker-dismiss-test-key', '1');
    const { result } = renderHook(() => useDismissibleBanner('test-key'));
    expect(result.current.dismissed).toBe(true);
  });
});
