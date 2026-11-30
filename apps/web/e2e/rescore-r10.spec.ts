import { expect, test } from '@playwright/test';
import { SCENARIO, traceLoaded } from './helpers';

// BFS-R10: the Herald drafts one notice per location from the hold lists, each with that location's own lots, never sent.

test.use({ viewport: { width: 1440, height: 900 } });

interface Holds {
  lists: { name: string; lines: { tlc: string }[] }[];
}

test('BFS-R10 / 2.24, 2.25: one draft per location with its own lots, each labelled as a draft that is not sent', async ({ page }) => {
  const holds = (await (await page.request.get(`/api/export/holds?tlc=${SCENARIO}&format=json`)).json()) as Holds;
  const withLines = holds.lists.filter((l) => l.lines.length > 0);
  expect(withLines.length).toBeGreaterThan(1);

  await page.goto('/seance');
  await traceLoaded(page);
  await page.getByRole('button', { name: /Run the investigation/ }).click();
  const herald = page.getByRole('region', { name: 'Herald' });
  await expect(herald.getByText('✓ Done')).toBeVisible({ timeout: 60_000 });
  await expect(herald).toContainText(`Drafts for ${withLines.length} locations — not sent`);
  const drafts = herald.locator('details');
  await expect(drafts).toHaveCount(withLines.length);

  // one store: its draft names exactly its own lots
  const store = withLines.find((l) => /Lantern Market/.test(l.name)) ?? withLines[0];
  if (!store) throw new Error('no hold list');
  const mine = drafts.filter({ has: page.locator('summary', { hasText: store.name }) }).first();
  await mine.locator('summary').click();
  const text = (await mine.locator('pre').textContent()) ?? '';
  const own = new Set(store.lines.map((l) => l.tlc));
  const named = new Set(text.match(/TLC-[A-Z]+-\d+/g) ?? []);
  for (const t of own) expect(named, t).toContain(t);
  for (const t of named) expect(own, `${t} is not held at ${store.name}`).toContain(t);
  expect(text.trim().endsWith('Draft — review before sending.')).toBe(true);
  await expect(herald).not.toContainText(/\bsent to\b/i);
});
