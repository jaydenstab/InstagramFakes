import React from 'react';
import { clearResultSession } from '../lib/resultSession.js';
import { clearSessionDb } from '../lib/resultSessionDb.js';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleStartOver = () => {
    clearResultSession();
    clearSessionDb();
    const params = new URLSearchParams(window.location.search);
    if (params.has('tab')) {
      params.delete('tab');
      const qs = params.toString();
      window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname);
    }
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.error) {
      const isDev = import.meta.env?.DEV;
      return (
        <div className="min-h-screen flex items-center justify-center bg-background p-6">
          <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 shadow-card text-center">
            <h1 className="text-xl font-semibold text-foreground mb-2">Something went wrong</h1>
            <p className="text-sm text-secondary mb-6">
              The app hit an unexpected error. You can start over or reload the page.
            </p>
            {isDev && (
              <pre className="text-left text-xs text-destructive bg-destructive/10 rounded-lg p-3 mb-4 overflow-auto max-h-40">
                {this.state.error.message}
              </pre>
            )}
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={this.handleStartOver}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
              >
                Start over
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="px-4 py-2 rounded-xl border border-border text-sm font-medium text-foreground hover:bg-secondary"
              >
                Reload page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
