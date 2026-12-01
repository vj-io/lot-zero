import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { settle, spreadDone, traceLoaded } from './helpers';

// UI-R6.2, UI-R8: axe on every route in both themes; zero serious or critical violations.

const ROUTES: { path: string; ready: (page: Page) => Promise<void> }[] = [
  { path: '/', ready: (p) => expect(p.getByRole('heading', { level: 1 })).toBeVisible() },
  {
    path: '/seance',
    ready: async (p) => {
      await traceLoaded(p);
      await spreadDone(p);
      await expect(p.locator('.react-flow__edge').first()).toBeAttached();
    },
  },
  { path: '/seance/intake', ready: (p) => expect(p.getByRole('heading', { name: /Upload records/ })).toBeVisible() },
  {
    path: '/seance/radar',
    ready: (p) => expect(p.getByTestId('radar-source').or(p.getByRole('main').getByRole('alert'))).toBeVisible({ timeout: 45_000 }),
  },
  { path: '/about', ready: (p) => expect(p.getByRole('heading', { level: 1 })).toBeVisible() },
  { path: '/kiro', ready: (p) => expect(p.getByTestId('kiro-sessions')).toBeVisible() },
  { path: '/no-such-page', ready: (p) => expect(p.getByRole('heading', { name: 'This page does not exist' })).toBeVisible() },
];

async function scan(page: Page) {
  await settle(page);
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.passes.length, 'axe examined the page').toBeGreaterThan(0);
  const bad = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  return bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

test('positive control: the scan reports an injected low-contrast line', async ({ page }) => {
  await page.goto('/about');
  await page.evaluate(() => {
    const p = document.createElement('p');
    p.textContent = 'control text';
    p.style.cssText = 'color: rgb(120, 120, 120); background: rgb(130, 130, 130)';
    // Into <body>, not <main>: a node added to <main> before React hydrates is dropped by the hydration re-render
    // (CI lost it once on cef5b9f); React 19 skips extra children of <body>.
    document.body.append(p);
  });
  expect((await scan(page)).some((v) => v.startsWith('color-contrast'))).toBe(true);
});

for (const theme of ['haunted', 'lights'] as const) {
  test.describe(`axe · ${theme}`, () => {
  // One Exorcise is six requests against the 30 per minute export limit, so each test gets its own client address.
  test.beforeEach(async ({ page }) => {
    await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}` });
  });

    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => {
        try {
          localStorage.setItem('lotzero.theme', t);
        } catch {
          // storage blocked
        }
      }, theme);
    });

    for (const r of ROUTES) {
      test(`UI-R6.2: ${r.path} has no serious or critical violations`, async ({ page }) => {
        await page.goto(r.path);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await r.ready(page);
        expect(await scan(page)).toEqual([]);
      });
    }

    test('RA-R9.7: workspace with the pull table and the hold lists card has no serious or critical violations', async ({ page }) => {
      await page.goto('/seance');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await traceLoaded(page);
      await spreadDone(page);
      await expect(page.getByRole('table', { name: 'Who pulls what' })).toBeVisible({ timeout: 30_000 });
      await page.getByRole('button', { name: /Generate FDA export/ }).click();
      await expect(page.getByRole('listitem').filter({ hasText: 'Hold lists · per store (CSV + printable)' })).toBeVisible({ timeout: 60_000 });
      expect(await scan(page)).toEqual([]);
    });

    test('UI-R6.2: intake with the fax review open has no serious or critical violations', async ({ page }) => {
      await page.goto('/seance/intake');
      await page.getByRole('button', { name: 'Faxed cooling record' }).click();
      await expect(page.getByRole('button', { name: 'Confirm fields and add' })).toBeVisible({ timeout: 30_000 });
      expect(await scan(page)).toEqual([]);
    });

    test('UI-R6.2, ACK-R2.4: intake with the X12 review and its draft 997 open has no serious or critical violations', async ({ page }) => {
      await page.goto('/seance/intake');
      await page.getByRole('button', { name: 'X12 856 advance ship notice' }).click();
      await expect(page.getByRole('button', { name: 'Download 997 acknowledgement · draft, not sent' })).toBeVisible({ timeout: 30_000 });
      expect(await scan(page)).toEqual([]);
    });
  });
}
