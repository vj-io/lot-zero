import { expect, test } from '@playwright/test';
import { pageSession, SCENARIO } from './helpers';

// BFS-R3: Patient Zero has one field of origin. After the faxed cooling record, the FDA CSV names Block 7 only.

test('BFS-R3 / 2.6: the FDA CSV after the fax shows Block 7 and never Block 12 for TLC-ROM-0412', async ({ page }) => {
  await page.goto('/seance/intake');
  await page.getByRole('button', { name: 'Faxed cooling record' }).click();
  const fax = page.getByRole('region', { name: /Fax or scan/ });
  const confirm = fax.getByRole('button', { name: 'Confirm fields and add' });
  await expect(confirm).toBeVisible({ timeout: 30_000 });
  await confirm.click();
  await expect(fax.getByRole('status')).toContainText('Added to this browser');
  const session = await pageSession(page);

  const res = await page.request.post('/api/export/fda', { data: { tlc: SCENARIO, format: 'csv', session } });
  expect(res.status()).toBe(200);
  const csv = await res.text();
  const rows = csv.split(/\r?\n/).filter((l) => l.includes(SCENARIO));
  expect(rows.length).toBeGreaterThan(0);
  expect(csv).toContain('Block 7');
  expect(csv).not.toMatch(/Block 12\b/);
});
