import { CanonicalEvent, toPounds, type EventLot, type Location, type Lot, type Product } from '@lotzero/core';
import type { Asn856, AsnItem, Party, X12Warning } from './types';

export interface AsnContext {
  tenantId: string;
  fileName: string;
  locations: Location[];
  products: Product[];
  /** the dataset's lots; a known lot's TLC Source is its source location, not the ship-from party (BFC-R1) */
  lots?: Lot[];
}

export interface AsnEvents {
  events: CanonicalEvent[];
  newLocations: Location[];
  warnings: X12Warning[];
}

const OFFSET = '-08:00'; // the demo timeline is Pacific standard time (CONTRACT: times carry -08:00)

/** CCYYMMDD + HHMM[SS] -> ISO 8601 with offset, or undefined when either is not a real date/time. */
export function x12DateTime(date: string, time: string): string | undefined {
  const d = /^(\d{4})(\d{2})(\d{2})$/.exec(date);
  const t = /^(\d{2})(\d{2})(\d{2})?$/.exec(time || '0000');
  if (!d || !t) return undefined;
  const [y, mo, da, hh, mi, ss] = [Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2]), Number(t[3] ?? '0')];
  const day = new Date(Date.UTC(y, mo - 1, da));
  if (day.getUTCFullYear() !== y || day.getUTCMonth() !== mo - 1 || day.getUTCDate() !== da || hh > 23 || mi > 59 || ss > 59) return undefined;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d[1]}-${d[2]}-${d[3]}T${p(hh)}:${p(mi)}:${p(ss)}${OFFSET}`;
}

/** Product for an item's LIN: UP (UPC-A) or UK (GTIN-14), left-padded to GTIN-14. */
export function findProduct(item: Pick<AsnItem, 'productIds'>, products: Product[]): Product | undefined {
  const code = item.productIds.UK ?? item.productIds.UP;
  if (!code || !/^\d{8,14}$/.test(code)) return undefined;
  const gtin = code.padStart(14, '0');
  return products.find((p) => p.gtin === gtin);
}

/** N104 is a GLN when it has 13 digits and N103 is absent or UL; any other N103 names another kind of id (BFC-R4). */
const glnOf = (p: Party): string | undefined => (p.id && /^\d{13}$/.test(p.id) && (p.qualifier === undefined || p.qualifier === 'UL') ? p.id : undefined);

/**
 * One `ship` event per item-level lot (an item with no `REF*LT` of its own takes its pack, order or shipment loop's).
 * Locations resolve by GLN (N104 with N103 `UL` or none) against `ctx.locations`; an unknown GLN becomes a new location
 * (`loc-gln-<gln>`: processor for ship-from, dc for ship-to). An item with quantity 0 makes no event (`ZERO_QUANTITY`).
 * TLC Source is the source location of a lot the dataset knows (`ctx.lots`), else the ship-from party. Event ids derive from
 * (sender, interchange control number, ST02, shipment number, HL id), so re-ingesting a file yields the same ids and
 * two senders never share one.
 */
export function asnToEvents(asn: Asn856, ctx: AsnContext): AsnEvents {
  const warnings: X12Warning[] = [];
  const events: CanonicalEvent[] = [];
  const newLocations: Location[] = [];
  const at = (index?: number) => (index === undefined ? {} : { segmentIndex: index });

  const resolve = (p: Party, type: 'processor' | 'dc'): Location | undefined => {
    const gln = glnOf(p);
    if (!gln) {
      warnings.push({ code: 'NO_GLN', message: `${type === 'dc' ? 'Ship-to' : 'Ship-from'} "${p.name}" has no GLN (${p.qualifier !== undefined && p.qualifier !== 'UL' && p.id && /^\d{13}$/.test(p.id) ? `N103 is "${p.qualifier}", not UL` : 'needs a 13-digit N104 with N103 UL'}); no events produced` });
      return undefined;
    }
    const known = [...ctx.locations, ...newLocations].find((l) => l.gln === gln);
    if (known) return known;
    const loc: Location = { id: `loc-gln-${gln}`, tenantId: ctx.tenantId, gln, name: (p.name || `GLN ${gln}`).slice(0, 200), type, ...(p.city ? { city: p.city.slice(0, 120) } : {}) };
    newLocations.push(loc);
    return loc;
  };
  const from = resolve(asn.shipment.shipFrom, 'processor');
  const to = resolve(asn.shipment.shipTo, 'dc');
  const when = x12DateTime(asn.shipment.shipDate ?? asn.date, asn.shipment.shipTime ?? asn.time);
  if (!when) warnings.push({ code: 'BAD_DATE', message: `Ship date "${asn.shipment.shipDate ?? asn.date}" or time is not a valid date; no events produced` });
  if (!from || !to || !when) return { events, newLocations: [], warnings };

  const locById = new Map(ctx.locations.map((l) => [l.id, l]));
  const sourceOf = new Map<string, string>();
  for (const lot of ctx.lots ?? []) {
    const src = lot.sourceLocationId ? locById.get(lot.sourceLocationId) : undefined;
    if (src && !sourceOf.has(lot.tlc)) sourceOf.set(lot.tlc, src.gln || src.id);
  }
  const { interchange: ic, shipment: sh } = asn;
  for (const o of asn.orders)
    for (const item of o.items) {
      if (!item.lot) {
        warnings.push({ code: 'MISSING_LOT', ...at(item.srcIndex), message: `Item ${item.lineId || item.hlId} has no REF*LT lot number; no event produced` });
        continue;
      }
      if (item.quantity === 0) {
        warnings.push({ code: 'ZERO_QUANTITY', ...at(item.srcIndex), message: `${item.lot}: SN102 quantity is 0; no event produced` });
        continue;
      }
      const product = findProduct(item, ctx.products);
      if (!product && Object.keys(item.productIds).length)
        warnings.push({ code: 'UNKNOWN_PRODUCT', ...at(item.srcIndex), message: `No product matches ${JSON.stringify(item.productIds)} for ${item.lot}` });
      const lb = toPounds(item.quantity, item.uom, product);
      if (!lb.ok) warnings.push({ code: 'UNIT_NOT_CONVERTIBLE', ...at(item.srcIndex), message: `${item.lot}: ${lb.error.message}` });
      const lot: EventLot = { tlc: item.lot, role: 'subject', quantity: item.quantity, uom: item.uom, ...(lb.ok ? { quantityLb: lb.value } : {}) };
      const kdes: Record<string, string> = { ref_doc_type: 'ASN', ref_doc_number: asn.shipmentNumber };
      if (sh.bol) kdes.bol = sh.bol;
      if (o.poNumber) kdes.po_number = o.poNumber;
      if (sh.carrier) kdes.carrier = sh.carrier;
      kdes.tlc_source = sourceOf.get(item.lot) ?? from.gln ?? from.id;
      const candidate = {
        id: `x12:${[ic.senderId, ic.controlNumber, asn.stControlNumber ?? '', asn.shipmentNumber, item.hlId].map(encodeURIComponent).join(':')}`,
        tenantId: ctx.tenantId,
        cteType: 'ship',
        epcisType: 'ObjectEvent',
        eventTime: when,
        locationId: from.id,
        fromLocationId: from.id,
        toLocationId: to.id,
        lots: [lot],
        kdes,
        sourceFormat: 'x12',
        confidence: 1,
        rawRef: `${ctx.fileName}#seg${item.srcIndex ?? 0}`,
      };
      const parsed = CanonicalEvent.safeParse(candidate);
      if (parsed.success) events.push(parsed.data);
      else warnings.push({ code: 'INVALID_EVENT', ...at(item.srcIndex), message: `${item.lot}: ${parsed.error.issues[0]?.message ?? 'invalid event'}` });
    }
  return { events, newLocations: events.length ? newLocations : [], warnings };
}
