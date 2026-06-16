import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu.jsx';
import { SORT_OPTIONS } from '../lib/sortOptions.js';
import { probeVerifyServer } from '../lib/verifyInactive.js';
import { InlineBanner } from './InlineBanner.jsx';
import { IgCountFields } from './IgCountFields.jsx';
import {
  isUnfollowTrackingEnabled,
  setUnfollowTrackingEnabled,
} from '../lib/followerSnapshot.js';

export function AnalysisOptions({
  sort,
  onSortChange,
  currentSortOption,
  exportDate,
  onExportDateChange,
  showExportDate = false,
  instagramFollowersCount,
  instagramFollowingCount,
  onInstagramFollowersChange,
  onInstagramFollowingChange,
  verifyMode = 'auto',
  onVerifyModeChange,
  verifyFollowers,
  onVerifyFollowersChange,
  verifyApiUrl,
  verifyMax,
  showVerifyMode = true,
  verifyProfiles,
  onVerifyProfilesChange,
  showUnfollowTracking = true,
}) {
  const [verifyProbe, setVerifyProbe] = useState(null);
  const [unfollowTracking, setUnfollowTracking] = useState(isUnfollowTrackingEnabled);

  useEffect(() => {
    let cancelled = false;
    probeVerifyServer().then((result) => {
      if (!cancelled) setVerifyProbe(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const isExportOnly = showVerifyMode ? verifyMode === 'export-only' : !verifyProfiles;

  return (
    <>
      <IgCountFields
        instagramFollowersCount={instagramFollowersCount}
        instagramFollowingCount={instagramFollowingCount}
        onInstagramFollowersChange={onInstagramFollowersChange}
        onInstagramFollowingChange={onInstagramFollowingChange}
      />

      {showExportDate && (
        <div className="mb-6">
          <label className="text-foreground font-medium mb-2 block text-sm">Export date (optional)</label>
          <input
            type="date"
            value={exportDate}
            onChange={(e) => onExportDateChange(e.target.value)}
            className="w-full md:w-auto h-11 px-4 rounded-xl bg-card border border-border text-foreground"
          />
        </div>
      )}

      <div className="mb-6">
        <label className="text-foreground font-medium mb-1 block text-sm">Default sort for results</label>
        <p className="text-secondary text-xs mb-3">
          Applied when analysis completes. You can re-sort on the results page.
        </p>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="w-full flex items-center justify-between h-12 px-4 rounded-xl bg-card border border-border text-foreground hover:bg-secondary transition-all cursor-pointer"
            >
              <span className="flex items-center gap-2">
                {currentSortOption.icon &&
                  React.createElement(currentSortOption.icon, { size: 16, className: 'opacity-60' })}
                {currentSortOption.label}
              </span>
              <ChevronDown className="opacity-60" size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" style={{ minWidth: '100%', width: 'var(--radix-dropdown-menu-trigger-width)' }}>
            <DropdownMenuLabel>Sort Options</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {SORT_OPTIONS.map((option) => (
                <DropdownMenuItem
                  key={option.value}
                  onClick={() => onSortChange(option.value)}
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

      {showUnfollowTracking && (
        <div className="mb-6 rounded-xl border border-border bg-secondary/30 p-4">
          <label className="flex items-start gap-2 text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={unfollowTracking}
              onChange={(e) => {
                const enabled = e.target.checked;
                setUnfollowTrackingEnabled(enabled);
                setUnfollowTracking(enabled);
              }}
              className="mt-0.5"
            />
            <span>
              Track unfollows between checks
              <span className="block text-xs text-secondary mt-1">
                Saves a local follower baseline to show who unfollowed since your last run.
              </span>
            </span>
          </label>
        </div>
      )}

      {showVerifyMode ? (
        <div className="rounded-xl border border-border bg-secondary/50 p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                verifyProbe?.ok
                  ? 'bg-success/15 text-success'
                  : verifyProbe === null
                    ? 'bg-secondary text-secondary'
                    : 'bg-warning/15 text-warning'
              }`}
            >
              {verifyProbe === null
                ? 'Checking verification server…'
                : verifyProbe.ok
                  ? 'Verification server: online'
                  : 'Verification server: offline'}
            </span>
            {!isExportOnly && verifyProbe?.ok && (
              <span className="text-secondary text-xs">Counts will align with Instagram automatically</span>
            )}
          </div>

          {verifyProbe && !verifyProbe.ok && !isExportOnly && (
            <InlineBanner
              variant="warning"
              message={
                verifyProbe.message?.includes('mixed content')
                  ? `${verifyProbe.message} Run locally with npm run dev:full for Instagram-accurate counts.`
                  : `${verifyProbe.message || 'Verification server unreachable.'} Run npm run dev:full for Instagram-accurate counts.`
              }
            />
          )}

          <label className="flex cursor-pointer items-start gap-3 text-left">
            <input
              type="checkbox"
              checked={isExportOnly}
              onChange={(e) => {
                onVerifyModeChange(e.target.checked ? 'export-only' : 'auto');
                if (e.target.checked) onVerifyFollowersChange(false);
              }}
              className="mt-1 h-4 w-4 shrink-0 rounded border-border text-primary"
            />
            <span>
              <span className="block text-foreground font-medium text-sm">Export only (skip verification)</span>
              <span className="mt-1 block text-secondary text-sm leading-relaxed">
                Faster, fully offline. Counts come from your JSON export only — may differ from the Instagram app.
              </span>
            </span>
          </label>

          {!isExportOnly && (
            <label className="flex cursor-pointer items-start gap-3 text-left ml-7">
              <input
                type="checkbox"
                checked={verifyFollowers}
                onChange={(e) => onVerifyFollowersChange(e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 rounded border-border text-primary"
              />
              <span className="text-secondary text-sm">Also verify followers</span>
            </label>
          )}

          {!isExportOnly && (
            <p className="text-secondary text-xs">
              Probes via <code className="text-foreground break-all">{verifyApiUrl}</code>. Max{' '}
              {verifyMax.toLocaleString()} accounts per run.
            </p>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-secondary/50 p-4 space-y-4">
          <label className="flex cursor-pointer items-start gap-3 text-left">
            <input
              type="checkbox"
              checked={verifyProfiles}
              onChange={(e) => {
                onVerifyProfilesChange(e.target.checked);
                if (!e.target.checked) onVerifyFollowersChange(false);
              }}
              className="mt-1 h-4 w-4 shrink-0 rounded border-border text-primary"
            />
            <span>
              <span className="block text-foreground font-medium text-sm">
                Verify profiles (optional)
              </span>
              <span className="mt-1 block text-secondary text-sm leading-relaxed">
                Double-check account availability via <code className="text-foreground break-all">{verifyApiUrl}</code>.
              </span>
            </span>
          </label>
          {verifyProfiles && verifyProbe && !verifyProbe.ok && (
            <InlineBanner variant="warning" message={verifyProbe.message} />
          )}
          {verifyProfiles && (
            <label className="flex cursor-pointer items-start gap-3 text-left ml-7">
              <input
                type="checkbox"
                checked={verifyFollowers}
                onChange={(e) => onVerifyFollowersChange(e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 rounded border-border text-primary"
              />
              <span className="text-secondary text-sm">Also verify followers</span>
            </label>
          )}
        </div>
      )}
    </>
  );
}
