// GS1 EPCIS 2.0 JSON-LD (FX-R4), CTE mapping per .kiro/steering/fsma204-glossary.md "Mapping to EPCIS".
// Standard fields carry what EPCIS has a home for (event type, time, bizStep, locations, lots, quantities);
// everything else (ids, tenant, CTE, KDE map, source format, confidence, raw ref, pounds) goes in `lotzero:`
// extension fields so fromEpcis(toEpcis(e)) is lossless (FX-R4.2).
import { CanonicalEvent, EPCIS_TYPE_FOR_CTE, err, ok } from '@lotzero/core';
import type { CteType, Dataset, EventLot, LotRole, Result } from '@lotzero/core';

export const EPCIS_CONTEXT = 'https://ref.gs1.org/standards/epcis/epcis-context.jsonld';
export const LOTZERO_NS = 'urn:lotzero:epcis:';
export type EpcisDocument = Record<string, unknown>;

const BIZ_STEP: Record<CteType, string> = {
  harvest: 'commissioning',
  initial_pack: 'commissioning',
  cool: 'storing',
  ship: 'shipping',
  receive: 'receiving',
  transform: 'commissioning',
};
/** Canonical unit → UN/CEFACT Rec 20 code (EPCIS `uom`). */
const TO_REC20 = new Map([['LB', 'LBR'], ['LBS', 'LBR'], ['KG', 'KGM'], ['OZ', 'ONZ'], ['CA', 'CS'], ['CS', 'CS'], ['EA', 'EA']]);
const FROM_REC20 = new Map([['LBR', 'LB'], ['KGM', 'KG'], ['ONZ', 'OZ'], ['CS', 'CA'], ['EA', 'EA']]);

// ponytail: GS1 company prefix length is assumed to be 7 digits (seed GLNs/GTINs are synthetic `09999…`);
// a per-company prefix table if real identifiers arrive.
const CP = 7;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
/** Percent-encoding for URN segments. Unpaired UTF-16 surrogates cannot be encoded and become U+FFFD. */
const esc = (s: string): string => encodeURIComponent(s.replace(LONE_SURROGATE, '\u{FFFD}'));
const encodable = (s: string): boolean => s.search(LONE_SURROGATE) === -1;
const unesc = (s: string): string | undefined => {
  try {
    return decodeURIComponent(s);
  } catch {
    return undefined;
  }
};

/** Class-level LGTIN-style URN from GTIN + TLC; private URN from tenant + TLC when there is no GTIN. */
export function lotUrn(tlc: string, tenantId: string, gtin?: string): string {
  return gtin
    ? `urn:epc:class:lgtin:${gtin.slice(1, 1 + CP)}.${gtin.charAt(0)}${gtin.slice(1 + CP, 13)}.${esc(tlc)}`
    : `urn:lotzero:lot:${esc(tenantId)}:${esc(tlc)}`;
}
/** SGLN-style URN from a GLN; private URN from tenant + location id otherwise. */
export function locationUrn(id: string, tenantId: string, gln?: string): string {
  return gln ? `urn:epc:id:sgln:${gln.slice(0, CP)}.${gln.slice(CP, 12)}.0` : `urn:lotzero:loc:${esc(tenantId)}:${esc(id)}`;
}
/** The TLC inside a lot URN made by lotUrn, or undefined. */
export function tlcFromUrn(urn: unknown): string | undefined {
  if (typeof urn !== 'string') return undefined;
  const m = /^urn:epc:class:lgtin:\d+\.\d+\.(.+)$/.exec(urn) ?? /^urn:lotzero:lot:[^:]*:([^:]+)$/.exec(urn);
  return m?.[1] === undefined ? undefined : unesc(m[1]);
}

const offsetOf = (t: string): string => (/[zZ]$/.test(t) ? '+00:00' : t.slice(-6));

interface QuantityElement {
  epcClass: string;
  quantity: number;
  uom: string;
  'lotzero:uom'?: string;
  'lotzero:quantityLb'?: number;
  'lotzero:role'?: LotRole;
  'lotzero:index'?: number;
  /** the exact TLC when the URN cannot carry it (unpaired surrogates) */
  'lotzero:tlc'?: string;
}

/**
 * One EPCISDocument for the given events. ObjectEvent (ADD for harvest and initial_pack, OBSERVE
 * otherwise) or TransformationEvent per CTE; lots as class-level quantities. `creationDate` defaults to now.
 */
export function toEpcis(events: CanonicalEvent[], ds: Dataset, creationDate: string = new Date().toISOString()): EpcisDocument {
  const lots = new Map(ds.lots.map((l) => [l.tlc, l]));
  const locs = new Map(ds.locations.map((l) => [l.id, l]));
  const locUrn = (id: string, tenantId: string) => locationUrn(id, locs.get(id)?.tenantId ?? tenantId, locs.get(id)?.gln);

  const eventList = events.map((e) => {
    const transform = EPCIS_TYPE_FOR_CTE[e.cteType] === 'TransformationEvent';
    const lists: Record<'quantityList' | 'inputQuantityList' | 'outputQuantityList', { i: number; q: QuantityElement }[]> = {
      quantityList: [],
      inputQuantityList: [],
      outputQuantityList: [],
    };
    e.lots.forEach((l: EventLot, i) => {
      const key = !transform ? 'quantityList' : l.role === 'input' ? 'inputQuantityList' : 'outputQuantityList';
      const defaultRole: LotRole = key === 'quantityList' ? 'subject' : key === 'inputQuantityList' ? 'input' : 'output';
      const lot = lots.get(l.tlc);
      const uom = TO_REC20.get(l.uom.trim().toUpperCase()) ?? l.uom;
      lists[key].push({
        i,
        q: {
          epcClass: lotUrn(l.tlc, lot?.tenantId ?? e.tenantId, lot?.gtin),
          quantity: l.quantity,
          uom,
          ...((FROM_REC20.get(uom) ?? uom) === l.uom ? {} : { 'lotzero:uom': l.uom }),
          ...(l.quantityLb === undefined ? {} : { 'lotzero:quantityLb': l.quantityLb }),
          ...(l.role === defaultRole ? {} : { 'lotzero:role': l.role }),
          ...(encodable(l.tlc) ? {} : { 'lotzero:tlc': l.tlc }),
        },
      });
    });
    // fromEpcis reads the lists in this order; record positions only when that would reorder the lots
    const flat = [...lists.quantityList, ...lists.inputQuantityList, ...lists.outputQuantityList];
    const reordered = flat.some((x, k) => x.i !== k);
    const list = (key: keyof typeof lists) => lists[key].map((x) => (reordered ? { ...x.q, 'lotzero:index': x.i } : x.q));
    const loc = locUrn(e.locationId, e.tenantId);
    return {
      type: transform ? 'TransformationEvent' : 'ObjectEvent',
      eventTime: e.eventTime,
      eventTimeZoneOffset: offsetOf(e.eventTime),
      ...(transform ? {} : { action: e.cteType === 'harvest' || e.cteType === 'initial_pack' ? 'ADD' : 'OBSERVE' }),
      bizStep: BIZ_STEP[e.cteType],
      readPoint: { id: loc },
      // goods being shipped are leaving the location
      ...(e.cteType === 'ship' ? {} : { bizLocation: { id: loc } }),
      ...(e.fromLocationId ? { sourceList: [{ type: 'location', source: locUrn(e.fromLocationId, e.tenantId) }] } : {}),
      ...(e.toLocationId ? { destinationList: [{ type: 'location', destination: locUrn(e.toLocationId, e.tenantId) }] } : {}),
      ...(transform ? { inputQuantityList: list('inputQuantityList'), outputQuantityList: list('outputQuantityList') } : { quantityList: list('quantityList') }),
      'lotzero:id': e.id,
      'lotzero:tenantId': e.tenantId,
      'lotzero:cteType': e.cteType,
      ...(e.epcisType === EPCIS_TYPE_FOR_CTE[e.cteType] ? {} : { 'lotzero:epcisType': e.epcisType }),
      'lotzero:locationId': e.locationId,
      ...(e.fromLocationId ? { 'lotzero:fromLocationId': e.fromLocationId } : {}),
      ...(e.toLocationId ? { 'lotzero:toLocationId': e.toLocationId } : {}),
      'lotzero:kdes': { ...e.kdes },
      'lotzero:sourceFormat': e.sourceFormat,
      'lotzero:confidence': e.confidence,
      ...(e.rawRef === undefined ? {} : { 'lotzero:rawRef': e.rawRef }),
    };
  });
  return {
    '@context': [EPCIS_CONTEXT, { lotzero: LOTZERO_NS }],
    type: 'EPCISDocument',
    schemaVersion: '2.0',
    creationDate,
    epcisBody: { eventList },
  };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** EPCIS event → candidate canonical event (CanonicalEvent decides whether it is valid), or a framing error. */
function candidate(ev: Obj): { value: unknown } | string {
  const found: { idx: unknown; lot: Obj }[] = [];
  for (const [key, role] of [['quantityList', 'subject'], ['inputQuantityList', 'input'], ['outputQuantityList', 'output']] as const) {
    const list = ev[key];
    if (list === undefined) continue;
    if (!Array.isArray(list)) return `${key} is not an array`;
    for (const q of list) {
      if (!isObj(q)) return `${key} has an element that is not an object`;
      const uom = q['lotzero:uom'] ?? (typeof q.uom === 'string' ? (FROM_REC20.get(q.uom) ?? q.uom) : q.uom);
      found.push({
        idx: q['lotzero:index'],
        lot: {
          tlc: q['lotzero:tlc'] ?? tlcFromUrn(q.epcClass),
          role: q['lotzero:role'] ?? role,
          quantity: q.quantity,
          uom,
          ...(q['lotzero:quantityLb'] === undefined ? {} : { quantityLb: q['lotzero:quantityLb'] }),
        },
      });
    }
  }
  if (found.every((f) => typeof f.idx === 'number')) found.sort((a, b) => Number(a.idx) - Number(b.idx));
  const opt = (field: string, key: string) => (ev[key] === undefined ? {} : { [field]: ev[key] });
  return {
    value: {
      id: ev['lotzero:id'],
      tenantId: ev['lotzero:tenantId'],
      cteType: ev['lotzero:cteType'],
      epcisType: ev['lotzero:epcisType'] ?? ev.type,
      eventTime: ev.eventTime,
      locationId: ev['lotzero:locationId'],
      ...opt('fromLocationId', 'lotzero:fromLocationId'),
      ...opt('toLocationId', 'lotzero:toLocationId'),
      lots: found.map((f) => f.lot),
      kdes: ev['lotzero:kdes'],
      sourceFormat: ev['lotzero:sourceFormat'],
      confidence: ev['lotzero:confidence'],
      ...opt('rawRef', 'lotzero:rawRef'),
    },
  };
}

/**
 * EPCISDocument (as made by toEpcis) → canonical events. Checks the document frame, then validates every
 * event with the core CanonicalEvent schema. Never throws.
 */
export function fromEpcis(doc: unknown): Result<CanonicalEvent[], { message: string }> {
  if (!isObj(doc) || doc.type !== 'EPCISDocument') return err({ message: 'Not an EPCISDocument' });
  const ctx = doc['@context'];
  if (!(Array.isArray(ctx) ? ctx : [ctx]).includes(EPCIS_CONTEXT)) return err({ message: `@context does not include ${EPCIS_CONTEXT}` });
  const list = isObj(doc.epcisBody) ? doc.epcisBody.eventList : undefined;
  if (!Array.isArray(list)) return err({ message: 'epcisBody.eventList is not an array' });
  const out: CanonicalEvent[] = [];
  for (const [i, ev] of list.entries()) {
    const c = isObj(ev) ? candidate(ev) : { value: ev };
    if (typeof c === 'string') return err({ message: `event ${i}: ${c}` });
    const parsed = CanonicalEvent.safeParse(c.value);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return err({ message: `event ${i}: ${issue ? `${issue.path.join('.') || '(event)'}: ${issue.message}` : 'invalid'}` });
    }
    out.push(parsed.data);
  }
  return ok(out);
}
