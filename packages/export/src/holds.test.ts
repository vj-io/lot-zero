import { describe, expect, it } from 'vitest';
import { roundLb, type CanonicalEvent, type Dataset, type EventLot, type Location } from '@lotzero/core';
import { buildGraph, trace } from '@lotzero/trace';
import { generateSeed } from '@lotzero/seed';
import { HOLD_HEADING, holdLists, NO_RECEIPT_NOTE } from './holds';
import { scopeShrink } from './scope';
import { ev, sixCteDataset, T } from './test-fixtures';

const line = (tlc: string, quantity: number, uom: string, quantityLb: number): EventLot => ({ tlc, role: 'subject', quantity, uom, quantityLb });
const store = (id: string, name: string): Location => ({ id, tenantId: T, name, type: 'store' });

/** sixCteDataset with `plant` a dc and three added stores (alder: ship-only, birch: mixed units, cedar: no receipt). */
function dataset(): Dataset {
  const ds = sixCteDataset();
  const t = (h: string) => `2026-11-23T${h}:00:00-08:00`;
  return {
    ...ds,
    locations: [...ds.locations.map((l) => (l.id === 'plant' ? { ...l, type: 'dc' as const } : l)), store('s1', 'Alder Store'), store('s2', 'Birch Store'), store('s3', 'Cedar Store')],
    events: [
      ...ds.events,
      ev('e8', 'ship', t('08'), 'plant', [line('FIN-1', 60, 'CA', 540)], { ref_doc_type: 'ASN', ref_doc_number: 'ASN-1' }, { fromLocationId: 'ghost-dc', toLocationId: 's1' }),
      ev('e9', 'receive', t('10'), 's2', [line('FIN-1', 40, 'CA', 360)], { ref_doc_type: 'ASN', ref_doc_number: 'ASN-2' }, { fromLocationId: 'plant', toLocationId: 's2' }),
      ev('e10', 'receive', t('11'), 's2', [line('FIN-1', 5, 'LB', 5)], { ref_doc_type: 'ASN', ref_doc_number: 'ASN-2' }, { fromLocationId: 'plant', toLocationId: 's2' }),
      ev('e11', 'ship', t('12'), 's3', [line('FIN-1', 1, 'CA', 9)], {}, { fromLocationId: 's3', toLocationId: 's2' }),
    ] satisfies CanonicalEvent[],
  };
}
const holdsOf = (ds: Dataset, tlc = 'PK-1') => {
  const t = trace(buildGraph(ds), tlc, 'both');
  if (!t.ok) throw new Error(t.error.message);
  return holdLists(t.value, ds);
};

describe('holdLists on sixCteDataset with a DC and three stores (RA-R9.3)', () => {
  const lists = holdsOf(dataset());

  it('RA-R1.1 / RA-R1.7: DC first, then stores by name', () => {
    expect(lists.map((l) => [l.type, l.name])).toEqual([['dc', 'Mirefield Plant'], ['store', 'Alder Store'], ['store', 'Birch Store'], ['store', 'Cedar Store']]);
  });

  it('RA-R2.1 / RA-R2.2: the DC counts the receive, not the ship, of PK-1; shipFrom is the location name', () => {
    expect(lists[0]?.gln).toBe('0999900000333');
    expect(lists[0]?.lines).toEqual([
      {
        tlc: 'PK-1',
        product: 'Romaine hearts, packed',
        quantity: 950,
        uom: 'LB',
        lb: 950,
        receivedAt: '2026-11-21T18:00:00-08:00',
        shipFrom: 'Thistle Packhouse',
        refDocType: 'BOL',
        refDocNumber: 'BOL-7',
        via: 'receive',
        eventIds: ['e5'],
      },
    ]);
    expect(lists[0]?.totals).toEqual({ lots: 1, quantityByUom: [{ uom: 'LB', quantity: 950 }], lb: 950, lbComplete: true });
    expect(lists[0]?.note).toBeUndefined();
  });

  it('RA-R2.5: a ship-only receipt is counted and an unknown fromLocationId is shown as the id', () => {
    expect(lists[1]?.lines).toEqual([
      {
        tlc: 'FIN-1',
        product: 'Caesar Kit 12 oz',
        quantity: 60,
        uom: 'CA',
        lb: 540,
        receivedAt: '2026-11-23T08:00:00-08:00',
        shipFrom: 'ghost-dc',
        refDocType: 'ASN',
        refDocNumber: 'ASN-1',
        via: 'ship',
        eventIds: ['e8'],
      },
    ]);
  });

  it('RA-R2.2 / RA-R2.6 / BFR-R1: a mixed-unit list has one line per unit and per-unit totals; the unreceived ship from Cedar is counted', () => {
    // BFR-R1: e11 (Cedar -> Birch, no reference number) matches neither receive (from Mirefield Plant, ASN-2), so it is a
    // shipment with no receipt and is counted beside them. Before the fix the per-(location, TLC) rule dropped it.
    const birch = lists[2];
    expect(birch?.lines.map((l) => [l.uom, l.quantity, l.lb, l.via, l.eventIds])).toEqual([
      ['CA', 41, 369, 'receive_and_ship', ['e9', 'e11']],
      ['LB', 5, 5, 'receive', ['e10']],
    ]);
    expect(birch?.totals).toEqual({ lots: 1, quantityByUom: [{ uom: 'CA', quantity: 41 }, { uom: 'LB', quantity: 5 }], lb: 374, lbComplete: true });
  });

  it('RA-R1.6: a location affected only because a traced lot left it gets an empty list with the note', () => {
    expect(lists[3]).toEqual({
      locationId: 's3',
      name: 'Cedar Store',
      type: 'store',
      lines: [],
      totals: { lots: 0, quantityByUom: [], lb: 0, lbComplete: true },
      note: NO_RECEIPT_NOTE,
    });
  });

  it('RA-R1.4: farm, cooler and packer locations get no list', () => {
    const names = lists.map((l) => l.name);
    expect(names).not.toContain('Thistle Packhouse');
    expect(names).not.toContain('Quillon Farm');
  });

  it('RA-R2.4: a counted line without quantityLb gives lb null and lbComplete false', () => {
    const ds = dataset();
    const events = ds.events.map((e) => (e.id === 'e9' ? { ...e, lots: [{ tlc: 'FIN-1', role: 'subject' as const, quantity: 40, uom: 'CA' }] } : e));
    const birch = holdsOf({ ...ds, events })[2];
    expect(birch?.lines[0]?.lb).toBeNull();
    expect(birch?.lines[1]?.lb).toBe(5);
    expect(birch?.totals).toMatchObject({ lb: 5, lbComplete: false });
  });

  it('RA-R2.7: same inputs give the same output', () => {
    expect(holdsOf(dataset())).toEqual(lists);
  });

  it('HOLD_HEADING is the fixed heading text (RA-R4.1)', () => {
    expect(HOLD_HEADING).toBe('Hold and segregate — do not sell, ship or use');
  });
});

describe('holdLists on seed 412, TLC-ROM-0412 (RA-R9.3, FX-R6)', () => {
  const g = buildGraph(generateSeed(412));
  const t = trace(g, 'TLC-ROM-0412', 'both');
  if (!t.ok) throw new Error(t.error.message);
  const lists = holdLists(t.value, g.dataset);

  it('RA-R1.1 / RA-R1.7: 27 lists, Northgate DC and Southmere DC first, then 25 stores sorted by name', () => {
    expect(lists).toHaveLength(27);
    expect(lists.slice(0, 2).map((l) => [l.type, l.name])).toEqual([['dc', 'Northgate DC'], ['dc', 'Southmere DC']]);
    const stores = lists.slice(2);
    expect(stores).toHaveLength(25);
    expect(stores.every((l) => l.type === 'store')).toBe(true);
    const names = stores.map((l) => l.name);
    expect(names).toEqual([...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
  });

  it('FX-R6: store count and summed store pounds equal scopeShrink lotLevel', () => {
    const s = scopeShrink(g, 'TLC-ROM-0412');
    if (!s.ok) throw new Error(s.error.message);
    const stores = lists.filter((l) => l.type === 'store');
    expect(stores.filter((l) => l.lines.length > 0).length).toBe(s.value.lotLevel.stores);
    expect(roundLb(stores.reduce((sum, l) => sum + l.totals.lb, 0))).toBe(s.value.lotLevel.lbs);
  });
});

describe('BFR-R1: per-shipment counting (RA-R2.2, FX-R6)', () => {
  // DC `dc` ships FIN-1 to store `s9` twice (ASN-1 10 CA, ASN-2 6 CA); the store records only the receipt of ASN-1.
  function partial(): Dataset {
    const ds = sixCteDataset();
    const t = (h: string) => `2026-11-23T${h}:00:00-08:00`;
    return {
      ...ds,
      locations: [...ds.locations.map((l) => (l.id === 'plant' ? { ...l, type: 'dc' as const } : l)), store('s9', 'Elm Store')],
      products: [{ sku: 'CSK', name: 'Caesar Kit 12 oz', kind: 'finished' }],
      events: [
        ...ds.events,
        ev('p1', 'ship', t('08'), 'plant', [line('FIN-1', 10, 'CA', 100)], { ref_doc_type: 'ASN', ref_doc_number: 'ASN-1' }, { fromLocationId: 'plant', toLocationId: 's9' }),
        ev('p2', 'ship', t('09'), 'plant', [line('FIN-1', 6, 'CA', 60)], { ref_doc_type: 'ASN', ref_doc_number: 'ASN-2' }, { fromLocationId: 'plant', toLocationId: 's9' }),
        ev('p3', 'receive', t('10'), 's9', [line('FIN-1', 10, 'CA', 100)], { ref_doc_type: 'ASN', ref_doc_number: 'ASN-1' }, { fromLocationId: 'plant', toLocationId: 's9' }),
      ] satisfies CanonicalEvent[],
    };
  }

  it('BFR-R1 / RA-R2.2: two shipments of one lot to one store and one receipt count both shipments once', () => {
    const elm = holdsOf(partial()).find((l) => l.locationId === 's9');
    expect(elm?.lines).toEqual([
      {
        tlc: 'FIN-1',
        product: 'Caesar Kit 12 oz',
        quantity: 16,
        uom: 'CA',
        lb: 160,
        receivedAt: '2026-11-23T09:00:00-08:00',
        shipFrom: 'Mirefield Plant',
        refDocType: 'ASN',
        refDocNumber: 'ASN-2; ASN-1',
        via: 'receive_and_ship',
        eventIds: ['p2', 'p3'],
      },
    ]);
  });

  it('BFR-R1 / FX-R6: scopeShrink lot-level pounds equal the summed store Hold List pounds', () => {
    const ds = partial();
    const s = scopeShrink(buildGraph(ds), 'PK-1');
    if (!s.ok) throw new Error(s.error.message);
    expect(s.value.lotLevel.lbs).toBe(160);
    const stores = holdsOf(ds).filter((l) => l.type === 'store');
    expect(roundLb(stores.reduce((sum, l) => sum + l.totals.lb, 0))).toBe(s.value.lotLevel.lbs);
  });

  it('BFR-R1 / RA-R2.4: an unmatched ship without pounds makes the line lb null', () => {
    const ds = partial();
    const events = ds.events.map((e) => (e.id === 'p2' ? { ...e, lots: [{ tlc: 'FIN-1', role: 'subject' as const, quantity: 6, uom: 'CA' }] } : e));
    const elm = holdsOf({ ...ds, events }).find((l) => l.locationId === 's9');
    expect(elm?.lines.map((l) => [l.quantity, l.lb])).toEqual([[16, null]]);
  });

  it('BFR-R1 / RA-R2.2: an unmatched ship in another unit gets its own line and via', () => {
    const ds = partial();
    const events = ds.events.map((e) => (e.id === 'p2' ? { ...e, lots: [line('FIN-1', 60, 'LB', 60)] } : e));
    const elm = holdsOf({ ...ds, events }).find((l) => l.locationId === 's9');
    expect(elm?.lines.map((l) => [l.uom, l.quantity, l.via, l.eventIds])).toEqual([
      ['LB', 60, 'ship', ['p2']],
      ['CA', 10, 'receive', ['p3']],
    ]);
  });
});
