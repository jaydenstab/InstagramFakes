import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import LiveCollectForm from './LiveCollectForm.jsx';
import { ToastProvider } from '../hooks/useToast.jsx';
import * as collectApi from '../lib/collectApi.js';

vi.mock('../lib/collectApi.js', async () => {
  const actual = await vi.importActual('../lib/collectApi.js');
  return {
    ...actual,
    fetchCollectHealth: vi.fn(),
    startCollectLogin: vi.fn(),
    collectLogout: vi.fn(),
  };
});

function renderForm(props = {}) {
  return render(
    <ToastProvider>
      <LiveCollectForm onDirtyChange={vi.fn()} {...props} />
    </ToastProvider>,
  );
}

describe('LiveCollectForm', () => {
  beforeEach(() => {
    collectApi.fetchCollectHealth.mockResolvedValue({ status: 'ok', loggedIn: false });
    collectApi.startCollectLogin.mockResolvedValue({ ok: true });
    collectApi.collectLogout.mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.clearAllMocks();
  });

  it('detects login via health poll without manual refresh', async () => {
    let loggedIn = false;
    collectApi.fetchCollectHealth.mockImplementation(async () => ({
      status: 'ok',
      loggedIn,
    }));

    renderForm();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Log in to Instagram/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Log in to Instagram/i }));

    expect(collectApi.startCollectLogin).toHaveBeenCalled();
    expect(await screen.findByText(/Waiting for login in the browser window/i)).toBeInTheDocument();

    loggedIn = true;

    await waitFor(
      () => {
        expect(screen.getByText(/Session active — logged in/i)).toBeInTheDocument();
      },
      { timeout: 5000 },
    );
  }, 8000);

  it('shows waiting state while polling for login', async () => {
    renderForm();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Log in to Instagram/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Log in to Instagram/i }));

    expect(await screen.findByText(/Waiting for login in the browser window/i)).toBeInTheDocument();
  });
});
