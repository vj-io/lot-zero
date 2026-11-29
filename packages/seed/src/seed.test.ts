import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CanonicalEvent, Location, Lot, Product, toPounds, TradingPartner } from '@lotzero/core';
import type { Dataset } from '@lotzero/core';
import { buildGraph, dataGaps, massBalance, trace } from '@lotzero/trace';
import { ABSENT_TLC, generateSeed, getSeedDataset, gs1CheckDigit, LOC, PINNED_GLNS, SCENARIO_LIVE_TLCS, SCENARIO_TLC, SEED_ORPHAN_TLC, storeId } from './index';

// SEED-1 (docs/SEED_DATA_SPEC.md, docs/build/CONTRACT.md "Demo scenario facts").

const root = resolve(import.meta.dirname, '../../..');
const seed412 = getSeedDataset();
const day = (iso: string) => iso.slice(0, 10);
const eventsOf = (ds: Dataset, tlc: string) => ds.events.filter((e) => e.lots.some((l) => l.tlc === tlc));

describe('SEED-1 determinism', () => {
  it('same seed gives deep-equal output; another seed gives a different chain', () => {
    expect(generateSeed(412)).toEqual(seed412);
    const other = generateSeed(413);
    expect(other.events).not.toEqual(seed412.events);
    expect(other.lots.map((l) => l.tlc)).not.toEqual(seed412.lots.map((l) => l.tlc));
  });

  it('uses no clock and no Math.random', () => {
    const src = readFileSync(resolve(import.meta.dirname, 'generate.ts'), 'utf8');
    expect(src).not.toMatch(/Math\.random\(|Date\.now\(|new Date\(\)/);
  });
});

describe('SEED-1 master data', () => {
  it('47 locations with the contract ids, store → DC parents and synthetic 09999 GLNs', () => {
    const ids = seed412.locations.map((l) => l.id);
    expect(ids).toHaveLength(47);
    expect(ids).toEqual(expect.arrayContaining([...Object.values(LOC), storeId(1), storeId(40)]));
    for (const l of seed412.locations) Location.parse(l);
    const byId = new Map(seed412.locations.map((l) => [l.id, l]));
    for (let n = 1; n <= 40; n++) {
      expect(byId.get(storeId(n))).toMatchObject({ type: 'store', name: `Lantern Market #${String(n).padStart(2, '0')}`, parentId: n <= 24 ? LOC.northgate : LOC.southmere });
    }
    expect(byId.get(LOC.plant)?.gln).toBe('0999900000017');
    expect(byId.get(LOC.northgate)?.gln).toBe('0999900000031');
    for (const l of seed412.locations) {
      expect(l.gln).toMatch(/^09999\d{8}$/);
      if (l.id in PINNED_GLNS) continue;
      expect(Number(l.gln?.at(-1))).toBe(gs1CheckDigit(l.gln?.slice(0, 12) ?? ''));
    }
    expect(new Set(seed412.locations.map((l) => l.gln)).size).toBe(47);
  });

  it('the two GLNs pinned by the 856 sample are kept although their GS1 check digits are not valid', () => {
    expect(gs1CheckDigit('629104150021')).toBe(3); // GS1 published example GTIN-13 6291041500213
    expect(gs1CheckDigit('099990000001')).toBe(5); // plant is ...0017
    expect(gs1CheckDigit('099990000003')).toBe(9); // Northgate is ...0031
  });

  it('products, GTINs, case/each weights and trading partners', () => {
    for (const p of seed412.products) Product.parse(p);
    expect(seed412.products.map((p) => [p.sku, p.gtin, p.caseWeightLb, p.eachWeightLb])).toEqual([
      ['ROM', undefined, undefined, undefined],
      ['GRL', undefined, undefined, undefined],
      ['CAR', undefined, undefined, undefined],
      ['CSK', '00099990004120', 9, 0.75],
      ['GDK', '00099990004137', 7.5, 0.625],
      ['SRM', '00099990004144', 12, 2],
    ]);
    for (const p of seed412.partners) TradingPartner.parse(p);
    expect(seed412.partners.map((p) => p.name)).toEqual(['Ashgrove Farm', 'Marrow Field', 'Wickerby Acres', 'Coldharbour Cooling', 'Fernhollow Root Co.']);
    expect(seed412.partners.find((p) => p.name === 'Fernhollow Root Co.')?.locationId).toBeUndefined();
  });
});

describe('SEED-1 events', () => {
  it('about 5,000 valid events between 2026-10-30 and 2026-11-28, all at -08:00', () => {
    expect(seed412.events.length).toBeGreaterThan(4500);
    expect(seed412.events.length).toBeLessThan(5500);
    for (const e of seed412.events) {
      CanonicalEvent.parse(e);
      expect(e.eventTime).toMatch(/-08:00$/);
      expect(day(e.eventTime) >= '2026-10-30' && day(e.eventTime) <= '2026-11-28').toBe(true);
    }
    for (const l of seed412.lots) Lot.parse(l);
    expect(new Set(seed412.events.map((e) => e.id)).size).toBe(seed412.events.length);
  });

  it('source formats ≈ 60% x12, 25% csv, 10% fax, 5% whatsapp; confidence 1 for structured, 0.82–0.99 otherwise', () => {
    const n = seed412.events.length;
    const share = (f: string) => (100 * seed412.events.filter((e) => e.sourceFormat === f).length) / n;
    expect(share('x12')).toBeCloseTo(60, -0.5);
    expect(share('csv')).toBeCloseTo(25, -0.5);
    expect(share('fax')).toBeCloseTo(10, -0.5);
    expect(share('whatsapp')).toBeCloseTo(5, -0.5);
    for (const e of seed412.events) {
      if (e.sourceFormat === 'x12' || e.sourceFormat === 'csv') expect(e.confidence).toBe(1);
      else expect(e.confidence >= 0.82 && e.confidence <= 0.99).toBe(true);
    }
    expect(seed412.events.filter((e) => e.cteType === 'cool').every((e) => e.sourceFormat === 'fax')).toBe(true);
  });

  it('quantityLb is toPounds of quantity + UOM with the product master', () => {
    const lots = new Map(seed412.lots.map((l) => [l.tlc, l]));
    const products = new Map(seed412.products.map((p) => [p.sku, p]));
    for (const e of seed412.events) {
      for (const l of e.lots) {
        const lb = toPounds(l.quantity, l.uom, products.get(lots.get(l.tlc)?.sku ?? ''));
        expect(lb.ok && lb.value).toBe(l.quantityLb);
      }
    }
  });

  it('every ship has its receive later (and vice versa) except the two planned gaps; flows move forward in time', () => {
    const key = (e: CanonicalEvent, tlc: string) => `${tlc}|${e.fromLocationId}|${e.toLocationId}`;
    const ships = new Map<string, CanonicalEvent>();
    for (const e of seed412.events) if (e.cteType === 'ship') for (const l of e.lots) ships.set(key(e, l.tlc), e);
    const unmatched: string[] = [];
    for (const e of seed412.events) {
      if (e.cteType !== 'receive') continue;
      for (const l of e.lots) {
        const s = ships.get(key(e, l.tlc));
        if (!s) unmatched.push(`${l.tlc}@${e.locationId}`);
        else expect(Date.parse(s.eventTime)).toBeLessThan(Date.parse(e.eventTime));
      }
    }
    expect(unmatched.sort()).toEqual([`${SCENARIO_TLC}@${LOC.plant}`, `${SEED_ORPHAN_TLC}@${eventsOf(seed412, SEED_ORPHAN_TLC)[0]?.locationId}`].sort());
    expect(dataGaps(seed412).filter((g) => g.kind === 'missing_kde')).toEqual([]);
  });

  it('transforms: 1–3 raw lots in, 1–2 finished lots out (11-25 scenario lots aside), yield 0.80–0.92 except the planted flag', () => {
    const g = buildGraph(seed412);
    const rows = massBalance(g, seed412.lots.map((l) => l.tlc));
    expect(rows.filter((r) => r.flagged)).toHaveLength(1);
    for (const r of rows) {
      if (r.flagged) continue;
      const y = r.outputLb / r.inputLb;
      expect(y >= 0.79 && y <= 0.92, `yield ${y} on ${r.eventId}`).toBe(true);
    }
    for (const e of seed412.events.filter((x) => x.cteType === 'transform')) {
      const ins = e.lots.filter((l) => l.role === 'input');
      const outs = e.lots.filter((l) => l.role === 'output');
      expect(ins.length >= 1 && ins.length <= 3).toBe(true);
      expect(outs.length >= 1 && outs.length <= 2).toBe(true);
      expect(ins.every((l) => /^TLC-(ROM|GRL|CAR)-/.test(l.tlc) && l.uom === 'LB')).toBe(true);
      expect(outs.every((l) => /^TLC-(CSK|GDK|SRM)-/.test(l.tlc) && l.uom === 'CA')).toBe(true);
    }
  });
});

describe.each([412, 413, 7])('SEED-1 scenario invariants (seed %i)', (n) => {
  const ds = n === 412 ? seed412 : generateSeed(n);
  const transformsOf = (tlc: string) => eventsOf(ds, tlc).filter((e) => e.cteType === 'transform');

  it('patient zero: TLC-ROM-0412, Marrow Field, harvested 2026-11-23, 4,200 LB, fully consumed on 11-24 and 11-25', () => {
    expect(ds.lots.find((l) => l.tlc === SCENARIO_TLC)).toMatchObject({ sku: 'ROM', sourceLocationId: LOC.marrow, isOrphan: false });
    const evs = eventsOf(ds, SCENARIO_TLC);
    const harvest = evs.filter((e) => e.cteType === 'harvest');
    expect(harvest).toHaveLength(1);
    expect(harvest[0]).toMatchObject({ locationId: LOC.marrow, kdes: { harvest_date: '2026-11-23' } });
    expect(harvest[0]?.lots[0]).toMatchObject({ quantity: 4200, uom: 'LB', quantityLb: 4200 });
    const ts = transformsOf(SCENARIO_TLC);
    expect([...new Set(ts.map((e) => day(e.eventTime)))]).toEqual(['2026-11-24', '2026-11-25']);
    const used = ts.flatMap((e) => e.lots).filter((l) => l.tlc === SCENARIO_TLC && l.role === 'input').reduce((s, l) => s + (l.quantityLb ?? 0), 0);
    expect(used).toBe(4200);
  });

  it('TE-R2.2: Marrow Field shows 4,200 lb for TLC-ROM-0412 (harvest and ship counted once)', () => {
    const r = trace(buildGraph(ds), SCENARIO_TLC, 'forward');
    if (!r.ok) throw new Error(r.error.message);
    expect(r.value.locations.find((l) => l.locationId === LOC.marrow)).toMatchObject({ side: 'root', quantityLb: 4200 });
    expect(r.value.nodes.find((x) => x.id === LOC.marrow)?.quantityLb).toBe(4200);
    expect(r.value.locations.find((l) => l.locationId === LOC.coldharbour)?.quantityLb).toBe(4200);
  });

  it('fax-only facts are absent: no cool and no cooler→plant ship; farm→cooler and the plant receive (BOL-CH-220417) are present', () => {
    const evs = eventsOf(ds, SCENARIO_TLC);
    expect(evs.filter((e) => e.cteType === 'cool')).toEqual([]);
    expect(evs.filter((e) => e.cteType === 'ship' && e.fromLocationId === LOC.coldharbour)).toEqual([]);
    expect(evs.filter((e) => e.fromLocationId === LOC.marrow && e.toLocationId === LOC.coldharbour).map((e) => e.cteType).sort()).toEqual(['receive', 'ship']);
    const rcv = evs.filter((e) => e.cteType === 'receive' && e.locationId === LOC.plant);
    expect(rcv).toHaveLength(1);
    expect(rcv[0]).toMatchObject({ fromLocationId: LOC.coldharbour, toLocationId: LOC.plant, kdes: { ref_doc_number: 'BOL-CH-220417' } });
  });

  it('11-25 outputs are exactly the three sample lots, with no downstream events', () => {
    const outs = transformsOf(SCENARIO_TLC)
      .filter((e) => day(e.eventTime) === '2026-11-25')
      .flatMap((e) => e.lots.filter((l) => l.role === 'output'));
    expect(outs.map((l) => [l.tlc, l.quantity, l.uom]).sort()).toEqual([
      ['TLC-CSK-0931', 120, 'CA'],
      ['TLC-GDK-0644', 80, 'CA'],
      ['TLC-SRM-0277', 50, 'CA'],
    ]);
    for (const tlc of SCENARIO_LIVE_TLCS) expect(eventsOf(ds, tlc).map((e) => e.cteType)).toEqual(['transform']);
  });

  it('11-24 outputs (2+ SKUs) ship through both DCs to a subset of stores; one 11-24 transform is over tolerance', () => {
    const t24 = transformsOf(SCENARIO_TLC).filter((e) => day(e.eventTime) === '2026-11-24');
    const outs = t24.flatMap((e) => e.lots.filter((l) => l.role === 'output').map((l) => l.tlc));
    expect(new Set(outs.map((t) => t.slice(4, 7))).size).toBeGreaterThanOrEqual(2);
    const moves = outs.flatMap((t) => eventsOf(ds, t)).filter((e) => e.cteType === 'receive');
    expect(new Set(moves.filter((e) => e.fromLocationId === LOC.plant).map((e) => e.toLocationId))).toEqual(new Set([LOC.northgate, LOC.southmere]));
    const stores = new Set(moves.filter((e) => e.locationId.startsWith('loc-lantern-market-')).map((e) => e.locationId));
    expect(stores.size).toBeGreaterThan(0);
    expect(stores.size).toBeLessThan(40);
    const flagged = massBalance(buildGraph(ds), ds.lots.map((l) => l.tlc)).filter((r) => r.flagged);
    expect(flagged.map((r) => r.eventId)).toEqual(t24.filter((e) => massBalance(buildGraph({ ...ds, events: [e] }), [SCENARIO_TLC])[0]?.flagged).map((e) => e.id));
    expect(flagged).toHaveLength(1);
  });

  it('imperfections: one orphan store receipt, carrot lots with no upstream events, no stray sample codes', () => {
    expect(ds.lots.filter((l) => l.isOrphan).map((l) => l.tlc)).toEqual([SEED_ORPHAN_TLC]);
    const orphanEvents = eventsOf(ds, SEED_ORPHAN_TLC);
    expect(orphanEvents.map((e) => [e.cteType, ds.locations.find((l) => l.id === e.locationId)?.type])).toEqual([['receive', 'store']]);
    const carrots = ds.lots.filter((l) => l.sku === 'CAR');
    expect(carrots.length).toBeGreaterThan(0);
    for (const c of carrots) {
      const evs = eventsOf(ds, c.tlc);
      expect(evs.flatMap((e) => e.lots.filter((l) => l.tlc === c.tlc).map((l) => l.role))).toEqual(['input']);
      expect(evs[0]?.kdes[`supplier:${c.tlc}`]).toBe('tp-fernhollow-root-co');
    }
    const fern = dataGaps(ds, 'tp-fernhollow-root-co');
    expect(fern.map((g) => g.tlc).sort()).toEqual(carrots.map((c) => c.tlc).sort());
    // sample files: only the planned codes exist in the seed; TLC-GDK-0999 nowhere
    const sampleTlcs = new Set(readdirSync(resolve(root, 'samples')).flatMap((f) => readFileSync(resolve(root, 'samples', f), 'utf8').match(/TLC-[A-Z]+-[0-9A-Z]+/g) ?? []));
    const seeded = new Set([...ds.lots.map((l) => l.tlc), ...ds.events.flatMap((e) => e.lots.map((l) => l.tlc))]);
    expect([...sampleTlcs].filter((t) => seeded.has(t)).sort()).toEqual([SCENARIO_TLC, ...SCENARIO_LIVE_TLCS].sort());
    expect(seeded.has(ABSENT_TLC)).toBe(false);
    const sampleRefs = ['BOL-HC-778812', 'BOL-NG-100231', 'BOL-NG-100232', 'BOL-NG-100233', 'BOL-NG-100234', 'ASN-HC-20261126-07', 'PO-NG-551207'];
    const refs = new Set(ds.events.flatMap((e) => Object.values(e.kdes)));
    expect(sampleRefs.filter((r) => refs.has(r))).toEqual([]);
  });
});
