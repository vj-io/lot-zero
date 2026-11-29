import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CanonicalEvent } from '@lotzero/core';
// relative import: @lotzero/seed depends on @lotzero/trace, so trace's package.json cannot list it back
import { generateSeed, LOC, SCENARIO_TLC } from '../../seed/src/index';
import { back, buildGraph, forward, locationsFor, massBalanceRow } from './index';

// TE-7 / TE-R7: the SQL trace functions in supabase/migrations/0001_init.sql (applied unchanged, in PGlite)
// return the same lot sets as the pure engine on the seed.

const MIGRATION = resolve(import.meta.dirname, '../../../supabase/migrations/0001_init.sql');
const ds = generateSeed(412);
const g = buildGraph(ds);
/** deterministic UUID for a string id (SHA-1 hex in UUID layout) */
const uuid = (s: string) => {
  const h = createHash('sha1').update(s).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
};
let db: PGlite;

async function load(table: string, rows: object[], select = '*'): Promise<void> {
  await db.query(`insert into ${table} select ${select} from json_populate_recordset(null::${table}, $1::json)`, [JSON.stringify(rows)]);
}

beforeAll(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(readFileSync(MIGRATION, 'utf8'));
  await load(
    'locations',
    ds.locations.map((l) => ({ id: uuid(l.id), tenant_id: l.tenantId, gln: l.gln, name: l.name, type: l.type, city: l.city, lat: l.lat, lng: l.lng, parent_id: l.parentId && uuid(l.parentId) })),
  );
  await load(
    'lots',
    ds.lots.map((l) => ({ tenant_id: l.tenantId, tlc: l.tlc, product_name: l.productName, sku: l.sku, gtin: l.gtin, ftl_category: l.ftlCategory, source_location_id: l.sourceLocationId && uuid(l.sourceLocationId), is_orphan: l.isOrphan, created_at: l.createdAt })),
  );
  await load(
    'events',
    ds.events.map((e) => ({
      id: uuid(e.id),
      tenant_id: e.tenantId,
      cte_type: e.cteType,
      epcis_type: e.epcisType,
      event_time: e.eventTime,
      location_id: uuid(e.locationId),
      from_location_id: e.fromLocationId && uuid(e.fromLocationId),
      to_location_id: e.toLocationId && uuid(e.toLocationId),
      source_format: e.sourceFormat,
      confidence: e.confidence,
      raw_ref: e.rawRef,
    })),
  );
  await load(
    'event_lots',
    ds.events.flatMap((e) => e.lots.map((l) => ({ event_id: uuid(e.id), tenant_id: e.tenantId, tlc: l.tlc, role: l.role, quantity: l.quantity, uom: l.uom, quantity_lb: l.quantityLb }))),
  );
  await load('kdes', ds.events.flatMap((e) => Object.entries(e.kdes).map(([key, value]) => ({ event_id: uuid(e.id), key, value }))));
});
afterAll(async () => {
  await db.close();
});

const sqlWalk = async (fn: 'trace_back' | 'trace_forward', tlc: string) => {
  const r = await db.query<{ tlc: string; depth: number }>(`select tlc, depth from ${fn}('demo', $1)`, [tlc]);
  return Object.fromEntries(r.rows.map((x) => [x.tlc, x.depth]));
};
const pureWalk = (r: ReturnType<typeof back>) => (r.ok ? Object.fromEntries(r.value.lots) : {});

describe('TE-7 SQL ≡ pure on the seed', () => {
  it('loads the whole seed', async () => {
    const r = await db.query<{ n: number }>('select count(*)::int as n from events');
    expect(r.rows[0]?.n).toBe(ds.events.length);
  });

  it('TE-R7: trace_back / trace_forward return the same lots and depths as back / forward', async () => {
    const finished = ds.lots.filter((l) => /^TLC-(CSK|GDK|SRM)-/.test(l.tlc)).map((l) => l.tlc);
    const raw = ds.lots.filter((l) => /^TLC-(ROM|GRL|CAR)-/.test(l.tlc)).map((l) => l.tlc).filter((_, i) => i % 4 === 0);
    const sample = [SCENARIO_TLC, ...finished, ...raw];
    expect(finished.length).toBeGreaterThan(50);
    let nonTrivial = 0;
    for (const tlc of sample) {
      const b = await sqlWalk('trace_back', tlc);
      const f = await sqlWalk('trace_forward', tlc);
      expect(b, `back ${tlc}`).toEqual(pureWalk(back(g, tlc)));
      expect(f, `forward ${tlc}`).toEqual(pureWalk(forward(g, tlc)));
      if (Object.keys(b).length + Object.keys(f).length > 2) nonTrivial++;
    }
    // positive control: nearly every sampled lot has a parent or a child (the orphan and raw lots still in
    // the field at the end of the timeline do not), so the comparison is not root-only
    expect(nonTrivial).toBeGreaterThan(sample.length * 0.9);
    expect(Object.keys(await sqlWalk('trace_forward', SCENARIO_TLC))).toHaveLength(7);
  });

  it('TE-R7: locations_for_lots touches the same locations as locationsFor', async () => {
    const lots = Object.keys(pureWalk(forward(g, SCENARIO_TLC)));
    const r = await db.query<{ location_id: string }>(`select distinct location_id::text from locations_for_lots('demo', $1)`, [lots]);
    const byUuid = new Map(ds.locations.map((l) => [uuid(l.id), l.id]));
    expect(r.rows.map((x) => byUuid.get(x.location_id)).sort()).toEqual(locationsFor(g, lots).map((l) => l.locationId).sort());
  });

  it('TE-R3: transform_mass_balance agrees with massBalanceRow on every transform', async () => {
    const r = await db.query<{ event_id: string; input_lb: string; output_lb: string }>('select event_id::text, input_lb::text, output_lb::text from transform_mass_balance');
    const byUuid = new Map(ds.events.map((e) => [uuid(e.id), e]));
    expect(r.rows).toHaveLength(ds.events.filter((e) => e.cteType === 'transform').length);
    for (const row of r.rows) {
      const e = byUuid.get(row.event_id);
      if (!e) throw new Error(`unknown event ${row.event_id}`);
      const pure = massBalanceRow(e);
      expect([Number(row.input_lb), Number(row.output_lb)]).toEqual([pure.inputLb, pure.outputLb]);
    }
  });

  it('TE-R5 TE-R7: rework cycles and the depth-64 cap give the same lots and depths in SQL and pure', async () => {
    const tf = (n: number, ins: string[], outs: string[]): CanonicalEvent => ({
      id: `cyc-${n}`,
      tenantId: 'demo',
      cteType: 'transform',
      epcisType: 'TransformationEvent',
      eventTime: '2026-11-01T10:00:00-08:00',
      locationId: LOC.plant,
      lots: [...ins.map((tlc) => ({ tlc, role: 'input' as const, quantity: 1, uom: 'LB' })), ...outs.map((tlc) => ({ tlc, role: 'output' as const, quantity: 1, uom: 'LB' }))],
      kdes: {},
      sourceFormat: 'csv',
      confidence: 1,
    });
    const extra = [
      tf(1, ['CYC-A'], ['CYC-B']),
      tf(2, ['CYC-B'], ['CYC-C']),
      tf(3, ['CYC-C'], ['CYC-A', 'CYC-C']),
      ...Array.from({ length: 70 }, (_, i) => tf(10 + i, [`DEEP-${i}`], [`DEEP-${i + 1}`])),
    ];
    await load('events', extra.map((e) => ({ id: uuid(e.id), tenant_id: e.tenantId, cte_type: e.cteType, epcis_type: e.epcisType, event_time: e.eventTime, location_id: uuid(e.locationId), source_format: e.sourceFormat, confidence: e.confidence })));
    await load('event_lots', extra.flatMap((e) => e.lots.map((l) => ({ event_id: uuid(e.id), tenant_id: e.tenantId, tlc: l.tlc, role: l.role, quantity: l.quantity, uom: l.uom }))));
    const g2 = buildGraph({ ...ds, events: [...ds.events, ...extra] });
    for (const tlc of ['CYC-A', 'CYC-B', 'CYC-C', 'DEEP-0', 'DEEP-70', 'DEEP-35']) {
      expect(await sqlWalk('trace_back', tlc), `back ${tlc}`).toEqual(pureWalk(back(g2, tlc)));
      expect(await sqlWalk('trace_forward', tlc), `forward ${tlc}`).toEqual(pureWalk(forward(g2, tlc)));
    }
    expect(Object.keys(await sqlWalk('trace_forward', 'DEEP-0'))).toHaveLength(65);
    expect(forward(g2, 'DEEP-0')).toMatchObject({ ok: true, value: { truncated: true } });
  });

  it('finding: for an unknown TLC the SQL functions return the root row; the pure engine returns NOT_FOUND (TE-R4.2)', async () => {
    expect(await sqlWalk('trace_back', 'TLC-NOPE-0000')).toEqual({ 'TLC-NOPE-0000': 0 });
    expect(back(g, 'TLC-NOPE-0000')).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  });
});
