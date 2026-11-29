import { defineConfig, devices } from '@playwright/test';

// UI-12, FAX-9, RR-8: end-to-end runs against a production build on port 3413.
// Pass `--output <dir>` to keep each run's artefacts apart; the default is test-results/.
// LZ_E2E_BASE_URL points the suite at a server that is already running (no build) while iterating.
const PORT = 3413;
const external = process.env.LZ_E2E_BASE_URL;

export default defineConfig({
  testDir: './e2e',
  reporter: 'line',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: 3,
  retries: 0,
  use: {
    baseURL: external ?? `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } }],
  webServer: external
    ? undefined
    : {
        command: `pnpm exec next build && pnpm exec next start -p ${PORT}`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: false,
        timeout: 600_000,
        stdout: 'pipe',
        stderr: 'pipe',
      },
});
