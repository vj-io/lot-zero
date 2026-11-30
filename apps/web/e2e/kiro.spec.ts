import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { loadKiroEvidence, total } from '../lib/server/kiro-evidence';
import { expectVisibleFocus, settle, tabTo } from './helpers';

// /kiro "Use with Kiro": four sections, keyboard copy, build numbers equal the parser's, axe in both themes.

const fmt = (n: number) => n.toLocaleString('en-US');
const SECTIONS = [
  ['power', /Install the LOT ZERO power in Kiro/],
  ['mcp', /Connect any MCP client/],
  ['crew', /Run the Recall Warden in Kiro Crew/],
  ['built', /How Kiro built LOT ZERO/],
] as const;

async function useTheme(page: Page, theme: 'haunted' | 'lights') {
  await page.addInitScript((t) => {
    try {
      localStorage.setItem('lotzero.theme', t);
    } catch {
      // storage blocked
    }
  }, theme);
}

test('the header links to /kiro and the page renders its four sections', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Use with Kiro' }).click();
  await expect(page).toHaveURL(/\/kiro$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Use LOT ZERO from Kiro' })).toBeVisible();
  for (const [id, name] of SECTIONS) {
    await expect(page.getByTestId(`section-${id}`).getByRole('heading', { level: 2, name })).toBeVisible();
  }
  await expect(page.getByTestId('copy-power')).toContainText('kiro-cli powers install lot-zero/powers/lotzero');
  await expect(page.getByTestId('copy-mcp-url')).toContainText('https://lot-zero.onrender.com/api/mcp');
  const json = JSON.parse((await page.getByTestId('copy-mcp-json').locator('code').textContent()) ?? '') as { mcpServers: { lotzero: { url: string } } };
  expect(json.mcpServers.lotzero.url).toBe('https://lot-zero.onrender.com/api/mcp');
  await expect(page.getByTestId('copy-crew-install')).toContainText('kirocrew app install https://github.com/vj-io/lotzero-crew');
  await expect(page.getByTestId('copy-crew-enable')).toContainText('kirocrew app enable lotzero-crew');
  await expect(page.getByRole('link', { name: 'github.com/vj-io/lotzero-crew' })).toHaveAttribute('href', 'https://github.com/vj-io/lotzero-crew');
});

test('the install command copies by keyboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/kiro');
  const block = page.getByTestId('copy-power');
  const button = block.getByRole('button', { name: /^Copy install command/ });
  await tabTo(page, button);
  await expectVisibleFocus(button);
  await page.keyboard.press('Enter');
  await expect(block.getByRole('status')).toHaveText('Copied.');
  const expected = (await block.locator('code').textContent()) ?? '';
  expect(expected).toContain('kiro-cli powers install');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
});

test('the build numbers equal what the parser reads from the evidence files', async ({ page }) => {
  const ev = loadKiroEvidence();
  expect(ev.ok, ev.ok ? '' : ev.error).toBe(true);
  if (!ev.ok) return;
  const v = ev.value;
  await page.goto('/kiro');
  await expect(page.getByTestId('kiro-sessions')).toHaveText(fmt(v.sessions));
  await expect(page.getByTestId('kiro-subagents')).toHaveText(fmt(v.specSubagents));
  await expect(page.getByTestId('kiro-hook-total')).toHaveText(fmt(total(v.hookFires)));
  await expect(page.getByTestId('kiro-mcp-total')).toHaveText(fmt(total(v.mcpCalls)));
  await expect(page.getByTestId('kiro-specs-count')).toHaveText(fmt(v.kiroSpecs.length));
  await expect(page.getByTestId('kiro-ledger-rows')).toHaveText(fmt(v.ledgerRows));
  await expect(page.getByTestId('kiro-hooks').getByRole('listitem')).toHaveText(v.hookFires.map((c) => new RegExp(`${c.name}\\s*${fmt(c.count)}$`)));
  await expect(page.getByTestId('kiro-mcp').getByRole('listitem')).toHaveText(v.mcpCalls.map((c) => new RegExp(`${c.name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\\s*${fmt(c.count)}$`)));
  await expect(page.getByTestId('kiro-specs').getByRole('listitem')).toHaveText(v.kiroSpecs.map((s) => new RegExp(`${s.name}\\s*${fmt(s.done)} / ${fmt(s.total)} tasks$`)));
});

test.describe('375 px', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  test('no horizontal scroll', async ({ page }) => {
    await page.goto('/kiro');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    // Font metrics differ between machines, so the page fitting the viewport here is not enough: nothing inside main
    // may extend past main's content box (the 16 px gutter is the margin that CI's wider fonts used up).
    const spill = await page.evaluate(() => {
      const main = document.querySelector('main');
      if (!main) return ['no main'];
      const cs = getComputedStyle(main);
      const right = main.getBoundingClientRect().right - parseFloat(cs.paddingRight);
      return [...main.querySelectorAll('*')]
        .filter((el) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().right > right + 0.5)
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`);
    });
    expect(spill).toEqual([]);
  });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('nothing on the page animates', async ({ page }) => {
    await page.goto('/kiro');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
});

for (const theme of ['haunted', 'lights'] as const) {
  test(`axe · ${theme}: /kiro has no serious or critical violations`, async ({ page }) => {
    await useTheme(page, theme);
    await page.goto('/kiro');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(page.getByTestId('kiro-sessions')).toBeVisible();
    // VR-R7: plain term first, the themed term after it as a subtitle ("Install … in Kiro · Summon")
    if (theme === 'lights') await expect(page.getByText('· Summon')).toBeHidden();
    else await expect(page.getByText('· Summon')).toBeVisible();
    await settle(page);
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.passes.length).toBeGreaterThan(0);
    const bad = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
    expect(bad).toEqual([]);
  });
}
