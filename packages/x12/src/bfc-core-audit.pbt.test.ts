import fc from 'fast-check';
import { describe, it } from 'vitest';
import { ctx, edi, item, lots, map, PLANT_GLN, SHIP_FROM_DC, SHIP_TO_STORE } from './testing/bfc-edi';

// Properties for the BFC core-audit fixes (Properties 1 to 4 and 8 of design.md).

const tlc = fc.stringMatching(/^TLC-[A-Z]{3}-[0-9]{4}$/);
const qty = fc.integer({ min: 1, max: 500 });

describe('BFC-R1 property: TLC Source follows the lot (EDI-R1.1)', () => {
  it('BFC-R1: a known lot gets its source GLN, any other lot the ship-from GLN (EDI-R1.1)', () => {
    fc.assert(
      fc.property(tlc, qty, (t, q) => {
        const known = map(edi({ shipFrom: SHIP_FROM_DC, shipTo: SHIP_TO_STORE, loops: [item(3, 2, q, 'TLC-CSK-0931')] }), ctx({ lots })).mapped.events[0]?.kdes.tlc_source === PLANT_GLN;
        const other = t === 'TLC-CSK-0931' || map(edi({ shipFrom: SHIP_FROM_DC, shipTo: SHIP_TO_STORE, loops: [item(3, 2, q, t)] }), ctx({ lots })).mapped.events[0]?.kdes.tlc_source === '0999900000031';
        return known && other;
      }),
    );
  });
});

describe('BFC-R2 property: ids identify the event (EDI-R5.2)', () => {
  it('BFC-R2: ids differ when sender, ISA13, BSN02 or the HL id differs, and repeat for the same input (EDI-R5.2)', () => {
    const sender = fc.stringMatching(/^[A-Z]{4,12}$/);
    const num = fc.stringMatching(/^[0-9]{9}$/);
    const ref = fc.stringMatching(/^[A-Z0-9-]{3,12}$/);
    fc.assert(
      fc.property(fc.tuple(sender, num, ref, fc.integer({ min: 3, max: 9 })), fc.tuple(sender, num, ref, fc.integer({ min: 3, max: 9 })), (a, b) => {
        const id = ([s, n, r, h]: [string, string, string, number]) => map(edi({ sender: s, isa13: n, bsn02: r, loops: [item(h, 2, 5, 'TLC-CSK-0931')] })).mapped.events[0]?.id;
        const ia = id(a);
        const same = JSON.stringify(a) === JSON.stringify(b);
        return ia !== undefined && id(a) === ia && (same ? id(b) === ia : id(b) !== ia);
      }),
    );
  });
});

describe('BFC-R3 property: items inherit the lot of their pack loop (EDI-R1.1)', () => {
  it('BFC-R3: every lot-less item under a pack with a lot makes an event with that lot and its own quantity (EDI-R1.1)', () => {
    fc.assert(
      fc.property(tlc, fc.array(qty, { minLength: 1, maxLength: 6 }), (t, qs) => {
        const loops = [['HL*3*2*P', `REF*LT*${t}`], ...qs.map((q, i) => item(4 + i, 3, q))];
        const { mapped } = map(edi({ loops }));
        return mapped.events.length === qs.length && mapped.events.every((e, i) => e.lots[0]?.tlc === t && e.lots[0]?.quantity === qs[i]);
      }),
    );
  });
});

describe('BFC-R4 property: N103 other than UL is not a GLN (EDI-R1.1)', () => {
  it('BFC-R4: a 13-digit N104 under any other qualifier never creates a loc-gln- location (EDI-R1.1)', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[A-KM-TV-Z0-9]{1,2}$/), fc.stringMatching(/^[0-9]{13}$/), (q, id) => {
        const { mapped } = map(edi({ shipTo: `N1*ST*SOMEWHERE*${q}*${id}`, loops: [item(3, 2, 5, 'TLC-CSK-0931')] }));
        return mapped.events.length === 0 && mapped.newLocations.length === 0;
      }),
    );
  });
});

describe('BFC-R9 property: zero quantity makes no event (EDI-R1.1)', () => {
  it('BFC-R9: zero-quantity items leave every other event unchanged (EDI-R1.1)', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(qty, fc.boolean()), { minLength: 1, maxLength: 6 }), (rows) => {
        const mk = (r: [number, boolean][]) => map(edi({ loops: r.map(([q], i) => item(3 + i, 2, q, `TLC-CSK-${String(i).padStart(4, '0')}`)) })).mapped.events;
        const withZero = map(edi({ loops: rows.map(([q, z], i) => item(3 + i, 2, z ? 0 : q, `TLC-CSK-${String(i).padStart(4, '0')}`)) })).mapped.events;
        const expected = mk(rows).filter((_, i) => !rows[i]?.[1]);
        return withZero.map((e) => e.lots[0]).every((l, i) => l?.tlc === expected[i]?.lots[0]?.tlc && l?.quantity === expected[i]?.lots[0]?.quantity) && withZero.length === expected.length;
      }),
    );
  });
});
