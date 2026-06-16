import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import Results from './Results.jsx';
import { ToastProvider } from '../hooks/useToast.jsx';

function makeResultsData(overrides = {}) {
  return {
    total: 1,
    notFollowingBack: [{ value: 'testuser', href: 'https://www.instagram.com/testuser/', timestamp: '' }],
    youDontFollowBackTotal: 0,
    youDontFollowBack: [],
    mutualsTotal: 0,
    mutuals: [],
    followersCount: 1,
    followingCount: 2,
    rawFollowersCount: 1,
    rawFollowingCount: 2,
    verifyRan: false,
    verifyFollowersRan: false,
    reconcileStatus: 'skipped',
    sourceMeta: { mode: 'export' },
    appliedSort: '',
    diagnostics: {},
    ...overrides,
  };
}

function renderResults(data = makeResultsData(), props = {}) {
  return render(
    <ToastProvider>
      <Results data={data} onCancelReconcile={vi.fn()} {...props} />
    </ToastProvider>,
  );
}

describe('Results UI', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('copies usernames and shows toast on success', async () => {
    renderResults();
    fireEvent.click(screen.getByRole('button', { name: 'Copy all' }));

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('testuser');
    expect(await screen.findByRole('status')).toHaveTextContent(/Copied 1 usernames/i);
  });

  it('shows error toast when clipboard write fails', async () => {
    navigator.clipboard.writeText.mockRejectedValueOnce(new Error('denied'));
    document.execCommand = vi.fn().mockReturnValue(false);

    renderResults();
    fireEvent.click(screen.getByRole('button', { name: 'Copy all' }));

    expect(await screen.findByRole('status')).toHaveTextContent(/Copy failed/i);
  });

  it('shows success empty state when nobody is not following back', () => {
    renderResults(
      makeResultsData({
        total: 0,
        notFollowingBack: [],
      }),
    );
    expect(screen.getByText('Everyone you follow follows you back')).toBeInTheDocument();
  });

  it('shows search empty state when filter has no matches', () => {
    renderResults();
    const input = screen.getByLabelText('Search users');
    fireEvent.change(input, { target: { value: 'zzznomatch' } });
    expect(screen.getByText('No users found matching your search.')).toBeInTheDocument();
  });

  it('clears search with clear button', () => {
    renderResults();
    const input = screen.getByLabelText('Search users');
    fireEvent.change(input, { target: { value: 'test' } });
    fireEvent.click(screen.getByLabelText('Clear search'));
    expect(input).toHaveValue('');
  });

  it('switches tab when mutuals stat card is clicked', () => {
    renderResults(
      makeResultsData({
        mutualsTotal: 2,
        mutuals: [
          { value: 'mutual1', href: 'https://www.instagram.com/mutual1/' },
          { value: 'mutual2', href: 'https://www.instagram.com/mutual2/' },
        ],
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: /View mutuals list/i }));
    expect(screen.getByRole('heading', { level: 3, name: 'Mutuals' })).toBeInTheDocument();
  });

  it('shows updating state while reconcile is running with empty list', () => {
    renderResults(
      makeResultsData({
        total: 0,
        notFollowingBack: [],
        reconcileStatus: 'running',
      }),
      { reconcileProgress: { percent: 10, label: 'Aligning with Instagram…' } },
    );
    expect(screen.getByText('Updating lists…')).toBeInTheDocument();
  });

  it('exposes accessible tablist', () => {
    renderResults();
    expect(screen.getByRole('tablist', { name: 'Result lists' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent(/Not Following Back/i);
  });

  it('switches tab with ArrowRight key', () => {
    renderResults(
      makeResultsData({
        mutualsTotal: 1,
        mutuals: [{ value: 'mutual1', href: 'https://www.instagram.com/mutual1/' }],
      }),
    );
    const tablist = screen.getByRole('tablist', { name: 'Result lists' });
    screen.getByRole('tab', { selected: true }).focus();
    fireEvent.keyDown(tablist, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent(/You Don't Follow Back/i);
  });

  it('shows IG mismatch banner when compare delta is non-zero', () => {
    renderResults(
      makeResultsData({
        instagramFollowingCount: 396,
        diagnostics: {
          instagramCompare: {
            followers: { delta: 0, explanation: 'Followers match.' },
            following: { delta: 3, explanation: 'Export has 3 more following than Instagram.' },
          },
        },
      }),
    );
    expect(screen.getByText(/Export has 3 more following than Instagram/i)).toBeInTheDocument();
  });

  it('shows reconcile complete toast when status transitions running to complete', async () => {
    const { rerender } = renderResults(
      makeResultsData({
        total: 2,
        reconcileStatus: 'running',
        adjustedFollowingCount: 100,
      }),
      { reconcileProgress: { percent: 50, label: 'Aligning with Instagram…' } },
    );

    rerender(
      <ToastProvider>
        <Results
          data={makeResultsData({
            total: 1,
            reconcileStatus: 'complete',
            adjustedFollowingCount: 99,
            verifyRan: true,
          })}
        />
      </ToastProvider>,
    );

    expect(await screen.findByRole('status')).toHaveTextContent(/Counts aligned with Instagram/i);
  });

  it('copies summary to clipboard', async () => {
    renderResults();
    fireEvent.click(screen.getByRole('button', { name: 'Copy summary' }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      expect.stringContaining('Instagram Follow-Back Checker'),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(/Summary copied/i);
  });

  it('shows cancel alignment when reconciling', () => {
    renderResults(
      makeResultsData({ reconcileStatus: 'running' }),
      {
        onCancelReconcile: vi.fn(),
        reconcileProgress: { percent: 25, label: 'Aligning with Instagram…' },
      },
    );
    expect(screen.getByRole('button', { name: 'Cancel alignment' })).toBeInTheDocument();
  });
});
