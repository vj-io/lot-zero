import { expect, test } from '@playwright/test';
import { traceLoaded } from './helpers';

// BFS-R4: the export headline is the server's generation time; the time since the FDA request is a labelled second line.

test.use({ viewport: { width: 1440, height: 900 } });

test('BFS-R4 / 2.9, 2.10: "Six files generated in X" leads, the time since the FDA request is labelled', async ({ page }) => {
  await page.goto('/seance');
  await traceLoaded(page);
  await page.getByRole('button', { name: /Generate FDA export/ }).click();
  await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'frozen', { timeout: 60_000 });
  const panel = page.getByRole('region', { name: /FDA 24-hour deadline/ });
  await expect(panel.getByTestId('export-headline')).toHaveText(/Six files generated in \d[\d.,]* (ms|s)$/);
  // VR-R16: each timing is a label with its value on its own line (a term and its value), not "label: value" in one paragraph
  await expect(panel).toContainText(/Since the FDA request arrived\s*\d/);
  await expect(panel).toContainText(/From your click to the last file\s*\d/);
  await expect(panel).not.toContainText('Exported in');
  await expect(panel).toContainText('Demonstration software with synthetic data. Not legal or regulatory advice.');
});
