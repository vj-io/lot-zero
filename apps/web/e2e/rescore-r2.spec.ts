import { expect, test } from '@playwright/test';
import { addAllSamples, apiCounts, pageSession, traceLoaded } from './helpers';

// BFS-R2: the lot-level scope sums pounds at stores only, so the tile must say so (Who pulls what also lists DCs).

test.use({ viewport: { width: 1440, height: 900 } });

test('BFS-R2 / 2.4, 3.3: the scope tile says the pounds are at stores, and its value is the engine value', async ({ page }) => {
  await addAllSamples(page);
  const session = await pageSession(page);
  await page.goto('/seance');
  await traceLoaded(page);
  await expect(page.getByTestId('count-pounds')).toHaveText(/lb$/);
  // VR-R10 / VR-R7.6: the Answer_Sentence replaced the tile; its sentence says the pounds are at stores in lot-level scope
  const sentence = page.getByTestId('count-pounds').locator('xpath=..');
  await expect(sentence).toContainText(/at stores in lot-level scope\.$/);
  expect((await page.getByTestId('count-pounds').textContent())?.trim()).toBe((await apiCounts(page.request, undefined, session)).pounds);
});
