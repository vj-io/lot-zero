import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { settle, traceLoaded } from './helpers';

// CHAT-R10, CHAT-R12.4: Spirit Line chat intake on /seance/intake.

const LOTS = ['TLC-ROM-8031', 'TLC-CSK-1129', 'TLC-SRM-1129'];

async function open(page: Page) {
  await page.goto('/seance/intake');
  const region = page.getByRole('region', { name: /Chat intake/ });
  await expect(region).toBeVisible();
  return region;
}

async function send(region: ReturnType<Page['getByRole']>) {
  await region.getByRole('button', { name: /Send chat message/ }).click();
  await expect(region.getByText('Simulated chat message')).toBeVisible();
}

test('CHAT-R10.3, R10.5, R10.6: send, review, confirm, see it on the map', async ({ page }) => {
  const region = await open(page);
  await send(region);
  const review = region.getByTestId('chat-review');
  for (const tlc of LOTS) await expect(review.locator(`input[value="${tlc}"]`)).toHaveCount(1);
  await expect(review.getByLabel('This batch card records')).toHaveValue('transform');

  const confirmed = page.waitForResponse((r) => r.url().endsWith('/api/ingest/confirm') && r.request().method() === 'POST');
  await review.getByRole('button', { name: 'Confirm batch and add' }).click();
  const body = (await (await confirmed).json()) as { events: unknown[]; lots: unknown[]; locations: unknown[] };

  const added = region.getByRole('status');
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  await expect(added).toContainText(`${plural(body.events.length, 'event')}, ${plural(body.lots.length, 'new lot')}, ${plural(body.locations.length, 'new location')}`);
  expect(body.events.length).toBe(1);

  // BFD-R7 / UI-R6.1: the link opens the lot just added
  await added.getByRole('link', { name: 'See it on the map' }).click();
  await expect(page).toHaveURL(/\/seance\?tlc=TLC-/);
  await traceLoaded(page);
});

test('BFR-R4 / CHAT-R10.6, product rule 2: the session gains the chat event only after Confirm', async ({ page }) => {
  // SESSION_KEY in lib/ui/session.ts
  const sessionTlcs = () =>
    page.evaluate(() => {
      const raw = localStorage.getItem('lotzero.session.v1');
      if (!raw) return [] as string[];
      const s = JSON.parse(raw) as { events?: { lots?: { tlc: string }[] }[] };
      return (s.events ?? []).flatMap((e) => (e.lots ?? []).map((l) => l.tlc));
    });
  const region = await open(page);
  await send(region);
  const review = region.getByTestId('chat-review');
  await expect(review).toBeVisible();
  for (const tlc of LOTS) expect(await sessionTlcs()).not.toContain(tlc);

  const confirmed = page.waitForResponse((r) => r.url().endsWith('/api/ingest/confirm') && r.request().method() === 'POST');
  await review.getByRole('button', { name: 'Confirm batch and add' }).click();
  const body = (await (await confirmed).json()) as { events: { id: string }[] };
  await expect(region.getByRole('status')).toBeVisible();
  await expect.poll(sessionTlcs).toEqual(expect.arrayContaining(LOTS));
  const ids = await page.evaluate(() => {
    const raw = localStorage.getItem('lotzero.session.v1');
    return raw ? ((JSON.parse(raw) as { events?: { id: string }[] }).events ?? []).map((e) => e.id) : [];
  });
  expect(ids).toEqual(body.events.map((e) => e.id));
});

test('CHAT-R10.4: an edited value is marked and a bad value shows an alert that keeps the edit', async ({ page }) => {
  const region = await open(page);
  await send(region);
  const review = region.getByTestId('chat-review');
  const loc = review.getByLabel('At location');
  await loc.fill('Nowhere Plant');
  await expect(review.getByText('edited · 1.00').first()).toBeVisible();
  await review.getByRole('button', { name: 'Confirm batch and add' }).click();
  await expect(review.getByRole('alert')).toContainText(/not a known location|not added/);
  await expect(loc).toHaveAttribute('aria-invalid', 'true');
  await expect(loc).toHaveValue('Nowhere Plant');
});

test('CHAT-R10.7: Discard makes no request', async ({ page }) => {
  const region = await open(page);
  await send(region);
  const calls: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/api/')) calls.push(r.url());
  });
  await region.getByRole('button', { name: 'Discard this message' }).click();
  await expect(region.getByTestId('chat-review')).toHaveCount(0);
  expect(calls).toEqual([]);
});

test('CHAT-R10.8: text that is not a batch card shows a plain alert', async ({ page }) => {
  const region = await open(page);
  await region.getByRole('textbox', { name: 'Message' }).fill('hello there');
  await region.getByRole('button', { name: /Send chat message/ }).click();
  await expect(region.getByRole('alert')).toBeVisible();
  await expect(region.getByTestId('chat-review')).toHaveCount(0);
});

test('CHAT-R10.9: with reduced motion the bubble has no running transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const region = await open(page);
  await send(region);
  const bubble = region.getByTestId('chat-bubble');
  await expect(bubble).toBeVisible();
  expect(await bubble.evaluate((el) => getComputedStyle(el).transitionDuration)).toMatch(/^0s(, 0s)*$/);
  expect(await bubble.evaluate((el) => el.getAnimations().length)).toBe(0);
});

for (const theme of ['haunted', 'lights'] as const) {
  test(`CHAT-R10.1, R12.4: the chat panel with its review open passes axe · ${theme}`, async ({ page }) => {
    await page.addInitScript((t) => {
      try {
        localStorage.setItem('lotzero.theme', t);
      } catch {
        // storage blocked
      }
    }, theme);
    const region = await open(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await send(region);
    await expect(region.getByRole('heading', { name: theme === 'lights' ? 'Chat intake' : 'Chat intake · Spirit Line' })).toBeVisible();
    await settle(page);
    const result = await new AxeBuilder({ page }).include('#chat-title').include('section[aria-labelledby="chat-title"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.passes.length).toBeGreaterThan(0);
    expect(result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  });
}
