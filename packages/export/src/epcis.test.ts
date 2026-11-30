import { describe, expect, it } from 'vitest';
import { CanonicalEvent } from '@lotzero/core';
import { EPCIS_CONTEXT, fromEpcis, locationUrn, lotUrn, tlcFromUrn, toEpcis } from './index';
import { ev, lb, sixCteDataset } from './test-fixtures';

type Ev = Record<string, unknown>;
const ds = sixCteDataset();
const doc = toEpcis(ds.events, ds, '2026-11-30T00:00:00Z');
const list = (doc.epcisBody as { eventList: Ev[] }).eventList;
const byId = (id: string) => list.find((e) => e['lotzero:id'] === id) as Ev;
const SGLN = { farm: 'urn:epc:id:sgln:0999900.00011.0', cooler: 'urn:epc:id:sgln:0999900.00022.0', plant: 'urn:epc:id:sgln:0999900.00033.0' };
const PACKER = 'urn:lotzero:loc:demo:packer';
const RAW = 'urn:lotzero:lot:demo:RAW-1';
const PK = 'urn:lotzero:lot:demo:PK-1';

describe('toEpcis document (FX-6)', () => {
  it('FX-R4.1: EPCISDocument with the GS1 EPCIS 2.0 context plus the lotzero namespace', () => {
    expect(doc).toMatchObject({ type: 'EPCISDocument', schemaVersion: '2.0', creationDate: '2026-11-30T00:00:00Z' });
    expect(doc['@context']).toEqual([EPCIS_CONTEXT, { lotzero: 'urn:lotzero:epcis:' }]);
    expect(list).toHaveLength(ds.events.length);
  });
});

describe('toEpcis mapping per CTE (FX-6)', () => {
  it('FX-R4.1 harvest: ObjectEvent ADD, commissioning, quantityList in Rec 20 units', () => {
    expect(byId('e1')).toMatchObject({
      type: 'ObjectEvent',
      action: 'ADD',
      bizStep: 'commissioning',
      eventTime: '2026-11-20T07:00:00-08:00',
      eventTimeZoneOffset: '-08:00',
      readPoint: { id: SGLN.farm },
      bizLocation: { id: SGLN.farm },
      quantityList: [{ epcClass: RAW, quantity: 1000, uom: 'LBR', 'lotzero:quantityLb': 1000 }],
      'lotzero:cteType': 'harvest',
      'lotzero:kdes': { harvest_date: '2026-11-20', field_name: 'Block 3', ref_doc_type: 'Harvest Log', ref_doc_number: 'HL-1' },
      'lotzero:sourceFormat': 'whatsapp',
      'lotzero:confidence': 0.9,
    });
  });

  it('FX-R4.1 cool: ObjectEvent OBSERVE, storing', () => {
    expect(byId('e2')).toMatchObject({ type: 'ObjectEvent', action: 'OBSERVE', bizStep: 'storing', readPoint: { id: SGLN.cooler } });
  });

  it('FX-R4.1 initial_pack: ObjectEvent ADD, commissioning; non-subject roles kept in lotzero:role', () => {
    expect(byId('e3')).toMatchObject({
      type: 'ObjectEvent',
      action: 'ADD',
      bizStep: 'commissioning',
      readPoint: { id: PACKER },
      quantityList: [
        { epcClass: RAW, quantity: 1000, uom: 'LBR', 'lotzero:role': 'input' },
        { epcClass: PK, quantity: 950, uom: 'LBR', 'lotzero:role': 'output' },
      ],
    });
  });

  it('FX-R4.1 ship: ObjectEvent OBSERVE, shipping, source and destination; no bizLocation', () => {
    const e = byId('e4');
    expect(e).toMatchObject({
      type: 'ObjectEvent',
      action: 'OBSERVE',
      bizStep: 'shipping',
      readPoint: { id: PACKER },
      sourceList: [{ type: 'location', source: PACKER }],
      destinationList: [{ type: 'location', destination: SGLN.plant }],
      'lotzero:fromLocationId': 'packer',
      'lotzero:toLocationId': 'plant',
    });
    expect(e.bizLocation).toBeUndefined();
  });

  it('FX-R4.1 receive: ObjectEvent OBSERVE, receiving, at the receiving location', () => {
    expect(byId('e5')).toMatchObject({ type: 'ObjectEvent', action: 'OBSERVE', bizStep: 'receiving', bizLocation: { id: SGLN.plant }, destinationList: [{ type: 'location', destination: SGLN.plant }] });
  });

  it('FX-R4.1 transform: TransformationEvent with input/output quantity lists; LGTIN from GTIN + TLC; cases as CS', () => {
    const e = byId('e6');
    expect(e).toMatchObject({
      type: 'TransformationEvent',
      bizStep: 'commissioning',
      inputQuantityList: [{ epcClass: PK, quantity: 950, uom: 'LBR' }],
      outputQuantityList: [{ epcClass: 'urn:epc:class:lgtin:0099990.000412.FIN-1', quantity: 100, uom: 'CS', 'lotzero:quantityLb': 900 }],
    });
    expect(e.action).toBeUndefined();
    expect(e.quantityList).toBeUndefined();
  });

  it('FX-R4.2: every fixture event comes back unchanged', () => {
    const back = fromEpcis(JSON.parse(JSON.stringify(doc)));
    expect(back).toEqual({ ok: true, value: ds.events });
  });

  it('FX-R4: KDE keys that are JSON-LD keywords never reach the export: refused by the event schema and by fromEpcis (review 2026-11-30 L4)', () => {
    const e = ds.events[0] as CanonicalEvent;
    for (const key of ['@context', '@type', '@id', 'Ref_doc', '1st', '', 'a b']) expect(CanonicalEvent.safeParse({ ...e, kdes: { [key]: 'x' } }).success, key).toBe(false);
    expect(CanonicalEvent.safeParse({ ...e, kdes: { 'supplier:TLC-CAR-0001': 'Fernhollow Root Co.', ref_doc_type: 'BOL' } }).success).toBe(true);
    const tampered = JSON.parse(JSON.stringify(doc));
    tampered.epcisBody.eventList[0]['lotzero:kdes'] = { '@context': 'https://example.invalid/ctx' };
    expect(fromEpcis(tampered).ok).toBe(false);
  });
});

describe('identifiers', () => {
  it('lot URNs: LGTIN-style from GTIN + TLC, private from tenant + TLC; both decode back to the TLC', () => {
    expect(lotUrn('TLC-CSK-0931', 'demo', '00099990004120')).toBe('urn:epc:class:lgtin:0099990.000412.TLC-CSK-0931');
    expect(lotUrn('A:B/C %', 'sess_1')).toBe('urn:lotzero:lot:sess_1:A%3AB%2FC%20%25');
    for (const t of ['TLC-CSK-0931', 'A.B.C', 'A:B/C %', 'ünï 🥬']) {
      expect(tlcFromUrn(lotUrn(t, 'x:y', '00099990004120'))).toBe(t);
      expect(tlcFromUrn(lotUrn(t, 'x:y'))).toBe(t);
    }
    expect(tlcFromUrn('urn:lotzero:lot:demo:%E0%A4%A')).toBeUndefined();
    expect(tlcFromUrn('urn:other:thing')).toBeUndefined();
    expect(tlcFromUrn(42)).toBeUndefined();
  });

  it('location URNs: SGLN-style from GLN, private otherwise', () => {
    expect(locationUrn('loc-northgate-dc', 'demo', '0999900000031')).toBe('urn:epc:id:sgln:0999900.00003.0');
    expect(locationUrn('loc 1', 'demo')).toBe('urn:lotzero:loc:demo:loc%201');
  });

  it('a Z time gets offset +00:00; units without a reversible Rec 20 code keep the original in lotzero:uom', () => {
    const e = ev('z1', 'ship', '2026-11-20T07:00:00Z', 'farm', [{ tlc: 'RAW-1', role: 'subject', quantity: 2, uom: 'lbs' }, { tlc: 'RAW-1', role: 'subject', quantity: 3, uom: 'BAG' }], {});
    const out = (toEpcis([e], ds).epcisBody as { eventList: Ev[] }).eventList[0];
    expect(out).toMatchObject({ eventTimeZoneOffset: '+00:00', quantityList: [{ uom: 'LBR', 'lotzero:uom': 'lbs' }, { uom: 'BAG' }] });
    expect(JSON.stringify(out)).not.toContain('"lotzero:uom":"BAG"');
    expect(fromEpcis(toEpcis([e], ds))).toEqual({ ok: true, value: [e] });
  });

  it('a transform whose lots interleave roles records positions so the order survives', () => {
    const e = ev('i1', 'transform', '2026-11-20T07:00:00-05:30', 'plant', [lb('FIN-1', 1, 'output'), lb('PK-1', 2, 'input'), lb('RAW-1', 3, 'subject')], {});
    const out = (toEpcis([e], ds).epcisBody as { eventList: Ev[] }).eventList[0];
    expect(out).toMatchObject({
      eventTimeZoneOffset: '-05:30',
      inputQuantityList: [{ 'lotzero:index': 1 }],
      outputQuantityList: [{ 'lotzero:index': 0 }, { 'lotzero:index': 2, 'lotzero:role': 'subject' }],
    });
    expect(fromEpcis(toEpcis([e], ds))).toEqual({ ok: true, value: [e] });
  });
});

describe('fromEpcis input validation (FX-6)', () => {
  it('FX-R4.2: returns err, never throws, on documents that are not ours', () => {
    const bad: unknown[] = [null, 'x', 42, [], {}, { type: 'EPCISDocument' }, { type: 'EPCISDocument', '@context': EPCIS_CONTEXT }, { type: 'EPCISDocument', '@context': 'https://example.invalid/ctx', epcisBody: { eventList: [] } }];
    for (const d of bad) expect(fromEpcis(d).ok).toBe(false);
  });

  it('reports which event is invalid and why', () => {
    const d = JSON.parse(JSON.stringify(doc)) as { epcisBody: { eventList: Ev[] } };
    const second = d.epcisBody.eventList[1] as Ev;
    second.eventTime = '20 Nov 2026';
    expect(fromEpcis(d)).toEqual({ ok: false, error: { message: expect.stringMatching(/^event 1: eventTime/) } });
    second.eventTime = '2026-11-20T07:00:00Z';
    second.quantityList = 'nope';
    expect(fromEpcis(d)).toEqual({ ok: false, error: { message: 'event 1: quantityList is not an array' } });
    second.quantityList = [{ epcClass: 'urn:lotzero:lot:demo:%ZZ', quantity: 1, uom: 'LBR' }];
    expect(fromEpcis(d)).toEqual({ ok: false, error: { message: expect.stringMatching(/^event 1: lots\.0\.tlc/) } });
    d.epcisBody.eventList[1] = 'not an event' as unknown as Ev;
    expect(fromEpcis(d).ok).toBe(false);
  });

  it('an empty event list is a valid, empty document', () => {
    expect(fromEpcis(toEpcis([], ds))).toEqual({ ok: true, value: [] });
  });
});
