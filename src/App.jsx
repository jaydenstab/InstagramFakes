import React, { useState, useCallback, useEffect, useRef } from 'react';
import ExportAccountForm from './components/ExportAccountForm.jsx';
import CompareExportForm from './components/CompareExportForm.jsx';
import LiveCollectForm from './components/LiveCollectForm.jsx';
import { ModePicker } from './components/ModePicker.jsx';
import { AppShell } from './components/AppShell.jsx';
import { ConfirmDialog } from './components/ConfirmDialog.jsx';
import { InlineBanner } from './components/InlineBanner.jsx';
import Results from './components/Results.jsx';
import { useDismissibleBanner } from './hooks/useDismissibleBanner.js';
import { useAnalysisRun } from './hooks/useAnalysisRun.js';
import {
  saveResultSession,
  loadResultSession,
  loadResultSessionAsync,
  clearResultSession,
  formatRelativeDate,
} from './lib/resultSession.js';
import { fetchCollectHealth } from './lib/collectApi.js';
import './styles/index.css';

const liveCollectEnabled = import.meta.env.VITE_ENABLE_LIVE_COLLECT !== '0';
const MODE_STORAGE_KEY = 'igchecker-mode';

function readStoredMode() {
  try {
    const stored = localStorage.getItem(MODE_STORAGE_KEY);
    if (stored === 'export' || stored === 'compare' || (stored === 'live' && liveCollectEnabled)) return stored;
  } catch {
    /* ignore */
  }
  return 'export';
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  );
}

function App() {
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [formKey, setFormKey] = useState(0);
  const [mode, setMode] = useState(readStoredMode);
  const [formDirty, setFormDirty] = useState(false);
  const [pendingMode, setPendingMode] = useState(null);
  const [showModeConfirm, setShowModeConfirm] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [savedSession, setSavedSession] = useState(null);
  const { dismissed: resumeDismissed, dismiss: dismissResume } = useDismissibleBanner('resume');
  const [reconcileProgress, setReconcileProgress] = useState(null);
  const [runProgress, setRunProgress] = useState(null);
  const headingRef = useRef(null);
  const modeConfirmTriggerRef = useRef(null);
  const resetConfirmTriggerRef = useRef(null);
  const retryAlignmentRef = useRef(null);
  const abortReconcileRef = useRef(null);
  const abortCollectRef = useRef(null);
  const [collectOffline, setCollectOffline] = useState(false);

  const shellMode = results ? 'results' : mode;

  useEffect(() => {
    if (!results && !loading) {
      loadResultSessionAsync().then(setSavedSession);
    }
  }, [results, loading]);

  const handleFormSubmit = (data, err) => {
    setLoading(false);
    setRunProgress(null);
    if (err) {
      setError(err);
      setResults(null);
      setReconcileProgress(null);
    } else {
      setError(null);
      setResults(data);
      setFormDirty(false);
      saveResultSession(data).then(() => {
        if (data.reconcileStatus !== 'running') {
          loadResultSessionAsync().then(setSavedSession);
        }
      });
    }
  };

  const handleReconcileProgress = (progress) => {
    setReconcileProgress(progress);
  };

  const handleRunProgress = (progress) => {
    setRunProgress(progress);
  };

  const handleLoadingChange = (isLoading) => {
    setLoading(isLoading);
    if (isLoading) {
      setError(null);
      setResults(null);
      setReconcileProgress(null);
      setRunProgress(null);
    }
  };

  const { runAnalysis, retryAlignment, abortReconcile } = useAnalysisRun({
    onSubmit: handleFormSubmit,
    onLoadingChange: handleLoadingChange,
    onReconcileProgress: handleReconcileProgress,
    onRunProgress: handleRunProgress,
  });

  useEffect(() => {
    retryAlignmentRef.current = retryAlignment;
  }, [retryAlignment]);

  useEffect(() => {
    abortReconcileRef.current = abortReconcile;
  }, [abortReconcile]);

  useEffect(() => {
    if (!liveCollectEnabled || results || mode !== 'live') {
      setCollectOffline(false);
      return undefined;
    }
    let cancelled = false;
    fetchCollectHealth()
      .then(() => {
        if (!cancelled) setCollectOffline(false);
      })
      .catch(() => {
        if (!cancelled) setCollectOffline(true);
      });
    return () => {
      cancelled = true;
    };
  }, [results, mode]);

  const handleReset = () => {
    if (results?.reconcileStatus === 'running') {
      abortReconcileRef.current?.();
    }
    abortCollectRef.current?.();
    setResults(null);
    setError(null);
    setLoading(false);
    setReconcileProgress(null);
    setRunProgress(null);
    setFormDirty(false);
    setShowResetConfirm(false);
    setFormKey((prev) => prev + 1);
    clearResultSession();
    setSavedSession(null);
    const params = new URLSearchParams(window.location.search);
    if (params.has('tab')) {
      params.delete('tab');
      const qs = params.toString();
      window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname);
    }
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    requestAnimationFrame(() => {
      headingRef.current?.focus();
    });
  };

  const requestReset = () => {
    resetConfirmTriggerRef.current = document.activeElement;
    setShowResetConfirm(true);
  };

  const handleResetCancel = () => {
    setShowResetConfirm(false);
  };

  const handleResume = async () => {
    const session = savedSession?.data ? savedSession : await loadResultSessionAsync();
    if (!session?.data) return;
    const resumeMode = session.data.sourceMeta?.mode;
    if (resumeMode === 'compare' || resumeMode === 'export' || resumeMode === 'live') {
      applyModeChange(resumeMode === 'live' && import.meta.env.VITE_ENABLE_LIVE_COLLECT === '0' ? 'export' : resumeMode);
    }
    setResults(session.data);
    dismissResume();
    requestAnimationFrame(() => {
      headingRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      headingRef.current?.focus();
    });
  };

  const handleStartFresh = () => {
    clearResultSession();
    setSavedSession(null);
    dismissResume();
  };

  const applyModeChange = useCallback((nextMode) => {
    setMode(nextMode);
    setFormDirty(false);
    setFormKey((prev) => prev + 1);
    try {
      localStorage.setItem(MODE_STORAGE_KEY, nextMode);
    } catch {
      /* ignore */
    }
  }, []);

  const handleModeChange = (nextMode) => {
    if (nextMode === mode) return;
    if (formDirty) {
      modeConfirmTriggerRef.current = document.activeElement;
      setPendingMode(nextMode);
      setShowModeConfirm(true);
      return;
    }
    applyModeChange(nextMode);
  };

  const handleModeConfirm = () => {
    if (results?.reconcileStatus === 'running') {
      abortReconcileRef.current?.();
    }
    abortCollectRef.current?.();
    if (pendingMode) applyModeChange(pendingMode);
    setPendingMode(null);
    setShowModeConfirm(false);
  };

  const handleModeCancel = () => {
    setPendingMode(null);
    setShowModeConfirm(false);
  };

  const showResumeBanner =
    !results &&
    !loading &&
    !resumeDismissed &&
    savedSession &&
    !savedSession.metadata?.demo &&
    (savedSession.partial || savedSession.data);

  const resumeMessage = savedSession?.partial
    ? savedSession.reconcileInterrupted
      ? `Alignment was interrupted ${formatRelativeDate(savedSession.savedAt)} — upload again or retry from results.`
      : savedSession.metadata?.reconcileStatus === 'cancelled'
        ? `Alignment was cancelled ${formatRelativeDate(savedSession.savedAt)} — resume shows export counts.`
        : `Summary only from ${formatRelativeDate(savedSession.savedAt)} — re-upload your export to see full lists.`
    : savedSession
      ? savedSession.metadata?.mode === 'compare'
        ? `Resume compare from ${formatRelativeDate(savedSession.savedAt)}? ${savedSession.metadata?.unfollowedYouCount ?? 0} unfollowed you · compare`
        : `Resume analysis from ${formatRelativeDate(savedSession.savedAt)}? ${savedSession.metadata?.unfollowedSinceLastCheckCount != null ? `${savedSession.metadata.unfollowedSinceLastCheckCount} unfollowed since last check · ` : ''}${savedSession.metadata?.notFollowingBackCount ?? savedSession.data?.total ?? 0} not following back · ${savedSession.metadata?.mode ?? 'export'}`
      : '';

  const runProgressMessage = runProgress?.label
    ? `${runProgress.label}${runProgress.percent != null ? ` (${Math.round(runProgress.percent)}%)` : ''}`
    : null;

  return (
    <AppShell showReset={!!results} onReset={requestReset} shellMode={shellMode}>
      <div className="text-center mb-8">
        <h1
          ref={headingRef}
          id="workflow-heading"
          tabIndex={-1}
          className="text-2xl font-semibold text-foreground mb-2 outline-none"
        >
          {results ? 'Your results' : "Who's not following you back?"}
        </h1>
        <p className="text-secondary">
          {results
            ? 'Search, filter, and export your follow-back lists'
            : mode === 'live' && collectOffline
              ? 'Start npm run dev:live to enable live collect.'
              : 'Export upload or live collect — your choice'}
        </p>
      </div>

      {loading && runProgressMessage && !results && (
        <InlineBanner variant="info" message={runProgressMessage} className="mb-6" />
      )}

      {showResumeBanner && (
        <InlineBanner
          variant="info"
          message={resumeMessage}
          className="mb-6"
          onDismiss={dismissResume}
          action={
            savedSession.partial ? (
              <button
                type="button"
                onClick={handleStartFresh}
                className="text-sm font-medium text-primary hover:underline"
              >
                Start fresh
              </button>
            ) : (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleResume}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={handleStartFresh}
                  className="text-sm font-medium text-secondary hover:underline"
                >
                  Start fresh
                </button>
              </div>
            )
          }
        />
      )}

      {error && (
        <InlineBanner variant="error" message={error} className="mb-6" onDismiss={() => setError(null)} />
      )}

      {!results && (
        <>
          <ModePicker mode={mode} onModeChange={handleModeChange} liveEnabled={liveCollectEnabled} />
          {mode === 'export' ? (
            <ExportAccountForm
              key={`export-${formKey}`}
              runAnalysis={runAnalysis}
              onSubmit={handleFormSubmit}
              onLoadingChange={handleLoadingChange}
              onReconcileProgress={handleReconcileProgress}
              onRunProgress={handleRunProgress}
              onDirtyChange={setFormDirty}
              disabled={loading}
            />
          ) : mode === 'compare' ? (
            <CompareExportForm
              key={`compare-${formKey}`}
              onSubmit={handleFormSubmit}
              onLoadingChange={handleLoadingChange}
              onDirtyChange={setFormDirty}
              disabled={loading}
            />
          ) : (
            <LiveCollectForm
              key={`live-${formKey}`}
              onSubmit={handleFormSubmit}
              onLoadingChange={handleLoadingChange}
              onRunProgress={handleRunProgress}
              onSwitchToExport={() => handleModeChange('export')}
              onDirtyChange={setFormDirty}
              onRegisterAbortCollect={(fn) => {
                abortCollectRef.current = fn;
              }}
              disabled={loading}
            />
          )}
        </>
      )}

      {results && (
        <Results
          data={results}
          reconcileProgress={reconcileProgress}
          onRetryAlignment={() => retryAlignmentRef.current?.()}
          onCancelReconcile={() => abortReconcileRef.current?.()}
          onUploadExport={() => {
            handleReset();
          }}
        />
      )}

      <ConfirmDialog
        open={showModeConfirm}
        title="Switch mode?"
        description="Switching modes will clear your current upload or settings."
        confirmLabel="Switch"
        cancelLabel="Stay"
        onConfirm={handleModeConfirm}
        onCancel={handleModeCancel}
        returnFocusRef={modeConfirmTriggerRef}
      />

      <ConfirmDialog
        open={showResetConfirm}
        title="Start a new analysis?"
        description="This clears your current results and saved session. You will need to upload or collect again."
        confirmLabel="Start fresh"
        cancelLabel="Stay"
        onConfirm={handleReset}
        onCancel={handleResetCancel}
        returnFocusRef={resetConfirmTriggerRef}
      />
    </AppShell>
  );
}

export default App;
