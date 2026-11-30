import { expect, test, type Page } from '@playwright/test';
import { traceLoaded } from './helpers';

// VR-R19.1, VR-R11.7 (task 10.7): no horizontal page overflow at 1440, 1280, 768 and 375 px on every page, in both themes.

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 900 },
  { width: 768, height: 1024 },
  { width: 375, height: 812 },
];

const PAGES: { path: string; ready: (p: Page) => Promise<void> }[] = [
  { path: '/', ready: (p) => expect(p.getByTestId('toe-tag')).toBeVisible() },
  {
    path: '/seance',
    ready: async (p) => {
      await traceLoaded(p);
      await expect(p.getByTestId('count-pounds')).toHaveText(/lb$/, { timeout: 30_000 });
    },
  },
  { path: '/seance/intake', ready: (p) => expect(p.getByRole('heading', { level: 1 })).toBeVisible() },
  { path: '/seance/radar', ready: (p) => expect(p.getByTestId('radar-source').or(p.getByRole('main').getByRole('alert'))).toBeVisible({ timeout: 45_000 }) },
  { path: '/kiro', ready: (p) => expect(p.getByTestId('kiro-sessions')).toBeVisible() },
  { path: '/about', ready: (p) => expect(p.getByRole('heading', { level: 1 })).toBeVisible() },
  { path: '/no-such-page', ready: (p) => expect(p.getByRole('heading', { name: 'This page does not exist' })).toBeVisible() },
];

const overflow = (page: Page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size, ...(size.width === 375 ? { isMobile: true, hasTouch: true } : {}) });
    for (const theme of ['haunted', 'lights'] as const) {
      for (const r of PAGES) {
        test(`VR-R19.1, VR-R11.7: ${r.path} has no horizontal overflow at ${size.width} px · ${theme}`, async ({ page }) => {
          await page.addInitScript((t) => {
            try {
              localStorage.setItem('lotzero.theme', t);
            } catch {
              // storage blocked
            }
          }, theme);
          await page.goto(r.path);
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
          await r.ready(page);
          expect(await overflow(page)).toBeLessThanOrEqual(0);
        });
      }
    }
  });
}

test.describe('positive control', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('VR-R19.1 (positive control): the overflow measure reports a page that is wider than the viewport', async ({ page }) => {
    await page.goto('/about');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.evaluate(() => {
      const d = document.createElement('div');
      d.style.cssText = 'width: 2000px; height: 4px';
      document.body.append(d);
    });
    expect(await overflow(page)).toBeGreaterThan(0);
  });
});
