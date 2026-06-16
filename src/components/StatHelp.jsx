import React from 'react';
import { HelpCircle } from 'lucide-react';

/**
 * Small help icon with title tooltip for stat cards.
 */
export function StatHelp({ title }) {
  return (
    <span className="inline-flex align-middle ml-1" title={title}>
      <HelpCircle className="w-3.5 h-3.5 text-secondary opacity-70" aria-hidden="true" />
      <span className="sr-only">{title}</span>
    </span>
  );
}

/**
 * @param {'export'|'aligning'|'aligned'|'partial'|'export-only'|'live'} variant
 */
export function AlignmentBadge({ variant }) {
  const styles = {
    export: 'bg-secondary text-secondary',
    aligning: 'bg-primary/15 text-primary',
    aligned: 'bg-success/15 text-success',
    partial: 'bg-warning/15 text-warning',
    'export-only': 'bg-warning/15 text-warning',
    live: 'bg-secondary text-secondary',
  };
  const labels = {
    export: 'Export',
    aligning: 'Aligning…',
    aligned: 'Instagram-aligned',
    partial: 'Partially aligned',
    'export-only': 'Export-only',
    live: 'Live collect',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${styles[variant] || styles.export}`}
    >
      {labels[variant] || variant}
    </span>
  );
}
