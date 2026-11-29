import { expect, test } from '@playwright/test';

test('UI-R6.1: Lights On switches to the plain theme, keeps the layout and persists across reload', async ({ page }) => {
  await page.goto('/');
  const html = page.locator('html');
  const toggle = page.getByRole('button', { name: 'Lights On' });
  await expect(html).toHaveAttribute('data-theme', 'haunted');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  const before = await page.getByRole('link', { name: /Start the (Séance|demo)/ }).boundingBox();

  await toggle.click();
  await expect(html).toHaveAttribute('data-theme', 'lights');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  // plain terms only: the themed label is hidden, the plain one remains
  await expect(page.getByRole('link', { name: 'Start the demo' })).toBeVisible();
  await expect(page.getByText('Start the Séance')).toBeHidden();
  const after = await page.getByRole('link', { name: 'Start the demo' }).boundingBox();
  expect(Math.abs((after?.x ?? 0) - (before?.x ?? 0))).toBeLessThan(2);

  // the head script applies the stored theme before the page paints
  await page.reload({ waitUntil: 'domcontentloaded' });
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('lights');
  await expect(page.getByRole('button', { name: 'Lights On' })).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/seance');
  await expect(html).toHaveAttribute('data-theme', 'lights');
  await page.getByRole('button', { name: 'Lights On' }).click();
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'haunted');
});
