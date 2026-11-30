import { expect, test, type Page } from '@playwright/test';
import { spreadDone, traceLoaded } from './helpers';

// BFS-R5: at 1440x900 a selection brings the location detail into view, and an opened store group fits the map pane.

test.use({ viewport: { width: 1440, height: 900 } });

/** Records the options of every scrollIntoView call, so the test can tell smooth from instant scrolling. */
async function recordScrolls(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __scrolls: string[] };
    w.__scrolls = [];
    const orig = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element, arg?: boolean | ScrollIntoViewOptions) {
      if (this.id === 'detail-title') w.__scrolls.push(typeof arg === 'object' ? (arg.behavior ?? 'auto') : 'auto');
      orig.call(this, arg);
    };
  });
}
const scrolls = (page: Page) => page.evaluate(() => (window as unknown as { __scrolls: string[] }).__scrolls);
const headingTop = (page: Page) => page.evaluate(() => document.getElementById('detail-title')?.getBoundingClientRect().top ?? NaN);
const mapNode = (page: Page, name: string) => page.locator('.react-flow__node').filter({ hasText: name }).getByRole('button').first();

async function openWorkspace(page: Page) {
  await page.goto('/seance');
  await traceLoaded(page);
  await spreadDone(page);
}

test('BFS-R5 / 2.11: clicking a map node scrolls the location detail into the upper half of the viewport (smooth)', async ({ page }) => {
  await recordScrolls(page);
  await openWorkspace(page);
  await mapNode(page, 'Northgate DC').click();
  await expect(page.getByRole('heading', { name: 'Northgate DC', level: 2 })).toBeVisible();
  await expect.poll(() => headingTop(page), { timeout: 5_000 }).toBeLessThanOrEqual(450);
  expect(await headingTop(page)).toBeGreaterThanOrEqual(0);
  expect(await scrolls(page)).toEqual(['smooth']);
});

test('BFS-R5 / 2.11: with prefers-reduced-motion the detail scroll is instant', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await recordScrolls(page);
  await openWorkspace(page);
  await mapNode(page, 'Northgate DC').click();
  await expect.poll(() => scrolls(page)).toEqual(['auto']);
  const top = await headingTop(page);
  expect(top).toBeGreaterThanOrEqual(0);
  expect(top).toBeLessThanOrEqual(450);
});

test('BFS-R5 / 3.6: a selection whose detail is already in view does not scroll the page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await recordScrolls(page);
  await openWorkspace(page);
  await mapNode(page, 'Northgate DC').click();
  await expect.poll(() => scrolls(page)).toHaveLength(1);
  const y = await page.evaluate(() => window.scrollY);
  // pick another location in the table twin without Playwright scrolling to it: the heading stays where it is
  await page.getByRole('region', { name: /Locations reached by/ }).getByRole('button', { name: 'Southmere DC', exact: true }).evaluate((b: HTMLElement) => b.click());
  await expect(page.getByRole('heading', { name: 'Southmere DC', level: 2 })).toBeVisible();
  await page.waitForTimeout(300);
  expect(await scrolls(page)).toHaveLength(1);
  expect(await page.evaluate(() => window.scrollY)).toBe(y);
});

test('BFS-R5 / 2.12: "Show n stores" fits the opened group: its Collapse control is inside the map pane at zoom >= 0.6', async ({ page }) => {
  await openWorkspace(page);
  const pane = page.getByRole('region', { name: 'Supply chain map' }).locator('.react-flow');
  const toggle = page.getByTestId('store-group-toggle').filter({ hasText: /Show 24 stores/ });
  await toggle.click();
  const collapse = page.getByTestId('store-group-toggle').filter({ hasText: 'Collapse stores' });
  await expect(collapse).toBeVisible();
  await page.waitForTimeout(400);
  const zoom = await page.locator('.react-flow__viewport').evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a);
  expect(zoom).toBeGreaterThanOrEqual(0.6 - 1e-6);
  const p = await pane.boundingBox();
  const c = await collapse.boundingBox();
  if (!p || !c) throw new Error('no box');
  expect(c.x).toBeGreaterThanOrEqual(p.x);
  expect(c.y).toBeGreaterThanOrEqual(p.y);
  expect(c.x + c.width).toBeLessThanOrEqual(p.x + p.width);
  expect(c.y + c.height).toBeLessThanOrEqual(p.y + p.height);
  // BFS-R5.2: the pane is filled with the opened group's own stores, not left half empty
  const stores = page.locator('.react-flow__node-location').filter({ hasText: /Lantern Market #\d+/ });
  const inPane = await stores.evaluateAll(
    (els, box) =>
      els.filter((e) => {
        const r = e.getBoundingClientRect();
        return r.top >= box.y && r.bottom <= box.y + box.height && r.left >= box.x && r.right <= box.x + box.width;
      }).length,
    p,
  );
  expect(inPane).toBeGreaterThanOrEqual(8);
});
