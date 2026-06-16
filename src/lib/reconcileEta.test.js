import { describe, it, expect } from 'vitest';
import { formatReconcileEta, computeEtaSeconds } from './reconcileEta.js';

describe('reconcileEta', () => {
  it('formats seconds and minutes', () => {
    expect(formatReconcileEta(30)).toBe('~30s');
    expect(formatReconcileEta(90)).toBe('~2 min');
    expect(formatReconcileEta(3)).toBe('almost done');
  });

  it('computes ETA from batch durations', () => {
    const eta = computeEtaSeconds({
      pass: 1,
      passTotal: 3,
      current: 40,
      total: 100,
      unknownsRemaining: 50,
      startedAt: Date.now(),
      batchDurations: [500, 600, 550],
    });
    expect(eta).toBeGreaterThan(0);
  });
});
