import React, { useState } from 'react';
import { Check, Circle, AlertTriangle, ChevronDown } from 'lucide-react';

const STATUS_CONFIG = {
  complete: {
    icon: Check,
    iconClass: 'bg-success text-primary-foreground',
    label: 'Complete',
    labelClass: 'text-success',
  },
  active: {
    icon: Circle,
    iconClass: 'bg-primary text-primary-foreground',
    label: 'In progress',
    labelClass: 'text-primary',
  },
  pending: {
    icon: Circle,
    iconClass: 'bg-border text-secondary',
    label: 'Pending',
    labelClass: 'text-secondary',
  },
  error: {
    icon: AlertTriangle,
    iconClass: 'bg-warning text-warning-foreground',
    label: 'Needs attention',
    labelClass: 'text-warning',
  },
};

function StepIndicator({ status, isLast }) {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.pending;
  const Icon = config.icon;

  return (
    <div className="flex flex-col items-center" aria-hidden="true">
      <div
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${config.iconClass}`}
      >
        {status === 'active' || status === 'pending' ? (
          <span className="w-2.5 h-2.5 rounded-full bg-current opacity-80" />
        ) : (
          <Icon className="w-4 h-4" strokeWidth={2.5} />
        )}
      </div>
      {!isLast && <div className="w-0.5 flex-1 min-h-[1.5rem] bg-border my-1" />}
    </div>
  );
}

export function WorkflowTimeline({ steps, expandedStepId: controlledExpandedId, onExpandedStepIdChange }) {
  const [internalExpandedId, setInternalExpandedId] = useState(null);
  const expandedStepId = controlledExpandedId !== undefined ? controlledExpandedId : internalExpandedId;
  const setExpandedStepId = onExpandedStepIdChange || setInternalExpandedId;

  const toggleStep = (step) => {
    if (step.status === 'active' || step.status === 'error' || !step.children) return;
    setExpandedStepId(expandedStepId === step.id ? null : step.id);
  };

  return (
    <div className="bg-card border border-border rounded-2xl shadow-card p-6">
      <ol className="space-y-0" aria-label="Workflow steps">
        {steps.map((step, index) => {
          const config = STATUS_CONFIG[step.status] || STATUS_CONFIG.pending;
          const isLast = index === steps.length - 1;
          const forceExpanded = step.status === 'active' || step.status === 'error';
          const isExpanded = forceExpanded || expandedStepId === step.id;
          const isCollapsible =
            !forceExpanded && step.children && (step.status === 'complete' || step.status === 'pending');
          const showSummary = !isExpanded && step.summary;

          return (
            <li
              key={step.id}
              className="flex gap-4"
              aria-current={step.status === 'active' ? 'step' : undefined}
            >
              <StepIndicator status={step.status} isLast={isLast} />
              <div className={`flex-1 ${isLast ? 'pb-0' : 'pb-6'}`}>
                {isCollapsible ? (
                  <button
                    type="button"
                    onClick={() => toggleStep(step)}
                    className="w-full flex items-center justify-between gap-2 mb-1 text-left group"
                    aria-expanded={isExpanded}
                  >
                    <h3 className="font-medium text-foreground group-hover:text-primary transition-colors">
                      {step.title}
                    </h3>
                    <span className="flex items-center gap-1.5 shrink-0">
                      <span className={`text-xs font-medium ${config.labelClass}`}>{config.label}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-secondary transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </span>
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="font-medium text-foreground">{step.title}</h3>
                    <span className={`text-xs font-medium ${config.labelClass}`}>{config.label}</span>
                  </div>
                )}
                {step.status === 'active' && step.description && (
                  <p className="text-sm text-secondary leading-relaxed mb-2">{step.description}</p>
                )}
                {step.status === 'error' && step.description && (
                  <p className="text-sm text-secondary leading-relaxed mb-2">{step.description}</p>
                )}
                {showSummary && <p className="text-sm text-secondary mt-1">{step.summary}</p>}
                {isExpanded && step.children && <div className="mt-3">{step.children}</div>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
