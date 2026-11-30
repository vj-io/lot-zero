import { describe, expect, it } from 'vitest';
import { ackStatus, ctx, DC_GLN, edi, item, lots, map, PLANT_GLN, SHIP_FROM_DC, SHIP_TO_STORE } from './testing/bfc-edi';

// Bug-condition tests for the core audit (docs/kiro-evidence/15-fda-auditor-core-findings.md). Written before the fix.

describe('BFC-R1: TLC Source of a known lot is its source location (EDI-R1.1)', () => {
  it('BFC-R1: a DC re-shipping a plant lot carries the plant GLN as tlc_source (EDI-R1.1)', () => {
    const { mapped } = map(edi({ shipFrom: SHIP_FROM_DC, shipTo: SHIP_TO_STORE, loops: [item(3, 2, 40, 'TLC-CSK-0931')] }), ctx({ lots } as never));
    expect(mapped.events[0]?.kdes.tlc_source).toBe(PLANT_GLN);
  });
  it('BFC-R1: a lot the dataset does not know keeps the ship-from GLN (EDI-R1.1)', () => {
    const { mapped } = map(edi({ shipFrom: SHIP_FROM_DC, shipTo: SHIP_TO_STORE, loops: [item(3, 2, 40, 'TLC-NEW-0001')] }), ctx({ lots } as never));
    expect(mapped.events[0]?.kdes.tlc_source).toBe(DC_GLN);
  });
});

describe('BFC-R2: X12 event ids identify the real event (EDI-R5.2)', () => {
  it('BFC-R2: two senders with the same ISA13 and BSN02 get different ids, and ids are stable (EDI-R5.2)', () => {
    const a = edi({ loops: [item(3, 2, 10, 'TLC-CSK-0931')] });
    const b = edi({ sender: 'OTHERSUPPLIER', loops: [item(3, 2, 10, 'TLC-CSK-0931')] });
    const ida = map(a).mapped.events[0]?.id;
    const idb = map(b).mapped.events[0]?.id;
    expect(ida).toBeDefined();
    expect(ida).not.toBe(idb);
    expect(map(a).mapped.events[0]?.id).toBe(ida);
  });
});

describe('BFC-R3: lots on ancestor loops and extra lots (EDI-R1.1, EDI-R3.4)', () => {
  it('BFC-R3: an item with no lot inherits the lot of its pack loop (EDI-R1.1)', () => {
    const text = edi({ loops: [['HL*3*2*P', 'REF*LT*TLC-CSK-0931'], item(4, 3, 40)] });
    const { mapped } = map(text);
    expect(mapped.events).toHaveLength(1);
    expect(mapped.events[0]?.lots[0]).toMatchObject({ tlc: 'TLC-CSK-0931', quantity: 40 });
    expect(mapped.warnings.map((w) => w.code)).not.toContain('MISSING_LOT');
  });
  it('BFC-R3: a second REF*LT in an item gets its own warning naming the lot (EDI-R3.4)', () => {
    const { mapped, parseWarnings } = map(edi({ loops: [item(3, 2, 40, ['TLC-CSK-0931', 'TLC-CSK-0932'])] }));
    expect(mapped.events).toHaveLength(1);
    const w = parseWarnings.find((x) => x.startsWith('EXTRA_LOT_NOT_MAPPED'));
    expect(w).toContain('TLC-CSK-0932');
  });
});

describe('BFC-R4: N104 is a GLN only for N103 UL (EDI-R1.1)', () => {
  it('BFC-R4: a DUNS ship-to gives no event and a rejecting 997 (EDI-R1.1)', () => {
    const text = edi({ shipTo: 'N1*ST*NORTHGATE DC*1*123456789', loops: [item(3, 2, 40, 'TLC-CSK-0931')] });
    expect(map(text).mapped.events).toHaveLength(0);
    expect(ackStatus(text)).toBe('R');
  });
  it('BFC-R4: a 13-digit N104 with qualifier 9 creates no loc-gln location (EDI-R1.1)', () => {
    const text = edi({ shipTo: 'N1*ST*SOME PLANT*9*1234567890123', loops: [item(3, 2, 40, 'TLC-CSK-0931')] });
    const { mapped } = map(text);
    expect(mapped.newLocations.map((l) => l.id)).not.toContain('loc-gln-1234567890123');
    expect(mapped.events).toHaveLength(0);
  });
});

describe('BFC-R9: a zero SN1 quantity makes no event (EDI-R1.1)', () => {
  it('BFC-R9: SN1*1*0*CA gives a ZERO_QUANTITY warning naming the lot and no event (EDI-R1.1)', () => {
    const { mapped } = map(edi({ loops: [item(3, 2, 0, 'TLC-CSK-0931'), item(4, 2, 5, 'TLC-GDK-0644')] }));
    expect(mapped.events.map((e) => e.lots[0]?.tlc)).toEqual(['TLC-GDK-0644']);
    const w = mapped.warnings.find((x) => (x.code as string) === 'ZERO_QUANTITY');
    expect(w?.message).toContain('TLC-CSK-0931');
  });
});

describe('BFC-R4: NO_GLN message and rejecting warnings (EDI-R1.1)', () => {
  it('BFC-R4: a qualifier-9 ship-to gets the message naming the N103 qualifier (EDI-R1.1)', () => {
    const { mapped } = map(edi({ shipTo: 'N1*ST*SOME PLANT*9*1234567890123', loops: [item(3, 2, 40, 'TLC-CSK-0931')] }));
    expect(mapped.warnings.map((w) => w.message)).toEqual(['Ship-to "SOME PLANT" has no GLN (N103 is "9", not UL); no events produced']);
  });
  it('BFC-R4: a ship-to with no 13-digit N104 keeps the generic message (EDI-R1.1)', () => {
    const { mapped } = map(edi({ shipTo: 'N1*ST*SOME PLANT*1*123456789', loops: [item(3, 2, 40, 'TLC-CSK-0931')] }));
    expect(mapped.warnings[0]?.message).toContain('needs a 13-digit N104 with N103 UL');
  });
  it('BFC-R4: BAD_DATE (no event produced for the whole shipment) rejects the set like NO_GLN (EDI-R1.1)', () => {
    const text = edi({ loops: [item(3, 2, 40, 'TLC-CSK-0931')] }).replace('DTM*011*20261126*0715', 'DTM*011*20261399*0715');
    const { mapped } = map(text);
    expect(mapped.events).toEqual([]);
    expect(mapped.warnings.map((w) => w.code)).toEqual(['BAD_DATE']);
    expect(ackStatus(text)).toBe('R');
  });
  it('BFC-R4: per-item drops (MISSING_LOT, ZERO_QUANTITY) keep the set E (EDI-R1.1)', () => {
    expect(ackStatus(edi({ loops: [item(3, 2, 40, 'TLC-CSK-0931'), item(4, 2, 5)] }))).toBe('E');
    expect(ackStatus(edi({ loops: [item(3, 2, 40, 'TLC-CSK-0931'), item(4, 2, 0, 'TLC-GDK-0644')] }))).toBe('E');
  });
});
