import { expect, test, type Page } from '@playwright/test';
import { settle } from './helpers';

// VR-R9.3, VR-R9.4, VR-R9.5, VR-R9.10 (task 10.3): the toe-tag, the three sutures and the underlined lot codes.

test.use({ viewport: { width: 1440, height: 900 } });

interface SutureReport {
  count: number;
  sutures: { drawn: boolean; length: number; startX: number; startY: number; markRight: number; lineTop: number; lineBottom: number; anchorText: string; anchorRight: number }[];
}

/** Where each suture starts, against the last line box of its card's underlined lot code (all in client px). */
async function sutureReport(page: Page): Promise<SutureReport> {
  return page.evaluate(() => {
    const svg = document.querySelector<SVGSVGElement>('[data-testid="sutures"]');
    const groups = [...(svg?.querySelectorAll('[data-suture]') ?? [])];
    const ctm = svg?.getScreenCTM();
    const sutures = groups.map((g, i) => {
      const path = g.querySelector<SVGPathElement>('path.suture');
      const anchor = document.querySelector<HTMLElement>(`[data-anchor="${i}"]`);
      const mark = anchor?.tagName === 'MARK' ? anchor : anchor?.querySelector('mark');
      const rects = mark ? [...mark.getClientRects()] : [];
      const last = rects[rects.length - 1];
      const aRects = anchor ? [...anchor.getClientRects()] : [];
      const aLast = aRects[aRects.length - 1];
      const len = path?.getTotalLength() ?? 0;
      const p0 = path?.getPointAtLength(0);
      const pt = p0 && ctm ? new DOMPoint(p0.x, p0.y).matrixTransform(ctm) : null;
      return {
        drawn: !!path && !/^M0 0 L0 0/.test(path.getAttribute('d') ?? ''),
        length: len,
        startX: pt?.x ?? -1,
        startY: pt?.y ?? -1,
        markRight: last?.right ?? 99999,
        lineTop: last?.top ?? 0,
        lineBottom: last?.bottom ?? 0,
        anchorText: anchor?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
        anchorRight: aLast?.right ?? 99999,
      };
    });
    return { count: groups.length, sutures };
  });
}

test('VR-R9.5: the toe-tag carries TLC-ROM-0412, Romaine, whole head and Patient Zero', async ({ page }) => {
  await page.goto('/');
  const tag = page.getByTestId('toe-tag');
  await expect(tag).toBeVisible();
  await expect(tag).toContainText('TLC-ROM-0412');
  await expect(tag).toContainText('Romaine, whole head');
  await expect(tag).toContainText('Patient Zero');
});

test('VR-R9.3: the lot codes on the three record cards are red-underlined and visible', async ({ page }) => {
  await page.goto('/');
  await settle(page);
  const marks = page.locator('[data-card] mark.evidence-hit');
  await expect(marks).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    const m = marks.nth(i);
    await expect(m).toBeVisible();
    const shadow = await m.evaluate((el) => getComputedStyle(el).boxShadow);
    expect(shadow, `underline ${i}`).not.toBe('none');
    const [r = 0, g = 0, b = 0] = (/rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(shadow) ?? []).slice(1).map(Number);
    expect(r, `underline ${i} is red: ${shadow}`).toBeGreaterThan(150);
    expect(g).toBeLessThan(90);
    expect(b).toBeLessThan(90);
  }
});

test('VR-R9.4: three sutures are drawn at 1440x900, each starting right of its card\'s underlined lot code on that text line', async ({ page }) => {
  await page.goto('/');
  await settle(page);
  await expect(page.getByTestId('toe-tag')).toBeVisible();
  // the board measures after layout and after the fonts load, so wait for real paths
  await expect.poll(async () => (await sutureReport(page)).sutures.every((s) => s.drawn), { timeout: 15_000 }).toBe(true);
  const r = await sutureReport(page);
  expect(r.count).toBe(3);
  for (const [i, s] of r.sutures.entries()) {
    expect(s.length, `suture ${i} has length`).toBeGreaterThan(40);
    expect(s.startX, `suture ${i} starts right of the lot code`).toBeGreaterThanOrEqual(s.markRight);
    expect(s.startY, `suture ${i} starts on the lot code's text line`).toBeGreaterThanOrEqual(s.lineTop);
    expect(s.startY).toBeLessThanOrEqual(s.lineBottom);
  }
  // the chat card's code is followed by the word "romaine": its suture starts after that word
  const chat = r.sutures[2];
  expect(chat?.anchorText).toMatch(/TLC-ROM-0412 romaine$/);
  expect(chat?.startX ?? 0).toBeGreaterThanOrEqual(chat?.anchorRight ?? 99999);
  expect(chat?.startX ?? 0).toBeGreaterThan(chat?.markRight ?? 99999);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('VR-R9.10: the sutures and the toe-tag are in their final state at once, with nothing animating', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('toe-tag')).toBeVisible();
    await expect.poll(async () => (await sutureReport(page)).sutures.every((s) => s.drawn), { timeout: 15_000 }).toBe(true);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    const state = await page.evaluate(() => ({
      tagOpacity: getComputedStyle(document.querySelector('[data-testid="toe-tag"]') as Element).opacity,
      sutures: [...document.querySelectorAll('[data-testid="sutures"] [data-suture]')].map((g) => {
        const line = getComputedStyle(g.querySelector('path.suture') as Element);
        const stitch = getComputedStyle(g.querySelector('path.suture-stitch') as Element);
        return { dash: line.strokeDasharray, lineOpacity: line.opacity, stitchOpacity: stitch.opacity };
      }),
    }));
    expect(state.tagOpacity).toBe('1');
    expect(state.sutures).toHaveLength(3);
    for (const s of state.sutures) {
      expect(s.dash).toBe('none'); // the line is solid, not mid-draw
      expect(s.lineOpacity).toBe('1');
      expect(s.stitchOpacity).toBe('1');
    }
    const r = await sutureReport(page);
    for (const s of r.sutures) expect(s.startX).toBeGreaterThanOrEqual(s.markRight);
  });
});
