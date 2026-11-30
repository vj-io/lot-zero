import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { SCENARIO, spreadDone, traceLoaded } from './helpers';

// Design review round 2 (.kiro/specs/bugfix-design-review-2026-11-30). Bug condition tests: written before the
// fix and run against the unfixed build, then kept as the regression suite.

const NOPE = 'TLC-NOPE-9999';

test.beforeEach(async ({ page }) => {
  // an export is six requests against the 30 per minute export limit, so each test gets its own client address
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}` });
});

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name });
const zoomOf = (page: Page) => page.locator('.react-flow__viewport').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);

async function exportAll(page: Page) {
  await page.getByRole('button', { name: /Generate FDA export/ }).click();
  await expect(page.getByRole('list', { name: 'Export files' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'frozen');
}

/** Free space between the nodes' outer edges and the map frame, in px: left, top, right, bottom. */
async function mapMargins(page: Page) {
  const frame = await page.locator('.react-flow').boundingBox();
  const boxes = await page.locator('.react-flow__node').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom })));
  expect(frame).toBeTruthy();
  const f = frame ?? { x: 0, y: 0, width: 0, height: 0 };
  return {
    left: Math.min(...boxes.map((b) => b.l)) - f.x,
    top: Math.min(...boxes.map((b) => b.t)) - f.y,
    right: f.x + f.width - Math.max(...boxes.map((b) => b.r)),
    bottom: f.y + f.height - Math.max(...boxes.map((b) => b.b)),
  };
}

// ---------------------------------------------------------------- A: stale clock

test.describe('BFD-R1 (A) the clock follows the lot and the session', () => {
  test('BFD-R1 / UI-R4, RR-R3.1: after an export, a different lot opened from Recall Radar gets a running clock and the Exorcise button', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await exportAll(page);

    await nav(page, 'Recall Radar').click();
    const sample = page.getByRole('region', { name: 'Sample data' });
    await expect(sample.getByRole('link', { name: 'Trace matching lots' }).first()).toBeVisible({ timeout: 45_000 });
    await sample.getByRole('link', { name: 'Trace matching lots' }).first().click();
    await expect(page).toHaveURL(/\/seance\?tlc=[^&]+&lots=/);
    await traceLoaded(page);
    const opened = new URL(page.url()).searchParams.get('tlc');

    // the radar lists Patient Zero first, which is the lot just exported: same lot, same session, so its downloads are still there
    expect(opened, 'the radar opens Patient Zero first').toBe(SCENARIO);
    await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'frozen');
    await expect(page.getByRole('list', { name: 'Export files' })).toBeVisible();

    // another candidate lot: a fresh request, not the stale "files generated" panel of the first lot
    const chips = page.getByRole('group', { name: 'Lots from the radar match' });
    await chips.getByRole('button', { pressed: false }).filter({ hasText: /^TLC-/ }).first().click();
    await traceLoaded(page);
    await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'running');
    await expect(page.getByRole('button', { name: /Generate FDA export/ })).toBeVisible();
    await expect(page.getByTestId('export-headline')).toHaveCount(0);
    await expect(page.getByRole('list', { name: 'Export files' })).toHaveCount(0);
  });

  test('BFD-R1 / UI-R4: after an export, picking another lot in the workspace starts a fresh request for it', async ({ page }) => {
    const lots = ((await (await page.request.get('/api/lots')).json()) as { lots: { tlc: string; productName: string }[] }).lots;
    const other = lots.find((l) => l.tlc !== SCENARIO && /garden/i.test(l.productName))?.tlc ?? '';
    expect(other).toMatch(/^TLC-/);
    await page.goto('/seance');
    await traceLoaded(page);
    await exportAll(page);
    const box = page.getByRole('combobox', { name: /Lot code/ });
    await box.fill(other);
    await box.press('Enter');
    await expect(page).toHaveURL(new RegExp(`tlc=${other}`));
    await traceLoaded(page);
    await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'running');
    await expect(page.getByRole('button', { name: /Generate FDA export/ })).toBeVisible();
    await expect(page.getByTestId('export-headline')).toHaveCount(0);
  });

  test('BFD-R1 / UI-R4: returning to the same lot and session still shows the downloads and the frozen clock', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await exportAll(page);
    await nav(page, 'Upload records').click();
    await expect(page.getByRole('heading', { name: /Upload records/ })).toBeVisible();
    await nav(page, 'Workspace').click();
    await traceLoaded(page);
    await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'frozen');
    const files = page.getByRole('list', { name: 'Export files' });
    await expect(files).toBeVisible();
    await expect(files.getByRole('link', { name: 'Download CSV' })).toBeVisible();
  });

  test('BFD-R1 / UI-R4: after an export, adding records to the session starts a fresh request', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await exportAll(page);
    await nav(page, 'Upload records').click();
    await page.getByRole('button', { name: 'CSV store receiving log' }).click();
    const csv = page.getByRole('region', { name: /CSV file/ });
    const confirm = csv.getByRole('button', { name: /Confirm mapping/ });
    await expect(confirm).toBeEnabled({ timeout: 30_000 });
    await confirm.click();
    await csv.getByRole('link', { name: 'See it on the map' }).click();
    await traceLoaded(page);
    await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'running');
    await expect(page.getByRole('button', { name: /Generate FDA export/ })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Export files' })).toHaveCount(0);
  });

  test('BFD-R1 / UI-R4 (preservation): leaving and returning to the same lot keeps the running clock counting', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    const timer = page.getByRole('timer');
    await expect(timer).toHaveAttribute('data-phase', 'running');
    const seconds = async () => {
      const [h, m, s] = ((await timer.textContent()) ?? '24:00:00').split(':').map(Number);
      return (h ?? 24) * 3600 + (m ?? 0) * 60 + (s ?? 0);
    };
    await page.waitForTimeout(2200);
    const before = await seconds();
    expect(before).toBeLessThan(24 * 3600);
    await nav(page, 'About').click();
    await nav(page, 'Workspace').click();
    await traceLoaded(page);
    await expect(timer).toHaveAttribute('data-phase', 'running');
    expect(await seconds()).toBeLessThanOrEqual(before);
  });
});

// ---------------------------------------------------------------- B: two pound measures

test('BFD-R2 / UI-R3, RA-R8: the trace table says "received here", Who pulls what says "shipped here — pull this", and a note says why they differ', async ({ page }) => {
  await page.goto('/seance');
  await traceLoaded(page);
  const table = page.getByRole('table', { name: /Locations reached/ });
  await expect(table.getByRole('columnheader', { name: /Pounds received here/ })).toBeVisible();
  const pull = page.getByRole('region', { name: 'Who pulls what' });
  await expect(pull).toContainText('Shipped here — pull this', { timeout: 30_000 });
  await expect(pull.getByRole('columnheader', { name: /Pounds to pull/ })).toBeVisible();
  const note = page.getByTestId('pounds-note');
  await expect(note).toContainText(/received here/i);
  await expect(note).toContainText(/can differ|can be larger|may differ/i);
});

test('BFD-R2 / UI-R3: map nodes of distribution centres label their pounds "received here"', async ({ page }) => {
  await page.goto('/seance');
  await traceLoaded(page);
  await spreadDone(page);
  await expect(page.locator('.react-flow__node').filter({ hasText: /^DC/ }).filter({ hasText: /lb received here/ }).first()).toBeVisible();
});

test('BFD-R5 / UI-R3: the trace table notes that pounds are rounded for each location', async ({ page }) => {
  await page.goto('/seance');
  await traceLoaded(page);
  await expect(page.getByTestId('rounding-note')).toContainText(/rounded/i);
});

// ---------------------------------------------------------------- C: misread BOL

test.describe('BFD-R3 (C) a misread reference number is flagged', () => {
  async function openFax(page: Page) {
    await page.goto('/seance/intake');
    await page.getByRole('button', { name: 'Faxed cooling record' }).click();
    const fax = page.getByRole('region', { name: /Fax or scan/ });
    await expect(fax.getByRole('button', { name: 'Confirm fields and add' })).toBeVisible({ timeout: 30_000 });
    return fax;
  }

  test('BFD-R3 / FAX-R3: the reference number field carries the O-versus-0 hint', async ({ page }) => {
    const fax = await openFax(page);
    const field = fax.getByRole('textbox', { name: 'Reference number' });
    await expect(field).toHaveValue('BOL-CH-22O417');
    await expect(field).toHaveAccessibleDescription(/O and 0 are easy to misread — compare with the BOL on the fax/);
  });

  test('BFD-R3 / FAX-R3: the fax image opens full size in a new tab', async ({ page }) => {
    const fax = await openFax(page);
    const link = fax.getByRole('link', { name: /full size/i });
    await expect(link).toHaveAttribute('target', '_blank');
    expect(await link.getAttribute('href')).toBeTruthy();
  });

  test('BFD-R3 / FAX-R3: confirming the unedited fax warns, in the neutral warning style, that no other record shows the number', async ({ page }) => {
    const fax = await openFax(page);
    await fax.getByRole('button', { name: 'Confirm fields and add' }).click();
    await expect(fax.getByRole('status')).toContainText('Added to this browser');
    const warning = fax.getByTestId('ref-warning');
    await expect(warning).toBeVisible({ timeout: 30_000 });
    await expect(warning).toContainText('BOL-CH-22O417');
    await expect(warning).toContainText('TLC-ROM-0412');
    expect(await warning.evaluate((el) => el.className)).not.toMatch(/mark-affected|alert/);
  });

  test('BFD-R3 / FAX-R3: a number that another record of the lot shows gives no warning', async ({ page }) => {
    const fax = await openFax(page);
    const field = fax.getByRole('textbox', { name: 'Reference number' });
    await field.fill('BOL-CH-220417');
    await fax.getByRole('button', { name: 'Confirm fields and add' }).click();
    await expect(fax.getByRole('status')).toContainText('Added to this browser');
    await page.waitForTimeout(1500);
    await expect(fax.getByTestId('ref-warning')).toHaveCount(0);
  });
});

// ---------------------------------------------------------------- D: unknown lot

test.describe('BFD-R4 (D) a lot that does not exist', () => {
  test('BFD-R4 / UI-R4: no clock, one not-found state, no Retry buttons and no doubled "TLC TLC-"', async ({ page }) => {
    await page.goto(`/seance?tlc=${NOPE}`);
    const nf = page.getByTestId('trace-not-found');
    await expect(nf).toBeVisible({ timeout: 30_000 });
    await expect(nf).toContainText(NOPE);
    await expect(nf.getByRole('button', { name: `Trace ${SCENARIO} instead` })).toBeVisible();
    await page.waitForTimeout(1200);
    await expect(page.getByRole('timer')).toHaveCount(0);
    await expect(page.getByRole('main').getByRole('button', { name: /Retry/ })).toHaveCount(0);
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(1);
    await expect(page.getByRole('main')).not.toContainText('TLC TLC-');
    await expect(page.getByRole('main')).not.toContainText('could not be loaded');
  });

  test('BFD-R4 / UI-R4: the clock never starts for a lot that does not exist', async ({ page }) => {
    await page.goto(`/seance?tlc=${NOPE}`);
    await expect(page.getByText(/No lot with the code/)).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1200);
    await expect(page.getByRole('timer')).toHaveCount(0);
  });

  test('BFD-R4 / UI-R4: "Trace TLC-ROM-0412 instead" traces the scenario lot and then starts the clock', async ({ page }) => {
    await page.goto(`/seance?tlc=${NOPE}`);
    await page.getByRole('button', { name: `Trace ${SCENARIO} instead` }).click();
    await traceLoaded(page);
    await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'running');
    await expect(page.getByTestId('trace-not-found')).toHaveCount(0);
  });

  test('BFD-R4 / UI-R5 (preservation): another failure of the scope service still shows its plain error with Retry', async ({ page }) => {
    await page.route('**/api/scope*', (route) => route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'The scope service failed.' } } }));
    await page.goto('/seance');
    await traceLoaded(page);
    const scope = page.getByRole('region', { name: 'Scope shrink' });
    await expect(scope.getByRole('button', { name: 'Retry' })).toBeVisible({ timeout: 30_000 });
  });
});

// ---------------------------------------------------------------- comprehension

test.describe('BFD-R6 comprehension', () => {
  test('BFD-R6 / UI-R1: the landing page says in one plain sentence what LOT ZERO does', async ({ page }) => {
    await page.goto('/');
    const lede = page.getByTestId('hero-lede');
    await expect(lede).toContainText('traces one contaminated lot');
    await expect(lede).toContainText('24-hour spreadsheet');
  });

  test('BFD-R6 / UI-R3: the workspace has a four-step guide with links', async ({ page }) => {
    await page.goto('/seance');
    const guide = page.getByRole('navigation', { name: 'Next steps' });
    await expect(guide.getByRole('listitem')).toHaveCount(4);
    await expect(guide.getByRole('link', { name: /Add the fax/ })).toHaveAttribute('href', '/seance/intake');
    await expect(guide.getByRole('link', { name: /Radar/ })).toHaveAttribute('href', '/seance/radar');
    await expect(guide.getByRole('link', { name: /Exorcise/ })).toHaveAttribute('href', /#/);
    await expect(guide.getByRole('listitem').first()).toContainText('Trace');
  });

  test('BFD-R6 / UI-R3: jargon is explained and the scope text names products in plain words', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await expect(page.getByRole('main').locator('abbr[title]').first()).toBeVisible();
    await expect(page.locator('abbr', { hasText: /^DC$/ }).first()).toHaveAttribute('title', /distribution centre/i);
    const scope = page.getByRole('region', { name: 'Scope shrink' });
    await expect(scope).toContainText('Caesar Kit', { timeout: 30_000 });
    await expect(scope).not.toContainText(/\bCSK\b|\bGDK\b|\bSRM\b/);
  });

  test('BFD-R6 / UI-R2: a processor node that shows pounds in and out says kits include other ingredients', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await spreadDone(page);
    const node = page.locator('.react-flow__node').filter({ hasText: /lb in/ }).first();
    await expect(node).toContainText(/Kits include other ingredients/);
  });

  test('BFD-R6 / RR-R4: the Radar footer links the openFDA terms and says the data does not imply endorsement', async ({ page }) => {
    await page.goto('/seance/radar');
    await expect(page.getByTestId('radar-source')).toBeVisible({ timeout: 45_000 });
    await expect(page.getByRole('link', { name: /openFDA terms/i })).toHaveAttribute('href', 'https://open.fda.gov/terms/');
    await expect(page.getByTestId('radar-source')).toContainText(/does not imply/i);
  });
});

// ---------------------------------------------------------------- links and labels

test.describe('BFD-R7 links and labels', () => {
  test('BFD-R7 / UI-R6.1: "See it on the map" opens the lot just added', async ({ page }) => {
    await page.goto('/seance/intake');
    await page.getByRole('button', { name: 'CSV store receiving log' }).click();
    const csv = page.getByRole('region', { name: /CSV file/ });
    const confirm = csv.getByRole('button', { name: /Confirm mapping/ });
    await expect(confirm).toBeEnabled({ timeout: 30_000 });
    await confirm.click();
    const link = csv.getByRole('link', { name: 'See it on the map' });
    const href = (await link.getAttribute('href')) ?? '';
    expect(href).toMatch(/^\/seance\?tlc=TLC-[A-Z]+-\d+$/);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${href.replace('?', '\\?')}$`));
    await traceLoaded(page);
    await expect(page.getByRole('main').getByRole('heading', { level: 1 }).locator('xpath=following-sibling::p').first()).toContainText(href.split('=')[1] ?? '?');
  });

  test('BFD-R7 / RR-R3.1: "Trace matching lots" lists Patient Zero first when it is among the candidates', async ({ page }) => {
    await page.goto('/seance/radar');
    const sample = page.getByRole('region', { name: 'Sample data' });
    const link = sample.getByRole('link', { name: 'Trace matching lots' }).first();
    await expect(link).toBeVisible({ timeout: 45_000 });
    const url = new URL((await link.getAttribute('href')) ?? '', 'http://x');
    const lots = (url.searchParams.get('lots') ?? '').split(',');
    expect(lots, 'the sample match includes Patient Zero').toContain(SCENARIO);
    expect(lots[0]).toBe(SCENARIO);
    expect(url.searchParams.get('tlc')).toBe(SCENARIO);
  });

  test('BFD-R7 / GC-8: the "no cool record … exists" data gap links to the intake page', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    const gaps = page.getByRole('region', { name: 'Data gaps' });
    const item = gaps.getByRole('listitem').filter({ hasText: /no cool record/ }).first();
    await expect(item).toBeVisible({ timeout: 30_000 });
    await expect(item.getByRole('link')).toHaveAttribute('href', '/seance/intake');
  });

  test('BFD-R7 / FAX-R3: the fax provider label says demo mode and does not read as switched off', async ({ page }) => {
    await page.goto('/seance/intake');
    await page.getByRole('button', { name: 'Faxed cooling record' }).click();
    const label = page.getByTestId('fax-provider');
    await expect(label).toContainText('Demo mode: bundled sample extraction. Connect a vision model to read your own faxes.', { timeout: 30_000 });
    await expect(label).not.toContainText('no vision model configured');
  });

  test('BFD-R7 / CHAT-R10: the simulated chat reads in plain words and the message box clears after sending', async ({ page }) => {
    await page.goto('/seance/intake');
    const region = page.getByRole('region', { name: /Chat intake/ });
    await region.getByRole('button', { name: /Send chat message/ }).click();
    await expect(region.getByTestId('chat-review')).toBeVisible();
    await expect(region.getByTestId('chat-review')).not.toContainText('batch-card-parser');
    await expect(region.getByTestId('chat-review')).not.toContainText('telegram');
    await expect(region.locator('#chat-message')).toHaveValue('');
  });

  test('BFD-R7 / GC-2: a template run says a template wrote the text and no model ran', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    const crew = page.getByRole('region', { name: /Investigation agents/ });
    await crew.getByRole('button', { name: /Run the investigation/ }).click();
    await expect(crew).toContainText(/no model ran/i, { timeout: 90_000 });
    await expect(crew).not.toContainText('no model key configured');
  });

  test('BFD-R7 / UI-R6.1: the Lights On toggle keeps its name, shows its state in its switch and sets aria-pressed', async ({ page }) => {
    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'Lights On', exact: true });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    // VR-R8: the state is the track-and-knob switch (no generated state word), so the button's text and its fixed name stay "Lights On"
    const state = () => toggle.evaluate((el) => ({ after: getComputedStyle(el, '::after').content, knobX: Number(el.querySelector('.lights-knob')?.getAttribute('cx')), knobFill: el.querySelector('.lights-knob') ? getComputedStyle(el.querySelector('.lights-knob') as Element).fill : '' }));
    await expect(toggle).toHaveText('Lights On');
    const off = await state();
    expect(off.after).toBe('none');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(toggle).toHaveText('Lights On');
    const on = await state();
    expect(on.after).toBe('none');
    expect(on.knobX).toBeGreaterThan(off.knobX);
    expect(on.knobFill).not.toBe(off.knobFill);
  });

  test('BFD-R7 / UI-R8: the MCP config copy button is named "Copy MCP config"', async ({ page }) => {
    await page.goto('/kiro');
    await expect(page.getByTestId('copy-mcp-json').getByRole('button', { name: /^Copy MCP config/ })).toHaveCount(1);
  });

  test('BFD-R7 / UI-R8: a missing page shows a themed 404 with links back', async ({ page }) => {
    const res = await page.goto('/this-page-does-not-exist');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: /workspace/i })).toHaveAttribute('href', '/seance');
    await expect(page.getByRole('main').getByRole('link', { name: /home|landing/i })).toHaveAttribute('href', '/');
  });
});

// ---------------------------------------------------------------- layout and polish

test.describe('BFD-R8 layout and polish', () => {
  test('BFD-R8 / UI-R2: expanding a store group keeps a readable zoom instead of shrinking to about 0.3', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await spreadDone(page);
    await page.getByTestId('store-group-toggle').first().click();
    await expect(page.getByTestId('store-group-toggle').filter({ hasText: 'Collapse stores' })).toHaveCount(1);
    await expect.poll(() => zoomOf(page), { timeout: 10_000 }).toBeGreaterThanOrEqual(0.55);
  });

  test('BFD-R8 / UI-R2: the fitted map leaves real padding between the nodes and the frame', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await spreadDone(page);
    await page.waitForTimeout(800);
    const m = await mapMargins(page);
    expect(m.left).toBeGreaterThanOrEqual(16);
    expect(m.right).toBeGreaterThanOrEqual(16);
    expect(m.top).toBeGreaterThanOrEqual(8);
    expect(m.bottom).toBeGreaterThanOrEqual(8);
  });

  test('BFD-R8 / UI-R2: the map refits when the window is resized', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await spreadDone(page);
    await page.waitForTimeout(800);
    const before = await zoomOf(page);
    await page.setViewportSize({ width: 1060, height: 900 });
    await expect.poll(() => zoomOf(page), { timeout: 10_000 }).not.toBe(before);
    const m = await mapMargins(page);
    expect(m.left).toBeGreaterThanOrEqual(0);
    expect(m.right).toBeGreaterThanOrEqual(0);
  });

  test('BFD-R8 / UI-R8: the map edge description does not say that pressing delete removes the edge', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await spreadDone(page);
    const text = await page.locator('.react-flow').evaluate((el) => el.textContent ?? '');
    expect(text).not.toMatch(/delete/i);
  });

  test('BFD-R8 / UI-R8: the sidebar cards have equal width at 1280 px', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    const widths: number[] = [];
    for (const name of ['Scope shrink', 'Location detail', 'Affected lots', 'Data gaps']) widths.push(Math.round((await page.getByRole('region', { name, exact: true }).boundingBox())?.width ?? 0));
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
  });

  test.describe('900 px', () => {
    test.use({ viewport: { width: 900, height: 1000 } });
    test('VR-R11.5 / BFD-R8 / UI-R8: below 1024 px the Affected lots and Data gaps cards are stacked, aligned and as wide as the content column', async ({ page }) => {
      await page.goto('/seance');
      await traceLoaded(page);
      const lots = await page.getByRole('region', { name: 'Affected lots', exact: true }).boundingBox();
      const gaps = await page.getByRole('region', { name: 'Data gaps', exact: true }).boundingBox();
      const main = await page.locator('main').evaluate((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return { left: r.left + parseFloat(cs.paddingLeft), width: r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) };
      });
      expect(lots && gaps, 'both cards have a box').toBeTruthy();
      const l = lots ?? { x: 0, y: 0, width: 0, height: 0 };
      const g = gaps ?? { x: 0, y: 0, width: 0, height: 0 };
      // stacked, no overlap
      expect(g.y).toBeGreaterThanOrEqual(l.y + l.height - 1);
      // same left edge and width
      expect(Math.abs(g.x - l.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(g.width - l.width)).toBeLessThanOrEqual(1);
      // each as wide as the main content column
      expect(Math.abs(l.width - main.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(g.width - main.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(l.x - main.left)).toBeLessThanOrEqual(1);
    });
  });

  test('BFD-R8 / UI-R8: the trace table, the pull table and the data gap lists are not nested scroll boxes', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await expect(page.getByRole('table', { name: 'Who pulls what' })).toBeVisible({ timeout: 30_000 });
    const maxes = await page.evaluate(() => ({
      regions: [...document.querySelectorAll('main [role="region"]')].filter((r) => r.querySelector('table')).map((r) => getComputedStyle(r).maxHeight),
      gaps: [...document.querySelectorAll('#gaps-title ~ * ul')].map((u) => getComputedStyle(u).maxHeight),
    }));
    expect(maxes.regions.length).toBeGreaterThanOrEqual(2);
    for (const m of maxes.regions) expect(m).toBe('none');
    for (const m of maxes.gaps) expect(m).toBe('none');
  });

  test('BFD-R8 / UI-R8: the header stays at the top of the viewport while the page scrolls', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await page.evaluate(() => window.scrollTo(0, 1500));
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
    const box = await page.locator('body > header').boundingBox();
    expect(box?.y ?? -9999).toBeGreaterThanOrEqual(-1);
    await expect(page.getByRole('button', { name: 'Lights On', exact: true })).toBeInViewport();
  });

  test('BFD-R8 / RA-R8: "Who pulls what" is a real heading above its table, with the pull columns', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await expect(page.getByRole('heading', { level: 2, name: 'Who pulls what' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('table', { name: 'Who pulls what' }).getByRole('columnheader', { name: /Pounds to pull/ })).toBeVisible();
  });

  test.describe('375 px (preservation)', () => {
    test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    test('BFD-R8 / UI-R8: no sideways scroll on the workspace with the new guide and notes', async ({ page }) => {
      await page.goto('/seance');
      await traceLoaded(page);
      const overflow = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);
      expect(overflow).toBe(0);
    });
  });
});

// ---------------------------------------------------------------- review round 3

test.describe('BFD-R8 in-page targets and the sticky header', () => {
  test('BFD-R8 / UI-R8: following the Guide link to the clock puts the clock heading below the sticky header', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await page.getByRole('navigation', { name: 'Next steps' }).getByRole('link', { name: /Generate the FDA export/ }).click();
    await expect(page).toHaveURL(/#clock-title$/);
    await page.waitForTimeout(400);
    const header = await page.locator('body > header').boundingBox();
    const heading = await page.locator('#clock-title').boundingBox();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    expect(heading?.y ?? -1).toBeGreaterThanOrEqual((header?.y ?? 0) + (header?.height ?? 0) - 1);
  });

  test('BFD-R8 / UI-R8: following the Guide link to the lot field puts the field below the sticky header', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await page.evaluate(() => window.scrollTo(0, 1200));
    await page.evaluate(() => document.querySelector<HTMLAnchorElement>('nav[aria-label="Next steps"] a[href="#lot-form"]')?.click());
    await page.waitForTimeout(400);
    const header = await page.locator('body > header').boundingBox();
    const label = await page.locator('label[for="lot-input"]').boundingBox();
    expect(label?.y ?? -1).toBeGreaterThanOrEqual((header?.y ?? 0) + (header?.height ?? 0) - 1);
  });

  for (const width of [375, 768]) {
    test.describe(`${width} px`, () => {
      test.use({ viewport: { width, height: 812 } });
      test(`BFD-R8 / UI-R8: at ${width} px the header wraps onto several rows, so it scrolls away instead of taking the screen`, async ({ page }) => {
        await page.goto('/seance');
        await traceLoaded(page);
        expect(await page.locator('body > header').evaluate((el) => getComputedStyle(el).position)).not.toBe('sticky');
        await page.evaluate(() => window.scrollTo(0, 900));
        await page.waitForTimeout(150);
        expect((await page.locator('body > header').boundingBox())?.y ?? 0).toBeLessThan(0);
      });
    });
  }
});

test('BFD-R1 / UI-R4: when the session changes while the files are being made, the Exorcise button comes back', async ({ page, context }) => {
  await page.route('**/api/export/**', async (route) => {
    await new Promise((r) => setTimeout(r, 2500));
    await route.continue();
  });
  await page.goto('/seance');
  await traceLoaded(page);
  await page.getByRole('button', { name: /Generate FDA export/ }).click();
  await expect(page.getByText(/Generating the CSV/)).toBeVisible();
  // another tab of the same browser changes the session (a new session id): the clock key changes under the running export
  const other = await context.newPage();
  await other.goto('/about');
  await other.evaluate(() => localStorage.setItem('lotzero.session.v1', JSON.stringify({ id: 'sess_' + crypto.randomUUID(), createdAt: new Date().toISOString(), locations: [], lots: [], events: [] })));
  await other.close();
  await expect(page.getByText(/Generating the CSV/)).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole('button', { name: /Generate FDA export/ })).toBeEnabled();
  await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'running');
});

test.describe('BFD-R6 the kits note only where pounds out exceed pounds in', () => {
  test('BFD-R6 / UI-R2: where pounds out do not exceed pounds in, neither the node nor the table note says kits include other ingredients', async ({ page }) => {
    const swap = (o: unknown) => {
      const x = o as { inputLb?: number; outputLb?: number };
      if (typeof x?.inputLb === 'number' && typeof x.outputLb === 'number') [x.inputLb, x.outputLb] = [x.outputLb, x.inputLb];
    };
    for (const pattern of ['**/api/trace/**', '**/api/network*']) {
      await page.route(pattern, async (route) => {
        const res = await route.fetch();
        const json = (await res.json()) as { nodes?: unknown[]; locations?: unknown[] };
        json.nodes?.forEach(swap);
        json.locations?.forEach(swap);
        await route.fulfill({ response: res, json });
      });
    }
    await page.goto('/seance');
    await traceLoaded(page);
    await spreadDone(page);
    const nodes = page.locator('.react-flow__node').filter({ hasText: /lb in/ });
    await expect(nodes.first()).toBeVisible();
    // with the figures swapped, out is smaller than in on every such node
    for (const text of await nodes.allTextContents()) {
      const m = /([\d,]+(?:\.\d)?) lb in · ([\d,]+(?:\.\d)?) lb out/.exec(text);
      expect(m, text).toBeTruthy();
      expect(Number((m?.[2] ?? '0').replace(/,/g, ''))).toBeLessThanOrEqual(Number((m?.[1] ?? '0').replace(/,/g, '')));
    }
    await expect(page.locator('.react-flow')).not.toContainText('Kits include other ingredients');
    await expect(page.getByTestId('pounds-note')).not.toContainText('Kits include other ingredients');
  });

  test('BFD-R6 / UI-R2 (preservation): where pounds out exceed pounds in, the node and the table note say kits include other ingredients', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await spreadDone(page);
    await expect(page.locator('.react-flow__node').filter({ hasText: /lb in/ }).first()).toContainText('Kits include other ingredients');
    await expect(page.getByTestId('pounds-note')).toContainText('Kits include other ingredients');
  });
});

// ---------------------------------------------------------------- both themes

for (const theme of ['haunted', 'lights'] as const) {
  test.describe(`axe on the new states · ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((th) => localStorage.setItem('lotzero.theme', th), theme);
    });
    const scan = async (page: Page) => {
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(result.passes.length).toBeGreaterThan(0);
      return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    };

    test('BFD-R4, BFD-R7 / UI-R6.2: the not-found workspace and the 404 page have no serious or critical violations', async ({ page }) => {
      await page.goto(`/seance?tlc=${NOPE}`);
      await expect(page.getByTestId('trace-not-found')).toBeVisible({ timeout: 30_000 });
      expect(await scan(page)).toEqual([]);
      await page.goto('/this-page-does-not-exist');
      await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
      expect(await scan(page)).toEqual([]);
    });

    test('BFD-R3, BFD-R6 / UI-R6.2: the fax result with its reference warning and the workspace guide have no serious or critical violations', async ({ page }) => {
      await page.goto('/seance/intake');
      await page.getByRole('button', { name: 'Faxed cooling record' }).click();
      const fax = page.getByRole('region', { name: /Fax or scan/ });
      await fax.getByRole('button', { name: 'Confirm fields and add' }).click();
      await expect(fax.getByTestId('ref-warning')).toBeVisible({ timeout: 30_000 });
      expect(await scan(page)).toEqual([]);
      await page.goto('/seance');
      await traceLoaded(page);
      await expect(page.getByRole('navigation', { name: 'Next steps' })).toBeVisible();
      await spreadDone(page);
      expect(await scan(page)).toEqual([]);
    });
  });
}
