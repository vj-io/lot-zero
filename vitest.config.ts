import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@/': r('./apps/web/'),
      'server-only': r('./scripts/empty-module.ts'),
    },
  },
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/web/{lib,app}/**/*.test.ts', 'scripts/**/*.test.{ts,mjs}'],
    exclude: ['**/node_modules/**', 'apps/web/e2e/**'],
    setupFiles: ['./vitest.setup.ts'],
    testTimeout: 60_000,
    // PGlite (SQL parity, TE-R7) can take >10 s to boot when the whole suite runs in parallel.
    hookTimeout: 60_000,
  },
});
