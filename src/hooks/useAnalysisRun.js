import { useRef, useCallback, useEffect } from 'react';
import { probeVerifyServer } from '../lib/verifyInactive.js';
import {
  computeAnalysisResults,
  shouldAutoReconcile,
  reconcileAnalysisResults,
} from '../lib/analysisPipeline.js';
import { saveRunContext, loadRunContext } from '../lib/resultSession.js';
import { enrichWithUnfollowTracking } from '../lib/followerSnapshot.js';

/**
 * Orchestrate instant export analysis + background reconcile.
 * @param {Object} params
 */
export function useAnalysisRun({
  onSubmit,
  onLoadingChange,
  onReconcileProgress,
  onRunProgress,
}) {
  const reconcileAbortRef = useRef(null);
  const lastRunContextRef = useRef(null);
  const lastReconcileDataRef = useRef(null);

  useEffect(() => {
    loadRunContext().then((ctx) => {
      if (ctx) lastRunContextRef.current = ctx;
    });
    return () => {
      reconcileAbortRef.current?.abort();
    };
  }, []);

  const runReconcile = useCallback(
    async (ctx, initialData) => {
      reconcileAbortRef.current?.abort();
      const abortController = new AbortController();
      reconcileAbortRef.current = abortController;
      lastReconcileDataRef.current = initialData;

      onReconcileProgress?.({ percent: 0, label: 'Aligning with Instagram…' });

      try {
        const reconciledData = await reconcileAnalysisResults({
          baseData: initialData,
          followers: ctx.followers,
          following: ctx.following,
          sort: ctx.options.sort,
          verifyFollowers: ctx.options.verifyFollowers,
          instagramFollowersCount: ctx.options.instagramFollowersCount,
          instagramFollowingCount: ctx.options.instagramFollowingCount,
          sourceMeta: ctx.sourceMeta,
          ingestDiagnostics: ctx.ingestDiagnostics,
          signal: abortController.signal,
          onProgress: (progress) => {
            onReconcileProgress?.(progress);
          },
          onPartialUpdate: (partial) => {
            if (!abortController.signal.aborted) {
              lastReconcileDataRef.current = partial;
              onSubmit(partial);
            }
          },
        });

        if (!abortController.signal.aborted) {
          onReconcileProgress?.(null);
          const finalData = await enrichWithUnfollowTracking(reconciledData, ctx.followers);
          onSubmit(finalData);
          if (reconciledData.reconcileStatus === 'complete') {
            lastRunContextRef.current = null;
          }
        }
      } catch (err) {
        if (err?.name === 'AbortError' || abortController.signal.aborted) {
          onReconcileProgress?.(null);
          onSubmit({
            ...(lastReconcileDataRef.current || initialData),
            reconcileStatus: 'cancelled',
          });
          return;
        }
        onReconcileProgress?.(null);
        onSubmit({
          ...(lastReconcileDataRef.current || initialData),
          reconcileStatus: 'failed',
          reconcileError: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [onSubmit, onReconcileProgress],
  );

  const runAnalysis = useCallback(
    async (ingest) => {
      const { followers, following, sourceMeta, ingestDiagnostics, options } = ingest;
      const {
        sort = '',
        verifyMode = 'auto',
        verifyFollowers = false,
        instagramFollowersCount = null,
        instagramFollowingCount = null,
        demo = false,
      } = options;

      const ctx = {
        followers,
        following,
        sourceMeta: { ...sourceMeta, demo: !!demo },
        ingestDiagnostics,
        options: {
          sort,
          verifyMode,
          verifyFollowers,
          instagramFollowersCount,
          instagramFollowingCount,
          demo,
        },
      };
      lastRunContextRef.current = ctx;
      saveRunContext(ctx).catch(() => {});

      onRunProgress?.({ percent: 100, label: 'Computing results…' });

      const probe = await probeVerifyServer();
      const { run: willReconcile, skipReason } = shouldAutoReconcile({
        sourceMeta: ctx.sourceMeta,
        followingCount: following.length,
        verifyMode,
        serverOk: probe.ok,
        serverMessage: probe.message,
      });

      const initialData = computeAnalysisResults({
        followers,
        following,
        sort,
        verifyProfiles: false,
        sourceMeta: ctx.sourceMeta,
        ingestDiagnostics,
        instagramFollowersCount,
        instagramFollowingCount,
        reconcileStatus: willReconcile ? 'running' : 'skipped',
        reconcileSkipReason: willReconcile ? null : skipReason,
      });

      onRunProgress?.(null);
      if (!willReconcile) {
        const enriched = await enrichWithUnfollowTracking(initialData, followers);
        onSubmit(enriched);
      } else {
        onSubmit(initialData);
      }
      onLoadingChange(false);

      if (willReconcile) {
        await runReconcile(ctx, initialData);
      }
    },
    [onSubmit, onLoadingChange, onRunProgress, runReconcile],
  );

  const retryAlignment = useCallback(async () => {
    let ctx = lastRunContextRef.current;
    if (!ctx) {
      ctx = await loadRunContext();
      if (ctx) lastRunContextRef.current = ctx;
    }
    if (!ctx) return;

    const initialData = computeAnalysisResults({
      followers: ctx.followers,
      following: ctx.following,
      sort: ctx.options.sort,
      verifyProfiles: false,
      sourceMeta: ctx.sourceMeta,
      ingestDiagnostics: ctx.ingestDiagnostics,
      instagramFollowersCount: ctx.options.instagramFollowersCount,
      instagramFollowingCount: ctx.options.instagramFollowingCount,
      reconcileStatus: 'running',
    });

    onSubmit(initialData);
    await runReconcile(ctx, initialData);
  }, [onSubmit, runReconcile]);

  const abortReconcile = useCallback(() => {
    reconcileAbortRef.current?.abort();
  }, []);

  return {
    runAnalysis,
    retryAlignment,
    abortReconcile,
    lastRunContextRef,
  };
}
