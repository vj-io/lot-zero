import fc from 'fast-check';
import type { Asn856, AsnItem, Delimiters, Party } from '../types';

// Generator for PBT 1 and 2 (docs/PBT_PLAN.md). Values draw from an alphabet that includes every
// candidate delimiter, so some documents contain a value that collides with the chosen delimiters.
const SPECIAL = ['~', '*', '>', '^', '|', ':', '+', '!', ';'];
const alnum = fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_/ '.split(''));
const unit = fc.oneof({ weight: 1500, arbitrary: alnum }, { weight: 1, arbitrary: fc.constantFrom(...SPECIAL) });
const val = fc.string({ unit, minLength: 1, maxLength: 12 });
const id15 = fc.stringMatching(/^[A-Z0-9]{1,15}$/);
const digits = (n: number) => fc.stringMatching(new RegExp(`^[0-9]{${n}}$`));

export const arbDelimiters: fc.Arbitrary<Delimiters> = fc
  .uniqueArray(fc.constantFrom(...SPECIAL), { minLength: 3, maxLength: 3 })
  .map(([element, component, segment]) => ({ element: element as string, component: component as string, segment: segment as string }));

const arbParty: fc.Arbitrary<Party> = fc.record({
  name: val,
  qualifier: fc.option(val, { nil: undefined }),
  id: fc.option(val, { nil: undefined }),
  address: fc.option(val, { nil: undefined }),
  city: fc.option(val, { nil: undefined }),
  state: fc.option(val, { nil: undefined }),
  postal: fc.option(val, { nil: undefined }),
});

const arbItem = fc.record({
  lineId: val,
  productIds: fc.dictionary(val, val, { maxKeys: 2 }),
  quantity: fc.oneof(fc.integer({ min: 0, max: 100_000 }), fc.integer({ min: 0, max: 10_000_000 }).map((n) => n / 1000)),
  uom: fc.oneof(fc.constantFrom('LB', 'CA', 'EA', 'KG'), val),
  description: fc.option(val, { nil: undefined }),
  lot: fc.option(val, { nil: undefined }),
});

const arbShipment = fc.record({
  carrier: fc.option(val, { nil: undefined }),
  bol: fc.option(val, { nil: undefined }),
  ship: fc.option(fc.record({ date: digits(8), time: fc.option(digits(4), { nil: undefined }) }), { nil: undefined }),
  shipFrom: arbParty,
  shipTo: arbParty,
});

/** An Asn856 (1-5 orders, 1-20 items in all) plus the delimiters to serialize it with. HL ids are numbered as the serializer numbers them. */
export const arbAsn856: fc.Arbitrary<{ asn: Asn856; d: Delimiters }> = fc
  .record({
    d: arbDelimiters,
    interchange: fc.record({ senderId: id15, receiverId: id15, controlNumber: digits(9), date: digits(6), time: digits(4) }),
    shipmentNumber: val,
    date: digits(8),
    time: fc.oneof(digits(4), fc.constant('')),
    shipment: arbShipment,
    orders: fc.array(fc.record({ poNumber: fc.option(val, { nil: undefined }), items: fc.array(arbItem, { minLength: 1, maxLength: 4 }) }), { minLength: 1, maxLength: 5 }),
  })
  .map(({ d, shipment: s, orders, ...rest }) => {
    let hl = 1;
    const asn: Asn856 = {
      ...rest,
      shipment: { carrier: s.carrier, bol: s.bol, shipDate: s.ship?.date, shipTime: s.ship?.time, shipFrom: s.shipFrom, shipTo: s.shipTo },
      orders: orders.map((o) => {
        hl++;
        return { poNumber: o.poNumber, items: o.items.map((it): AsnItem => ({ ...it, hlId: String(++hl) })) };
      }),
      unknownSegments: [],
    };
    return { asn, d };
  });

/** Drop `srcIndex` (segment position) and `stControlNumber` (ST02), the provenance the parser records; everything else must round-trip. */
export function stripProvenance(asn: Asn856): Asn856 {
  const { stControlNumber: _st, ...rest } = asn;
  return { ...rest, orders: asn.orders.map((o) => ({ ...o, items: o.items.map(({ srcIndex: _s, ...it }) => it) })) };
}
