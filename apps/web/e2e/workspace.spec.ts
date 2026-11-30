import { expect, test } from '@playwright/test';
import { SCENARIO, spreadDone, traceLoaded } from './helpers';

// Workspace details: the lot picker over every lot, edge provenance, the Ghost Crew section.

interface LotJson {
  tlc: string;
  productName: string;
  isOrphan: boolean;
}

test('UI-R2.3: the lot picker searches every lot by product, works by keyboard and marks orphans', async ({ page }) => {
  const res = await page.request.get('/api/lots');
  expect(res.ok()).toBe(true);
  const lots = ((await res.json()) as { lots: LotJson[] }).lots;
  const garden = lots.filter((l) => l.productName.toLowerCase().includes('garden'));
  expect(garden.length).toBeGreaterThan(1);

  await page.goto('/seance');
  await traceLoaded(page);
  const box = page.getByRole('combobox', { name: /Lot code/ });
  await box.fill('garden');
  const listbox = page.getByRole('listbox', { name: 'Matching lots' });
  await expect(listbox).toBeVisible();
  await expect(listbox.getByRole('option').filter({ hasText: /^TLC-/ })).toHaveCount(Math.min(50, garden.length));
  await box.press('ArrowDown');
  await box.press('ArrowDown');
  const activeId = await box.getAttribute('aria-activedescendant');
  expect(activeId).toBe('lot-opt-1');
  const chosen = (await page.locator(`[id="${activeId}"]`).locator('.mono').textContent())?.trim() ?? '';
  expect(chosen).toMatch(/^TLC-GDK-/);
  await box.press('Enter');
  await expect(page).toHaveURL(new RegExp(`tlc=${chosen}`));
  await expect(listbox).toBeHidden();
  await traceLoaded(page);
  await expect(page.getByRole('main').getByText(chosen, { exact: true }).first()).toBeVisible();

  const orphan = lots.find((l) => l.isOrphan);
  expect(orphan, 'the seed has an orphan lot').toBeTruthy();
  await box.fill(orphan?.tlc ?? '');
  await expect(listbox.getByRole('option', { name: new RegExp(orphan?.tlc ?? '') })).toContainText('≈orphan');
  await box.press('Escape');
  await expect(listbox).toBeHidden();
});

test('UI-R2.5: edge provenance chips show on keyboard focus and in the location detail', async ({ page }) => {
  const res = await page.request.get(`/api/trace/${SCENARIO}?direction=both`);
  const trace = (await res.json()) as { edges: { id: string; provenance?: { sourceFormat: string; refDocNumber?: string; confidence: number }[] }[] };
  const edgeId = 'loc-coldharbour-cooling->loc-hollow-creek-plant-1';
  const first = trace.edges.find((e) => e.id === edgeId)?.provenance?.[0];
  expect(first, 'the API returns provenance for the cooler → plant edge').toBeTruthy();
  const label = { x12: 'X12', csv: 'CSV', fax: 'FAX', whatsapp: 'CHAT', manual: 'MANUAL', seed: 'SEED' }[first?.sourceFormat ?? 'seed'];
  const chip = first?.sourceFormat === 'fax' || first?.sourceFormat === 'whatsapp' ? `${label} · ${first.confidence.toFixed(2)}` : `${label} · ${first?.refDocNumber ?? ''}`;

  await page.goto('/seance');
  await traceLoaded(page);
  await spreadDone(page);
  await page.locator(`.react-flow__edge[data-id="${edgeId}"]`).focus();
  const card = page.getByRole('status').filter({ hasText: 'Coldharbour Cooling → Hollow Creek Plant 1' });
  await expect(card).toBeVisible();
  await expect(card.getByText(chip, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: /^Hollow Creek Plant 1$/ }).first().click();
  const detail = page.getByRole('region', { name: 'Hollow Creek Plant 1' });
  await expect(detail.getByRole('list', { name: 'Records behind this route' }).first()).toContainText(chip);
});

test('GC: the Ghost Crew section sits in the workspace with its run control', async ({ page }) => {
  await page.goto('/seance');
  await traceLoaded(page);
  const crew = page.getByRole('region', { name: /Investigation agents/ });
  await expect(crew).toBeVisible();
  await expect(crew.getByRole('button', { name: /Run the investigation/ })).toBeEnabled();
});

test('UI-R2: at 1280 the "Show n stores" toggles and edge hit areas render at least 44 px and take a real pointer tap', async ({ page }) => {
  expect(page.viewportSize()?.width).toBe(1280);
  await page.goto('/seance');
  await traceLoaded(page);
  await spreadDone(page);
  const toggles = page.getByTestId('store-group-toggle');
  await expect(toggles).toHaveCount(2);
  await toggles.first().scrollIntoViewIfNeeded();
  // the map is drawn at its fit zoom (below 1×), so this measures the rendered size, not the node-unit size
  const zoom = await page.locator('.react-flow__viewport').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
  expect(zoom).toBeLessThan(1);
  for (const t of await toggles.all()) {
    const box = await t.boundingBox();
    expect(box, 'toggle is rendered').toBeTruthy();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
  }
  const hitPx = await page.locator('.react-flow__edge path[data-edge-hit]').first().evaluate((el, z) => parseFloat(getComputedStyle(el).strokeWidth) * z, zoom);
  expect(hitPx).toBeGreaterThanOrEqual(44);

  // a pointer tap at the toggle's centre reaches it (the pane must not swallow it) and expands the group
  const first = toggles.filter({ hasText: /^Show \d+ stores$/ }).first();
  const label = (await first.textContent()) ?? '';
  const box = await first.boundingBox();
  await page.mouse.click((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2);
  await expect(toggles.filter({ hasText: 'Collapse stores' })).toHaveCount(1);
  await expect(toggles.filter({ hasText: label })).toHaveCount(0);
});
