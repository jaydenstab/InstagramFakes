import React from 'react';
import { X, AlertTriangle, CheckCircle, Info } from 'lucide-react';

const VARIANTS = {
  error: {
    className: 'bg-destructive/10 border-destructive/30 text-destructive',
    icon: AlertTriangle,
  },
  warning: {
    className: 'bg-warning/10 border-warning/30 text-foreground',
    icon: AlertTriangle,
    iconClass: 'text-warning',
  },
  info: {
    className: 'bg-primary/10 border-primary/30 text-foreground',
    icon: Info,
    iconClass: 'text-primary',
  },
  success: {
    className: 'bg-success/10 border-success/30 text-foreground',
    icon: CheckCircle,
    iconClass: 'text-success',
  },
};

export function InlineBanner({ variant = 'info', message, onDismiss, action, className = '' }) {
  const config = VARIANTS[variant] || VARIANTS.info;
  const Icon = config.icon;

  return (
    <div
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${config.className} ${className}`}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${config.iconClass || ''}`} />
      <div className="flex-1 min-w-0">
        <p>{message}</p>
        {action && <div className="mt-2">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 p-1 rounded hover:bg-black/5 transition-colors"
          aria-label="Dismiss"
        >
          <X className="w-4 h-4 opacity-60" />
        </button>
      )}
    </div>
  );
}
