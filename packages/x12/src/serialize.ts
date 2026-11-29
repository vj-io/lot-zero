import { err, ok, type Result } from '@lotzero/core';
import { delimiterProblem, ISA_LENGTH } from './delimiters';
import type { Asn856, Delimiters, Party, SerializeError } from './types';

const bad = (code: SerializeError['code'], field: string, message: string) => err<SerializeError>({ code, field, message });

/**
 * Serialize a typed 856. The output has a 106-character ISA and recomputed SE01, CTT01, GE01 and IEA01.
 * A value containing an active delimiter (or a line break) is an error and no output is emitted.
 * HL ids are numbered 1.. in document order; `AsnItem.hlId` is not written.
 */
export function serialize856(doc: Asn856, d: Delimiters): Result<string, SerializeError> {
  const problem = delimiterProblem(d);
  if (problem) return bad('BAD_DELIMITERS', 'delimiters', problem);

  // 1. every string value, named, checked once
  const values: [string, string | undefined, boolean][] = []; // field, value, may be empty
  const v = (field: string, value: string | undefined, mayBeEmpty = false) => values.push([field, value, mayBeEmpty]);
  const { interchange: ic, shipment: sh } = doc;
  v('interchange.senderId', ic.senderId);
  v('interchange.receiverId', ic.receiverId);
  v('interchange.controlNumber', ic.controlNumber);
  v('interchange.date', ic.date);
  v('interchange.time', ic.time);
  v('shipmentNumber', doc.shipmentNumber);
  v('date', doc.date);
  v('time', doc.time, true);
  v('shipment.carrier', sh.carrier);
  v('shipment.bol', sh.bol);
  v('shipment.shipDate', sh.shipDate);
  v('shipment.shipTime', sh.shipTime);
  for (const [k, p] of [['shipFrom', sh.shipFrom], ['shipTo', sh.shipTo]] as const) {
    v(`${k}.name`, p.name);
    v(`${k}.qualifier`, p.qualifier);
    v(`${k}.id`, p.id);
    v(`${k}.address`, p.address);
    v(`${k}.city`, p.city);
    v(`${k}.state`, p.state);
    v(`${k}.postal`, p.postal);
  }
  doc.orders.forEach((o, i) => {
    v(`orders[${i}].poNumber`, o.poNumber);
    o.items.forEach((it, j) => {
      const f = `orders[${i}].items[${j}]`;
      v(`${f}.lineId`, it.lineId);
      for (const [q, id] of Object.entries(it.productIds)) {
        v(`${f}.productIds key`, q);
        v(`${f}.productIds.${q}`, id);
      }
      v(`${f}.uom`, it.uom);
      v(`${f}.description`, it.description);
      v(`${f}.lot`, it.lot);
    });
  });
  const active = [d.element, d.component, d.segment];
  for (const [field, value, mayBeEmpty] of values) {
    if (value === undefined) continue;
    if (value === '' && !mayBeEmpty) return bad('INVALID_FIELD', field, 'empty string; leave the field undefined instead');
    const hit = active.find((c) => value.includes(c)) ?? (/[\r\n]/.test(value) ? 'a line break' : undefined);
    if (hit !== undefined) return bad('DELIMITER_COLLISION', field, `value contains the active delimiter ${JSON.stringify(hit)}`);
  }

  // 2. fixed-width ISA fields
  const pad = (s: string, w: number) => (s.length > w || s !== s.trim() ? undefined : s.padEnd(w));
  const sender = pad(ic.senderId, 15);
  const receiver = pad(ic.receiverId, 15);
  if (sender === undefined) return bad('INVALID_FIELD', 'interchange.senderId', 'must be at most 15 characters with no edge spaces');
  if (receiver === undefined) return bad('INVALID_FIELD', 'interchange.receiverId', 'must be at most 15 characters with no edge spaces');
  if (!/^\d{9}$/.test(ic.controlNumber)) return bad('INVALID_FIELD', 'interchange.controlNumber', 'must be nine digits');
  if (!/^\d{6}$/.test(ic.date)) return bad('INVALID_FIELD', 'interchange.date', 'must be YYMMDD');
  if (!/^\d{4}$/.test(ic.time)) return bad('INVALID_FIELD', 'interchange.time', 'must be HHMM');

  if (sh.shipTime !== undefined && sh.shipDate === undefined) return bad('INVALID_FIELD', 'shipment.shipTime', 'shipTime needs a shipDate');

  // 3. numbers are written as plain decimals
  const qty: string[] = [];
  for (const [i, o] of doc.orders.entries())
    for (const [j, it] of o.items.entries()) {
      const s = String(it.quantity);
      if (!/^\d+(\.\d+)?$/.test(s)) return bad('INVALID_FIELD', `orders[${i}].items[${j}].quantity`, `${s} is not a plain non-negative decimal`);
      qty.push(s);
    }

  // 4. segments
  const { element: e } = d;
  const seg = (...els: (string | undefined)[]) => {
    const a = [...els];
    while (a.length && (a[a.length - 1] === undefined || a[a.length - 1] === '')) a.pop();
    return a.join(e) + d.segment;
  };
  const party = (code: string, p: Party): string[] => [
    seg('N1', code, p.name, p.qualifier, p.id),
    ...(p.address === undefined ? [] : [seg('N3', p.address)]),
    ...(p.city === undefined && p.state === undefined && p.postal === undefined ? [] : [seg('N4', p.city, p.state, p.postal)]),
  ];
  const st = '0001';
  const body: string[] = [seg('ST', '856', st), seg('BSN', '00', doc.shipmentNumber, doc.date, doc.time || undefined)];
  let hl = 0;
  body.push(seg('HL', String(++hl), '', 'S'));
  if (sh.carrier !== undefined) body.push(seg('TD5', 'B', '2', '', 'M', sh.carrier));
  if (sh.bol !== undefined) body.push(seg('REF', 'BM', sh.bol));
  if (sh.shipDate !== undefined) body.push(seg('DTM', '011', sh.shipDate, sh.shipTime));
  body.push(...party('SF', sh.shipFrom), ...party('ST', sh.shipTo));
  let q = 0;
  for (const o of doc.orders) {
    const oid = String(++hl);
    body.push(seg('HL', oid, '1', 'O'));
    if (o.poNumber !== undefined) body.push(seg('PRF', o.poNumber));
    for (const it of o.items) {
      body.push(seg('HL', String(++hl), oid, 'I'));
      body.push(seg('LIN', it.lineId, ...Object.entries(it.productIds).flat()));
      body.push(seg('SN1', it.lineId, qty[q++], it.uom));
      if (it.description !== undefined) body.push(seg('PID', 'F', '', '', '', it.description));
      if (it.lot !== undefined) body.push(seg('REF', 'LT', it.lot));
    }
  }
  body.push(seg('CTT', String(hl)));
  body.push(seg('SE', String(body.length + 1), st));

  const group = String(Number(ic.controlNumber));
  const isa = ['ISA', '00', ' '.repeat(10), '00', ' '.repeat(10), 'ZZ', sender, 'ZZ', receiver, ic.date, ic.time, 'U', '00401', ic.controlNumber, '0', 'T', d.component].join(e) + d.segment;
  if (isa.length !== ISA_LENGTH) return bad('INVALID_FIELD', 'ISA', `internal: ISA is ${isa.length} characters`);
  const out = [
    isa,
    seg('GS', 'SH', ic.senderId, ic.receiverId, `20${ic.date}`, ic.time, group, 'X', '004010'),
    ...body,
    seg('GE', '1', group),
    seg('IEA', '1', ic.controlNumber),
  ];
  return ok(out.join('\n') + '\n');
}
