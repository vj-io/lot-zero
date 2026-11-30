import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';

export const SCENARIO = 'TLC-ROM-0412';

/** Finish every finite animation so captures and computed-style checks see the resting state. */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().endTime !== Infinity) a.finish();
  });
}

/** The workspace has a trace: the first count shows a number instead of the loading mark. */
export async function traceLoaded(page: Page): Promise<void> {
  await expect(page.getByTestId('count-lots')).toHaveText(/^\d[\d,]*$/, { timeout: 60_000 });
}

/** The spread's step counter reports completion. */
export async function spreadDone(page: Page): Promise<void> {
  await expect(page.getByText(/all \d+ tiers marked/)).toBeVisible({ timeout: 20_000 });
}

const isAffected = (side: string) => side === 'root' || side === 'forward';
const lb = (n: number) => `${n >= 100 ? Math.round(n).toLocaleString('en-US') : String(Math.round(n * 10) / 10)} lb`;

interface TraceJson {
  lots: { side: string }[];
  locations: { side: string; type: string }[];
}

/** The counts the strip must show, read straight from the API (GET for the seed, POST with a session). */
export async function apiCounts(request: APIRequestContext, tlc = SCENARIO, session?: unknown) {
  const tr = session ? await request.post(`/api/trace/${encodeURIComponent(tlc)}`, { data: { session, direction: 'both' } }) : await request.get(`/api/trace/${encodeURIComponent(tlc)}?direction=both`);
  expect(tr.ok(), `trace ${tr.status()}`).toBe(true);
  const trace = (await tr.json()) as TraceJson;
  const sc = session ? await request.post('/api/scope', { data: { tlc, windowDays: 3, session } }) : await request.get(`/api/scope?tlc=${encodeURIComponent(tlc)}&windowDays=3`);
  expect(sc.ok(), `scope ${sc.status()}`).toBe(true);
  const scope = (await sc.json()) as { lotLevel: { lbs: number } };
  return {
    lots: String(trace.lots.filter((l) => isAffected(l.side)).length),
    locations: String(trace.locations.filter((l) => isAffected(l.side)).length),
    stores: String(trace.locations.filter((l) => isAffected(l.side) && l.type === 'store').length),
    pounds: lb(scope.lotLevel.lbs),
  };
}

export async function shownCounts(page: Page) {
  // BFS-R8: the scope (pounds) is requested once the trace has answered, so it can arrive a moment after the counts
  await expect(page.getByTestId('count-pounds')).toHaveText(/lb$|^unavailable$|^—$/, { timeout: 30_000 });
  return {
    lots: (await page.getByTestId('count-lots').textContent())?.trim(),
    locations: (await page.getByTestId('count-locations').textContent())?.trim(),
    stores: (await page.getByTestId('count-stores').textContent())?.trim(),
    pounds: (await page.getByTestId('count-pounds').textContent())?.trim(),
  };
}

/** Press Tab until `target` has focus; fails (instead of passing silently) when it is never reached. */
export async function tabTo(page: Page, target: Locator, max = 80): Promise<void> {
  await expect(target).toHaveCount(1);
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error(`Tab never reached ${target.toString()} in ${max} presses`);
}

/** The focused element draws a visible outline of at least 2 px. */
export async function expectVisibleFocus(target: Locator): Promise<void> {
  const s = await target.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { focused: el === document.activeElement, style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) };
  });
  expect(s.focused).toBe(true);
  expect(s.style).not.toBe('none');
  expect(s.width).toBeGreaterThanOrEqual(2);
}

/** The session the page holds in localStorage, for API cross-checks. */
export async function pageSession(page: Page): Promise<unknown> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('lotzero.session.v1');
    return raw ? (JSON.parse(raw) as unknown) : undefined;
  });
}

/** BFS-R1, BFS-R2: open the intake page and add the CSV store receiving log sample with its proposed mapping. */
export async function addCsvSample(page: Page): Promise<void> {
  await page.goto('/seance/intake');
  await page.getByRole('button', { name: 'CSV store receiving log' }).click();
  const csv = page.getByRole('region', { name: /CSV file/ });
  const confirm = csv.getByRole('button', { name: /Confirm mapping/ });
  await expect(confirm).toBeEnabled({ timeout: 30_000 });
  await confirm.click();
  await expect(csv.getByRole('status')).toContainText('Added to this browser');
}

/** BFS-R2, BFS-R3: add the X12 856, the faxed cooling record and the CSV samples, as a QA manager would from the intake page. */
export async function addAllSamples(page: Page): Promise<void> {
  await page.goto('/seance/intake');
  await page.getByRole('button', { name: 'X12 856 advance ship notice' }).click();
  const x12 = page.getByRole('region', { name: /X12 file/ });
  await x12.getByRole('button', { name: /^Add \d+ events? to the trace$/ }).click({ timeout: 30_000 });
  await expect(x12.getByRole('status')).toContainText('Added to this browser');
  await page.getByRole('button', { name: 'Faxed cooling record' }).click();
  const fax = page.getByRole('region', { name: /Fax or scan/ });
  const confirmFax = fax.getByRole('button', { name: 'Confirm fields and add' });
  await expect(confirmFax).toBeVisible({ timeout: 30_000 });
  await confirmFax.click();
  await expect(fax.getByRole('status')).toContainText('Added to this browser');
  await page.getByRole('button', { name: 'CSV store receiving log' }).click();
  const csv = page.getByRole('region', { name: /CSV file/ });
  const confirm = csv.getByRole('button', { name: /Confirm mapping/ });
  await expect(confirm).toBeEnabled({ timeout: 30_000 });
  await confirm.click();
  await expect(csv.getByRole('status')).toContainText('Added to this browser');
}
