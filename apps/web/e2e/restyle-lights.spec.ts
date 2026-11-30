import { expect, test, type Locator, type Page } from '@playwright/test';
import { settle, spreadDone, traceLoaded } from './helpers';

// VR-R8.3, VR-R8.4, VR-R8.5, VR-R8.6 (task 10.4): the Lights On switch.

async function switchState(toggle: Locator) {
  return toggle.evaluate((el) => {
    const knob = el.querySelector('.lights-knob');
    const track = el.querySelector('.lights-track');
    const box = (n: Element | null) => n?.getBoundingClientRect();
    return {
      text: (el as HTMLElement).innerText.trim(),
      before: getComputedStyle(el, '::before').content,
      after: getComputedStyle(el, '::after').content,
      knobCenter: (box(knob)?.left ?? 0) + (box(knob)?.width ?? 0) / 2 - (box(track)?.left ?? 0),
      trackWidth: box(track)?.width ?? 0,
      knobFill: knob ? getComputedStyle(knob).fill : '',
      trackFill: track ? getComputedStyle(track).fill : '',
    };
  });
}

test('VR-R8.3, VR-R8.4, VR-R8.5, VR-R8.6: Lights On keeps its name, the knob moves right and fills, no visible text contradicts the name, and the theme persists', async ({ page }) => {
  await page.goto('/');
  const html = page.locator('html');
  const toggle = page.getByRole('button', { name: 'Lights On', exact: true });

  // off
  await expect(html).toHaveAttribute('data-theme', 'haunted');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  const off = await switchState(toggle);
  expect(off.text).toBe('Lights On');
  expect([off.before, off.after]).not.toContain('": off"');
  expect(off.knobCenter).toBeLessThan(off.trackWidth / 2); // knob at the left
  expect(off.knobFill).toBe('none'); // hollow
  expect(off.trackFill).toBe('none');

  // on
  await toggle.click();
  await expect(html).toHaveAttribute('data-theme', 'lights');
  await expect(page.getByRole('button', { name: 'Lights On', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const on = await switchState(toggle);
  expect(on.text).toBe('Lights On');
  expect([on.before, on.after]).not.toContain('": on"');
  expect(on.knobCenter).toBeGreaterThan(on.trackWidth / 2); // knob at the right
  expect(on.knobCenter).toBeGreaterThan(off.knobCenter + 8);
  expect(on.knobFill).not.toBe('none'); // filled
  expect(on.trackFill).not.toBe('none');
  expect(on.knobFill).not.toBe(off.knobFill);
  expect(on.trackFill).not.toBe(off.trackFill);
  // nothing in the button says "on" or "off" as a state word
  expect(on.text).not.toMatch(/\b(on|off)\b(?<!Lights On)/i);

  // the choice persists across a reload
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(html).toHaveAttribute('data-theme', 'lights');
  const again = page.getByRole('button', { name: 'Lights On', exact: true });
  await expect(again).toHaveAttribute('aria-pressed', 'true');
  expect((await switchState(again)).knobCenter).toBeGreaterThan(off.trackWidth / 2);

  // and switching back works and persists too
  await again.click();
  await expect(html).toHaveAttribute('data-theme', 'haunted');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(html).toHaveAttribute('data-theme', 'haunted');
  await expect(page.getByRole('button', { name: 'Lights On', exact: true })).toHaveAttribute('aria-pressed', 'false');
});

// VR-R5.5: switching theme moves nothing by more than 1 px.
test.describe('theme stability at 1440x900', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  const boxes = (page: Page, targets: Record<string, string>) =>
    page.evaluate((t) => {
      const out: Record<string, { x: number; y: number; width: number; height: number } | null> = {};
      for (const [name, sel] of Object.entries(t)) {
        const r = document.querySelector(sel)?.getBoundingClientRect();
        out[name] = r ? { x: r.x + window.scrollX, y: r.y + window.scrollY, width: r.width, height: r.height } : null;
      }
      return out;
    }, targets);

  async function compare(page: Page, targets: Record<string, string>) {
    const before = await boxes(page, targets);
    await page.getByRole('button', { name: 'Lights On', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'lights');
    await page.waitForTimeout(300);
    const after = await boxes(page, targets);
    for (const name of Object.keys(targets)) {
      const b = before[name];
      const a = after[name];
      expect(b, `${name} exists in Haunted`).toBeTruthy();
      expect(a, `${name} exists in Lights On`).toBeTruthy();
      for (const k of ['x', 'y', 'width', 'height'] as const) expect(Math.abs((a?.[k] ?? 1e6) - (b?.[k] ?? 0)), `${name}.${k}`).toBeLessThanOrEqual(1);
    }
  }

  test('VR-R5.5: on / the h1 and the primary button move by at most 1 px when Lights On is pressed', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('toe-tag')).toBeVisible();
    await settle(page);
    await compare(page, { h1: 'main h1', 'primary button': 'main a.btn-primary' });
  });

  test('VR-R5.5: on /seance the h1, the primary button and the map move by at most 1 px when Lights On is pressed', async ({ page }) => {
    await page.goto('/seance');
    await traceLoaded(page);
    await spreadDone(page);
    await expect(page.getByTestId('count-pounds')).toHaveText(/lb$/, { timeout: 30_000 });
    await settle(page);
    await compare(page, { h1: 'main h1', 'primary button': 'section[aria-labelledby="clock-title"] button.btn-primary', map: 'section[aria-label="Supply chain map"]' });
  });
});
