import React, { useState, useRef, useCallback } from 'react';
import { AlertTriangle, CheckCircle } from 'lucide-react';
import { FileUploadBox } from './FileUploadBox.jsx';
import { ExportDropZone } from './ExportDropZone.jsx';
import { WorkflowTimeline } from './WorkflowTimeline.jsx';
import { InlineBanner } from './InlineBanner.jsx';
import { parseExportAsync } from '../lib/parseExportAsync.js';
import { compareExportSnapshots, buildCompareResultsPayload } from '../lib/compareExports.js';
import { assessExportSize } from '../lib/exportPreflight.js';
import { useDismissibleBanner } from '../hooks/useDismissibleBanner.js';

const CompareExportForm = ({ onSubmit, onLoadingChange, onDirtyChange, disabled = false }) => {
  const [olderFollowers, setOlderFollowers] = useState([]);
  const [olderFollowing, setOlderFollowing] = useState(null);
  const [newerFollowers, setNewerFollowers] = useState([]);
  const [newerFollowing, setNewerFollowing] = useState(null);
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const { dismissed: sizeWarnDismissed, dismiss: dismissSizeWarn } = useDismissibleBanner('export-size-warn-compare');

  const olderFollowersRef = useRef(null);
  const olderFollowingRef = useRef(null);
  const newerFollowersRef = useRef(null);
  const newerFollowingRef = useRef(null);

  const olderReady = olderFollowers.length > 0 && olderFollowing;
  const newerReady = newerFollowers.length > 0 && newerFollowing;
  const ready = olderReady && newerReady;

  const isDirty = olderFollowers.length > 0 || olderFollowing || newerFollowers.length > 0 || newerFollowing;

  React.useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const handleDragOver = (e, setDragging) => {
    e.preventDefault();
    setDragging(true);
  };

  const handleFileSelect = (e, setter, multiple) => {
    const files = Array.from(e.target.files || []);
    if (multiple) setter(files);
    else setter(files[0] || null);
    e.target.value = '';
  };

  const handleDrop = (e, setter, setDragging, multiple) => {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files || []).filter((f) => f.name.endsWith('.json'));
    if (multiple) setter(files);
    else setter(files[0] || null);
  };

  const readFileAsText = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          resolve(JSON.parse(e.target.result));
        } catch (err) {
          reject(new Error(`Failed to parse ${file.name}: ${err.message}`));
        }
      };
      reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
      reader.readAsText(file);
    });

  const parseSnapshot = async (followersFiles, followingFile) => {
    const followerTexts = await Promise.all(followersFiles.map(readFileAsText));
    const followingText = await readFileAsText(followingFile);
    return parseExportAsync({
      followersTexts: followerTexts,
      followingText,
      followerNames: followersFiles.map((f) => f.name),
      followingName: followingFile.name,
    });
  };

  const handleCompare = async () => {
    if (!ready) return;
    setBusy(true);
    onLoadingChange(true);
    setFormError(null);
    try {
      const [older, newer] = await Promise.all([
        parseSnapshot(olderFollowers, olderFollowing),
        parseSnapshot(newerFollowers, newerFollowing),
      ]);
      const diff = compareExportSnapshots({
        older: { followers: older.followers, following: older.following },
        newer: { followers: newer.followers, following: newer.following },
      });
      const payload = buildCompareResultsPayload(diff, {
        olderFollowerFileCount: olderFollowers.length,
        newerFollowerFileCount: newerFollowers.length,
      });
      onSubmit(payload);
    } catch (err) {
      onSubmit(null, err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      onLoadingChange(false);
    }
  };

  const sizeAssessment = assessExportSize({
    followerFiles: [...olderFollowers, ...newerFollowers],
    followingFile: newerFollowing || olderFollowing,
  });

  const fileGrid = (label, followers, setFollowers, following, setFollowing, fRef, folRef, dragF, setDragF, dragFo, setDragFo) => (
    <div className="space-y-3">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <div className="grid md:grid-cols-2 gap-4">
        <FileUploadBox
          title="Followers"
          description="followers_*.json"
          files={followers}
          inputRef={fRef}
          isDragging={dragF}
          multiple
          onDragOver={(e) => handleDragOver(e, setDragF)}
          onDragLeave={() => setDragF(false)}
          onDrop={(e) => handleDrop(e, setFollowers, setDragF, true)}
          onFileSelect={(e) => handleFileSelect(e, setFollowers, true)}
          onPickClick={() => fRef.current?.click()}
          onRemoveFile={(index) => setFollowers((prev) => prev.filter((_, i) => i !== index))}
        />
        <FileUploadBox
          title="Following"
          description="following.json"
          files={following}
          inputRef={folRef}
          isDragging={dragFo}
          multiple={false}
          onDragOver={(e) => handleDragOver(e, setDragFo)}
          onDragLeave={() => setDragFo(false)}
          onDrop={(e) => handleDrop(e, setFollowing, setDragFo, false)}
          onFileSelect={(e) => handleFileSelect(e, setFollowing, false)}
          onPickClick={() => folRef.current?.click()}
          onClear={() => setFollowing(null)}
        />
      </div>
    </div>
  );

  const [dragOldF, setDragOldF] = useState(false);
  const [dragOldFo, setDragOldFo] = useState(false);
  const [dragNewF, setDragNewF] = useState(false);
  const [dragNewFo, setDragNewFo] = useState(false);

  const steps = [
    {
      id: 'older',
      title: 'Older export',
      status: olderReady ? 'complete' : 'active',
      description: 'Upload the earlier Instagram export (baseline).',
      children: fileGrid(
        'Baseline export',
        olderFollowers,
        setOlderFollowers,
        olderFollowing,
        setOlderFollowing,
        olderFollowersRef,
        olderFollowingRef,
        dragOldF,
        setDragOldF,
        dragOldFo,
        setDragOldFo,
      ),
    },
    {
      id: 'newer',
      title: 'Newer export',
      status: newerReady ? 'complete' : olderReady ? 'active' : 'pending',
      description: 'Upload the more recent export to diff against the baseline.',
      children: fileGrid(
        'Newer export',
        newerFollowers,
        setNewerFollowers,
        newerFollowing,
        setNewerFollowing,
        newerFollowersRef,
        newerFollowingRef,
        dragNewF,
        setDragNewF,
        dragNewFo,
        setDragNewFo,
      ),
    },
    {
      id: 'compare',
      title: 'Compare',
      status: busy ? 'active' : ready ? 'active' : 'pending',
      description: 'See who unfollowed you and who you newly followed between exports.',
      children: (
        <button
          type="button"
          onClick={handleCompare}
          disabled={!ready || busy || disabled}
          className="w-full bg-primary text-primary-foreground py-3.5 px-8 rounded-xl font-medium hover:bg-primary/90 transition-all shadow-sm disabled:opacity-50"
        >
          {busy ? 'Comparing…' : 'Compare exports'}
        </button>
      ),
    },
  ];

  return (
    <div className={disabled ? 'pointer-events-none opacity-60' : ''}>
      {formError && (
        <InlineBanner variant="error" message={formError} className="mb-4" onDismiss={() => setFormError(null)} />
      )}
      {sizeAssessment.level !== 'ok' && !sizeWarnDismissed && (
        <InlineBanner
          variant={sizeAssessment.level === 'block' ? 'warning' : 'info'}
          message={sizeAssessment.messages.join(' ')}
          className="mb-4"
          onDismiss={dismissSizeWarn}
        />
      )}
      <WorkflowTimeline steps={steps} />
      {ready && !busy && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 p-4 text-sm">
          <CheckCircle className="w-5 h-5 text-success shrink-0" />
          <p>Both exports ready — compare to see changes between downloads.</p>
        </div>
      )}
      {!ready && (olderFollowers.length > 0 || newerFollowers.length > 0) && (
        <div className="mt-4 flex items-start gap-2 text-secondary text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Upload followers and following JSON for both the older and newer export.</span>
        </div>
      )}
    </div>
  );
};

export default CompareExportForm;
