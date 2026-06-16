import React, { useState, useEffect, useCallback } from 'react';
import { Bell, Clock, RefreshCw } from 'lucide-react';
import { Button } from './ui/button.jsx';
import { InlineBanner } from './InlineBanner.jsx';
import {
  isUnfollowTrackingEnabled,
  setUnfollowTrackingEnabled,
  loadFollowerSnapshot,
} from '../lib/followerSnapshot.js';
import { formatRelativeDate } from '../lib/resultSession.js';
import { isTauriApp } from '../lib/tauriBridge.js';
import { getWatcherSettings, saveWatcherSettings } from '../lib/tauriSnapshot.js';
import { runWatcherCheck, buildWatcherResultsPayload } from '../lib/watcherCheck.js';

export function WatcherPanel({
  loggedIn = false,
  onWatcherResults,
  onLoadingChange,
  disabled = false,
}) {
  const [trackingEnabled, setTrackingEnabled] = useState(isUnfollowTrackingEnabled);
  const [lastSnapshot, setLastSnapshot] = useState(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState(null);
  const [isDesktop, setIsDesktop] = useState(false);
  const [watcherEnabled, setWatcherEnabled] = useState(false);
  const [intervalHours, setIntervalHours] = useState(12);

  const refreshSnapshot = useCallback(async () => {
    const snap = await loadFollowerSnapshot();
    setLastSnapshot(snap);
  }, []);

  useEffect(() => {
    refreshSnapshot();
    isTauriApp().then(setIsDesktop);
    getWatcherSettings().then((s) => {
      if (s) {
        setWatcherEnabled(Boolean(s.enabled));
        setIntervalHours(s.intervalHours ?? s.interval_hours ?? 12);
      }
    });
  }, [refreshSnapshot]);

  const handleTrackingToggle = (e) => {
    const enabled = e.target.checked;
    setUnfollowTrackingEnabled(enabled);
    setTrackingEnabled(enabled);
  };

  const handleWatcherToggle = async (e) => {
    const enabled = e.target.checked;
    setWatcherEnabled(enabled);
    const current = (await getWatcherSettings()) || {};
    await saveWatcherSettings({
      ...current,
      enabled,
      intervalHours: intervalHours,
      notifyOnUnfollow: current.notifyOnUnfollow ?? current.notify_on_unfollow ?? true,
      notifyOnNewFollower: current.notifyOnNewFollower ?? current.notify_on_new_follower ?? false,
      quietHoursStart: current.quietHoursStart ?? current.quiet_hours_start ?? 22,
      quietHoursEnd: current.quietHoursEnd ?? current.quiet_hours_end ?? 8,
      maxNamesInNotification: current.maxNamesInNotification ?? current.max_names_in_notification ?? 3,
    });
  };

  const handleIntervalChange = async (e) => {
    const hours = Number(e.target.value) || 12;
    setIntervalHours(hours);
    const current = (await getWatcherSettings()) || {};
    await saveWatcherSettings({
      ...current,
      enabled: watcherEnabled,
      intervalHours: hours,
      notifyOnUnfollow: current.notifyOnUnfollow ?? true,
      notifyOnNewFollower: current.notifyOnNewFollower ?? false,
      quietHoursStart: current.quietHoursStart ?? 22,
      quietHoursEnd: current.quietHoursEnd ?? 8,
      maxNamesInNotification: current.maxNamesInNotification ?? 3,
    });
  };

  const handleCheckNow = async () => {
    if (!loggedIn || !trackingEnabled) return;
    setChecking(true);
    setCheckError(null);
    onLoadingChange?.(true);
    try {
      const result = await runWatcherCheck({
        onProgress: () => {},
      });
      if (result.skipped) {
        setCheckError('Unfollow tracking is disabled.');
        return;
      }
      await refreshSnapshot();
      onWatcherResults?.(buildWatcherResultsPayload(result));
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : String(err));
    } finally {
      setChecking(false);
      onLoadingChange?.(false);
    }
  };

  return (
    <section
      className="rounded-xl border border-border bg-card p-4 space-y-3"
      aria-labelledby="watcher-panel-heading"
    >
      <div className="flex items-center gap-2">
        <Bell className="w-4 h-4 text-primary" aria-hidden />
        <h3 id="watcher-panel-heading" className="text-sm font-semibold text-foreground">
          Unfollow watcher
        </h3>
      </div>

      <label className="flex items-start gap-2 text-sm text-foreground cursor-pointer">
        <input
          type="checkbox"
          checked={trackingEnabled}
          onChange={handleTrackingToggle}
          disabled={disabled}
          className="mt-0.5"
        />
        <span>Track unfollows between checks</span>
      </label>

      {lastSnapshot ? (
        <p className="text-xs text-secondary flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" aria-hidden />
          Last baseline: {formatRelativeDate(lastSnapshot.savedAt)} ({lastSnapshot.followersCount?.toLocaleString() ?? lastSnapshot.followers?.length ?? 0} followers)
        </p>
      ) : (
        <InlineBanner
          variant="info"
          message="No baseline yet. Run a check to save your current follower list — the next check will show who unfollowed."
        />
      )}

      {isDesktop && (
        <div className="space-y-2 pt-1 border-t border-border">
          <label className="flex items-start gap-2 text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={watcherEnabled}
              onChange={handleWatcherToggle}
              disabled={disabled}
              className="mt-0.5"
            />
            <span>Background checks + notifications (desktop)</span>
          </label>
          {watcherEnabled && (
            <label className="flex items-center gap-2 text-xs text-secondary">
              <span>Check every</span>
              <select
                value={intervalHours}
                onChange={handleIntervalChange}
                className="rounded border border-border bg-background px-2 py-1 text-foreground"
                disabled={disabled}
              >
                <option value={6}>6 hours</option>
                <option value={12}>12 hours</option>
                <option value={24}>24 hours</option>
              </select>
            </label>
          )}
        </div>
      )}

      {checkError && <InlineBanner variant="error" message={checkError} />}

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleCheckNow}
        disabled={disabled || !loggedIn || !trackingEnabled || checking}
        className="gap-2"
      >
        <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} aria-hidden />
        {checking ? 'Checking…' : 'Check unfollows now'}
      </Button>

      {!loggedIn && (
        <p className="text-xs text-secondary">Log in to Instagram to run a watcher check.</p>
      )}
    </section>
  );
}
