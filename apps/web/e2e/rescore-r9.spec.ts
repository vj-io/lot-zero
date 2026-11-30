import { expect, test } from '@playwright/test';

// BFS-R9: an openFDA report that names a food the dataset carries is listed as a category lead, apart from supplier
// matches. The radar answer is a fixture here: the test never calls the live openFDA API.

const report = (n: number, firm: string, product: string) => ({
  recallNumber: `F-${1000 + n}-2026`,
  recallingFirm: firm,
  productDescription: product,
  reasonForRecall: 'Synthetic fixture reason.',
  classification: 'Class II',
  reportDate: '20261120',
  status: 'Ongoing',
  sample: false,
});

const FIXTURE = {
  source: 'live',
  fetchedAt: '2026-11-30T12:00:00.000Z',
  since: '20261101',
  matches: [],
  others: [report(1, 'Examplar Greens LLC', 'Iceberg lettuce, 24 count case'), report(2, 'Sample Snacks Co', 'Peanut butter crackers, 8 pack')],
  sample: { matches: [] },
};

test('BFS-R9 / 2.21, 2.22, 3.10: a lettuce report is a category lead, not a supplier match; the match count stays 0', async ({ page }) => {
  await page.route('**/api/radar*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(FIXTURE) }));
  await page.goto('/seance/radar');
  await expect(page.getByRole('heading', { name: /Possible matches \(0\)/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('radar-source')).toContainText('Live');
  const leads = page.getByRole('region', { name: /Category leads/ });
  await expect(leads.getByRole('heading', { name: /Category leads \(1\)/ })).toBeVisible({ timeout: 30_000 });
  const item = leads.getByRole('listitem');
  await expect(item).toHaveCount(1);
  await expect(item).toContainText('Category lead — not a supplier match');
  await expect(item).toContainText('lettuce');
  await expect(item).toContainText('Examplar Greens LLC');
  await expect(item.getByRole('link', { name: /Trace/ })).toHaveCount(0);
  await expect(leads).not.toContainText('Peanut butter');
});
