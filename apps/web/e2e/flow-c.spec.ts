import { expect, test } from '@playwright/test';
import { traceLoaded } from './helpers';

// RR-8, flow C: a radar match opens the map with its candidate lots; the live-fail and cached paths
// are labelled plainly.

test('RR-R3.1: the sample match traces its candidate lots, switchable as chips', async ({ page }) => {
  await page.goto('/seance/radar');
  await expect(page.getByTestId('radar-source')).toContainText('openFDA · public FDA data', { timeout: 45_000 });
  const sample = page.getByRole('region', { name: 'Sample data' });
  await expect(sample.getByText('Sample data', { exact: true }).last()).toBeVisible();
  await expect(sample.getByRole('heading', { name: /^Possible match/ })).toBeVisible();
  await sample.getByRole('link', { name: 'Trace matching lots' }).first().click();

  await expect(page).toHaveURL(/\/seance\?tlc=[^&]+&lots=/);
  await traceLoaded(page);
  const chips = page.getByRole('group', { name: 'Lots from the radar match' }).getByRole('button', { pressed: true });
  await expect(chips).toHaveCount(1);
  const first = (await chips.textContent())?.trim() ?? '';
  await expect(page.getByRole('main').getByText(first, { exact: true }).first()).toBeVisible();

  const other = page.getByRole('group', { name: 'Lots from the radar match' }).getByRole('button', { pressed: false }).filter({ hasText: /^TLC-/ }).first();
  const next = (await other.textContent())?.trim() ?? '';
  await other.click();
  await expect(page).toHaveURL(new RegExp(`tlc=${next}`));
  await expect(page.getByRole('group', { name: 'Lots from the radar match' }).getByRole('button', { name: next })).toHaveAttribute('aria-pressed', 'true');
  await traceLoaded(page);
});

test('RR-R1.4: a 502 with nothing cached shows a plain error and a retry that recovers', async ({ page }) => {
  let fail = true;
  await page.route('**/api/radar*', async (route) => {
    if (fail) await route.fulfill({ status: 502, json: { error: { code: 'RADAR_UNAVAILABLE', message: 'openFDA did not answer. No cached reports yet, try again.' } } });
    else await route.continue();
  });
  await page.goto('/seance/radar');
  const alert = page.getByRole('main').getByRole('alert');
  await expect(alert).toContainText('Enforcement reports are unavailable.');
  await expect(alert).toContainText('No cached reports yet');
  fail = false;
  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId('radar-source')).toBeVisible({ timeout: 45_000 });
});

test('RR-R1.3: a cached response is labelled cached with its fetch time', async ({ page }) => {
  await page.route('**/api/radar*', async (route) => {
    const res = await route.fetch();
    const body = (await res.json()) as Record<string, unknown>;
    await route.fulfill({ response: res, json: { ...body, source: 'cached', fetchedAt: '2026-11-28T09:30:00.000Z' } });
  });
  await page.goto('/seance/radar');
  const src = page.getByTestId('radar-source');
  await expect(src).toContainText('Cached', { timeout: 45_000 });
  await expect(src).toContainText('Fetched 28 Nov 2026, 09:30 UTC');
});
