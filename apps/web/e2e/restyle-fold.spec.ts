import { expect, test, type Page } from '@playwright/test';
import { spreadDone, traceLoaded } from './helpers';

// VR-R11.1, VR-R11.2 (above the fold), VR-R16.2 (export timings), VR-R17.2 (demo-mode line) — task 10.5.

test.beforeEach(async ({ page }) => {
  // an export is six requests against the 30 per minute export limit, so each test gets its own client address
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}` });
});

/** Names of the four things that must be fully visible at the top of /seance, and which of them are not. */
async function outsideTheFold(page: Page): Promise<string[]> {
  await page.evaluate(() => window.scrollTo(0, 0));
  return page.evaluate(() => {
    const header = document.querySelector('body > header')?.getBoundingClientRect();
    const top = header ? header.bottom : 0;
    const items: [string, Element | null][] = [
      ['map', document.querySelector('section[aria-label="Supply chain map"]')],
      ['clock panel', document.querySelector('section[aria-labelledby="clock-title"]')],
      ['export button', [...document.querySelectorAll('button')].find((b) => /Generate FDA export/.test(b.textContent ?? '')) ?? null],
      ['scope meter', document.querySelector('section[aria-labelledby="scope-title"]')],
      ['table head', document.querySelector('section[aria-label="Affected locations table"] thead tr')],
    ];
    return items.flatMap(([name, el]) => {
      if (!el) return [`${name}: missing`];
      const r = el.getBoundingClientRect();
      return r.top >= top - 0.5 && r.bottom <= window.innerHeight + 0.5 && r.left >= 0 && r.right <= window.innerWidth ? [] : [`${name}: ${Math.round(r.top)}-${Math.round(r.bottom)} (viewport 0-${window.innerHeight}, header ends ${Math.round(top)})`];
    });
  });
}

async function loadFresh(page: Page) {
  await page.goto('/seance');
  await traceLoaded(page);
  await expect(page.getByTestId('count-pounds')).toHaveText(/lb$/, { timeout: 30_000 });
  await expect(page.getByTestId('scope-pct')).toBeVisible({ timeout: 30_000 });
  await spreadDone(page);
}

test.describe('1440x900', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('VR-R11.1, VR-R11.2: the map, the clock with its export button, the scope meter and the table header row are inside the viewport', async ({ page }) => {
    await loadFresh(page);
    expect(await outsideTheFold(page)).toEqual([]);
  });

  test('VR-R17.1, VR-R17.2: the Ghost Crew demo-mode line sits within 200 px of the drafts', async ({ page }) => {
    await loadFresh(page);
    const crew = page.getByRole('region', { name: /Investigation agents/ });
    await crew.getByRole('button', { name: /Run the investigation/ }).click();
    const line = crew.getByText(/no model ran/i);
    await expect(line).toBeVisible({ timeout: 90_000 });
    const drafts = crew.getByText(/^Drafts for \d+ locations? — not sent$/);
    await expect(drafts).toBeVisible({ timeout: 90_000 });
    await expect(line).toContainText('Demo mode: a template wrote the narrative and the draft. No model ran. Connect a model key to have one write them.');
    await line.scrollIntoViewIfNeeded();
    const l = await line.boundingBox();
    const d = await drafts.boundingBox();
    expect(l && d, 'both boxes exist').toBeTruthy();
    const gap = (d?.y ?? 0) - ((l?.y ?? 0) + (l?.height ?? 0));
    expect(Math.abs(gap), `the line ends ${gap} px above the drafts`).toBeLessThanOrEqual(200);
  });

  test('VR-R16.1, VR-R16.2: the export status shows its three timings as three separate labelled lines', async ({ page }) => {
    await loadFresh(page);
    await page.getByRole('button', { name: /Generate FDA export/ }).click();
    await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'frozen', { timeout: 60_000 });
    const panel = page.getByRole('region', { name: /FDA 24-hour deadline/ });
    const headline = panel.getByTestId('export-headline');
    await expect(headline).toHaveText(/^Six files generated in \d[\d.,]* (ms|s)$/);
    const since = panel.getByText('Since the FDA request arrived', { exact: true });
    const click = panel.getByText('From your click to the last file', { exact: true });
    await expect(since).toBeVisible();
    await expect(click).toBeVisible();
    // each label has its own value, in mono
    for (const label of [since, click]) {
      const value = label.locator('xpath=following-sibling::dd[1]');
      await expect(value).toHaveText(/^\d[\d.,]* (ms|s)$/);
      expect(await value.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/mono/i);
    }
    // three lines: the headline, then the two labelled timings, each on its own row
    const h = await headline.boundingBox();
    const s = await since.boundingBox();
    const c = await click.boundingBox();
    expect(h && s && c).toBeTruthy();
    expect((h?.y ?? 0) + (h?.height ?? 0)).toBeLessThanOrEqual((s?.y ?? 0) + 1);
    expect((s?.y ?? 0) + (s?.height ?? 0)).toBeLessThanOrEqual((c?.y ?? 0) + 1);
    // no timing label is packed into the headline line
    await expect(headline).not.toContainText('Since the FDA request');
    await expect(headline).not.toContainText('From your click');
  });
});

test.describe('1440x600 (positive control)', () => {
  test.use({ viewport: { width: 1440, height: 600 } });
  test('VR-R11.1: at a 600 px high viewport the same check reports the table head as outside', async ({ page }) => {
    await loadFresh(page);
    const outside = await outsideTheFold(page);
    expect(outside.some((o) => o.startsWith('table head'))).toBe(true);
  });
});
