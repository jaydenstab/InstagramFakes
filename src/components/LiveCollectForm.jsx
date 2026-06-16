import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AlertTriangle, Wifi, WifiOff, LogIn, Radio } from 'lucide-react';
import { SORT_OPTIONS } from '../lib/sortOptions.js';
import { runAnalysisPipeline } from '../lib/analysisPipeline.js';
import { enrichWithUnfollowTracking } from '../lib/followerSnapshot.js';
import { getVerifyApiUrl, VERIFY_USERNAMES_MAX } from '../lib/verifyInactive.js';
import {
  fetchCollectHealth,
  startCollectLogin,
  startCollectJob,
  waitForCollectJob,
  fetchCollectResult,
  cancelCollectJob,
  collectLogout,
  formatCollectNetworkError,
  getCollectApiUrl,
} from '../lib/collectApi.js';
import { WorkflowTimeline } from './WorkflowTimeline.jsx';
import { AnalysisOptions } from './AnalysisOptions.jsx';
import { InlineBanner } from './InlineBanner.jsx';
import { SkeletonRows } from './SkeletonRows.jsx';
import { IgCountFields } from './IgCountFields.jsx';
import { useStickyBar, useToast } from '../hooks/useToast.jsx';
import { buildIgCompareHint } from '../lib/igCountHint.js';
import { WatcherPanel } from './WatcherPanel.jsx';

const LOGIN_POLL_MS = 2000;
const LOGIN_POLL_MAX_MS = 3 * 60 * 1000;
const DEV_LIVE_CMD = 'npm run dev:live';

const LiveCollectForm = ({
  onSubmit,
  onLoadingChange,
  onSwitchToExport,
  onDirtyChange,
  onRunProgress,
  onRegisterAbortCollect,
  disabled = false,
}) => {
  const { setStickyBarActive } = useStickyBar();
  const { show: showToast } = useToast();
  const jobIdRef = useRef(null);
  const collectAbortRef = useRef(null);
  const loginPollRef = useRef(null);
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(null);
  const [waitingForLogin, setWaitingForLogin] = useState(false);
  const [consent, setConsent] = useState(false);
  const [sort, setSort] = useState('');
  const [verifyProfiles, setVerifyProfiles] = useState(false);
  const [verifyFollowers, setVerifyFollowers] = useState(false);
  const [instagramFollowersCount, setInstagramFollowersCount] = useState('');
  const [instagramFollowingCount, setInstagramFollowingCount] = useState('');
  const [phase, setPhase] = useState('idle');
  const [progressLabel, setProgressLabel] = useState('');
  const [processingProgress, setProcessingProgress] = useState(0);
  const [loginPending, setLoginPending] = useState(false);
  const [formError, setFormError] = useState(null);
  const [consentError, setConsentError] = useState(null);

  const isDirty =
    phase !== 'collecting' &&
    (consent ||
      sort !== '' ||
      verifyProfiles ||
      verifyFollowers ||
      instagramFollowersCount !== '' ||
      instagramFollowingCount !== '' ||
      loginPending ||
      waitingForLogin);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const refreshHealth = useCallback(async () => {
    try {
      const h = await fetchCollectHealth();
      setHealth(h);
      setHealthError(null);
      return h;
    } catch (err) {
      setHealth(null);
      setHealthError(formatCollectNetworkError(err) || err.message);
      return null;
    }
  }, []);

  const stopLoginPoll = useCallback(() => {
    if (loginPollRef.current) {
      clearInterval(loginPollRef.current);
      loginPollRef.current = null;
    }
    setWaitingForLogin(false);
  }, []);

  const startLoginPoll = useCallback(() => {
    stopLoginPoll();
    setWaitingForLogin(true);
    const startedAt = Date.now();
    loginPollRef.current = setInterval(async () => {
      if (Date.now() - startedAt > LOGIN_POLL_MAX_MS) {
        stopLoginPoll();
        return;
      }
      try {
        const h = await fetchCollectHealth();
        setHealth(h);
        setHealthError(null);
        if (h.loggedIn) {
          stopLoginPoll();
          setLoginPending(false);
          showToast('Logged in to Instagram');
        }
      } catch {
        /* keep polling */
      }
    }, LOGIN_POLL_MS);
  }, [showToast, stopLoginPoll]);

  useEffect(() => {
    refreshHealth();
    return () => stopLoginPoll();
  }, [refreshHealth, stopLoginPoll]);

  const handleCopyDevLive = async () => {
    try {
      await navigator.clipboard.writeText(DEV_LIVE_CMD);
      showToast('Copied npm run dev:live');
    } catch {
      showToast('Copy failed');
    }
  };

  const handleLogin = async () => {
    setFormError(null);
    setLoginPending(true);
    try {
      await startCollectLogin();
      startLoginPoll();
    } catch (err) {
      setFormError(formatCollectNetworkError(err) || err.message);
      setLoginPending(false);
    }
  };

  const handleLogout = async () => {
    setFormError(null);
    stopLoginPoll();
    try {
      await collectLogout();
      await refreshHealth();
      showToast('Logged out of Instagram');
    } catch (err) {
      setFormError(formatCollectNetworkError(err) || err.message);
    }
  };

  const handleCancelCollect = useCallback(async () => {
    collectAbortRef.current?.abort();
    const jobId = jobIdRef.current;
    if (jobId) {
      try {
        await cancelCollectJob(jobId);
      } catch {
        /* ignore */
      }
    }
    jobIdRef.current = null;
    setPhase('idle');
    setProcessingProgress(0);
    setProgressLabel('');
    onRunProgress?.(null);
    onLoadingChange(false);
    showToast('Collection cancelled');
  }, [onLoadingChange, onRunProgress, showToast]);

  useEffect(() => {
    onRegisterAbortCollect?.(() => handleCancelCollect());
  }, [onRegisterAbortCollect, handleCancelCollect]);

  useEffect(() => {
    return () => {
      collectAbortRef.current?.abort();
    };
  }, []);

  const handleCollect = async () => {
    if (!consent) {
      setConsentError('Please confirm you understand the local automation disclaimer.');
      return;
    }
    setConsentError(null);
    setFormError(null);

    const emitRunProgress = (percent, label) => {
      setProcessingProgress(percent);
      setProgressLabel(label);
      onRunProgress?.({ percent, label });
    };

    onLoadingChange(true);
    setPhase('collecting');
    collectAbortRef.current = new AbortController();
    emitRunProgress(5, 'Starting collection…');

    try {
      const { jobId } = await startCollectJob('both');
      jobIdRef.current = jobId;

      await waitForCollectJob(
        jobId,
        (status) => {
          const p = status.progress || {};
          if (status.phase === 'collecting_followers') {
            emitRunProgress(20 + Math.min(30, p.followers / 50), `Collecting followers… ${p.followers.toLocaleString()}`);
          } else if (status.phase === 'collecting_following') {
            emitRunProgress(50 + Math.min(30, p.following / 50), `Collecting following… ${p.following.toLocaleString()}`);
          }
        },
        { signal: collectAbortRef.current.signal },
      );

      emitRunProgress(85, 'Analyzing…');

      const result = await fetchCollectResult(jobId);
      const igFollowers = instagramFollowersCount !== '' ? Number(instagramFollowersCount) : null;
      const igFollowing = instagramFollowingCount !== '' ? Number(instagramFollowingCount) : null;

      const data = await runAnalysisPipeline({
        followers: result.followers,
        following: result.following,
        sort,
        verifyProfiles,
        verifyFollowers,
        onProgress: ({ percent, label }) => {
          emitRunProgress(Math.max(85, percent), label || 'Analyzing…');
        },
        sourceMeta: {
          mode: 'live',
          collectedAt: result.collectedAt,
        },
        ingestDiagnostics: {
          collectionStats: result.stats,
        },
        instagramFollowersCount: igFollowers,
        instagramFollowingCount: igFollowing,
      });

      const enriched = await enrichWithUnfollowTracking(data, result.followers);

      setPhase('idle');
      setProcessingProgress(0);
      setProgressLabel('');
      jobIdRef.current = null;
      onRunProgress?.(null);
      onSubmit(enriched);
    } catch (err) {
      if (err?.name === 'AbortError') {
        setPhase('idle');
        setProcessingProgress(0);
        setProgressLabel('');
        jobIdRef.current = null;
        onRunProgress?.(null);
        return;
      }
      setPhase('error');
      const msg = formatCollectNetworkError(err) || err.message;
      setFormError(msg);
      setProcessingProgress(0);
      setProgressLabel('');
      onRunProgress?.(null);
      onSubmit(null, msg);
    } finally {
      onRunProgress?.(null);
      onLoadingChange(false);
    }
  };

  const currentSortOption = SORT_OPTIONS.find((opt) => opt.value === sort) || SORT_OPTIONS[0];
  const collectorOnline = health?.status === 'ok';
  const isBusy = phase === 'collecting' || processingProgress > 0;
  const isAnalyzing = processingProgress >= 85;

  const serverStatus = healthError
    ? 'error'
    : collectorOnline
      ? 'complete'
      : health === null && !healthError
        ? 'active'
        : 'error';

  const loginStatus = !collectorOnline
    ? 'pending'
    : health?.loggedIn
      ? 'complete'
      : 'active';

  const collectStatus = isAnalyzing
    ? 'complete'
    : phase === 'collecting'
      ? 'active'
      : 'pending';

  const analyzeStatus = isAnalyzing ? 'active' : 'pending';

  const progressBlock = processingProgress > 0 && (
    <div className="space-y-3">
      <div className="progress-container">
        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${processingProgress}%` }} />
        </div>
        <span className="progress-text">{progressLabel || `${Math.round(processingProgress)}%`}</span>
      </div>
      <SkeletonRows count={3} />
    </div>
  );

  const igCompareHint = buildIgCompareHint({
    instagramFollowersCount,
    instagramFollowingCount,
    verifyMode: verifyProfiles ? 'auto' : 'export-only',
  });

  const steps = [
    {
      id: 'server',
      title: 'Collect server',
      status: serverStatus,
      description: 'Start the local collect server and confirm it is reachable.',
      summary: collectorOnline ? `Online · ${getCollectApiUrl()}` : healthError || undefined,
      children: (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm text-foreground">
              {collectorOnline ? (
                <Wifi className="w-4 h-4 text-success" />
              ) : (
                <WifiOff className="w-4 h-4 text-warning" />
              )}
              {healthError
                ? healthError
                : collectorOnline
                  ? `Online · ${getCollectApiUrl()}`
                  : 'Checking collector…'}
            </div>
            <button
              type="button"
              onClick={refreshHealth}
              disabled={isBusy || disabled}
              className="text-sm text-primary hover:text-primary/80 disabled:opacity-50"
            >
              Refresh status
            </button>
          </div>
          {!collectorOnline && !healthError && (
            <p className="text-xs text-secondary">
              Run <code className="bg-secondary px-1.5 py-0.5 rounded">{DEV_LIVE_CMD}</code> or{' '}
              <code className="bg-secondary px-1.5 py-0.5 rounded">npm run collect-server</code> with{' '}
              <code className="bg-secondary px-1.5 py-0.5 rounded">npm run dev</code>.
            </p>
          )}
        </div>
      ),
    },
    {
      id: 'login',
      title: 'Instagram login',
      status: loginStatus,
      description:
        'Log in via a local Chromium window. Credentials never pass through this React app.',
      summary: health?.loggedIn
        ? 'Session active — logged in'
        : collectorOnline
          ? waitingForLogin
            ? 'Waiting for login in browser…'
            : health?.sessionDir
              ? 'Not logged in — previous session on disk'
              : 'Not logged in'
          : undefined,
      children: collectorOnline && (
        <div className="space-y-3">
          {health?.loggedIn ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-success">Session active — you can collect lists.</p>
              <button
                type="button"
                onClick={handleLogout}
                disabled={isBusy || disabled}
                className="text-sm text-secondary hover:text-primary underline disabled:opacity-50"
              >
                Log out of Instagram
              </button>
            </div>
          ) : (
            <>
              {waitingForLogin && (
                <InlineBanner
                  variant="info"
                  message="Waiting for login in the browser window…"
                  action={
                    <button
                      type="button"
                      onClick={stopLoginPoll}
                      className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
                    >
                      Cancel wait
                    </button>
                  }
                />
              )}
              {!health?.loggedIn && health?.sessionDir && !waitingForLogin && (
                <p className="text-xs text-secondary">
                  Previous session found at <code className="bg-secondary px-1 rounded">~/.igchecker/session</code>
                  — log in again if needed.
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleLogin}
                  disabled={isBusy || loginPending || disabled}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground hover:bg-secondary disabled:opacity-50"
                >
                  <LogIn className="w-4 h-4" />
                  {loginPending || waitingForLogin ? 'Opening browser…' : 'Log in to Instagram'}
                </button>
                <button
                  type="button"
                  onClick={refreshHealth}
                  disabled={isBusy || disabled}
                  className="text-sm text-primary hover:text-primary/80 disabled:opacity-50"
                >
                  Refresh status
                </button>
              </div>
            </>
          )}
        </div>
      ),
    },
    {
      id: 'collect',
      title: 'Collect lists',
      status: collectStatus,
      description: 'Fetch followers and following from Instagram locally on your PC.',
      summary: isAnalyzing ? 'Collection complete' : undefined,
      children: (
        <div className="space-y-4">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-left">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => {
                setConsent(e.target.checked);
                if (e.target.checked) setConsentError(null);
              }}
              className="mt-1 h-4 w-4 shrink-0 rounded border-border text-primary"
            />
            <span className="text-sm text-foreground leading-relaxed">
              I understand live collect uses local browser automation on my PC, stores an Instagram session in{' '}
              <code className="text-secondary bg-secondary px-1 rounded">~/.igchecker/session</code>, and may
              violate Instagram&apos;s Terms of Use. My credentials are not sent to this web app.
            </span>
          </label>
          <IgCountFields
            compact
            instagramFollowersCount={instagramFollowersCount}
            instagramFollowingCount={instagramFollowingCount}
            onInstagramFollowersChange={setInstagramFollowersCount}
            onInstagramFollowingChange={setInstagramFollowingCount}
          />
          {igCompareHint && <InlineBanner variant="info" message={igCompareHint} />}
          {consentError && (
            <InlineBanner variant="warning" message={consentError} onDismiss={() => setConsentError(null)} />
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleCollect}
              disabled={!collectorOnline || !health?.loggedIn || isBusy || !consent || disabled}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              <Radio className="w-4 h-4" />
              Collect & analyze
            </button>
            {phase === 'collecting' && !isAnalyzing && (
              <button
                type="button"
                onClick={handleCancelCollect}
                className="inline-flex items-center gap-2 rounded-xl border border-border px-5 py-2.5 text-sm font-medium text-foreground hover:bg-secondary"
              >
                Cancel collection
              </button>
            )}
          </div>
          {phase === 'collecting' && !isAnalyzing && progressBlock}
        </div>
      ),
    },
    {
      id: 'analyze',
      title: 'Analyze',
      status: analyzeStatus,
      description: 'Compare lists in your browser and build follow-back results.',
      children: isAnalyzing && progressBlock,
    },
  ];

  const showStickyCta =
    collectorOnline && health?.loggedIn && consent && !isBusy;

  useEffect(() => {
    setStickyBarActive(showStickyCta);
    return () => setStickyBarActive(false);
  }, [showStickyCta, setStickyBarActive]);

  return (
    <div className={disabled ? 'pointer-events-none opacity-60' : ''}>
      {healthError && (
        <InlineBanner
          variant="warning"
          className="mb-4"
          message={`Collect server offline — run ${DEV_LIVE_CMD} in a terminal (see COLLECT_SETUP.md).`}
          action={
            <button
              type="button"
              onClick={handleCopyDevLive}
              className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
            >
              Copy command
            </button>
          }
        />
      )}
      {formError && (
        <InlineBanner variant="error" message={formError} className="mb-4" onDismiss={() => setFormError(null)} />
      )}
      <WorkflowTimeline steps={steps} />

      <div className="mt-6">
        <WatcherPanel
          loggedIn={Boolean(health?.loggedIn)}
          disabled={disabled || isBusy}
          onLoadingChange={onLoadingChange}
          onWatcherResults={(data) => onSubmit(data)}
        />
      </div>

      <details className="mt-6 group">
        <summary className="details-summary cursor-pointer text-sm font-medium text-foreground hover:text-primary list-none flex items-center gap-2">
          <span className="group-open:rotate-90 transition-transform inline-block">›</span>
          Advanced options
        </summary>
        <div className="mt-4 pl-4 border-l-2 border-border">
          <AnalysisOptions
            sort={sort}
            onSortChange={setSort}
            currentSortOption={currentSortOption}
            showExportDate={false}
            instagramFollowersCount={instagramFollowersCount}
            instagramFollowingCount={instagramFollowingCount}
            onInstagramFollowersChange={setInstagramFollowersCount}
            onInstagramFollowingChange={setInstagramFollowingCount}
            verifyProfiles={verifyProfiles}
            verifyFollowers={verifyFollowers}
            onVerifyProfilesChange={setVerifyProfiles}
            onVerifyFollowersChange={setVerifyFollowers}
            verifyApiUrl={getVerifyApiUrl()}
            verifyMax={VERIFY_USERNAMES_MAX}
            showVerifyMode={false}
          />
        </div>
      </details>

      {onSwitchToExport && (
        <button
          type="button"
          onClick={onSwitchToExport}
          className="mt-6 w-full text-center text-secondary hover:text-primary text-sm underline"
        >
          Use export upload instead
        </button>
      )}

      {phase === 'error' && !formError && (
        <div className="mt-4 flex items-start gap-2 text-warning text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Collection failed. Try logging in again or switch to export upload.</span>
        </div>
      )}

      {showStickyCta && (
        <div className="fixed bottom-0 left-0 right-0 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-card border-t border-border shadow-elevated md:hidden z-40">
          <button
            type="button"
            onClick={handleCollect}
            disabled={disabled}
            className="w-full bg-primary text-primary-foreground py-3.5 px-8 rounded-xl font-medium hover:bg-primary/90 transition-all shadow-sm"
          >
            Collect & analyze
          </button>
        </div>
      )}
    </div>
  );
};

export default LiveCollectForm;
