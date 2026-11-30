import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CanonicalEvent, Dataset, Lot } from '@lotzero/core';
import { buildGraph, dataGaps, toMapGraph, trace } from './index';
// relative imports: @lotzero/seed and @lotzero/ingest depend on @lotzero/trace (same as trace.test.ts)
import { generateSeed, SCENARIO_TLC } from '../../seed/src/index';
import { applyMapping, parseCsv, proposeMapping } from '../../ingest/src/csv';

// BFS-R1: the CSV sample's receives must not create false ship_to gaps, and their routes must carry a source chip.

const seed = generateSeed(412);
const SESSION = 'sess_00000000-0000-4000-8000-000000000000';

function withCsv(): { ds: Dataset; events: CanonicalEvent[] } {
  const text = readFileSync(new URL('../../../samples/receiving_log_synthetic.csv', import.meta.url), 'utf8');
  const parsed = parseCsv(text);
  if (!parsed.ok) throw new Error(parsed.error);
  const { mapping } = proposeMapping(parsed.value.headers, { cte: 'receive' });
  const rows = applyMapping(parsed.value.rows, mapping, { cte: 'receive', dataset: seed, tenantId: SESSION, fileName: 'receiving_log_synthetic.csv' });
  const events: CanonicalEvent[] = [];
  const lots: Lot[] = [];
  for (const r of rows) {
    if (!r.ok) throw new Error(r.error.message);
    events.push(r.value.event);
    lots.push(...r.value.newLots);
  }
  return { ds: { ...seed, events: [...seed.events, ...events], lots: [...seed.lots, ...lots] }, events };
}

const count = (gaps: ReturnType<typeof dataGaps>, kind: string) => gaps.filter((g) => g.kind === kind).length;

describe('BFS-R1 CSV receives carry both locations', () => {
  const { ds, events } = withCsv();
  const csvIds = new Set(events.map((e) => e.id));

  it('BFS-R1 / 2.1: every CSV receive has toLocationId = its own location and fromLocationId = the shipper', () => {
    expect(events).toHaveLength(6);
    for (const e of events) {
      expect(e.toLocationId).toBe(e.locationId);
      expect(e.fromLocationId).toBe('loc-northgate-dc');
    }
  });

  it('BFS-R1 / 2.2: no ship_to or ship_from gap comes from a CSV row; genuine gaps stay', () => {
    const before = dataGaps(seed);
    const after = dataGaps(ds);
    const fromCsv = after.filter((g) => g.eventId !== undefined && csvIds.has(g.eventId));
    expect(fromCsv.filter((g) => /ship_to|ship_from/.test(g.message))).toEqual([]);
    // the orphan TLC-GDK-0999 row has no TLC Source: a genuine missing KDE
    expect(count(after, 'missing_kde') - count(before, 'missing_kde')).toBe(1);
    // nothing records Northgate DC shipping these lots to the stores: six genuine missing shipment records
    expect(count(after, 'missing_ship') - count(before, 'missing_ship')).toBe(6);
  });

  it('BFS-R1 / 3.2: a ship with no toLocationId is still reported as missing ship_to', () => {
    const ship = seed.events.find((e) => e.cteType === 'ship');
    if (!ship) throw new Error('seed has no ship');
    const { toLocationId: _drop, ...broken } = ship;
    const gaps = dataGaps({ ...seed, events: seed.events.map((e) => (e.id === ship.id ? broken : e)) });
    expect(gaps.some((g) => g.kind === 'missing_kde' && g.eventId === ship.id && /ship_to/.test(g.message))).toBe(true);
  });

  it('BFS-R1 / 2.3: the routes into Lantern Market #07, #19 and #23 carry a CSV source', () => {
    const g = buildGraph(ds);
    const t = trace(g, SCENARIO_TLC, 'both');
    if (!t.ok) throw new Error(t.error.message);
    const map = toMapGraph(g, t.value);
    for (const store of ['loc-lantern-market-07', 'loc-lantern-market-19', 'loc-lantern-market-23']) {
      const into = map.edges.filter((e) => e.to === store && e.sourceFormats.includes('csv'));
      expect(into.length, store).toBeGreaterThan(0);
      expect(into.some((e) => e.affected && (e.provenance ?? []).some((p) => p.sourceFormat === 'csv')), store).toBe(true);
    }
  });
});

// BFS-R6: gap sentences are for a QA manager: pounds with separators, no internal record ids (those stay in eventId),
// and a sentence that a link follows ends with a period.
describe('BFS-R6 gap sentences', () => {
  const { ds } = withCsv();
  const gaps = dataGaps(ds);

  it('BFS-R6 / 2.13: the seed mass-balance flag reads 1,734 lb from 1,640 lb', () => {
    const mb = gaps.find((g) => g.kind === 'mass_balance');
    expect(mb?.message).toContain('1,734 lb');
    expect(mb?.message).toContain('1,640 lb');
  });

  it('BFS-R6 / 2.14: no gap sentence contains an ev- or evt- record id, and each gap about a record still carries its eventId', () => {
    for (const g of gaps) expect(g.message, g.message).not.toMatch(/\bevt?-[\w-]+/);
    expect(gaps.find((g) => g.kind === 'mass_balance')?.eventId).toBe('ev-04266');
    expect(gaps.find((g) => g.kind === 'missing_cte')?.eventId).toBe('ev-04243');
    expect(gaps.filter((g) => g.kind === 'missing_kde').every((g) => g.eventId?.startsWith('evt-csv-'))).toBe(true);
  });

  it('BFS-R6 / 2.14: a record is named by its CTE, product, TLC, location and day instead', () => {
    const kde = gaps.find((g) => g.kind === 'missing_kde');
    expect(kde?.message).toBe('Receiving of Garden Kit 10 oz (TLC-GDK-0999) at Lantern Market #23 on 27 Nov 2026 is missing tlc_source');
    expect(gaps.find((g) => g.kind === 'mass_balance')?.message).toBe('The transformation at Hollow Creek Plant 1 on 24 Nov 2026 produced 1,734 lb from 1,640 lb of inputs (over the 2% tolerance)');
  });

  it('BFS-R6 / 2.15: the missing cooling record sentence ends with a period', () => {
    expect(gaps.find((g) => g.kind === 'missing_cte')?.message).toBe('Coldharbour Cooling received TLC-ROM-0412 on 23 Nov 2026, but no cool record for it at Coldharbour Cooling exists.');
  });
});
