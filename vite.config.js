import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command }) => ({
  plugins: [
    react({
      include: '**/*.{jsx,js}',
    }),
  ],
  base: command === 'build' ? '/InstagramChecker/' : '/',
  build: {
    outDir: 'build',
    emptyOutDir: true,
  },
  publicDir: 'public',
  test: {
    globals: false,
    environment: 'jsdom',
    setupFiles: ['./src/setupTests.mjs'],
    include: ['src/**/*.{test,spec}.{js,jsx}', 'server/**/*.test.js'],
  },
}));
