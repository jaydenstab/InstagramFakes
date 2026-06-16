import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import App from './App.jsx';
import { ToastProvider } from './hooks/useToast.jsx';

function renderApp() {
  return render(
    <ToastProvider>
      <App />
    </ToastProvider>,
  );
}

describe('App live collect mode', () => {
  const storage = new Map();

  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    storage.clear();

    vi.stubGlobal('localStorage', {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => {
        storage.set(key, value);
      },
      removeItem: (key) => {
        storage.delete(key);
      },
      clear: () => {
        storage.clear();
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url) => {
        if (String(url).includes('/collect/health')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ status: 'ok', loggedIn: false }),
          });
        }
        return Promise.reject(new TypeError('Failed to fetch'));
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders LiveCollectForm when Live collect mode is selected', async () => {
    renderApp();

    fireEvent.click(screen.getByRole('radio', { name: /Live collect/i }));

    expect(await screen.findByRole('button', { name: /Log in to Instagram/i })).toBeInTheDocument();
  });

  it('shows offline banner when collect server is unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
    );

    renderApp();

    fireEvent.click(screen.getByRole('radio', { name: /Live collect/i }));

    expect(await screen.findByText(/Collect server offline/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Copy command/i })).toBeInTheDocument();
  });
});
