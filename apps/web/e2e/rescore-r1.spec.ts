import { expect, test } from '@playwright/test';
import { addCsvSample, traceLoaded } from './helpers';

// BFS-R1: the CSV sample's receives are complete hops: no false ship_to gap, and every store row gets its source chip.

test.use({ viewport: { width: 1440, height: 900 } });

test('BFS-R1 / 2.2, 2.3: CSV sample adds no ship_to gap and Lantern Market #07, #19, #23 show a CSV source chip', async ({ page }) => {
  await addCsvSample(page);
  await page.goto('/seance');
  await traceLoaded(page);

  const gaps = page.getByRole('region', { name: 'Data gaps' });
  await expect(gaps.getByRole('heading', { name: /In this trace/ })).toBeVisible({ timeout: 30_000 });
  await expect(gaps).not.toContainText('ship_to');
  await expect(gaps).not.toContainText('ship_from');

  const table = page.getByRole('region', { name: /Locations reached by/ });
  for (const store of ['Lantern Market #07', 'Lantern Market #19', 'Lantern Market #23']) {
    const row = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: store, exact: true }) });
    await expect(row, store).toHaveCount(1);
    await expect(row.locator('.tag').filter({ hasText: 'CSV' }), store).toHaveCount(1);
  }
});
