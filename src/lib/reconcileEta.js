/**
 * Format ETA seconds for display.
 * @param {number | null | undefined} etaSeconds
 * @returns {string | null}
 */
export function formatReconcileEta(etaSeconds) {
  if (etaSeconds == null || Number.isNaN(etaSeconds)) return null;
  if (etaSeconds < 5) return 'almost done';
  if (etaSeconds < 60) return `~${Math.round(etaSeconds)}s`;
  if (etaSeconds < 300) return `~${Math.ceil(etaSeconds / 60)} min`;
  return `~${Math.ceil(etaSeconds / 60)} min`;
}

/**
 * Rolling ETA from verify progress.
 * @param {{
 *   pass: number;
 *   passTotal: number;
 *   current: number;
 *   total: number;
 *   unknownsRemaining: number;
 *   startedAt: number;
 *   batchDurations?: number[];
 * }} info
 * @param {number} batchSize
 * @returns {number | null}
 */
export function computeEtaSeconds(info, batchSize = 20) {
  const durations = info.batchDurations ?? [];
  if (durations.length < 2 || info.startedAt == null) return null;

  const avgBatchMs = durations.reduce((a, b) => a + b, 0) / durations.length;
  const remainingInPass = Math.max(0, info.total - info.current);
  const remainingPasses = Math.max(0, info.passTotal - info.pass);
  const estimatedRemainingBatches =
    Math.ceil(remainingInPass / batchSize) +
    (remainingPasses > 0 ? Math.ceil(info.unknownsRemaining / batchSize) * remainingPasses : 0);

  return Math.round((estimatedRemainingBatches * avgBatchMs) / 1000);
}
