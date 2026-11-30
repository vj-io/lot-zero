import { expect, test } from '@playwright/test';
import { traceLoaded } from './helpers';

// BFS-R8: once the trace answers 404 for an unknown lot, the page asks for no scope and no hold lists.

test('BFS-R8 / 2.20: an unknown lot makes no /api/scope or /api/export/holds request and logs no console error for them', async ({ page }) => {
  const asked: string[] = [];
  const errors: string[] = [];
  page.on('request', (r) => {
    const p = new URL(r.url()).pathname;
    if (p === '/api/scope' || p === '/api/export/holds') asked.push(`${r.method()} ${p}`);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${m.location().url} ${m.text()}`);
  });
  await page.goto('/seance?tlc=TLC-NOPE-9999');
  await expect(page.getByTestId('trace-not-found')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1_500);
  expect(asked).toEqual([]);
  // the trace itself answers 404, which the browser logs once; nothing from scope or hold lists
  expect(errors.filter((e) => /\/api\/(scope|export\/holds)/.test(e))).toEqual([]);
  expect(errors.length, errors.join('\n')).toBeLessThanOrEqual(1);
});

test('BFS-R8 / 3.9: a known lot still requests scope and hold lists and fills the pounds tile', async ({ page }) => {
  const asked = new Set<string>();
  page.on('request', (r) => asked.add(new URL(r.url()).pathname));
  await page.goto('/seance');
  await traceLoaded(page);
  await expect(page.getByTestId('count-pounds')).toHaveText(/lb$/);
  await expect.poll(() => [...asked].filter((p) => p === '/api/scope' || p === '/api/export/holds').sort()).toEqual(['/api/export/holds', '/api/scope']);
});
