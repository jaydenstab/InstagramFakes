import React from 'react';

export function IgCountFields({
  instagramFollowersCount,
  instagramFollowingCount,
  onInstagramFollowersChange,
  onInstagramFollowingChange,
  compact = false,
}) {
  return (
    <fieldset className={compact ? 'space-y-3' : 'mb-6 grid md:grid-cols-2 gap-4'}>
      <legend className="text-foreground font-medium text-sm mb-2 block w-full">
        Compare to Instagram (optional)
      </legend>
      <p className="text-secondary text-xs mb-2 md:col-span-2 -mt-1">
        Enter counts from your Instagram profile to explain gaps between export and app totals.
      </p>
      <div>
        <label className="text-foreground font-medium mb-2 block text-sm">Follower count</label>
        <input
          type="number"
          min="0"
          value={instagramFollowersCount}
          onChange={(e) => onInstagramFollowersChange(e.target.value)}
          placeholder="e.g. 412"
          className="w-full h-11 px-4 rounded-xl bg-card border border-border text-foreground placeholder:text-secondary"
        />
      </div>
      <div>
        <label className="text-foreground font-medium mb-2 block text-sm">Following count</label>
        <input
          type="number"
          min="0"
          value={instagramFollowingCount}
          onChange={(e) => onInstagramFollowingChange(e.target.value)}
          placeholder="e.g. 396"
          className="w-full h-11 px-4 rounded-xl bg-card border border-border text-foreground placeholder:text-secondary"
        />
      </div>
    </fieldset>
  );
}
