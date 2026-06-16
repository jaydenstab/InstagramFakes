import React from 'react';
import { Users, RefreshCw } from 'lucide-react';

const BADGE_TEXT = {
  export: 'Files stay in browser',
  live: 'Runs on your PC',
  results: 'Local only',
};

export function AppShell({ children, showReset, onReset, shellMode = 'export' }) {
  const badgeText = BADGE_TEXT[shellMode] || BADGE_TEXT.results;

  return (
    <div className="min-h-screen bg-app flex flex-col">
      <header className="bg-card border-b border-border shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
              <Users className="w-5 h-5 text-primary" />
            </div>
            <span className="font-medium text-foreground text-sm sm:text-base">
              Instagram Follow-Back Checker
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success bg-success/10 px-3 py-1.5 rounded-full border border-success/20">
              <span className="w-1.5 h-1.5 rounded-full bg-success" />
              {badgeText}
            </span>
            {showReset && onReset && (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:text-primary/80 transition-colors"
                aria-label="New analysis"
              >
                <RefreshCw className="w-4 h-4" />
                <span className="hidden sm:inline">New analysis</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8 pb-24 md:pb-8">{children}</main>

      <footer className="border-t border-border bg-card py-4 px-4">
        <p className="text-center text-xs text-secondary">
          Export mode keeps files in your browser. Live mode runs on your PC only.
        </p>
        <nav
          className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-2"
          aria-label="Help and documentation"
        >
          {[
            {
              label: 'Export help',
              href: 'https://accountscenter.instagram.com/info_and_permissions/dyi/',
            },
            {
              label: 'README',
              href: 'https://github.com/jaydenstab/InstagramChecker/blob/main/README.md',
            },
            {
              label: 'Backend setup',
              href: 'https://github.com/jaydenstab/InstagramChecker/blob/main/BACKEND_SETUP.md',
            },
            {
              label: 'Architecture',
              href: 'https://github.com/jaydenstab/InstagramChecker/blob/main/ARCHITECTURE.md',
            },
            { label: 'GitHub', href: 'https://github.com/jaydenstab/InstagramChecker' },
          ].map((link) => (
            <a
              key={link.label}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-primary hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
            >
              {link.label}
            </a>
          ))}
        </nav>
      </footer>
    </div>
  );
}
