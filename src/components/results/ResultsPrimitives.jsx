import React from 'react';
import { useAnimatedCount } from '../../hooks/useAnimatedCount.js';

export function AnimatedStatNumber({ value, emphasized = false }) {
  const display = useAnimatedCount(value);
  return (
    <p className={`text-foreground font-semibold ${emphasized ? 'text-3xl' : 'text-2xl'}`}>
      {display.toLocaleString()}
    </p>
  );
}

export function ConfidenceTag({ status }) {
  if (!status || status === 'not_verified') return null;
  const config = {
    active: { label: 'Verified active', className: 'bg-success/10 text-success' },
    unavailable: { label: 'Excluded ghost', className: 'bg-warning/10 text-warning' },
    unknown: { label: 'Uncertain', className: 'bg-secondary text-secondary' },
  };
  const item = config[status] || config.unknown;
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${item.className}`}>
      {item.label}
    </span>
  );
}

export function StatCard({
  clickable,
  tabKey,
  listType,
  onSelect,
  count,
  label,
  labelSuffix,
  sublabel,
  className = '',
  emphasized = false,
  animateCount = false,
  highlight = false,
  children,
}) {
  const active = clickable && listType === tabKey;
  const inner = (
    <>
      <p className="text-secondary text-sm mb-1 flex items-center flex-wrap gap-1">
        {label}
        {labelSuffix}
      </p>
      {animateCount ? (
        <AnimatedStatNumber value={count} emphasized={emphasized} />
      ) : (
        <p className={`text-foreground font-semibold ${emphasized ? 'text-3xl' : 'text-2xl'}`}>
          {count.toLocaleString()}
        </p>
      )}
      {sublabel && <p className="text-secondary text-xs mt-1">{sublabel}</p>}
      {children}
    </>
  );

  if (clickable) {
    return (
      <button
        type="button"
        onClick={() => onSelect(tabKey)}
        aria-label={`View ${label.toLowerCase()} list (${count.toLocaleString()} accounts)`}
        aria-current={active ? 'true' : undefined}
        aria-pressed={active ? 'true' : 'false'}
        className={`bg-card rounded-xl p-5 border text-left w-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
          active
            ? 'border-primary ring-2 ring-primary/20 shadow-sm'
            : 'border-border hover:border-primary/40'
        } ${highlight ? 'stat-card-highlight' : ''} ${className}`}
      >
        {inner}
      </button>
    );
  }

  return (
    <div className={`bg-card rounded-xl p-5 border border-border ${highlight ? 'stat-card-highlight' : ''} ${className}`}>
      {inner}
    </div>
  );
}
