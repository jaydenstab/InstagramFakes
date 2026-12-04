import express from 'express';
import cors from 'cors';
import {
  COLLECT_PORT,
  COLLECT_HOST,
  COLLECT_API_TOKEN,
  COLLECT_SESSION_DIR,
} from './constants.js';
import { createJobStore } from './jobStore.js';
import { runCollectJob } from './collector.js';
import {
  openLoginPage,
  closeSession,
  getSessionDir,
  shutdownBrowser,
  checkSessionLoggedIn,
  syncStorageStateIfLoggedIn,
} from './sessionManager.js';

const app = express();
const jobStore = createJobStore();

app.use(cors({ origin: true }));
app.use(express.json());

function authMiddleware(req, res, next) {
  if (!COLLECT_API_TOKEN) return next();
  const token = req.headers['x-collect-token'];
  if (token !== COLLECT_API_TOKEN) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

app.use('/collect', authMiddleware);

app.get('/collect/health', async (req, res) => {
  try {
    const loggedIn = await checkSessionLoggedIn();
    res.json({
      status: 'ok',
      loggedIn,
      sessionDir: getSessionDir(),
      activeJob: jobStore.getActiveJobId(),
    });
  } catch (err) {
    res.json({
      status: 'ok',
      loggedIn: false,
      sessionDir: COLLECT_SESSION_DIR,
      activeJob: jobStore.getActiveJobId(),
      warning: err.message,
    });
  }
});

app.post('/collect/login', async (req, res) => {
  try {
    await openLoginPage();
    res.json({ ok: true, message: 'Browser opened. Log in to Instagram, then return here.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/collect/sync-session', async (req, res) => {
  try {
    const saved = await syncStorageStateIfLoggedIn();
    const loggedIn = saved || (await checkSessionLoggedIn());
    res.json({ ok: true, loggedIn, saved });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/collect/start', (req, res) => {
  try {
    const lists = req.body?.lists || 'both';
    const job = jobStore.create({ lists });
    jobStore.update(job.id, { phase: 'idle' });
    runCollectJob(jobStore, job.id, lists).catch((err) => {
      console.error('[Collect] Job error:', err);
    });
    res.json({ jobId: job.id });
  } catch (err) {
    if (err.code === 'JOB_BUSY') {
      return res.status(409).json({ error: err.message });
    }
    res.status(500).json({ error: err.message });
  }
});

app.get('/collect/status/:jobId', (req, res) => {
  const job = jobStore.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json({
    phase: job.phase,
    progress: job.progress,
    error: job.error,
    partial: job.partial,
  });
});

app.get('/collect/result/:jobId', (req, res) => {
  const job = jobStore.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  if (job.phase !== 'done' || !job.result) {
    return res.status(400).json({ error: 'Job not complete' });
  }
  res.json(job.result);
});

app.delete('/collect/job/:jobId', (req, res) => {
  const ok = jobStore.cancel(req.params.jobId);
  if (!ok) return res.status(404).json({ error: 'Job not found' });
  res.json({ ok: true });
});

app.post('/collect/logout', async (req, res) => {
  try {
    await closeSession();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

process.on('SIGINT', async () => {
  await shutdownBrowser();
  process.exit(0);
});

app.listen(COLLECT_PORT, COLLECT_HOST, () => {
  console.log(`[Collect Server] Running on http://${COLLECT_HOST}:${COLLECT_PORT}`);
  console.log(`[Collect Server] Session dir: ${COLLECT_SESSION_DIR}`);
});
