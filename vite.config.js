import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const liveCollectDefault = command === 'build' ? '0' : '1';

  return {
  plugins: [
    react({
      include: '**/*.{jsx,js}',
    }),
  ],
  define: {
    'import.meta.env.VITE_ENABLE_LIVE_COLLECT': JSON.stringify(
      env.VITE_ENABLE_LIVE_COLLECT ?? liveCollectDefault,
    ),
  },
  base: command === 'build' ? '/InstagramChecker/' : '/',
  build: {
    outDir: 'build',
    emptyOutDir: true,
  },
  publicDir: 'public',
  // Same-origin verify URL in dev (see src/lib/verifyInactive.js) avoids "Failed to fetch" when the
  // app is opened via LAN IP while the API defaulted to localhost (different host / private-network rules).
  server: {
    proxy: {
      '/verify-usernames': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/collect': {
        target: 'http://127.0.0.1:3002',
        changeOrigin: true,
      },
    },
  },
  preview: {
    proxy: {
      '/verify-usernames': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/collect': {
        target: 'http://127.0.0.1:3002',
        changeOrigin: true,
      },
    },
  },
  test: {
    globals: false,
    environment: 'jsdom',
    setupFiles: ['./src/setupTests.mjs'],
    include: ['src/**/*.{test,spec}.{js,jsx}', 'server/**/*.test.js'],
  },
  };
});
