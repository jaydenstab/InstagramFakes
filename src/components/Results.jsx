import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  UserMinus,
  BarChart3,
  Download,
  CheckCircle,
  Search,
  X,
  Copy,
  ExternalLink,
  ChevronDown,
  AlertTriangle,
  HelpCircle,
} from 'lucide-react';
import { Button } from './ui/button.jsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu.jsx';
import { applySort } from '../lib/igData.js';
import { SORT_OPTIONS } from '../lib/sortOptions.js';
import { escapeCsvCell } from '../lib/utils.js';
import { useToast } from '../hooks/useToast.jsx';
import { useDismissibleBanner } from '../hooks/useDismissibleBanner.js';
import { InlineBanner } from './InlineBanner.jsx';
import { StatHelp, AlignmentBadge } from './StatHelp.jsx';
import { buildIgMismatchBanner } from '../lib/igCountHint.js';
import { formatResultsSummary } from '../lib/formatResultsSummary.js';
import { formatReconcileEta } from '../lib/reconcileEta.js';
import { probeVerifyServer, VERIFY_USERNAMES_MAX } from '../lib/verifyInactive.js';
import {
  getListConfigForMode,
  getListConfigEntry,
  getTabKeysForMode,
  getEmptyListMessage,
} from '../lib/resultsListConfig.js';
import { formatRelativeDate } from '../lib/resultSession.js';
import { StatCard, ConfidenceTag } from './results/ResultsPrimitives.jsx';

const UNFOLLOW_TAB_KEY = 'unfollowedSinceLastCheck';

function readInitialTab(mode = 'export') {
  const tab = new URLSearchParams(window.location.search).get('tab');
  const keys = getTabKeysForMode(mode === 'compare' ? 'compare' : 'export');
  if (tab === UNFOLLOW_TAB_KEY) return UNFOLLOW_TAB_KEY;
  return keys.includes(tab) ? tab : keys[0];
}

const Results = ({ data, reconcileProgress = null, onRetryAlignment, onCancelReconcile, onUploadExport }) => {
  const { show: showToast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [sort, setSort] = useState(data?.appliedSort ?? '');
  const [listType, setListType] = useState(readInitialTab);
  const [focusedIndex, setFocusedIndex] = useState(null);
  const [verifyOnline, setVerifyOnline] = useState(null);
  const headingRef = useRef(null);
  const searchInputRef = useRef(null);
  const tabListRef = useRef(null);
  const tabRefs = useRef({});
  const prevReconcileStatusRef = useRef(data?.reconcileStatus);
  const reconcileSnapshotRef = useRef(null);
  const highlightTimerRef = useRef(null);
  const [highlightStats, setHighlightStats] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  const staleBanner = useDismissibleBanner('stale-export');
  const gapsBanner = useDismissibleBanner('follower-gaps');
  const validationBanner = useDismissibleBanner('validation-summary');
  const igMismatchBanner = useDismissibleBanner('ig-count-mismatch');
  const unavailablePromotedBanner = useDismissibleBanner('unavailable-promoted');
  const unfollowBanner = useDismissibleBanner('unfollow-since-last-check');

  useEffect(() => {
    if (data?.reconcileStatus !== 'running') return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [data?.reconcileStatus]);

  useEffect(() => {
    if (data?.reconcileStatus !== 'failed') return;
    let cancelled = false;
    probeVerifyServer().then((result) => {
      if (!cancelled) setVerifyOnline(result.ok);
    });
    return () => {
      cancelled = true;
    };
  }, [data?.reconcileStatus]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      setIsMobile(false);
      return;
    }
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const prev = prevReconcileStatusRef.current;
    const curr = data?.reconcileStatus;

    if (curr === 'running' && prev !== 'running') {
      reconcileSnapshotRef.current = {
        total: data?.total,
        adjustedFollowingCount: data?.adjustedFollowingCount,
      };
    }

    if (prev === 'running' && curr === 'complete') {
      const snap = reconcileSnapshotRef.current;
      const changed =
        !snap ||
        snap.total !== data?.total ||
        snap.adjustedFollowingCount !== data?.adjustedFollowingCount;
      if (changed) {
        showToast('Counts aligned with Instagram');
      }
      setHighlightStats(true);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => setHighlightStats(false), 2000);
    }

    prevReconcileStatusRef.current = curr;
  }, [data?.reconcileStatus, data?.total, data?.adjustedFollowingCount, showToast]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!data) return;
    const mode = data.sourceMeta?.mode === 'compare' ? 'compare' : 'export';
    const keys = getTabKeysForMode(mode);
    if (listType !== UNFOLLOW_TAB_KEY && !keys.includes(listType)) {
      setListType(keys[0]);
      const params = new URLSearchParams(window.location.search);
      params.set('tab', keys[0]);
      window.history.replaceState(null, '', `?${params.toString()}`);
    }
  }, [data, listType]);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const clearSearch = useCallback(() => {
    setSearchTerm('');
    searchInputRef.current?.focus();
  }, []);

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Escape') {
      if (searchTerm) {
        e.preventDefault();
        clearSearch();
      } else {
        e.currentTarget.blur();
      }
    }
  };

  const setListTypeWithUrl = useCallback((key) => {
    setListType(key);
    setFocusedIndex(null);
    const params = new URLSearchParams(window.location.search);
    params.set('tab', key);
    window.history.replaceState(null, '', `?${params.toString()}`);
  }, []);

  const resultMode = data?.sourceMeta?.mode === 'compare' ? 'compare' : 'export';

  const tabKeys = useMemo(
    () => getTabKeysForMode(resultMode),
    [resultMode],
  );

  const listConfig = useMemo(() => {
    if (listType === UNFOLLOW_TAB_KEY) {
      return {
        label: 'Unfollowed since last check',
        shortLabel: 'Unfollowed',
        icon: UserMinus,
        countKey: 'unfollowedYouTotal',
        dataKey: 'unfollowedYou',
        exportSlug: 'unfollowed-since-last-check',
      };
    }
    return getListConfigEntry(listType, resultMode);
  }, [listType, resultMode]);

  const handleTabListKeyDown = useCallback(
    (e) => {
      if (e.target === searchInputRef.current) return;
      const keys = tabKeys;
      const idx = keys.indexOf(listType);
      if (idx < 0) return;

      let nextIdx = null;
      if (e.key === 'ArrowRight') {
        nextIdx = (idx + 1) % keys.length;
      } else if (e.key === 'ArrowLeft') {
        nextIdx = (idx - 1 + keys.length) % keys.length;
      } else if (e.key === 'Home') {
        nextIdx = 0;
      } else if (e.key === 'End') {
        nextIdx = keys.length - 1;
      } else {
        return;
      }

      e.preventDefault();
      const nextKey = keys[nextIdx];
      setListTypeWithUrl(nextKey);
      tabRefs.current[nextKey]?.focus();
    },
    [listType, setListTypeWithUrl, tabKeys],
  );

  const selectedUsers = useMemo(() => {
    if (!data) return [];
    if (listType === UNFOLLOW_TAB_KEY) {
      return data.unfollowSinceLastCheck?.unfollowedYou || [];
    }
    return data[listConfig.dataKey] || [];
  }, [data, listConfig.dataKey, listType]);

  const searchQuery = useMemo(() => searchTerm.trim().toLowerCase(), [searchTerm]);

  const filteredUsers = useMemo(() => {
    if (!selectedUsers || selectedUsers.length === 0) return [];
    let users = selectedUsers;
    if (searchQuery) {
      users = users.filter((user) => user.value.includes(searchQuery));
    }
    return applySort(users, sort);
  }, [selectedUsers, searchQuery, sort]);

  const currentSortOption = SORT_OPTIONS.find((opt) => opt.value === sort) || SORT_OPTIONS[0];

  const listScrollRef = useRef(null);
  const virtualizer = useVirtualizer({
    count: filteredUsers.length,
    getScrollElement: () => listScrollRef.current,
    estimateSize: () => 81,
    overscan: 10,
    getItemKey: (index) => filteredUsers[index]?.value ?? index,
  });

  const activeCount =
    listType === UNFOLLOW_TAB_KEY
      ? data?.unfollowSinceLastCheck?.unfollowedYouTotal ?? 0
      : data?.[listConfig.countKey] ?? 0;
  const ListIcon = listConfig.icon;

  const generateFilename = (extension) => {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 6);
    return `instagram-${listConfig.exportSlug}-${timestamp}-${random}.${extension}`;
  };

  const exportToJSON = () => {
    const jsonData = {
      total: filteredUsers.length,
      [listConfig.dataKey]: filteredUsers,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(jsonData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = generateFilename('json');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportToCSV = () => {
    const headers = ['Username', 'Profile URL', 'Timestamp'];
    const rows = filteredUsers.map((user) => [
      user.value,
      user.href || `https://www.instagram.com/${user.value}/`,
      user.timestamp || '',
    ]);

    const csvContent = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((row) => row.map(escapeCsvCell).join(',')),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = generateFilename('csv');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const copyToClipboard = async (text, label) => {
    if (!text) return;

    const showSuccess = () => showToast(label || `Copied ${text}`);
    const showFailure = () =>
      showToast('Copy failed — select text manually or check browser permissions', { variant: 'error' });

    const fallbackCopy = () => {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        return document.execCommand('copy');
      } finally {
        document.body.removeChild(textarea);
      }
    };

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        showSuccess();
        return;
      }
      if (fallbackCopy()) {
        showSuccess();
      } else {
        showFailure();
      }
    } catch (err) {
      if (fallbackCopy()) {
        showSuccess();
      } else {
        console.error('Failed to copy:', err);
        showFailure();
      }
    }
  };

  const copyAllUsernames = async () => {
    const text = filteredUsers.map((u) => u.value).join('\n');
    if (!text) return;
    await copyToClipboard(text, `Copied ${filteredUsers.length} usernames`);
  };

  const copySummary = async () => {
    const text = formatResultsSummary(data);
    await copyToClipboard(text, `Summary copied — ${data?.total ?? 0} not following back`);
  };

  const handleListKeyDown = useCallback(
    (e) => {
      if (e.target === searchInputRef.current) return;
      if (filteredUsers.length === 0) return;
      const max = filteredUsers.length - 1;
      if (e.key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedIndex((prev) => {
          const next = prev == null ? 0 : Math.min(prev + 1, max);
          virtualizer.scrollToIndex(next, { align: 'auto' });
          return next;
        });
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedIndex((prev) => {
          const next = prev == null ? 0 : Math.max(prev - 1, 0);
          virtualizer.scrollToIndex(next, { align: 'auto' });
          return next;
        });
      } else if (e.key === 'c' && focusedIndex != null) {
        e.preventDefault();
        copyToClipboard(filteredUsers[focusedIndex].value, `Copied @${filteredUsers[focusedIndex].value}`);
      }
    },
    [filteredUsers, focusedIndex, virtualizer, copyToClipboard],
  );

  useEffect(() => {
    setFocusedIndex((prev) => {
      if (prev == null) return null;
      if (filteredUsers.length === 0) return null;
      return Math.min(prev, filteredUsers.length - 1);
    });
  }, [filteredUsers.length, searchQuery, listType]);

  if (!data) return null;

  const diag = data.diagnostics;
  const isLive = data.sourceMeta?.mode === 'live';
  const isCompare = data.sourceMeta?.mode === 'compare';
  const isReconciling = data.reconcileStatus === 'running' && reconcileProgress != null;
  const reconcileInterrupted = data.reconcileStatus === 'running' && reconcileProgress == null;
  const reconcileComplete = data.reconcileStatus === 'complete';
  const reconcileSkipped = data.reconcileStatus === 'skipped';
  const reconcileFailed = data.reconcileStatus === 'failed';
  const showAdjustedFollowing = (data.verifyRan || reconcileComplete) && data.adjustedFollowingCount != null;
  const showAdjustedFollowers = data.verifyFollowersRan && data.adjustedFollowersCount != null;
  const displayFollowingCount =
    showAdjustedFollowing && !isReconciling ? data.adjustedFollowingCount : data.rawFollowingCount;
  const displayNotFollowingBack = data.total ?? 0;

  const followingBadgeVariant = isLive
    ? 'live'
    : isReconciling
      ? 'aligning'
      : reconcileComplete &&
          showAdjustedFollowing &&
          (data.validationSummary?.unknownCount ?? 0) > 0
        ? 'partial'
        : reconcileComplete && showAdjustedFollowing
          ? 'aligned'
          : reconcileSkipped || data.verifyMode === 'export-only'
            ? 'export-only'
            : 'export';

  const instagramFollowingDelta =
    data.instagramFollowingCount != null && !Number.isNaN(data.instagramFollowingCount)
      ? (data.rawFollowingCount ?? 0) - data.instagramFollowingCount
      : null;
  const showPromotedBreakdown =
    !isLive &&
    diag &&
    (instagramFollowingDelta > 0 ||
      (diag.instagramCompare?.following?.likelyExcluded?.length ?? 0) > 0 ||
      data.instagramFollowersCount != null);

  const exportStale =
    data.exportDate &&
    (() => {
      const d = new Date(data.exportDate);
      if (Number.isNaN(d.getTime())) return false;
      return Date.now() - d.getTime() > 7 * 24 * 60 * 60 * 1000;
    })();

  const sourceLabel = isCompare
    ? 'Compare exports · older → newer'
    : isLive
      ? `Live collect · ${data.sourceMeta?.collectedAt ? new Date(data.sourceMeta.collectedAt).toLocaleString() : 'just now'}`
      : `Export · ${data.followerFileCount ?? 0} file(s)${data.exportDate ? ` · ${data.exportDate}` : ''}`;

  const hasValidationSummary =
    data.validationSummary &&
    (data.validationSummary.unavailableCount > 0 || data.validationSummary.unknownCount > 0);

  const reconcileSkipMessage = (() => {
    if (!reconcileSkipped || isLive) return null;
    switch (data.reconcileSkipReason) {
      case 'export_only':
        return 'Export-only mode — counts reflect your JSON file, not Instagram profile totals.';
      case 'list_too_large':
        return `Following list exceeds ${VERIFY_USERNAMES_MAX.toLocaleString()} accounts — automatic alignment skipped.`;
      case 'mixed_content':
        return 'Verification blocked (HTTPS page, HTTP API). Run locally with npm run dev:full for Instagram-accurate counts.';
      case 'server_offline':
        return 'Verification server offline — counts reflect your export. Run npm run dev:full for Instagram-accurate counts.';
      default:
        return null;
    }
  })();

  const igMismatch = buildIgMismatchBanner(data);

  return (
    <div className="bg-card rounded-2xl shadow-card border border-border overflow-hidden">
      <div className="p-6 md:p-8 border-b border-border">
        <div className="mb-4">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="flex items-center gap-3 text-xl font-semibold text-foreground outline-none"
          >
            <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
              <BarChart3 className="w-5 h-5 text-primary" />
            </div>
            Analysis complete
          </h2>
          <p className="text-secondary text-xs mt-2 ml-[52px]">Source: {sourceLabel}</p>
        </div>

        {isReconciling && (
          <InlineBanner
            variant="info"
            className="mb-4"
            message={(() => {
              const parts = [
                reconcileProgress?.label || 'Aligning with Instagram…',
                reconcileProgress?.percent != null ? `${Math.round(reconcileProgress.percent)}%` : null,
                formatReconcileEta(reconcileProgress?.etaSeconds)
                  ? `~${formatReconcileEta(reconcileProgress.etaSeconds)}`
                  : null,
              ].filter(Boolean);
              return parts.join(' · ');
            })()}
            action={
              onCancelReconcile ? (
                <button
                  type="button"
                  onClick={() => onCancelReconcile()}
                  className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
                >
                  Cancel alignment
                </button>
              ) : undefined
            }
          />
        )}

        {reconcileInterrupted && (
          <InlineBanner
            variant="warning"
            className="mb-4"
            message="Alignment was interrupted. Export counts are shown — retry when the verify server is ready."
            action={
              onRetryAlignment ? (
                <button
                  type="button"
                  onClick={() => onRetryAlignment()}
                  className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
                >
                  Retry alignment
                </button>
              ) : undefined
            }
          />
        )}

        {isLive && diag?.collectionStats?.partial && (
          <InlineBanner
            variant="warning"
            className="mb-4"
            message="Live collection timed out before finishing. Follower and following counts may be incomplete — try collecting again or use export upload for full lists."
          />
        )}

        {data.reconcileStatus === 'cancelled' && (
          <InlineBanner
            variant="info"
            className="mb-4"
            message="Alignment with Instagram was cancelled. Counts reflect your export."
          />
        )}

        {reconcileFailed && data.reconcileError && (
          <InlineBanner
            variant="warning"
            className="mb-4"
            message={`Could not align with Instagram: ${data.reconcileError} Export counts are shown.`}
            action={
              verifyOnline && onRetryAlignment ? (
                <button
                  type="button"
                  onClick={() => onRetryAlignment()}
                  className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
                >
                  Retry alignment
                </button>
              ) : onRetryAlignment ? (
                <button
                  type="button"
                  onClick={() => onRetryAlignment()}
                  className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
                >
                  Retry alignment
                </button>
              ) : undefined
            }
          />
        )}

        {data.sourceMeta?.demo && onUploadExport && (
          <InlineBanner
            variant="info"
            className="mb-4"
            message="This is demo data — upload your own Instagram export for personalized results."
            action={
              <button
                type="button"
                onClick={onUploadExport}
                className="rounded-lg bg-primary text-primary-foreground px-4 py-1.5 text-sm font-medium hover:bg-primary/90 whitespace-nowrap"
              >
                Upload your export
              </button>
            }
          />
        )}

        {reconcileSkipMessage && (
          <InlineBanner variant="info" className="mb-4" message={reconcileSkipMessage} />
        )}

        {!isCompare &&
          data.unfollowSinceLastCheck &&
          !data.unfollowSinceLastCheck.isFirstRun &&
          !unfollowBanner.dismissed && (
            <InlineBanner
              variant={data.unfollowSinceLastCheck.unfollowedYouTotal > 0 ? 'warning' : 'info'}
              className="mb-4"
              message={
                data.unfollowSinceLastCheck.unfollowedYouTotal > 0
                  ? `${data.unfollowSinceLastCheck.unfollowedYouTotal} account(s) unfollowed you since your last check (${formatRelativeDate(data.unfollowSinceLastCheck.since)}).`
                  : data.unfollowSinceLastCheck.newFollowersTotal > 0
                    ? `${data.unfollowSinceLastCheck.newFollowersTotal} new follower(s) since your last check (${formatRelativeDate(data.unfollowSinceLastCheck.since)}).`
                    : `No follower changes since your last check (${formatRelativeDate(data.unfollowSinceLastCheck.since)}).`
              }
              action={
                data.unfollowSinceLastCheck.unfollowedYouTotal > 0 ? (
                  <button
                    type="button"
                    onClick={() => setListTypeWithUrl(UNFOLLOW_TAB_KEY)}
                    className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
                  >
                    View list
                  </button>
                ) : undefined
              }
              onDismiss={unfollowBanner.dismiss}
            />
          )}

        {isCompare ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {Object.entries(getListConfigForMode('compare')).map(([key, cfg]) => (
              <StatCard
                key={key}
                clickable
                tabKey={key}
                listType={listType}
                onSelect={setListTypeWithUrl}
                count={data[cfg.countKey] ?? 0}
                label={cfg.label}
                sublabel="between exports"
                emphasized={key === 'unfollowedYou'}
                className={key === 'unfollowedYou' ? 'border-l-4 border-l-primary shadow-sm' : ''}
              />
            ))}
          </div>
        ) : (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard
            clickable
            tabKey="notFollowingBack"
            listType={listType}
            onSelect={setListTypeWithUrl}
            count={displayNotFollowingBack}
            label="Not following back"
            labelSuffix={
              <StatHelp title="Accounts in your following list who are not in your followers. After alignment, deactivated ghosts are excluded." />
            }
            sublabel={isReconciling ? 'updating…' : 'accounts you follow'}
            emphasized
            animateCount
            highlight={highlightStats}
            className="border-l-4 border-l-primary shadow-sm"
          />
          <StatCard
            count={data.rawFollowersCount ?? 0}
            label="Followers"
            labelSuffix={
              !isLive ? (
                <StatHelp title="Raw count from your export JSON. Instagram profile count may differ if the export is stale." />
              ) : null
            }
            sublabel={isLive ? 'live collect' : `export · ${data.followerFileCount ?? 1} file(s)`}
          >
            {showAdjustedFollowers && (
              <p className="text-secondary text-xs mt-0.5">
                {data.adjustedFollowersCount.toLocaleString()} adjusted
              </p>
            )}
          </StatCard>
          <StatCard
            count={displayFollowingCount}
            label="Following"
            labelSuffix={
              <>
                <AlignmentBadge variant={followingBadgeVariant} />
                {!isLive && (
                  <StatHelp title="Export raw count vs Instagram-aligned count after verification. Ghost accounts deactivated on Instagram are excluded when aligned." />
                )}
              </>
            }
            sublabel={
              isReconciling
                ? 'aligning with Instagram…'
                : showAdjustedFollowing
                  ? `Instagram-aligned · export had ${(data.rawFollowingCount ?? 0).toLocaleString()}`
                  : isLive
                    ? 'live collect'
                    : 'export'
            }
            animateCount={showAdjustedFollowing || isReconciling}
            highlight={highlightStats}
          >
            {showAdjustedFollowing && data.validationSummary?.unavailableCount > 0 && !isReconciling && (
              <p className="text-secondary text-xs mt-0.5">
                {data.validationSummary.unavailableCount} excluded from Instagram count
              </p>
            )}
          </StatCard>
          <StatCard
            clickable
            tabKey="mutuals"
            listType={listType}
            onSelect={setListTypeWithUrl}
            count={data.mutualsTotal ?? 0}
            label="Mutuals"
            sublabel="follow each other"
          />
          <StatCard
            clickable
            tabKey="youDontFollowBack"
            listType={listType}
            onSelect={setListTypeWithUrl}
            count={data.youDontFollowBackTotal || 0}
            label="You don't follow back"
            sublabel="followers you skip"
            className="col-span-2 lg:col-span-1"
          />
        </div>
        )}

        {showPromotedBreakdown && (
          <div className="mt-4 rounded-xl border border-border bg-secondary/50 p-4 text-sm space-y-1">
            <p className="text-foreground font-medium mb-2">Compare to Instagram</p>
            {diag.instagramCompare.followers.explanation && (
              <p className="text-secondary">{diag.instagramCompare.followers.explanation}</p>
            )}
            {diag.instagramCompare.following.explanation && (
              <p className="text-secondary">{diag.instagramCompare.following.explanation}</p>
            )}
            {diag.instagramCompare.following.likelyExcluded?.length > 0 && (
              <div className="mt-2 pt-2 border-t border-border">
                <p className="text-foreground font-medium mb-1.5">
                  Likely excluded from Instagram count ({diag.instagramCompare.following.likelyExcluded.length})
                </p>
                <ul className="text-secondary space-y-1">
                  {diag.instagramCompare.following.likelyExcluded.map(({ username, reason }) => (
                    <li key={username} className="flex items-center justify-between gap-4">
                      <a
                        href={`https://www.instagram.com/${username}/`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline"
                      >
                        @{username}
                      </a>
                      <span className="text-xs">{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {diag && !showPromotedBreakdown && (
          <details className="mt-4 group">
            <summary className="details-summary cursor-pointer text-sm font-medium text-foreground hover:text-primary list-none flex items-center gap-2">
              <span className="group-open:rotate-90 transition-transform inline-block">›</span>
              Count breakdown
            </summary>
            <div className="mt-3 rounded-xl border border-border bg-secondary/30 p-4 text-sm space-y-3">
              <p className="text-secondary">{diag.countNote}</p>
              {isLive && diag.collectionStats && (
                <p className="text-secondary">
                  Collected in {(diag.collectionStats.durationMs / 1000).toFixed(1)}s —{' '}
                  {diag.collectionStats.followersFetched} followers, {diag.collectionStats.followingFetched} following
                  {diag.collectionStats.partial ? ' (partial — timed out)' : ''}
                </p>
              )}
              {diag.perFile?.followers?.length > 0 && (
                <div>
                  <p className="text-foreground font-medium mb-1">Follower files</p>
                  <ul className="text-secondary space-y-0.5">
                    {diag.perFile.followers.map((f) => (
                      <li key={f.name}>
                        {f.name}: {f.extracted} extracted ({f.rawEntries} rows
                        {f.skipped > 0 ? `, ${f.skipped} skipped` : ''})
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {diag.perFile?.following && (
                <p className="text-secondary">
                  {diag.perFile.following.name}: {diag.perFile.following.extracted} extracted (
                  {diag.perFile.following.rawEntries} rows)
                </p>
              )}
              {(diag.dedupRemoved?.followers > 0 || diag.dedupRemoved?.following > 0) && (
                <p className="text-secondary">
                  Duplicates removed: {diag.dedupRemoved.followers} followers,{' '}
                  {diag.dedupRemoved.following} following
                </p>
              )}
              {diag.mathCheck && (
                <p className="text-secondary text-xs">
                  Math check: mutuals + not-following-back = {diag.mathCheck.mutualsPlusNotFollowingBack} /{' '}
                  {diag.mathCheck.followingForCompareLength}
                  {diag.mathCheck.followingMathOk ? ' ✓' : ' (mismatch)'}
                </p>
              )}
            </div>
          </details>
        )}
      </div>

      <div className="p-6 md:p-8">
        <div className="space-y-3 mb-6">
          {exportStale && !isLive && !staleBanner.dismissed && (
            <InlineBanner
              variant="warning"
              message="This export is more than 7 days old. Re-download from Instagram for the latest counts."
              onDismiss={staleBanner.dismiss}
            />
          )}
          {diag?.followerFileGaps?.message && !isLive && !gapsBanner.dismissed && (
            <InlineBanner
              variant="warning"
              message={diag.followerFileGaps.message}
              onDismiss={gapsBanner.dismiss}
            />
          )}
          {hasValidationSummary && !validationBanner.dismissed && (
            <InlineBanner
              variant="info"
              message={`Following verification: ${data.validationSummary.unavailableCount} unavailable, ${data.validationSummary.unknownCount} uncertain. Unavailable accounts are excluded from the not-following-back list.`}
              onDismiss={validationBanner.dismiss}
            />
          )}
          {igMismatch && !igMismatchBanner.dismissed && (
            <InlineBanner
              variant={igMismatch.variant}
              message={igMismatch.message}
              onDismiss={igMismatchBanner.dismiss}
            />
          )}
          {!isLive &&
            !isReconciling &&
            data.validationSummary?.unavailableCount > 0 &&
            !unavailablePromotedBanner.dismissed && (
              <details className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm">
                <summary className="cursor-pointer font-medium text-foreground">
                  {data.validationSummary.unavailableCount} unavailable account(s) excluded from counts
                </summary>
                <p className="text-secondary mt-2">
                  These accounts were deactivated or removed on Instagram. See the list below for details.
                </p>
              </details>
            )}
        </div>

        <div className="mb-6">
          <div
            ref={tabListRef}
            role="tablist"
            aria-label="Result lists"
            className="inline-flex flex-wrap bg-secondary rounded-xl p-1 gap-1"
            onKeyDown={handleTabListKeyDown}
          >
            {Object.entries(getListConfigForMode(resultMode)).map(([key, cfg]) => (
              <button
                key={key}
                ref={(el) => {
                  tabRefs.current[key] = el;
                }}
                type="button"
                role="tab"
                id={`tab-${key}`}
                aria-selected={listType === key}
                aria-controls={`tabpanel-${key}`}
                tabIndex={listType === key ? 0 : -1}
                onClick={() => setListTypeWithUrl(key)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  listType === key
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-secondary hover:text-foreground'
                }`}
              >
                {isMobile ? cfg.shortLabel : cfg.label} ({(data[cfg.countKey] ?? 0).toLocaleString()})
              </button>
            ))}
            {listType === UNFOLLOW_TAB_KEY && (
              <button
                type="button"
                role="tab"
                aria-selected
                className="px-4 py-2 rounded-lg text-sm font-medium bg-card text-foreground shadow-sm"
              >
                Unfollowed since last check ({(data.unfollowSinceLastCheck?.unfollowedYouTotal ?? 0).toLocaleString()})
              </button>
            )}
          </div>
        </div>

        <div
          role="tabpanel"
          id={`tabpanel-${listType}`}
          aria-labelledby={`tab-${listType}`}
        >
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-secondary rounded-xl flex items-center justify-center">
                <ListIcon className="w-5 h-5 text-secondary" />
              </div>
              <div>
                <h3 className="text-foreground font-semibold">{listConfig.label}</h3>
                <p className="text-secondary text-sm">
                  {activeCount.toLocaleString()} accounts
                  {searchTerm && ` (${filteredUsers.length} filtered)`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={copySummary}
                className="flex items-center gap-2 bg-secondary hover:bg-border text-foreground px-4 py-2 rounded-xl transition-all text-sm font-medium"
              >
                <Copy className="w-4 h-4" />
                Copy summary
              </button>
              <button
                type="button"
                onClick={copyAllUsernames}
                disabled={filteredUsers.length === 0}
                className="flex items-center gap-2 bg-secondary hover:bg-border text-foreground px-4 py-2 rounded-xl transition-all text-sm font-medium disabled:opacity-50"
              >
                <Copy className="w-4 h-4" />
                Copy all
              </button>
              <button
                type="button"
                onClick={exportToJSON}
                className="flex items-center gap-2 bg-secondary hover:bg-border text-foreground px-4 py-2 rounded-xl transition-all text-sm font-medium"
                title={searchTerm ? `Exports ${filteredUsers.length} filtered accounts` : 'Exports the current tab list'}
              >
                <Download className="w-4 h-4" />
                Export JSON (this list)
              </button>
              <button
                type="button"
                onClick={exportToCSV}
                className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl transition-all text-sm font-medium"
                title={searchTerm ? `Exports ${filteredUsers.length} filtered accounts` : 'Exports the current tab list'}
              >
                <Download className="w-4 h-4" />
                Export CSV (this list)
              </button>
            </div>
          </div>

        <div className="flex gap-3 mb-2">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Search className="w-5 h-5 text-secondary" />
            </div>
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search users... (press /)"
              className="search-input pr-10"
              aria-label="Search users"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={clearSearch}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-secondary hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="min-w-[140px] justify-between h-[46px]" aria-label="Sort list">
                <span className="flex items-center gap-2">
                  {currentSortOption.icon && <currentSortOption.icon size={16} className="opacity-60" />}
                  {currentSortOption.label}
                </span>
                <ChevronDown className="-me-1 ms-2 opacity-60" size={16} strokeWidth={2} aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Sort list</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                {SORT_OPTIONS.map((option) => (
                  <DropdownMenuItem
                    key={option.value}
                    onClick={() => setSort(option.value)}
                    className={sort === option.value ? 'bg-accent' : ''}
                  >
                    {option.icon && (
                      <option.icon size={16} strokeWidth={2} className="opacity-60" aria-hidden="true" />
                    )}
                    {option.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {searchTerm && (
          <p className="text-secondary text-xs mb-4">
            {filteredUsers.length.toLocaleString()} of {activeCount.toLocaleString()} accounts
          </p>
        )}
        {!searchTerm && <div className="mb-4" />}

        <div
          ref={listScrollRef}
          tabIndex={0}
          role="list"
          aria-label="User list"
          onKeyDown={handleListKeyDown}
          onFocus={() => {
            if (focusedIndex == null && filteredUsers.length > 0) setFocusedIndex(0);
          }}
          className="max-h-[500px] overflow-y-auto rounded-xl border border-border outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {filteredUsers.length > 0 ? (
            <div
              className="relative w-full"
              style={{ height: `${virtualizer.getTotalSize()}px` }}
            >
              {virtualizer.getVirtualItems().map((virtualRow) => {
                const user = filteredUsers[virtualRow.index];
                const isFocused = focusedIndex === virtualRow.index;
                return (
                  <div
                    key={virtualRow.key}
                    id={`list-row-${virtualRow.index}`}
                    className={`absolute left-0 top-0 flex w-full items-center justify-between gap-4 border-b border-border bg-card p-4 transition-all hover:bg-secondary/50 group ${
                      isFocused ? 'ring-2 ring-inset ring-primary bg-primary/5' : ''
                    }`}
                    style={{
                      height: `${virtualRow.size}px`,
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-10 h-10 bg-secondary rounded-xl flex items-center justify-center text-foreground font-medium text-sm shrink-0">
                        {user.value.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <a
                          href={user.href || `https://www.instagram.com/${user.value}/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-foreground hover:text-primary transition-colors font-medium block truncate"
                        >
                          {user.value}
                        </a>
                        {data.verifyRan && user.availabilityStatus && (
                          <div className="mt-1">
                            <ConfidenceTag status={user.availabilityStatus} />
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyToClipboard(user.value, `Copied @${user.value}`)}
                        className="p-2 text-secondary hover:text-primary hover:bg-primary/10 rounded-lg transition-all"
                        title="Copy username"
                        aria-label={`Copy @${user.value}`}
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <a
                        href={user.href || `https://www.instagram.com/${user.value}/`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 text-secondary hover:text-primary hover:bg-primary/10 rounded-lg transition-all"
                        title="Open profile"
                        aria-label={`Open @${user.value} on Instagram`}
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div>
              {searchQuery ? (
                <div className="p-8 text-center text-secondary">No users found matching your search.</div>
              ) : activeCount === 0 || isReconciling ? (
                (() => {
                  const emptyMsg = getEmptyListMessage(listType, data, isReconciling, resultMode);
                  return (
                    <div className="text-center py-12">
                      <div
                        className={`inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-4 ${
                          emptyMsg.icon === 'updating' ? 'bg-primary/10' : 'bg-success/10'
                        }`}
                      >
                        {emptyMsg.icon === 'updating' ? (
                          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <CheckCircle className="w-8 h-8 text-success" />
                        )}
                      </div>
                      <h3 className="text-foreground text-lg font-semibold mb-2">{emptyMsg.title}</h3>
                      <p className="text-secondary">{emptyMsg.subtitle}</p>
                    </div>
                  );
                })()
              ) : (
                <div className="text-center py-12">
                  <div className="inline-flex items-center justify-center w-16 h-16 bg-success/10 rounded-2xl mb-4">
                    <CheckCircle className="w-8 h-8 text-success" />
                  </div>
                  <h3 className="text-foreground text-lg font-semibold mb-2">No accounts in this list</h3>
                  <p className="text-secondary">Try another tab or adjust your filters.</p>
                </div>
              )}
            </div>
          )}
        </div>
        </div>

        {(data.unavailableAccounts?.length > 0 || data.unknownAccounts?.length > 0) && (
          <div className="mt-8 border border-border rounded-xl overflow-hidden">
            <div className="bg-secondary px-4 py-3 border-b border-border">
              <h3 className="font-semibold text-foreground flex items-center gap-2 text-sm">
                <AlertTriangle className="w-5 h-5 text-warning" />
                Unavailable & uncertain accounts (following)
              </h3>
            </div>
            <div className="divide-y divide-border max-h-64 overflow-y-auto">
              {data.unavailableAccounts?.length > 0 && (
                <div className="p-4">
                  <h4 className="text-sm font-medium text-foreground mb-2">
                    Unavailable ({data.unavailableAccounts.length})
                  </h4>
                  <ul className="space-y-1.5 text-sm">
                    {data.unavailableAccounts.map(({ username, reason }) => (
                      <li key={username} className="flex items-center justify-between gap-4 py-1">
                        <a
                          href={`https://www.instagram.com/${username}/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:underline"
                        >
                          {username}
                        </a>
                        <span className="text-secondary text-xs">{reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {data.unavailableAccounts?.length > 0 && data.unknownAccounts?.length > 0 && (
                <div className="h-px bg-border" />
              )}
              {data.unknownAccounts?.length > 0 && (
                <div className="p-4">
                  <h4 className="text-sm font-medium text-foreground mb-2 flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-secondary" />
                    Uncertain ({data.unknownAccounts.length})
                  </h4>
                  <ul className="space-y-1.5 text-sm">
                    {data.unknownAccounts.map(({ username, reason }) => (
                      <li key={username} className="flex items-center justify-between gap-4 py-1">
                        <a
                          href={`https://www.instagram.com/${username}/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:underline"
                        >
                          {username}
                        </a>
                        <span className="text-secondary text-xs">{reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Results;
