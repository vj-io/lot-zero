import { expect, test } from '@playwright/test';
import { traceLoaded } from './helpers';

// BFS-R6: copy polish — separators, no internal ids in sentences, the cooling-record period, four formats, no code-name fallback.

test.use({ viewport: { width: 1440, height: 900 } });

const ID = /\bevt?-[0-9a-z]/i;

test('BFS-R6 / 2.13, 2.14, 2.15: gap sentences carry no record ids, pounds have separators, the cooling sentence ends with a period', async ({ page }) => {
  await page.goto('/seance');
  await traceLoaded(page);
  const gaps = page.getByRole('region', { name: 'Data gaps' });
  await expect(gaps.getByRole('heading', { name: /In this trace/ })).toBeVisible({ timeout: 30_000 });
  // each gap's sentence: the list item without its record-id detail line and its link
  const sentences = await gaps.locator('li.border-dashed').evaluateAll((els) =>
    els.map((el) => {
      const c = el.cloneNode(true) as HTMLElement;
      c.querySelectorAll('[data-gap-detail], a').forEach((n) => n.remove());
      return c.textContent?.trim() ?? '';
    }),
  );
  expect(sentences.length).toBeGreaterThan(0);
  for (const s of sentences) {
    expect(s, s).not.toMatch(ID);
    expect(s, s).not.toMatch(/\b\d{4,} lb\b/);
  }
  const cooling = gaps.getByRole('listitem').filter({ hasText: /no cool record/ }).first();
  await expect(cooling).toContainText(/exists\. Add the cooling record/);
});

test('BFS-R6 / 2.16: /about and the intake subtitle name the same four formats, chat included', async ({ page }) => {
  await page.goto('/about');
  await expect(page.getByRole('heading', { name: 'From four formats to one FDA file' })).toBeVisible();
  const first = page.getByRole('region', { name: 'From four formats to one FDA file' }).getByRole('listitem').first();
  for (const f of ['X12 856', 'CSV', 'fax', 'chat']) await expect(first).toContainText(new RegExp(f, 'i'));
  await page.goto('/seance/intake');
  const subtitle = page.getByRole('heading', { name: /Upload records/ }).locator('xpath=following-sibling::p[1]');
  await expect(subtitle).toContainText(/chat/);
});

test('BFS-R6 / 2.17: the scope text never shows a product-code fallback such as "CSK products", even while lots load', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __codeNames: string[] };
    w.__codeNames = [];
    new MutationObserver(() => {
      const m = /\b[A-Z]{3} products\b/.exec(document.body?.innerText ?? '');
      if (m) w.__codeNames.push(m[0]);
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  // hold the lot list back, as when coming back from the intake page with a slow network
  await page.route('**/api/lots', async (route) => {
    await new Promise((r) => setTimeout(r, 2_500));
    await route.continue();
  });
  await page.goto('/seance');
  await traceLoaded(page);
  await expect(page.getByTestId('scope-pct')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(3_000);
  expect(await page.evaluate(() => (window as unknown as { __codeNames: string[] }).__codeNames)).toEqual([]);
});
