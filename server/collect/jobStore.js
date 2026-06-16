import { randomUUID } from 'crypto';

/** @typedef {'idle'|'login_check'|'collecting_followers'|'collecting_following'|'done'|'error'} JobPhase */

/**
 * In-memory job store with single active job lock.
 */
export function createJobStore() {
  /** @type {Map<string, object>} */
  const jobs = new Map();
  /** @type {string|null} */
  let activeJobId = null;

  return {
    create(payload = {}) {
      if (activeJobId && jobs.get(activeJobId)?.phase !== 'done' && jobs.get(activeJobId)?.phase !== 'error') {
        const err = new Error('A collection job is already running');
        err.code = 'JOB_BUSY';
        throw err;
      }
      const id = randomUUID();
      const job = {
        id,
        phase: 'idle',
        progress: { followers: 0, following: 0, targetFollowers: null, targetFollowing: null },
        result: null,
        error: null,
        partial: false,
        startedAt: Date.now(),
        ...payload,
      };
      jobs.set(id, job);
      activeJobId = id;
      return job;
    },

    get(id) {
      return jobs.get(id) || null;
    },

    getActiveJobId() {
      return activeJobId;
    },

    update(id, patch) {
      const job = jobs.get(id);
      if (!job) return null;
      Object.assign(job, patch);
      return job;
    },

    cancel(id) {
      const job = jobs.get(id);
      if (!job) return false;
      if (job.phase !== 'done' && job.phase !== 'error') {
        job.phase = 'error';
        job.error = { code: 'cancelled', message: 'Job cancelled' };
      }
      if (activeJobId === id) activeJobId = null;
      return true;
    },

    clearActive() {
      activeJobId = null;
    },
  };
}
