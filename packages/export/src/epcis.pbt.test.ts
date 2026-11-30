import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CanonicalEvent, CTE_TYPES, EPCIS_TYPES, LOT_ROLES, SOURCE_FORMATS, Tlc } from '@lotzero/core';
import type { Dataset } from '@lotzero/core';
import { fromEpcis, toEpcis } from './index';

// PBT 7 (docs/PBT_PLAN.md): fromEpcis(toEpcis(e)) deep-equals e for any valid canonical event.

const AWKWARD_TLCS = ['TLC*~:^|', 'A.B.C', '%41%', 'a/b?c#d', ' lead', 'trail ', 'ünï©ødé', '🥬-lot', 'x'.repeat(80), "'=SUM(1)", 'urn:epc:class:lgtin:1.2.3', ' ', 'a,b"c', '\ud800x', 'y\udc00'];
const arbTlc = fc
  .oneof(fc.constantFrom(...AWKWARD_TLCS), fc.string({ unit: 'grapheme', minLength: 1, maxLength: 12 }), fc.string({ unit: 'binary', minLength: 1, maxLength: 12 }))
  .filter((t) => Tlc.safeParse(t).success);
const pad = (n: number) => String(n).padStart(2, '0');
/** ISO date-time with an offset other than Z most of the time, sometimes fractional seconds. */
const arbTime = fc
  .record({ ms: fc.integer({ min: Date.UTC(1990, 0, 1), max: Date.UTC(2090, 0, 1) }), quarterHours: fc.integer({ min: -48, max: 56 }), z: fc.boolean(), frac: fc.boolean() })
  .map(({ ms, quarterHours, z, frac }) => {
    const minutes = z ? 0 : quarterHours * 15;
    const local = new Date(ms + minutes * 60_000).toISOString();
    const base = frac ? local.slice(0, 23) : local.slice(0, 19);
    if (z) return `${base}Z`;
    const a = Math.abs(minutes);
    return `${base}${minutes < 0 ? '-' : '+'}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
  });
const arbId = fc.string({ minLength: 1, maxLength: 40 });
const opt = <T,>(a: fc.Arbitrary<T>) => fc.option(a, { nil: undefined });
const arbLot = fc.record({
  tlc: arbTlc,
  role: fc.constantFrom(...LOT_ROLES),
  quantity: fc.oneof(fc.integer({ min: 0, max: 100_000 }), fc.double({ min: 0, max: 1e9, noNaN: true })),
  uom: fc.oneof(fc.constantFrom('LB', 'lbs', 'KG', 'OZ', 'CA', 'CS', 'EA', 'LBR', 'BAG', 'valueOf'), fc.string({ minLength: 1, maxLength: 10 })),
  quantityLb: opt(fc.double({ min: 0, max: 1e9, noNaN: true })),
});
const arbCanonicalEvent: fc.Arbitrary<CanonicalEvent> = fc
  .record({
    id: arbId,
    tenantId: arbId,
    cteType: fc.constantFrom(...CTE_TYPES),
    epcisType: fc.constantFrom(...EPCIS_TYPES),
    eventTime: arbTime,
    locationId: arbId,
    fromLocationId: opt(arbId),
    toLocationId: opt(arbId),
    lots: fc.array(arbLot, { minLength: 1, maxLength: 5 }),
    // keys from the core KDE key domain (start a-z; JSON-LD keywords such as @context are refused there)
    kdes: fc.dictionary(fc.stringMatching(/^[a-z][A-Za-z0-9_:.-]{0,19}$/), fc.string({ maxLength: 40 }), { maxKeys: 4 }),
    sourceFormat: fc.constantFrom(...SOURCE_FORMATS),
    confidence: fc.double({ min: 0, max: 1, noNaN: true }),
    rawRef: opt(fc.string({ maxLength: 60 })),
  })
  // drop undefined optionals and normalise through the schema: the event as the rest of the system holds it
  .map((e) => CanonicalEvent.parse(JSON.parse(JSON.stringify(e))));

/** Master data for half the cases: GTINs and GLNs for every lot and location, so LGTIN/SGLN URNs are used. */
const master = (events: CanonicalEvent[]): Dataset => ({
  locations: [...new Set(events.flatMap((e) => [e.locationId, e.fromLocationId, e.toLocationId].filter((x): x is string => !!x)))].map((id, i) => ({
    id,
    tenantId: 'demo',
    name: `Site ${i}`,
    type: 'dc' as const,
    gln: `09999${String(i).padStart(8, '0')}`,
  })),
  lots: [...new Set(events.flatMap((e) => e.lots.map((l) => l.tlc)))].map((tlc) => ({ tenantId: 'demo', tlc, productName: 'P', gtin: '00099990004120', isOrphan: false })),
  events,
  products: [],
  partners: [],
});
const EMPTY: Dataset = { locations: [], lots: [], events: [], products: [], partners: [] };

describe('PBT 7 EPCIS round-trip (FX-6)', () => {
  it('FX-R4.2: fromEpcis(JSON(toEpcis(events))) deep-equals events', () => {
    fc.assert(
      fc.property(fc.array(arbCanonicalEvent, { minLength: 1, maxLength: 4 }), fc.boolean(), (events, withMaster) => {
        const doc = toEpcis(events, withMaster ? master(events) : EMPTY, '2026-11-30T00:00:00Z');
        const back = fromEpcis(JSON.parse(JSON.stringify(doc)));
        expect(back).toStrictEqual({ ok: true, value: events });
      }),
    );
  });
});
