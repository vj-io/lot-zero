import { expect, test, type Page } from '@playwright/test';
import { apiCounts, SCENARIO, spreadDone, traceLoaded } from './helpers';

// VR-R10 (Answer_Sentence) and VR-R13.5, VR-R13.6 (stitch overlays), task 10.2.

test.use({ viewport: { width: 1440, height: 900 } });

const fmt = (n: number) => n.toLocaleString('en-US');

test('VR-R10.1, VR-R10.2, VR-R10.3: the answer sentence reads as specified and N, M, L, P, T, D equal the API values', async ({ page }) => {
  await page.goto('/seance');
  await traceLoaded(page);
  await expect(page.getByTestId('count-pounds')).toHaveText(/lb$/, { timeout: 30_000 });

  const expected = await apiCounts(page.request);
  const trace = (await (await page.request.get(`/api/trace/${SCENARIO}?direction=both`)).json()) as { locations: { side: string; type: string }[] };
  const network = (await (await page.request.get('/api/network')).json()) as { nodes: { type: string }[] };
  const reached = trace.locations.filter((l) => l.side === 'root' || l.side === 'forward');
  const dcs = reached.filter((l) => l.type === 'dc').length; // D: the affected DCs in the trace response
  const totalStores = network.nodes.filter((n) => n.type === 'store').length; // T: the network's stores
  expect(dcs, 'the scenario reaches more than one DC').toBeGreaterThan(1);
  expect(totalStores).toBeGreaterThan(Number(expected.stores));

  await expect(page.getByTestId('count-locations')).toHaveText(expected.locations);
  await expect(page.getByTestId('count-stores')).toHaveText(expected.stores);
  await expect(page.getByTestId('count-lots')).toHaveText(expected.lots);
  await expect(page.getByTestId('count-pounds')).toHaveText(expected.pounds);

  const sentence = page.locator('.answer-sentence');
  await expect(sentence).toHaveText(
    `Reached ${fmt(Number(expected.locations))} locations and ${fmt(Number(expected.stores))} of ${fmt(totalStores)} stores through ${fmt(dcs)} DCs. ${fmt(Number(expected.lots))} affected lots. ${expected.pounds} at stores in lot-level scope.`,
  );
});

/** Every `g[data-edge]` on the map, classified by its line, with whether it has a stitch overlay on the same path data. */
async function edgeReport(page: Page) {
  return page.evaluate(() => {
    const norm = (s: string) => s.replace(/px/g, '').replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
    const out = { affected: 0, affectedWithStitch: 0, affectedStitchBad: [] as string[], notReached: 0, notReachedWithStitch: 0 };
    for (const g of document.querySelectorAll('g[data-edge]')) {
      const line = [...g.querySelectorAll('path')].find((p) => !p.hasAttribute('data-edge-hit') && !p.classList.contains('suture-stitch'));
      if (!line) continue;
      const stitches = [...g.querySelectorAll('path.suture-stitch')];
      const id = g.getAttribute('data-edge') ?? '?';
      if (line.classList.contains('edge-affected') && !line.classList.contains('edge-uncertain')) {
        out.affected += 1;
        const ok = stitches.length === 1 && stitches[0]?.getAttribute('d') === line.getAttribute('d') && norm(getComputedStyle(stitches[0]).strokeDasharray) === '2 11';
        if (ok) out.affectedWithStitch += 1;
        else out.affectedStitchBad.push(id);
      } else if (line.classList.contains('edge-flow')) {
        out.notReached += 1;
        if (stitches.length > 0) out.notReachedWithStitch += 1;
      }
    }
    return out;
  });
}

test('VR-R13.5, VR-R13.6: every affected link has a 2 11 stitch overlay on its own path data, no not-reached link has one', async ({ page }) => {
  await page.goto('/seance');
  await traceLoaded(page);
  await spreadDone(page);
  await expect(page.locator('g[data-edge]').first()).toBeAttached();

  const r = await edgeReport(page);
  expect(r.affected, 'the scenario has affected links').toBeGreaterThan(0);
  expect(r.notReached, 'the network has links the trace did not reach').toBeGreaterThan(0);
  expect(r.affectedStitchBad).toEqual([]);
  expect(r.affectedWithStitch).toBe(r.affected);
  expect(r.notReachedWithStitch).toBe(0);
});

test('VR-R13.5 (positive control): with the overlays removed, the same check reports the affected links as missing them', async ({ page }) => {
  await page.goto('/seance');
  await traceLoaded(page);
  await spreadDone(page);
  await expect(page.locator('g[data-edge]').first()).toBeAttached();
  expect((await edgeReport(page)).affectedStitchBad).toEqual([]);

  await page.evaluate(() => document.querySelectorAll('path.suture-stitch').forEach((p) => p.remove()));
  const r = await edgeReport(page);
  expect(r.affected).toBeGreaterThan(0);
  expect(r.affectedStitchBad.length).toBe(r.affected);
  expect(r.affectedWithStitch).toBe(0);
});
