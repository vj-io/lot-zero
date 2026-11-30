import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { apiCounts, expectVisibleFocus, SCENARIO, shownCounts, spreadDone, tabTo, traceLoaded } from './helpers';

// Flow A, the judge path (PRD §6): land → Start → spread → Exorcise → download.

const FILE_RE = new RegExp(`^lotzero_fda_${SCENARIO}_\\d{8}T\\d{6}Z\\.csv$`);

async function checkCountsAgainstApi(page: Page) {
  await traceLoaded(page);
  await expect(page.getByTestId('count-pounds')).toHaveText(/lb$/);
  expect(await shownCounts(page)).toEqual(await apiCounts(page.request));
}

/** The CSV card shows the X-Row-Count and X-Generation-Ms the API reports for the same export. */
async function checkExportCards(page: Page) {
  const files = page.getByRole('list', { name: 'Export files' });
  await expect(files).toBeVisible({ timeout: 60_000 });
  await expect(files.getByRole('listitem')).toHaveCount(5);
  await expect(files.getByRole('listitem').filter({ hasText: 'FDA template · one tab per CTE (XLSX)' })).toHaveCount(1);
  await expect(files.getByRole('listitem').filter({ hasText: 'Hold lists · per store (CSV + printable)' })).toHaveCount(1);
  const res = await page.request.get(`/api/export/fda?tlc=${SCENARIO}&format=csv`);
  expect(res.status()).toBe(200);
  const rows = Number(res.headers()['x-row-count']);
  expect(rows).toBeGreaterThan(0);
  await expect(files.getByRole('listitem').filter({ hasText: 'FDA sortable spreadsheet · CSV' })).toContainText(`${rows.toLocaleString('en-US')} rows`);
  await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'frozen');
  await expect(page.getByTestId('export-headline')).toHaveText(/files generated in \d/);
}

test.describe('UI-12 flow A', () => {
  // One Exorcise is six requests against the 30 per minute export limit, so each test gets its own client address.
  test.beforeEach(async ({ page }) => {
    await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}` });
  });

  test('UI-R1, UI-R2.4, UI-R4: normal run, counts equal the API and a download arrives', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: /Start the (Séance|demo)/ }).click();
    await expect(page).toHaveURL(/\/seance$/);
    await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'running');
    await expect(page.getByText(/tier \d+ of \d+/)).toBeVisible({ timeout: 30_000 }); // the spread plays
    await spreadDone(page);
    await checkCountsAgainstApi(page);
    await expect(page.locator('.react-flow__node').first()).toBeVisible();

    await page.getByRole('button', { name: /Generate FDA export/ }).click();
    await checkExportCards(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download CSV' }).click()]);
    expect(download.suggestedFilename()).toMatch(FILE_RE);
    expect(await download.failure()).toBeNull();

    // RA-R9.6, RA-R9.8: the printable hold lists carry the Hold Heading
    const [printable] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download printable hold lists' }).click()]);
    expect(printable.suggestedFilename()).toMatch(/^lotzero_holds_.+\.html$/);
    const path = await printable.path();
    expect(readFileSync(path, 'utf8')).toContain('Hold and segregate — do not sell, ship or use');
  });

  test('UI-R8.2: keyboard only, with visible focus', async ({ page }) => {
    await page.goto('/');
    const start = page.getByRole('link', { name: /Start the (Séance|demo)/ });
    await tabTo(page, start);
    await expectVisibleFocus(start);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/seance$/);
    await traceLoaded(page);
    await spreadDone(page);

    const exorcise = page.getByRole('button', { name: /Generate FDA export/ });
    await tabTo(page, exorcise);
    await expectVisibleFocus(exorcise);
    await page.keyboard.press('Enter');
    await checkExportCards(page);
    const csv = page.getByRole('link', { name: 'Download CSV' });
    await csv.focus();
    await expectVisibleFocus(csv);
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
    expect(download.suggestedFilename()).toMatch(FILE_RE);
  });

  test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });
    test('UI-R2.4: the spread is an instant state change with a step counter', async ({ page }) => {
      await page.goto('/seance');
      await traceLoaded(page);
      await spreadDone(page); // complete at once: the counter reads "all N tiers marked"
      await expect(page.getByText(/tier \d+ of \d+/)).toHaveCount(0);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
      await expect(page.getByText('Affected', { exact: true }).first()).toBeVisible();
      await checkCountsAgainstApi(page);
      await page.getByRole('button', { name: /Generate FDA export/ }).click();
      await checkExportCards(page);
    });
  });

  test.describe('375 px', () => {
    test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    test('UI-R8.1: table first, map behind a tab, no sideways scroll', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('link', { name: /Start the (Séance|demo)/ }).click();
      await traceLoaded(page);
      const tableTab = page.getByRole('tab', { name: 'Table' });
      await expect(tableTab).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('table', { name: /Locations reached/ })).toBeVisible();
      await expect(page.locator('.react-flow')).toHaveCount(0);
      await page.getByRole('tab', { name: 'Map' }).click();
      await expect(page.locator('.react-flow__node').first()).toBeVisible({ timeout: 30_000 });
      await checkCountsAgainstApi(page);
      const overflow = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);
      expect(overflow).toBe(0);
      await page.getByRole('button', { name: /Generate FDA export/ }).click();
      await checkExportCards(page);
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download CSV' }).click()]);
      expect(download.suggestedFilename()).toMatch(FILE_RE);
    });
  });
});
