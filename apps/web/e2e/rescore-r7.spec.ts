import { expect, test } from '@playwright/test';
import { spreadDone, traceLoaded } from './helpers';

// BFS-R7: each timing says what it measures; the shrink percentage has one rounding rule everywhere it is shown.

test.use({ viewport: { width: 1440, height: 900 } });

test('BFS-R7 / 2.18, 2.19: labelled timings, and the scope meter and Auditor note show the same percentage', async ({ page }) => {
  await page.goto('/seance');
  await traceLoaded(page);
  await spreadDone(page);
  await expect(page.getByText(/Page trace request: \d[\d.]* (ms|s) on the server · all \d+ tiers marked/)).toBeVisible();
  const hero = (await page.getByTestId('scope-pct').textContent())?.trim() ?? '';
  expect(hero).toMatch(/^\d+\.\d%$/);

  await page.getByRole('button', { name: /Run the investigation/ }).click();
  const tracer = page.getByRole('region', { name: 'Tracer' });
  await expect(tracer.getByText('✓ Done')).toBeVisible({ timeout: 60_000 });
  await expect(tracer.getByRole('list', { name: 'Tracer steps' })).toContainText(/the Tracer's own engine call took \d[\d.]* ms, cold or warm/);
  const auditor = page.getByRole('region', { name: 'Auditor' });
  await expect(auditor.getByText('✓ Done')).toBeVisible({ timeout: 60_000 });
  const note = (await auditor.getByText(/fewer pounds/).textContent()) ?? '';
  const pct = /is ([\d.]+%) fewer pounds/.exec(note)?.[1];
  expect(pct).toBe(hero);
});
