import React from 'react';
import { FileJson, Radio, GitCompare } from 'lucide-react';

const MODES = [
  {
    id: 'export',
    label: 'Export upload',
    badge: 'Recommended',
    description: 'Official Instagram JSON — private, runs in browser',
    icon: FileJson,
  },
  {
    id: 'compare',
    label: 'Compare exports',
    badge: 'Diff',
    description: 'See who unfollowed or who you newly followed between two exports',
    icon: GitCompare,
  },
  {
    id: 'live',
    label: 'Live collect',
    badge: 'Advanced',
    description: 'Log in locally — no export file needed',
    icon: Radio,
  },
];

export function ModePicker({ mode, onModeChange, liveEnabled = true }) {
  return (
    <div
      role="radiogroup"
      aria-label="Analysis mode"
      className="mb-8 grid md:grid-cols-3 gap-4"
    >
      {MODES.map((m) => {
        const Icon = m.icon;
        const active = mode === m.id;
        const disabled = m.id === 'live' && !liveEnabled;
        return (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-disabled={disabled || undefined}
            disabled={disabled}
            onClick={() => onModeChange(m.id)}
            className={`text-left rounded-2xl border p-5 transition-all bg-card ${
              active
                ? 'border-primary bg-primary/5 shadow-card'
                : 'border-border hover:border-primary/40 hover:shadow-sm'
            } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  active ? 'bg-primary/10' : 'bg-secondary'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'text-primary' : 'text-secondary'}`} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-foreground font-medium">{m.label}</span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      m.id === 'export'
                        ? 'bg-primary/10 text-primary'
                        : 'bg-secondary text-secondary'
                    }`}
                  >
                    {m.badge}
                  </span>
                </div>
                <p className="text-secondary text-sm mt-1">{m.description}</p>
                {disabled && (
                  <p className="text-warning text-xs mt-1">Live collect unavailable on this deployment.</p>
                )}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
