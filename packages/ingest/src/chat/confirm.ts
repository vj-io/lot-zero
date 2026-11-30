import { z } from 'zod';
import { CanonicalEvent, EPCIS_TYPE_FOR_CTE, err, Lot, ok, Tlc, toPounds, type Dataset, type EventLot, type Product, type Result, type SessionDelta } from '@lotzero/core';
import { locationResolver, normName, parseQty, sha256Hex, toIso } from '../common';
import { overallConfidence, type ConfirmContext, type ConfirmedFields, type ConfirmError } from '../fax';
import { BATCH_CARD_REF_DOC_TYPE } from './batch-card';

const ConfirmedValue = z.object({ value: z.string().max(300), confidence: z.number().min(0).max(1), edited: z.boolean() });

/** One reviewed lot line of a batch card. */
export const ChatLotLine = z.object({
  role: z.enum(['input', 'output']),
  tlc: ConfirmedValue,
  productName: ConfirmedValue.optional(),
  quantity: ConfirmedValue,
  uom: ConfirmedValue,
});
export type ChatLotLine = z.infer<typeof ChatLotLine>;

export const MAX_CHAT_LOTS = 40;

/** Existing lot SKU, then the SKU segment of `TLC-<SKU>-<digits>`, then exact normName, then a unique normName prefix. */
export function chatProductFinder(ds: Dataset): (tlc: string, productName?: string) => Product | undefined {
  const lotSku = new Map<string, string | undefined>();
  for (const l of ds.lots) if (!lotSku.has(l.tlc)) lotSku.set(l.tlc, l.sku);
  const bySku = new Map<string, Product>();
  const byName = new Map<string, Product>();
  for (const p of ds.products) {
    if (!bySku.has(p.sku)) bySku.set(p.sku, p);
    const n = normName(p.name);
    if (!byName.has(n)) byName.set(n, p);
  }
  return (tlc, productName) => {
    const sku = lotSku.get(tlc);
    const fromLot = sku ? bySku.get(sku) : undefined;
    if (fromLot) return fromLot;
    const seg = /^TLC-([^-]+)-\d+$/.exec(tlc)?.[1];
    const fromSegment = seg ? bySku.get(seg) : undefined;
    if (fromSegment) return fromSegment;
    const n = productName ? normName(productName) : '';
    if (!n) return undefined;
    const exact = byName.get(n);
    if (exact) return exact;
    const prefixed = ds.products.filter((p) => normName(p.name).startsWith(n));
    return prefixed.length === 1 ? prefixed[0] : undefined;
  };
}

const fail = (code: ConfirmError['code'], field: string, message: string): Result<never, ConfirmError> => err({ code, field, message });
const effective = (v: { confidence: number; edited: boolean }): number => (v.edited ? 1 : v.confidence);

/** Reviewed batch card to one Transformation (or Initial pack) event, new lots and warnings. Pure; never throws. */
export function batchCardToEvents(
  input: { fields: ConfirmedFields; lots: ChatLotLine[] },
  ctx: ConfirmContext,
): Result<{ delta: SessionDelta; warnings: string[] }, ConfirmError> {
  const { fields, lots } = input;
  const { dataset: ds, tenantId, jobId } = ctx;
  const warnings: string[] = [];

  // 1. document type and CTE
  if (ctx.documentType !== 'batch_card') return fail('MISSING_FIELD', 'documentType', 'Chat intake confirms batch cards only');
  const cteType = ctx.cteChoice;
  if (!cteType) return fail('MISSING_FIELD', 'cteChoice', 'Choose Transformation or Initial pack');

  // 2. location
  const atName = fields.atLocation?.value.trim() ?? '';
  if (!atName) return fail('MISSING_FIELD', 'atLocation', 'Name the production location');
  const location = locationResolver(ds)(atName);
  if (!location) return fail('UNKNOWN_LOCATION', 'atLocation', `atLocation "${atName}" is not a known location`);

  // 3. date
  const dateText = fields.eventDate?.value.trim() ?? '';
  if (!dateText) return fail('MISSING_FIELD', 'eventDate', 'Event date is required');
  const when = toIso(dateText);
  if (!when.ok) return fail('BAD_VALUE', 'eventDate', when.error);

  // 4. lots
  if (lots.length > MAX_CHAT_LOTS) return fail('BAD_VALUE', 'lots', `A batch card can list at most ${MAX_CHAT_LOTS} lots`);
  const findProduct = chatProductFinder(ds);
  type Row = { index: number; role: 'input' | 'output'; tlc: string; typedName?: string; product?: Product; lot: EventLot };
  const rows: Row[] = [];
  for (const [i, l] of lots.entries()) {
    const tlc = l.tlc.value.trim();
    if (!Tlc.safeParse(tlc).success) return fail('BAD_VALUE', `lots.${i}.tlc`, tlc ? `"${tlc}" is not a valid lot code` : 'Lot code (TLC) is required');
    const qtyText = l.quantity.value.trim();
    const quantity = parseQty(qtyText);
    if (quantity === undefined) return fail(qtyText ? 'BAD_VALUE' : 'MISSING_FIELD', `lots.${i}.quantity`, 'Quantity must be a number');
    const uom = l.uom.value.trim().toUpperCase();
    if (!uom) return fail('MISSING_FIELD', `lots.${i}.uom`, 'Unit of measure is required');
    const typedName = l.productName?.value.trim() || undefined;
    const product = findProduct(tlc, typedName);
    const lb = toPounds(quantity, uom, product);
    if (!lb.ok && lb.error.code === 'UNKNOWN_UOM') return fail('BAD_VALUE', `lots.${i}.uom`, lb.error.message);
    if (!lb.ok) warnings.push(`${tlc}: ${lb.error.message}; no pounds were recorded for it`);
    const role = cteType === 'transform' ? l.role : 'subject';
    rows.push({
      index: i,
      role: l.role,
      tlc,
      ...(typedName ? { typedName } : {}),
      ...(product ? { product } : {}),
      lot: { tlc, role: l.role === 'input' ? 'input' : role === 'subject' ? 'subject' : 'output', quantity, uom, ...(lb.ok ? { quantityLb: lb.value } : {}) },
    });
  }

  // 5. at least one output; no TLC twice
  if (!rows.some((r) => r.role === 'output')) return fail('MISSING_FIELD', 'lots', 'The batch card lists no output lot');
  const seen = new Set<string>();
  for (const r of rows) {
    if (seen.has(r.tlc)) return fail('BAD_VALUE', `lots.${r.index}.tlc`, `${r.tlc} appears more than once on the card`);
    seen.add(r.tlc);
  }

  // 6. the CTE must fit the lots
  const inputs = rows.filter((r) => r.role === 'input');
  const outputs = rows.filter((r) => r.role === 'output');
  if (cteType === 'transform' && inputs.length === 0) return fail('BAD_VALUE', 'cteChoice', 'A batch card with no input lots is an Initial pack');
  if (cteType === 'initial_pack' && inputs.length > 0) return fail('BAD_VALUE', 'cteChoice', 'A batch card with input lots is a Transformation');

  // 7. the event, with an id derived from its content so confirming twice is idempotent
  const eventLots: EventLot[] = cteType === 'transform' ? [...inputs, ...outputs].map((r) => r.lot) : outputs.map((r) => r.lot);
  const content = [
    `${cteType}|${when.value}|${location.id}`,
    ...eventLots.map((l) => `${l.role}:${l.tlc}:${l.quantity}:${l.uom}`).sort(),
  ].join('|');
  const eventId = `evt-chat-${sha256Hex(content).slice(0, 16)}`;
  const refNumber = fields.refDocNumber?.value.trim() ?? '';
  const refType = fields.refDocType?.value.trim() || BATCH_CARD_REF_DOC_TYPE;
  const confidence = Math.min(overallConfidence(fields), ...lots.flatMap((l) => [l.tlc, l.quantity, l.uom, ...(l.productName ? [l.productName] : [])]).map(effective));
  const parsedEvent = CanonicalEvent.safeParse({
    id: eventId,
    tenantId,
    cteType,
    epcisType: EPCIS_TYPE_FOR_CTE[cteType],
    eventTime: when.value,
    locationId: location.id,
    lots: eventLots,
    kdes: { tlc_source: location.gln || location.id, ...(refNumber ? { ref_doc_type: refType, ref_doc_number: refNumber } : {}) },
    sourceFormat: 'whatsapp',
    confidence,
    rawRef: `chat:${jobId}`,
  });
  if (!parsedEvent.success) return fail('BAD_VALUE', 'event', parsedEvent.error.issues[0]?.message ?? 'invalid event');

  // 8. an output TLC another event already assigned is refused (the same id is this confirmation repeated)
  const assigned = new Set<string>();
  for (const e of ds.events) {
    if (e.id === eventId) continue;
    for (const l of e.lots) if (l.role === 'output' || (l.role === 'subject' && (e.cteType === 'harvest' || e.cteType === 'initial_pack'))) assigned.add(l.tlc);
  }
  for (const r of outputs) if (assigned.has(r.tlc)) return fail('BAD_VALUE', `lots.${r.index}.tlc`, `${r.tlc} is already assigned by another event`);

  // 9. new output lots, and orphan input lots with a warning
  const known = new Set(ds.lots.map((l) => l.tlc));
  const newLots: Lot[] = [];
  for (const r of rows) {
    if (known.has(r.tlc)) continue;
    const isOutput = r.role === 'output';
    const lot = Lot.safeParse({
      tenantId,
      tlc: r.tlc,
      productName: (r.product?.name ?? r.typedName ?? r.tlc).slice(0, 200),
      ...(r.product ? { sku: r.product.sku } : {}),
      ...(isOutput ? { sourceLocationId: location.id } : {}),
      isOrphan: !isOutput,
    });
    if (!lot.success) return fail('BAD_VALUE', `lots.${r.index}.tlc`, lot.error.issues[0]?.message ?? 'invalid lot');
    newLots.push(lot.data);
    if (!isOutput) warnings.push(`Input lot ${r.tlc} has no earlier record; it was added as an orphan lot`);
  }

  return ok({ delta: { locations: [], lots: newLots, events: [parsedEvent.data] }, warnings });
}
