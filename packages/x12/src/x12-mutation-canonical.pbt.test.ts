import type { Location, Lot, Product } from '@lotzero/core';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { asnToEvents as mapAsn, findProduct, x12DateTime, type AsnContext, type Asn856, type AsnItem, type Party } from './index';
import { ctx, locations } from './testing/bfc-edi';

// Properties added by the 2026-11-30 mutation sweep of asnToEvents (docs/PBT_FINDINGS.md).

const PLANT: Party = { name: 'PLANT', qualifier: 'UL', id: '0999900000017' };
const DCP: Party = { name: 'DC', qualifier: 'UL', id: '0999900000031' };
const item = (o: Partial<AsnItem> = {}): AsnItem => ({ hlId: '3', lineId: '1', productIds: {}, quantity: 5, uom: 'LB', lot: 'TLC-A', srcIndex: 9, ...o });
const asnOf = (items: AsnItem[], o: { from?: Party; to?: Party; shipDate?: string } = {}): Asn856 => ({
  interchange: { senderId: 'S', receiverId: 'R', controlNumber: '000000001', date: '261126', time: '0715' },
  shipmentNumber: 'ASN-1',
  stControlNumber: '0001',
  date: '20261126',
  time: '0715',
  shipment: { shipDate: o.shipDate ?? '20261126', shipTime: '0715', shipFrom: o.from ?? PLANT, shipTo: o.to ?? DCP },
  orders: [{ items }],
  unknownSegments: [],
});
/** the mapper with the demo-like context unless a test passes its own */
const asnToEvents = (asn: Asn856, c: AsnContext = ctx()) => mapAsn(asn, c);
const digits = (n: number) => fc.stringMatching(new RegExp(`^[0-9]{${n}}$`));

describe('EDI-R1.1: ship date and time', () => {
  const allDigits = (s: string, n: number) => s.length === n && [...s].every((c) => c >= '0' && c <= '9');
  const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  /** independent oracle: strict CCYYMMDD + HHMM[SS] (empty time is midnight), real calendar date, years 0000-0099 refused */
  function oracle(date: string, time: string): string | undefined {
    const t = time === '' ? '0000' : time;
    if (!allDigits(date, 8) || !(allDigits(t, 4) || allDigits(t, 6))) return undefined;
    const [y, mo, da] = [Number(date.slice(0, 4)), Number(date.slice(4, 6)), Number(date.slice(6, 8))];
    const [hh, mi, ss] = [Number(t.slice(0, 2)), Number(t.slice(2, 4)), t.length === 6 ? Number(t.slice(4, 6)) : 0];
    if (y < 100) return undefined; // Date.UTC maps years 0-99 to 19xx; the mapper refuses them rather than guess a century
    const dim = [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
    if (dim === undefined || da < 1 || da > dim || hh > 23 || mi > 59 || ss > 59) return undefined;
    return `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T${t.slice(0, 2)}:${t.slice(2, 4)}:${t.length === 6 ? t.slice(4, 6) : '00'}-08:00`;
  }
  const pad = (n: number, w: number) => String(n).padStart(w, '0');
  const year = fc.oneof(fc.constantFrom(0, 99, 100, 1900, 2000, 2024, 2026, 2100), fc.integer({ min: 0, max: 9999 }));
  const month = fc.oneof(fc.constantFrom(0, 1, 2, 12, 13), fc.integer({ min: 0, max: 99 }));
  const day = fc.oneof(fc.constantFrom(0, 1, 28, 29, 30, 31, 32), fc.integer({ min: 0, max: 99 }));
  const dateArb = fc.oneof(
    { weight: 8, arbitrary: fc.tuple(year, month, day).map(([y, m, d]) => pad(y, 4) + pad(m, 2) + pad(d, 2)) },
    { weight: 2, arbitrary: fc.stringMatching(/^[0-9]{0,10}$/) },
    { weight: 1, arbitrary: fc.tuple(fc.constantFrom('20261126', '20240229'), fc.constantFrom('', '0', '99', 'X', ' ')).map(([a, b]) => a + b) },
  );
  const bound = (b: number) => fc.oneof(fc.constantFrom(b - 1, b, b + 1), fc.integer({ min: 0, max: 99 }));
  const timeArb = fc.oneof(
    { weight: 8, arbitrary: fc.tuple(bound(23), bound(59), fc.option(bound(59), { nil: undefined })).map(([h, m, s]) => pad(h, 2) + pad(m, 2) + (s === undefined ? '' : pad(s, 2))) },
    { weight: 2, arbitrary: fc.stringMatching(/^[0-9]{0,8}$/) },
    { weight: 1, arbitrary: fc.constantFrom('', '0715X', '07150', '1234567', '12 34', 'ab12') },
  );

  it('EDI-R1.1: x12DateTime equals an independent calendar oracle, with the -08:00 offset and every bound', () => {
    const seen = { valid: 0, hour23: 0, hour24: 0, min59: 0, min60: 0, sec59: 0, sec60: 0, feb29: 0, feb30: 0, month13: 0, year99: 0, emptyTime: 0, longDate: 0, longTime: 0, secondsGiven: 0 };
    fc.assert(
      fc.property(dateArb, timeArb, (date, time) => {
        const want = oracle(date, time);
        expect(x12DateTime(date, time)).toBe(want);
        if (want) seen.valid++;
        if (want && time.slice(0, 2) === '23') seen.hour23++;
        if (!want && allDigits(date, 8) && allDigits(time.padEnd(4, '0'), time.length >= 6 ? 6 : 4) && time.slice(0, 2) === '24' && oracle(date, `00${time.slice(2)}`)) seen.hour24++;
        if (want && time.slice(2, 4) === '59') seen.min59++;
        if (!want && time.slice(2, 4) === '60' && oracle(date, `${time.slice(0, 2)}00${time.slice(4)}`)) seen.min60++;
        if (want && time.length === 6 && time.slice(4) === '59') seen.sec59++;
        if (!want && time.length === 6 && time.slice(4) === '60' && oracle(date, time.slice(0, 4))) seen.sec60++;
        if (want && date.slice(4) === '0229') seen.feb29++;
        if (!want && date.slice(4) === '0230') seen.feb30++;
        if (!want && date.length === 8 && Number(date.slice(4, 6)) > 12) seen.month13++;
        if (!want && date.length === 8 && date.slice(0, 2) === '00') seen.year99++;
        if (want && time === '') seen.emptyTime++;
        if (!want && date.length > 8) seen.longDate++;
        if (!want && time.length > 6 && allDigits(time, time.length)) seen.longTime++;
        if (want && time.length === 6) seen.secondsGiven++;
      }),
      {
        numRuns: 2000,
        // one pinned example per branch, so the positive controls below never depend on the random draw
        examples: [
          ['20261126', '2300'], ['20261126', '2400'], ['20261126', '0059'], ['20261126', '0060'], ['20261126', '000059'], ['20261126', '000060'],
          ['20240229', '0000'], ['20240230', '0000'], ['20261301', '0000'], ['00990101', '0000'], ['20261126', ''], ['202611261', '0000'],
          ['20261126', '1234567'], ['20261126', '123456'],
        ],
      },
    );
    for (const [k, v] of Object.entries(seen)) expect(v, `branch ${k} never ran`).toBeGreaterThan(0);
  });
});

describe('EDI-R1.1: product lookup by LIN', () => {
  it('EDI-R1.1: findProduct reads UK before UP, pads to GTIN-14, accepts 8 to 14 digits; UNKNOWN_PRODUCT only when ids were given and none matched', () => {
    const codeOf = (len: number) => digits(len);
    const arbCode = fc.constantFrom(6, 7, 8, 9, 12, 13, 14, 15).chain(codeOf);
    const arbIds = fc.record(
      { UP: fc.oneof({ weight: 6, arbitrary: arbCode }, { weight: 1, arbitrary: fc.constantFrom('AB123456', '') }), UK: arbCode, VN: fc.constant('V-1') },
      { requiredKeys: [] },
    );
    const seen = { viaUp: 0, viaUk: 0, ukShadowsUp: 0, len8: 0, len14: 0, tooShort: 0, tooLong: 0, none: 0, vnOnly: 0, padded: 0 };
    const isCode = (c: string) => c.length >= 8 && c.length <= 14 && [...c].every((ch) => ch >= '0' && ch <= '9');
    fc.assert(
      fc.property(arbIds, fc.array(fc.boolean(), { minLength: 3, maxLength: 3 }), (ids0, keep) => {
        const ids = Object.fromEntries(Object.entries(ids0).filter(([, v]) => v !== ''));
        const cand = [ids.UP, ids.UK].filter((c): c is string => c !== undefined && isCode(c));
        const products: Product[] = cand.filter((_, i) => keep[i] ?? false).map((c, i) => ({ sku: `S${i}`, name: 'n', kind: 'finished', gtin: c.padStart(14, '0') }) as Product);
        const code = ids.UK ?? ids.UP;
        const want = code !== undefined && isCode(code) ? products.find((p) => p.gtin === code.padStart(14, '0')) : undefined;
        expect(findProduct({ productIds: ids }, products)).toBe(want);
        const r = asnToEvents(asnOf([item({ productIds: ids })]), { ...ctx(), products });
        expect(r.warnings.some((w) => w.code === 'UNKNOWN_PRODUCT')).toBe(Object.keys(ids).length > 0 && want === undefined);
        if (want && ids.UK === undefined) seen.viaUp++;
        if (want && ids.UK !== undefined) seen.viaUk++;
        if (ids.UK !== undefined && ids.UP !== undefined && cand.length === 2 && keep[0] && !keep[1]) seen.ukShadowsUp++;
        if (want && code?.length === 8) seen.len8++;
        if (want && code?.length === 14) seen.len14++;
        if (code !== undefined && code.length < 8) seen.tooShort++;
        if (code !== undefined && code.length > 14) seen.tooLong++;
        if (Object.keys(ids).length === 0) seen.none++;
        if (Object.keys(ids).length === 1 && ids.VN) seen.vnOnly++;
        if (want && code !== undefined && code.length < 14) seen.padded++;
      }),
      // The no-ids case is drawn about 4 times in 600 runs and missed in about 3% of seeds, so it is pinned for the nightly soak.
      { numRuns: 600, examples: [[{}, [false, false, false]]] },
    );
    for (const [k, v] of Object.entries(seen)) expect(v, `branch ${k} never ran`).toBeGreaterThan(0);
  });
});

describe('EDI-R1.1: parties become locations only through a 13-digit GLN under N103 UL or none', () => {
  const arbId = fc.oneof(
    { weight: 5, arbitrary: digits(13) },
    { weight: 3, arbitrary: fc.integer({ min: 9, max: 17 }).chain(digits) },
    { weight: 1, arbitrary: fc.constantFrom('0999900000a17', '099990000001X', '') },
  );
  const arbQual = fc.constantFrom(undefined, 'UL', 'UP', 'ZZ', '1');

  it('EDI-R1.1: N104 is a GLN exactly when it is 13 digits and N103 is absent or UL; otherwise NO_GLN names the party and the reason', () => {
    const seen = { valid: 0, validNoQual: 0, wrongQual: 0, wrongLength: 0, from: 0, to: 0 };
    fc.assert(
      fc.property(fc.constantFrom('from', 'to'), arbQual, arbId, (side, qualifier, id) => {
        const p: Party = { name: 'X', ...(qualifier === undefined ? {} : { qualifier }), ...(id === '' ? {} : { id }) };
        const isGln = id.length === 13 && [...id].every((c) => c >= '0' && c <= '9') && (qualifier === undefined || qualifier === 'UL');
        const r = asnToEvents(side === 'from' ? asnOf([item()], { from: p }) : asnOf([item()], { to: p }));
        seen[side]++;
        const noGln = r.warnings.filter((w) => w.code === 'NO_GLN');
        if (isGln) {
          expect(noGln).toEqual([]);
          expect(r.events).toHaveLength(1);
          seen.valid++;
          if (qualifier === undefined) seen.validNoQual++;
          return;
        }
        expect(r.events).toEqual([]);
        expect(r.newLocations).toEqual([]);
        expect(noGln).toHaveLength(1);
        expect(noGln[0]?.message).toContain(side === 'from' ? 'Ship-from "X"' : 'Ship-to "X"');
        const thirteen = id.length === 13 && [...id].every((c) => c >= '0' && c <= '9');
        if (thirteen) {
          seen.wrongQual++;
          expect(noGln[0]?.message).toContain(`N103 is "${qualifier}", not UL`);
        } else {
          seen.wrongLength++;
          expect(noGln[0]?.message).toContain('needs a 13-digit N104 with N103 UL');
          expect(noGln[0]?.message).not.toContain('not UL');
        }
      }),
      { numRuns: 500 },
    );
    for (const [k, v] of Object.entries(seen)) expect(v, `branch ${k} never ran`).toBeGreaterThan(0);
  });

  it('EDI-R1.1: a GLN the dataset does not know becomes one location, reused for the same GLN on both sides; a known GLN adds none', () => {
    const seen = { same: 0, distinct: 0, known: 0 };
    fc.assert(
      fc.property(fc.constantFrom('same', 'distinct', 'known'), digits(13), digits(13), (mode, g1, g2) => {
        fc.pre(g1 !== g2 && ![PLANT.id, DCP.id].includes(g1) && ![PLANT.id, DCP.id].includes(g2));
        seen[mode]++;
        const from: Party = mode === 'known' ? PLANT : { name: 'F', qualifier: 'UL', id: g1 };
        const to: Party = mode === 'known' ? DCP : { name: 'T', id: mode === 'same' ? g1 : g2 };
        const r = asnToEvents(asnOf([item()], { from, to }));
        expect(r.events).toHaveLength(1);
        if (mode === 'known') expect(r.newLocations).toEqual([]);
        else if (mode === 'same') {
          expect(r.newLocations.map((l) => [l.id, l.type])).toEqual([[`loc-gln-${g1}`, 'processor']]);
          expect(r.events[0]?.toLocationId).toBe(r.events[0]?.fromLocationId);
        } else expect(r.newLocations.map((l) => [l.id, l.type])).toEqual([[`loc-gln-${g1}`, 'processor'], [`loc-gln-${g2}`, 'dc']]);
      }),
    );
    expect(seen.same).toBeGreaterThan(0);
    expect(seen.distinct).toBeGreaterThan(0);
    expect(seen.known).toBeGreaterThan(0);
  });

  it('EDI-R1.1: a new location name is cut at 200 characters, its city at 120, an empty name becomes "GLN <gln>"', () => {
    const seen = { longName: 0, longCity: 0, emptyName: 0, noCity: 0 };
    fc.assert(
      fc.property(fc.constantFrom(0, 1, 120, 121, 199, 200, 201, 300), fc.constantFrom(0, 1, 120, 121, 300), digits(13), (nameLen, cityLen, g) => {
        fc.pre(g !== PLANT.id && g !== DCP.id);
        const name = 'n'.repeat(nameLen);
        const city = 'c'.repeat(cityLen);
        const r = asnToEvents(asnOf([item()], { from: { name, qualifier: 'UL', id: g, ...(cityLen ? { city } : {}) } }));
        const loc = r.newLocations[0];
        expect(loc?.name).toBe((name || `GLN ${g}`).slice(0, 200));
        if (cityLen) expect(loc?.city).toBe(city.slice(0, 120));
        else expect(loc && 'city' in loc).toBe(false);
        if (nameLen > 200) seen.longName++;
        if (cityLen > 120) seen.longCity++;
        if (nameLen === 0) seen.emptyName++;
        if (cityLen === 0) seen.noCity++;
      }),
    );
    for (const [k, v] of Object.entries(seen)) expect(v, `branch ${k} never ran`).toBeGreaterThan(0);
  });

  it('EDI-R1.1: no event means no new location, whatever the reason (bad ship-to, bad date, or every item dropped)', () => {
    type Kind = 'ok' | 'nolot' | 'zero';
    const seen = { withEvents: 0, badTo: 0, badDate: 0, allDropped: 0 };
    fc.assert(
      fc.property(fc.array(fc.constantFrom<Kind>('ok', 'nolot', 'zero'), { minLength: 1, maxLength: 3 }), fc.boolean(), fc.boolean(), digits(13), digits(13), (kinds, toOk, dateOk, g1, g2) => {
        fc.pre(g1 !== g2 && ![PLANT.id, DCP.id].includes(g1) && ![PLANT.id, DCP.id].includes(g2));
        const items = kinds.map((k, i) => item({ hlId: String(3 + i), lot: k === 'nolot' ? undefined : `TLC-${i}`, quantity: k === 'zero' ? 0 : 5 }));
        const to: Party = toOk ? { name: 'T', qualifier: 'UL', id: g2 } : { name: 'T', id: 'DUNS' };
        const r = asnToEvents(asnOf(items, { from: { name: 'F', qualifier: 'UL', id: g1 }, to, shipDate: dateOk ? '20261126' : '20261332' }));
        const made = toOk && dateOk ? kinds.filter((k) => k === 'ok').length : 0;
        expect(r.events).toHaveLength(made);
        expect(r.newLocations.map((l) => l.id)).toEqual(made > 0 ? [`loc-gln-${g1}`, `loc-gln-${g2}`] : []);
        if (made > 0) seen.withEvents++;
        if (!toOk) seen.badTo++;
        if (!dateOk) seen.badDate++;
        if (toOk && dateOk && made === 0) seen.allDropped++;
      }),
      { numRuns: 400 },
    );
    for (const [k, v] of Object.entries(seen)) expect(v, `branch ${k} never ran`).toBeGreaterThan(0);
  });
});

describe('BFC-R1: TLC Source follows the first dataset lot with a source location', () => {
  const A: Location = { id: 'loc-a', tenantId: 'demo', gln: '0999900000100', name: 'A', type: 'processor' };
  const B: Location = { id: 'loc-b-no-gln', tenantId: 'demo', name: 'B', type: 'processor' };
  const lotRec = (tlc: string, sourceLocationId: string | undefined): Lot => ({ tenantId: 'demo', tlc, sku: 'CSK', productName: 'p', isOrphan: false, ...(sourceLocationId ? { sourceLocationId } : {}) }) as Lot;

  it('BFC-R1: the first lot record whose source resolves decides tlc_source (GLN, else the location id); otherwise the ship-from GLN', () => {
    const tlcs = ['T1', 'T2', 'T3'];
    const sources = fc.constantFrom('loc-a', 'loc-b-no-gln', 'loc-hollow-creek-plant-1', 'loc-nowhere', undefined);
    const seen = { gln: 0, idFallback: 0, fromFallback: 0, firstUnresolvableThenResolvable: 0, firstWinsOverLater: 0 };
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.constantFrom(...tlcs), sources), { maxLength: 6 }), (recs) => {
        const lots = recs.map(([t, s]) => lotRec(t, s));
        const c = ctx({ locations: [...locations, A, B], lots });
        const r = asnToEvents(asnOf(tlcs.map((t, i) => item({ hlId: String(3 + i), lot: t }))), c);
        expect(r.events).toHaveLength(3);
        tlcs.forEach((t, i) => {
          const resolved = recs.filter(([rt, s]) => rt === t && s !== undefined && [...locations, A, B].some((l) => l.id === s));
          const first = resolved[0]?.[1];
          const src = [...locations, A, B].find((l) => l.id === first);
          const want = src ? src.gln || src.id : '0999900000017';
          expect(r.events[i]?.kdes.tlc_source).toBe(want);
          if (src?.gln) seen.gln++;
          else if (src) seen.idFallback++;
          else seen.fromFallback++;
          const all = recs.filter(([rt]) => rt === t);
          if (all.length > 1 && resolved.length >= 1 && all[0] !== resolved[0]) seen.firstUnresolvableThenResolvable++;
          if (resolved.length > 1 && resolved[0]?.[1] !== resolved[1]?.[1]) seen.firstWinsOverLater++;
        });
      }),
      { numRuns: 600 },
    );
    for (const [k, v] of Object.entries(seen)) expect(v, `branch ${k} never ran`).toBeGreaterThan(0);
  });
});

describe('BFC-R9: items that make no event say why, and every item warning points at its segment', () => {
  type Kind = 'ok' | 'nolot' | 'zero' | 'neg' | 'longUom' | 'eaNoWeight' | 'unknownProduct';
  const kinds: Kind[] = ['ok', 'nolot', 'zero', 'neg', 'longUom', 'eaNoWeight', 'unknownProduct'];

  it('BFC-R9: ZERO_QUANTITY only for exactly 0 (naming the lot); MISSING_LOT, UNKNOWN_PRODUCT, UNIT_NOT_CONVERTIBLE and INVALID_EVENT carry segmentIndex = srcIndex; rawRef ends #seg<srcIndex or 0>', () => {
    const seen = new Map<Kind, number>();
    let noSrc = 0;
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.constantFrom(...kinds), fc.option(fc.integer({ min: 0, max: 999 }), { nil: undefined })), { minLength: 1, maxLength: 6 }), (specs) => {
        const items = specs.map(([k, src], i): AsnItem => {
          const base = item({ hlId: String(3 + i), lot: `TLC-${i}`, ...(src === undefined ? { srcIndex: undefined } : { srcIndex: src }) });
          switch (k) {
            case 'nolot':
              return { ...base, lot: undefined };
            case 'zero':
              return { ...base, quantity: 0 };
            case 'neg':
              return { ...base, quantity: -3 };
            case 'longUom':
              return { ...base, uom: 'ABCDEFGHIJK' };
            case 'eaNoWeight':
              return { ...base, uom: 'EA' };
            case 'unknownProduct':
              return { ...base, productIds: { UP: '012345678905' } };
            default:
              return base;
          }
        });
        const r = asnToEvents(asnOf(items));
        const want: { code: string; segmentIndex: number | undefined }[] = [];
        let made = 0;
        const rawRefs: string[] = [];
        specs.forEach(([k, src]) => {
          seen.set(k, (seen.get(k) ?? 0) + 1);
          if (src === undefined) noSrc++;
          const w = (code: string) => want.push({ code, segmentIndex: src });
          if (k === 'nolot') w('MISSING_LOT');
          else if (k === 'zero') w('ZERO_QUANTITY');
          else if (k === 'neg') w('INVALID_EVENT');
          else if (k === 'longUom') {
            w('UNIT_NOT_CONVERTIBLE');
            w('INVALID_EVENT');
          } else if (k === 'eaNoWeight') {
            w('UNIT_NOT_CONVERTIBLE');
            made++;
            rawRefs.push(`x.edi#seg${src ?? 0}`);
          } else if (k === 'unknownProduct') {
            w('UNKNOWN_PRODUCT');
            made++;
            rawRefs.push(`x.edi#seg${src ?? 0}`);
          } else if (k === 'ok') {
            made++;
            rawRefs.push(`x.edi#seg${src ?? 0}`);
          }
        });
        expect(r.warnings.map((w) => ({ code: w.code, segmentIndex: w.segmentIndex }))).toEqual(want);
        expect(r.events.map((e) => e.rawRef)).toEqual(rawRefs);
        expect(r.events).toHaveLength(made);
        for (const w of r.warnings) if (w.code === 'ZERO_QUANTITY') expect(w.message).toMatch(/^TLC-\d+: /);
        for (const w of r.warnings) if (w.segmentIndex === undefined) expect('segmentIndex' in w).toBe(false);
      }),
      { numRuns: 500 },
    );
    for (const k of kinds) expect(seen.get(k) ?? 0, `kind ${k} never ran`).toBeGreaterThan(0);
    expect(noSrc).toBeGreaterThan(0);
  });
});
