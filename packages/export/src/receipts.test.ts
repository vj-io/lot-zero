import { describe, expect, it } from 'vitest';
import type { CanonicalEvent, EventLot } from '@lotzero/core';
import { generateSeed } from '@lotzero/seed';
import { countedLines } from './receipts';
import { ev } from './test-fixtures';

const l = (tlc: string, quantity: number, uom = 'LB'): EventLot => ({ tlc, role: 'subject', quantity, uom, quantityLb: quantity });
const at = (h: string) => `2026-11-23T${h}:00:00-08:00`;
const ship = (id: string, h: string, ref: string | undefined, lots = [l('A', 10)], extra: Partial<CanonicalEvent> = {}) =>
  ev(id, 'ship', at(h), 'D', lots, ref === undefined ? {} : { ref_doc_number: ref }, { fromLocationId: 'D', toLocationId: 'S', ...extra });
const recv = (id: string, h: string, ref: string | undefined, lots = [l('A', 10)], extra: Partial<CanonicalEvent> = {}) =>
  ev(id, 'receive', at(h), 'S', lots, ref === undefined ? {} : { ref_doc_number: ref }, { fromLocationId: 'D', toLocationId: 'S', ...extra });
const ids = (events: CanonicalEvent[], isLot: (t: string) => boolean = () => true) =>
  countedLines(events, (id) => id === 'S', isLot).map((c) => `${c.via}:${c.event.id}`);

describe('countedLines (BFR-R1 · RA-R2.2, RA-R2.3, FX-R6)', () => {
  it('BFR-R1: empty input gives nothing', () => expect(ids([])).toEqual([]));
  it('BFR-R1 / RA-R2.2: one ship and its receive count the receive only', () => expect(ids([ship('s1', '08', 'ASN-1'), recv('r1', '09', 'ASN-1')])).toEqual(['receive:r1']));
  it('BFR-R1 / RA-R2.2: two ships with different refs and one receive count the receive and the unreceived ship', () =>
    expect(ids([ship('s1', '08', 'ASN-1'), ship('s2', '09', 'ASN-2'), recv('r1', '10', 'ASN-1')])).toEqual(['ship:s2', 'receive:r1']));
  it('BFR-R1 / D1: two ships with the same ref and one receive pair the earlier ship; the later ship counts', () =>
    expect(ids([ship('s2', '09', 'ASN-1'), ship('s1', '08', 'ASN-1'), recv('r1', '10', 'ASN-1')])).toEqual(['ship:s2', 'receive:r1']));
  it('BFR-R1 / D1: units are not part of the key', () => expect(ids([ship('s1', '08', 'ASN-1', [l('A', 100)]), recv('r1', '09', 'ASN-1', [l('A', 10, 'CA')])])).toEqual(['receive:r1']));
  it('BFR-R1 / D1: a receive recorded before its ship still matches it', () => expect(ids([recv('r1', '07', 'ASN-1'), ship('s1', '08', 'ASN-1')])).toEqual(['receive:r1']));
  it('BFR-R1: a ship without a destination is ignored', () => expect(ids([ship('s1', '08', 'ASN-1', [l('A', 10)], { toLocationId: undefined })])).toEqual([]));
  it('BFR-R1: non-target locations and non-listed lots are ignored', () => {
    expect(ids([ship('s1', '08', 'ASN-1', [l('A', 10)], { toLocationId: 'X' })])).toEqual([]);
    expect(ids([ship('s1', '08', 'ASN-1', [l('B', 10)])], (t) => t === 'A')).toEqual([]);
  });
  it('BFR-R1 / D1: reference numbers are trimmed; a missing ref matches a missing ref', () => {
    expect(ids([ship('s1', '08', ' ASN-1 '), recv('r1', '09', 'ASN-1')])).toEqual(['receive:r1']);
    expect(ids([ship('s1', '08', undefined), recv('r1', '09', undefined)])).toEqual(['receive:r1']);
    expect(ids([ship('s1', '08', undefined), recv('r1', '09', 'ASN-1')])).toEqual(['ship:s1', 'receive:r1']);
  });
  it('BFR-R1 / D1: ship-from comes from locationId when fromLocationId is absent', () =>
    expect(ids([ship('s1', '08', 'ASN-1', [l('A', 10)], { fromLocationId: undefined }), recv('r1', '09', 'ASN-1')])).toEqual(['receive:r1']));
  it('BFR-R1 / D1: a different ship-from does not match', () => expect(ids([ship('s1', '08', 'ASN-1', [l('A', 10)], { fromLocationId: 'E' }), recv('r1', '09', 'ASN-1')])).toEqual(['ship:s1', 'receive:r1']));
  it('BFR-R1 / RA-R2.7: output does not depend on input order', () => {
    const events = [ship('s1', '08', 'ASN-1'), ship('s2', '09', 'ASN-2'), ship('s3', '09', 'ASN-2'), recv('r1', '10', 'ASN-1'), recv('r2', '11', 'ASN-2')];
    const want = ids(events);
    expect(ids([...events].reverse())).toEqual(want);
    expect(ids([events[3], events[0], events[4], events[2], events[1]].filter((e): e is CanonicalEvent => e !== undefined))).toEqual(want);
  });

  it('BFR-R1 / FX-R6 measurement: on seed 412 every ship to a DC or store is matched by a receive (no golden change expected)', () => {
    const ds = generateSeed(412);
    const targets = new Set(ds.locations.filter((x) => x.type === 'dc' || x.type === 'store').map((x) => x.id));
    const counted = countedLines(ds.events, (id) => targets.has(id), () => true);
    const shipLines = ds.events.filter((e) => e.cteType === 'ship' && e.toLocationId !== undefined && targets.has(e.toLocationId)).reduce((s, e) => s + e.lots.length, 0);
    expect(shipLines).toBeGreaterThan(0);
    expect(counted.filter((c) => c.via === 'ship')).toEqual([]);
  });
});
