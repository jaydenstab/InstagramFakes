import React, { useState, useRef, useEffect, useCallback } from 'react';
import { AlertTriangle, CheckCircle } from 'lucide-react';
import { SORT_OPTIONS } from '../lib/sortOptions.js';
import { getVerifyApiUrl, VERIFY_USERNAMES_MAX } from '../lib/verifyInactive.js';
import { getFilesFromDataTransfer } from '../lib/readDroppedEntries.js';
import { detectFollowerFileGaps } from '../lib/exportDiagnostics.js';
import {
  resolveFromFileList,
  resolveFromZipBuffer,
  parseExportDateFromFile,
} from '../lib/resolveExportFiles.js';
import { extractUsersWithStats, dedupeByUsernameWithStats } from '../lib/igData.js';
import { FileUploadBox } from './FileUploadBox.jsx';
import { ExportDropZone } from './ExportDropZone.jsx';
import { AnalysisOptions } from './AnalysisOptions.jsx';
import { WorkflowTimeline } from './WorkflowTimeline.jsx';
import { InlineBanner } from './InlineBanner.jsx';
import { SkeletonRows } from './SkeletonRows.jsx';
import { useDismissibleBanner } from '../hooks/useDismissibleBanner.js';
import { useStickyBar } from '../hooks/useToast.jsx';
import { loadDemoExport } from '../lib/loadDemoExport.js';
import { parseExportAsync } from '../lib/parseExportAsync.js';
import { buildIgCompareHint } from '../lib/igCountHint.js';
import { assessExportSize } from '../lib/exportPreflight.js';
import { IgCountFields } from './IgCountFields.jsx';

const ExportAccountForm = ({
  runAnalysis,
  onSubmit,
  onLoadingChange,
  onDirtyChange,
  onReconcileProgress,
  onRunProgress,
  disabled = false,
}) => {
  const { setStickyBarActive } = useStickyBar();
  const { dismissed: exportGuideDismissed, dismiss: dismissExportGuide } = useDismissibleBanner('export-guide');
  const { dismissed: demoLoadedDismissed, dismiss: dismissDemoLoaded } = useDismissibleBanner('demo-loaded');
  const [followersFiles, setFollowersFiles] = useState([]);
  const [followingFile, setFollowingFile] = useState(null);
  const [sort, setSort] = useState('');
  const [verifyMode, setVerifyMode] = useState('auto');
  const [verifyFollowers, setVerifyFollowers] = useState(false);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [isDraggingFollowers, setIsDraggingFollowers] = useState(false);
  const [isDraggingFollowing, setIsDraggingFollowing] = useState(false);
  const [exportDate, setExportDate] = useState('');
  const [instagramFollowersCount, setInstagramFollowersCount] = useState('');
  const [instagramFollowingCount, setInstagramFollowingCount] = useState('');
  const [preview, setPreview] = useState(null);
  const [gapWarning, setGapWarning] = useState(null);
  const [formError, setFormError] = useState(null);
  const [exportResolved, setExportResolved] = useState(false);
  const [showDemoReplace, setShowDemoReplace] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState(null);
  const [isDemoLoaded, setIsDemoLoaded] = useState(false);
  const followersInputRef = useRef(null);
  const followingInputRef = useRef(null);

  const { dismissed: sizeWarnDismissed, dismiss: dismissSizeWarn } = useDismissibleBanner('export-size-warn');

  const filesReady = followersFiles.length > 0 && followingFile;
  const hasUpload = followersFiles.length > 0 || followingFile;
  const isDirty =
    hasUpload ||
    exportDate !== '' ||
    instagramFollowersCount !== '' ||
    instagramFollowingCount !== '' ||
    sort !== '' ||
    verifyMode !== 'auto' ||
    verifyFollowers;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const readFileAsText = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          resolve(JSON.parse(e.target.result));
        } catch (err) {
          reject(new Error(`Failed to parse JSON file ${file.name}: ${err.message}`));
        }
      };
      reader.onerror = () => reject(new Error(`Failed to read file ${file.name}`));
      reader.readAsText(file);
    });
  };

  const updateGapWarning = useCallback((files) => {
    setGapWarning(detectFollowerFileGaps(files).message);
  }, []);

  useEffect(() => {
    updateGapWarning(followersFiles.length ? followersFiles : []);
    if (!followersFiles.length) setGapWarning(null);
  }, [followersFiles, updateGapWarning]);

  const buildPreview = useCallback(async () => {
    if (!followersFiles.length || !followingFile) {
      setPreview(null);
      return;
    }
    try {
      const followerRaw = await Promise.all(followersFiles.map(readFileAsText));
      const followingRaw = await readFileAsText(followingFile);
      let followerAccum = [];
      for (let i = 0; i < followerRaw.length; i += 1) {
        followerAccum.push(...extractUsersWithStats(followerRaw[i]).users);
      }
      const { users: followers, removed: followersDedup } = dedupeByUsernameWithStats(followerAccum);
      const { users: following, removed: followingDedup } = dedupeByUsernameWithStats(
        extractUsersWithStats(followingRaw).users,
      );
      setPreview({
        followersCount: followers.length,
        followingCount: following.length,
        followerFileCount: followersFiles.length,
        followersDedup,
        followingDedup,
        gapWarning: detectFollowerFileGaps(followersFiles).message,
      });
    } catch {
      setPreview(null);
    }
  }, [followersFiles, followingFile]);

  useEffect(() => {
    buildPreview();
  }, [buildPreview]);

  const handleExportResolved = async ({ type, file, files }) => {
    setIsDemoLoaded(false);
    setFormError(null);
    try {
      if (type === 'zip') {
        const JSZip = (await import('jszip')).default;
        const resolved = await resolveFromZipBuffer(await file.arrayBuffer(), JSZip);
        if (resolved.followersFiles.length) setFollowersFiles(resolved.followersFiles);
        if (resolved.followingFile) setFollowingFile(resolved.followingFile);
        if (resolved.exportDate) setExportDate(resolved.exportDate);
        if (resolved.followersFiles.length || resolved.followingFile) {
          setExportResolved(true);
        }
        if (!resolved.followersFiles.length && !resolved.followingFile) {
          setFormError('No followers_*.json or following.json found in the zip.');
        }
      } else {
        const resolved = resolveFromFileList(files);
        if (resolved.followersFiles.length) setFollowersFiles(resolved.followersFiles);
        if (resolved.followingFile) setFollowingFile(resolved.followingFile);
        if (resolved.exportDateFile) {
          const date = await parseExportDateFromFile(resolved.exportDateFile);
          if (date) setExportDate(date);
        }
        if (resolved.followersFiles.length || resolved.followingFile) {
          setExportResolved(true);
        }
        if (!resolved.followersFiles.length && !resolved.followingFile) {
          setFormError('No followers_*.json or following.json found in the folder.');
        }
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to read export archive.');
    }
  };

  const handleDragOver = (e, setDragging) => {
    e.preventDefault();
    setDragging(true);
  };

  const handleDrop = async (e, setFile, setDragging, isMultiple = false) => {
    e.preventDefault();
    setDragging(false);
    setFormError(null);
    setIsDemoLoaded(false);
    const dropped = await getFilesFromDataTransfer(e.dataTransfer);
    const files = dropped.filter((f) => f.name.endsWith('.json'));
    if (!files.length) {
      setFormError('Please upload JSON file(s) from your Instagram export.');
      return;
    }
    if (isMultiple) {
      const followerFiles = files.filter((f) => /followers_\d+\.json$/i.test(f.webkitRelativePath || f.name));
      if (followerFiles.length) {
        setFollowersFiles((prev) => [...prev, ...followerFiles]);
      } else {
        setFollowersFiles((prev) => [...prev, ...files]);
      }
    } else {
      const match = files.find((f) => /following\.json$/i.test(f.webkitRelativePath || f.name));
      setFile(match || files[0]);
    }
  };

  const handleFileSelect = (e, setFile, isMultiple = false) => {
    setFormError(null);
    setIsDemoLoaded(false);
    const files = Array.from(e.target.files || []).filter((f) => f.name.endsWith('.json'));
    if (!files.length) {
      setFormError('Please upload JSON file(s)');
      return;
    }
    if (isMultiple) {
      setFollowersFiles((prev) => [...prev, ...files]);
    } else {
      setFile(files[0]);
    }
    e.target.value = '';
  };

  const emitRunProgress = useCallback(
    (percent, label) => {
      setProcessingProgress(percent);
      setProgressLabel(label);
      onRunProgress?.({ percent, label });
    },
    [onRunProgress],
  );

  const applyDemoFiles = useCallback(async () => {
    setDemoLoading(true);
    setDemoError(null);
    setShowDemoReplace(false);
    try {
      const { followersFiles: demoFollowers, followingFile: demoFollowing } = await loadDemoExport();
      setFollowersFiles(demoFollowers);
      setFollowingFile(demoFollowing);
      setExportResolved(false);
      setFormError(null);
      setIsDemoLoaded(true);
      setInstagramFollowersCount('414');
      setInstagramFollowingCount('392');
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : String(err));
    } finally {
      setDemoLoading(false);
    }
  }, []);

  const handleTryDemo = () => {
    if (hasUpload) {
      setShowDemoReplace(true);
      return;
    }
    applyDemoFiles();
  };

  const handleRunDemoAnalysis = async () => {
    if (!followersFiles.length || !followingFile) {
      await applyDemoFiles();
    }
    if (!followersFiles.length || !followingFile) {
      const { followersFiles: df, followingFile: ff } = await loadDemoExport();
      setFollowersFiles(df);
      setFollowingFile(ff);
      setInstagramFollowersCount('414');
      setInstagramFollowingCount('392');
      setIsDemoLoaded(true);
      await runDemoWithFiles(df, ff);
      return;
    }
    await runDemoWithFiles(followersFiles, followingFile);
  };

  const runDemoWithFiles = async (fFiles, fFile) => {
    setFormError(null);
    onLoadingChange(true);
    emitRunProgress(10, 'Reading demo files…');
    try {
      const [followersRawArray, followingRaw] = await Promise.all([
        Promise.all(fFiles.map(readFileAsText)),
        readFileAsText(fFile),
      ]);
      emitRunProgress(40, 'Parsing demo export…');
      const parsed = await parseExportAsync({
        followersTexts: followersRawArray,
        followingText: followingRaw,
        followerNames: fFiles.map((f) => f.name),
        followingName: fFile.name,
      });
      const {
        followers,
        following,
        followerPerFile,
        followingPerFile,
        followersDedupRemoved,
        followingDedupRemoved,
      } = parsed;
      const igFollowers = 414;
      const igFollowing = 392;
      await runAnalysis({
        followers,
        following,
        sourceMeta: {
          mode: 'export',
          exportDate: exportDate || null,
          followerFileCount: fFiles.length,
          demo: true,
        },
        ingestDiagnostics: {
          followerPerFile,
          followingPerFile,
          followersDedupRemoved,
          followingDedupRemoved,
          followerFileGaps: detectFollowerFileGaps(fFiles),
        },
        options: {
          sort,
          verifyMode,
          verifyFollowers,
          instagramFollowersCount: igFollowers,
          instagramFollowingCount: igFollowing,
          demo: true,
        },
      });
    } catch (err) {
      emitRunProgress(null);
      onSubmit(null, err instanceof Error ? err.message : String(err));
      onLoadingChange(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!followersFiles?.length || !followingFile) {
      setFormError('Please upload at least one followers JSON file and one following JSON file.');
      return;
    }

    setFormError(null);
    onLoadingChange(true);
    emitRunProgress(10, 'Reading files…');

    try {
      const [followersRawArray, followingRaw] = await Promise.all([
        Promise.all(followersFiles.map(readFileAsText)),
        readFileAsText(followingFile),
      ]);

      emitRunProgress(40, 'Parsing followers and following…');

      const parsed = await parseExportAsync({
        followersTexts: followersRawArray,
        followingText: followingRaw,
        followerNames: followersFiles.map((f) => f.name),
        followingName: followingFile.name,
      });

      const {
        followers,
        following,
        followerPerFile,
        followingPerFile,
        followersDedupRemoved,
        followingDedupRemoved,
      } = parsed;

      const igFollowers = instagramFollowersCount !== '' ? Number(instagramFollowersCount) : null;
      const igFollowing = instagramFollowingCount !== '' ? Number(instagramFollowingCount) : null;

      emitRunProgress(100, 'Computing results…');

      await runAnalysis({
        followers,
        following,
        sourceMeta: {
          mode: 'export',
          exportDate: exportDate || null,
          followerFileCount: followersFiles.length,
          demo: isDemoLoaded,
        },
        ingestDiagnostics: {
          followerPerFile,
          followingPerFile,
          followersDedupRemoved,
          followingDedupRemoved,
          followerFileGaps: detectFollowerFileGaps(followersFiles),
        },
        options: {
          sort,
          verifyMode,
          verifyFollowers,
          instagramFollowersCount: igFollowers,
          instagramFollowingCount: igFollowing,
          demo: isDemoLoaded,
        },
      });
    } catch (err) {
      setProcessingProgress(0);
      setProgressLabel('');
      onRunProgress?.(null);
      onSubmit(null, err instanceof Error ? err.message : String(err));
    } finally {
      onRunProgress?.(null);
      onLoadingChange(false);
    }
  };

  const isProcessing = processingProgress > 0;
  const showStickyCta = filesReady && !isProcessing;

  useEffect(() => {
    setStickyBarActive(showStickyCta);
    return () => setStickyBarActive(false);
  }, [showStickyCta, setStickyBarActive]);

  const currentSortOption = SORT_OPTIONS.find((opt) => opt.value === sort) || SORT_OPTIONS[0];

  const uploadStatus = exportResolved || filesReady ? 'complete' : 'active';
  const reviewStatus = filesReady ? 'complete' : hasUpload ? 'active' : 'pending';
  const analyzeStatus = isProcessing ? 'active' : filesReady ? 'active' : 'pending';

  const gapMessage = gapWarning || preview?.gapWarning;
  const igCompareHint = buildIgCompareHint({
    preview,
    instagramFollowersCount,
    instagramFollowingCount,
    verifyMode,
  });
  const sizeAssessment = assessExportSize({
    followerFiles: followersFiles,
    followingFile,
    preview,
    skip: isDemoLoaded,
  });
  const previewSummary = preview
    ? `${preview.followersCount.toLocaleString()} followers · ${preview.followingCount.toLocaleString()} following · ${preview.followerFileCount} file(s)`
    : null;

  const steps = [
    {
      id: 'upload',
      title: 'Upload export',
      status: uploadStatus,
      description: 'Drop your Instagram export .zip or folder, or upload JSON files manually in step 2.',
      summary: exportResolved ? 'Export archive loaded' : undefined,
      children: (
        <div className="space-y-4">
          {!exportGuideDismissed && !exportResolved && !filesReady && (
            <InlineBanner
              variant="info"
              message="How to get your export: (1) Instagram → Settings → Your activity → Download your information. (2) Select Followers and Following in JSON format. (3) Upload the folder or .zip here."
              onDismiss={dismissExportGuide}
              action={
                <a
                  href="https://accountscenter.instagram.com/info_and_permissions/dyi/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Open Instagram download page
                </a>
              }
            />
          )}
          <ExportDropZone
            onResolved={handleExportResolved}
            onError={setFormError}
            disabled={isProcessing || disabled}
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleTryDemo}
              disabled={isProcessing || disabled || demoLoading}
              className="text-sm font-medium text-primary hover:underline disabled:opacity-50"
            >
              {demoLoading ? 'Loading demo…' : 'Try demo data'}
            </button>
          </div>
          {showDemoReplace && (
            <InlineBanner
              variant="warning"
              message="Replace current files with demo data?"
              action={
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={applyDemoFiles}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDemoReplace(false)}
                    className="text-sm font-medium text-secondary hover:underline"
                  >
                    Cancel
                  </button>
                </div>
              }
            />
          )}
          {demoError && (
            <InlineBanner variant="error" message={demoError} onDismiss={() => setDemoError(null)} />
          )}
          {isDemoLoaded && !demoLoadedDismissed && (
            <InlineBanner
              variant="info"
              message="Demo data loaded — not your account. Upload your own export for real results."
              onDismiss={dismissDemoLoaded}
            />
          )}
        </div>
      ),
    },
    {
      id: 'review',
      title: 'Review files',
      status: reviewStatus,
      description: 'Confirm followers_*.json and following.json are present.',
      summary: previewSummary || (hasUpload ? 'Waiting for both file types' : undefined),
      children: (
        <div className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <FileUploadBox
              title="Followers"
              description="followers_1.json, followers_2.json, etc."
              files={followersFiles}
              inputRef={followersInputRef}
              isDragging={isDraggingFollowers}
              multiple={true}
              onDragOver={(e) => handleDragOver(e, setIsDraggingFollowers)}
              onDragLeave={() => setIsDraggingFollowers(false)}
              onDrop={(e) => handleDrop(e, setFollowersFiles, setIsDraggingFollowers, true)}
              onFileSelect={(e) => handleFileSelect(e, setFollowersFiles, true)}
              onPickClick={() => followersInputRef.current?.click()}
              onRemoveFile={(index) =>
                setFollowersFiles((prev) => prev.filter((_, i) => i !== index))
              }
            />
            <FileUploadBox
              title="Following"
              description="following.json"
              files={followingFile}
              inputRef={followingInputRef}
              isDragging={isDraggingFollowing}
              multiple={false}
              onDragOver={(e) => handleDragOver(e, setIsDraggingFollowing)}
              onDragLeave={() => setIsDraggingFollowing(false)}
              onDrop={(e) => handleDrop(e, setFollowingFile, setIsDraggingFollowing, false)}
              onFileSelect={(e) => handleFileSelect(e, setFollowingFile, false)}
              onPickClick={() => followingInputRef.current?.click()}
              onClear={() => setFollowingFile(null)}
            />
          </div>
          {gapMessage && (
            <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-foreground">
              <AlertTriangle className="w-5 h-5 shrink-0 text-warning" />
              <p>{gapMessage}</p>
            </div>
          )}
          {preview && (
            <div className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 p-4 text-sm text-foreground">
              <CheckCircle className="w-5 h-5 text-success shrink-0" />
              <p>
                <strong>{preview.followersCount.toLocaleString()}</strong> followers from{' '}
                {preview.followerFileCount} file{preview.followerFileCount !== 1 ? 's' : ''},{' '}
                <strong>{preview.followingCount.toLocaleString()}</strong> following
              </p>
            </div>
          )}
          <IgCountFields
            compact
            instagramFollowersCount={instagramFollowersCount}
            instagramFollowingCount={instagramFollowingCount}
            onInstagramFollowersChange={setInstagramFollowersCount}
            onInstagramFollowingChange={setInstagramFollowingCount}
          />
          {igCompareHint && <InlineBanner variant="info" message={igCompareHint} />}
          {sizeAssessment.level !== 'ok' && !sizeWarnDismissed && (
            <InlineBanner
              variant={sizeAssessment.level === 'block' ? 'warning' : 'info'}
              message={sizeAssessment.messages.join(' ')}
              onDismiss={dismissSizeWarn}
            />
          )}
        </div>
      ),
    },
    {
      id: 'analyze',
      title: 'Analyze',
      status: analyzeStatus,
      description: 'Compare followers and following to find who does not follow you back.',
      summary: filesReady && !isProcessing ? 'Ready to analyze' : undefined,
      children: (
        <div className="space-y-4">
          {isProcessing && (
            <>
              <div className="progress-container">
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${processingProgress}%` }} />
                </div>
                <span className="progress-text">{progressLabel || `${Math.round(processingProgress)}%`}</span>
              </div>
              <SkeletonRows count={3} />
            </>
          )}
          <button
            type="submit"
            disabled={isProcessing || !filesReady || disabled}
            className="w-full bg-primary text-primary-foreground py-3.5 px-8 rounded-xl font-medium hover:bg-primary/90 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isProcessing ? 'Processing...' : 'Check follow-back'}
          </button>
        </div>
      ),
    },
  ];

  return (
    <form onSubmit={handleSubmit} className={disabled ? 'pointer-events-none opacity-60' : ''}>
      {formError && (
        <InlineBanner variant="error" message={formError} className="mb-4" onDismiss={() => setFormError(null)} />
      )}

      {!filesReady && !isProcessing && (
        <div className="mb-6 rounded-2xl border border-primary/30 bg-primary/5 p-5 text-center">
          <p className="text-foreground font-medium mb-1">New here? Try the demo first</p>
          <p className="text-secondary text-sm mb-4">
            See accurate Instagram-aligned counts in under a minute — no export needed.
          </p>
          <button
            type="button"
            disabled={disabled || demoLoading || isProcessing}
            onClick={handleRunDemoAnalysis}
            className="inline-flex items-center justify-center rounded-xl bg-primary text-primary-foreground px-6 py-2.5 text-sm font-medium hover:bg-primary/90 transition-all disabled:opacity-50"
          >
            {demoLoading ? 'Loading demo…' : 'Try demo — see how it works'}
          </button>
        </div>
      )}

      <WorkflowTimeline steps={steps} />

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
            exportDate={exportDate}
            onExportDateChange={setExportDate}
            showExportDate={true}
            instagramFollowersCount={instagramFollowersCount}
            instagramFollowingCount={instagramFollowingCount}
            onInstagramFollowersChange={setInstagramFollowersCount}
            onInstagramFollowingChange={setInstagramFollowingCount}
            verifyMode={verifyMode}
            onVerifyModeChange={setVerifyMode}
            verifyFollowers={verifyFollowers}
            onVerifyFollowersChange={setVerifyFollowers}
            verifyApiUrl={getVerifyApiUrl()}
            verifyMax={VERIFY_USERNAMES_MAX}
            showVerifyMode={true}
          />
        </div>
      </details>

      {filesReady && !isProcessing && (
        <div className="fixed bottom-0 left-0 right-0 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-card border-t border-border shadow-elevated md:hidden z-40">
          <button
            type="submit"
            disabled={disabled}
            className="w-full bg-primary text-primary-foreground py-3.5 px-8 rounded-xl font-medium hover:bg-primary/90 transition-all shadow-sm"
          >
            Check follow-back
          </button>
        </div>
      )}
    </form>
  );
};

export default ExportAccountForm;
