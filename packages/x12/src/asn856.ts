import { err, MAX_SESSION_EVENTS, ok, type Result } from '@lotzero/core';
import { opt, pairs, parseQty } from './common';
import type { Asn856, AsnItem, Interchange, ParseError, Party, Segment, Transaction, X12Warning } from './types';

interface HlNode {
  id: string;
  parent?: string;
  level: string;
  seg: Segment;
  segs: Segment[];
  ignored: boolean;
  /** resolved parent node */
  up?: HlNode;
  /** nearest ancestor with level O */
  order?: HlNode;
  /** parent resolution: 0 not visited, 1 on the current walk, 2 done */
  state: 0 | 1 | 2;
}

/** Parse the body of an 856 transaction set. The HL tree is built from parent ids, not segment order. */
export function parse856(tx: Transaction, interchange: Interchange): Result<{ asn: Asn856; warnings: X12Warning[] }, ParseError> {
  const warnings: X12Warning[] = [];
  const unknown: { index: number; raw: string }[] = [];
  type Note = Pick<ParseError, 'element' | 'missingSegmentId'>;
  const fail = (s: Segment | undefined, code: ParseError['code'], message: string, note: Note = {}) =>
    err<ParseError>({ code, segmentIndex: (s ?? tx.st).index, segmentId: (s ?? tx.st).id, message, ...note });
  const skip = (s: Segment, warn?: Pick<X12Warning, 'code' | 'message'>) => {
    unknown.push({ index: s.index, raw: s.raw });
    warnings.push({ code: 'UNKNOWN_SEGMENT', message: `Unrecognised ${s.id} segment preserved, not mapped`, ...warn, segmentIndex: s.index });
  };

  // pass 1: group segments under their HL
  const nodes = new Map<string, HlNode>();
  const order: HlNode[] = [];
  let bsn: Segment | undefined;
  let ctt: Segment | undefined;
  let cur: HlNode | undefined;
  let items = 0;
  for (const s of tx.body) {
    if (s.id === 'HL') {
      const id = opt(s.el[0]);
      const level = opt(s.el[2]);
      if (!id || !level) return fail(s, 'MISSING_REQUIRED_SEGMENT', 'HL needs an id (HL01) and a level code (HL03)', { element: { position: id ? 3 : 1, reason: 'missing' } });
      if (nodes.has(id)) return fail(s, 'HL_PARENT_MISSING', `HL id ${id} is defined twice, so parent references are ambiguous`, { element: { position: 1, reason: 'invalid' } });
      if (level === 'I' && ++items > MAX_SESSION_EVENTS)
        return fail(s, 'TOO_LARGE', `More than ${MAX_SESSION_EVENTS.toLocaleString('en-US')} item (HL level I) loops; a session holds at most that many events, so split the shipment into smaller files`);
      cur = { id, parent: opt(s.el[1]), level, seg: s, segs: [], ignored: false, state: 0 };
      nodes.set(id, cur);
      order.push(cur);
    } else if (s.id === 'BSN' && !bsn && !cur) bsn = s;
    else if (s.id === 'CTT' && !ctt) {
      ctt = s;
      cur = undefined;
    } else if (cur) cur.segs.push(s);
    else skip(s);
  }
  if (!bsn) return fail(undefined, 'MISSING_REQUIRED_SEGMENT', 'BSN segment is required', { missingSegmentId: 'BSN' });

  // pass 2: resolve parents once each (memoised walk, linear in HL count), reject missing parents and
  // cycles, ignore extra shipment loops and everything under them
  const firstS = order.find((n) => n.level === 'S');
  for (const n of order) {
    const walk: HlNode[] = [];
    for (let at: HlNode | undefined = n; at && at.state !== 2; at = at.up) {
      if (at.state === 1) return fail(n.seg, 'HL_PARENT_MISSING', `HL ${n.id} is part of a parent cycle`, { element: { position: 2, reason: 'invalid' } });
      at.state = 1;
      walk.push(at);
      if (at.parent === undefined) break;
      at.up = nodes.get(at.parent);
      if (!at.up) return fail(at.seg, 'HL_PARENT_MISSING', `HL ${at.id} names parent ${at.parent}, which does not exist`, { element: { position: 2, reason: 'invalid' } });
    }
    for (const x of walk.reverse()) {
      x.ignored = (x.level === 'S' && x !== firstS) || (x.up?.ignored ?? false);
      x.order = x.up && (x.up.level === 'O' ? x.up : x.up.order);
      x.state = 2;
    }
  }
  if (!firstS) return fail(undefined, 'MISSING_REQUIRED_SEGMENT', 'An HL loop with level S (shipment) is required', { missingSegmentId: 'HL' });
  if (order.some((n) => n.level === 'S' && n.ignored))
    warnings.push({ code: 'UNKNOWN_SEGMENT', message: 'More than one shipment (HL level S) loop; only the first is mapped' });

  // lot inheritance (BFC-R3): an item with no REF*LT of its own takes the one of its nearest ancestor loop (P, then O, then S)
  const isLot = (s: Segment) => s.id === 'REF' && s.el[0] === 'LT' && opt(s.el[1]) !== undefined;
  const inherited = new Map<HlNode, Segment>();
  const used = new Set<number>();
  for (const n of order) {
    if (n.ignored || n.level !== 'I' || n.segs.some(isLot)) continue;
    for (let a = n.up; a; a = a.up) {
      const s = a.segs.find(isLot);
      if (!s) continue;
      inherited.set(n, s);
      used.add(s.index);
      break;
    }
  }
  const skipUnused = (s: Segment) => {
    if (!used.has(s.index)) skip(s);
  };

  // shipment loop
  const shipment: Asn856['shipment'] = { shipFrom: { name: '' }, shipTo: { name: '' } };
  let from: Party | undefined;
  let to: Party | undefined;
  let last: Party | undefined;
  for (const s of firstS.segs) {
    if (s.id === 'TD5' && !shipment.carrier && (opt(s.el[4]) ?? opt(s.el[2]))) shipment.carrier = opt(s.el[4]) ?? opt(s.el[2]);
    else if (s.id === 'REF' && s.el[0] === 'BM' && !shipment.bol && opt(s.el[1])) shipment.bol = opt(s.el[1]);
    else if (s.id === 'DTM' && s.el[0] === '011' && !shipment.shipDate && opt(s.el[1])) {
      shipment.shipDate = opt(s.el[1]);
      shipment.shipTime = opt(s.el[2]);
    } else if (s.id === 'N1' && ((s.el[0] === 'SF' && !from) || (s.el[0] === 'ST' && !to))) {
      last = { name: s.el[1] ?? '', qualifier: opt(s.el[2]), id: opt(s.el[3]) };
      if (s.el[0] === 'SF') from = last;
      else to = last;
    } else if (s.id === 'N3' && last && last.address === undefined && opt(s.el[0])) last.address = opt(s.el[0]);
    else if (s.id === 'N4' && last && last.city === undefined && last.state === undefined && last.postal === undefined && (opt(s.el[0]) ?? opt(s.el[1]) ?? opt(s.el[2]))) {
      last.city = opt(s.el[0]);
      last.state = opt(s.el[1]);
      last.postal = opt(s.el[2]);
    } else {
      if (s.id === 'N1') last = undefined;
      skipUnused(s);
    }
  }
  if (!from) return fail(firstS.seg, 'MISSING_REQUIRED_SEGMENT', 'N1*SF (ship-from) is required in the shipment loop', { missingSegmentId: 'N1' });
  if (!to) return fail(firstS.seg, 'MISSING_REQUIRED_SEGMENT', 'N1*ST (ship-to) is required in the shipment loop', { missingSegmentId: 'N1' });
  shipment.shipFrom = from;
  shipment.shipTo = to;

  // orders and items, in file order
  const orders: Asn856['orders'] = [];
  const orderOf = new Map<HlNode, Asn856['orders'][number]>();
  let loose: Asn856['orders'][number] | undefined;
  for (const n of order) {
    if (n.ignored || n.level !== 'O') continue;
    const o: Asn856['orders'][number] = { items: [] };
    for (const s of n.segs) {
      if (s.id === 'PRF' && o.poNumber === undefined && opt(s.el[0])) o.poNumber = opt(s.el[0]);
      else skipUnused(s);
    }
    orders.push(o);
    orderOf.set(n, o);
  }
  for (const n of order) {
    if (n.ignored) for (const s of [n.seg, ...n.segs]) skip(s);
    else if (n.level === 'I') {
      const item = readItem(n, inherited.get(n), skip, (s, m, note) => fail(s, 'MISSING_REQUIRED_SEGMENT', m, note));
      if (!item.ok) return item;
      let o = n.order && orderOf.get(n.order);
      if (!o) {
        if (!loose) {
          loose = { items: [] };
          orders.push(loose);
        }
        o = loose; // item with no order ancestor
      }
      o.items.push(item.value);
    } else if (n.level !== 'S' && n.level !== 'O') for (const s of n.segs) skipUnused(s); // P (pack) and other levels: preserved, not mapped
  }

  if (ctt && Number(ctt.el[0]) !== order.length)
    warnings.push({ code: 'CTT_COUNT_MISMATCH', segmentIndex: ctt.index, message: `CTT01 is "${ctt.el[0] ?? ''}", expected ${order.length} HL segments` });

  const asn: Asn856 = {
    interchange,
    ...(opt(tx.st.el[1]) ? { stControlNumber: opt(tx.st.el[1]) } : {}),
    shipmentNumber: bsn.el[1] ?? '',
    date: bsn.el[2] ?? '',
    time: bsn.el[3] ?? '',
    shipment,
    orders,
    unknownSegments: unknown,
  };
  return ok({ asn, warnings });
}

function readItem(n: HlNode, inheritedLot: Segment | undefined, skip: (s: Segment, warn?: Pick<X12Warning, 'code' | 'message'>) => void, fail: (s: Segment, m: string, note: Pick<ParseError, 'element' | 'missingSegmentId'>) => Result<never, ParseError>): Result<AsnItem, ParseError> {
  let lin: Segment | undefined;
  let sn1: Segment | undefined;
  let pid: Segment | undefined;
  let lot: Segment | undefined;
  for (const s of n.segs) {
    if (s.id === 'LIN' && !lin) lin = s;
    else if (s.id === 'SN1' && !sn1) sn1 = s;
    else if (s.id === 'PID' && !pid && opt(s.el[4])) pid = s;
    else if (s.id === 'REF' && s.el[0] === 'LT' && !lot && opt(s.el[1])) lot = s;
    else if (s.id === 'REF' && s.el[0] === 'LT' && lot && opt(s.el[1]))
      skip(s, {
        code: 'EXTRA_LOT_NOT_MAPPED',
        message: `Item HL ${n.id} has more than one REF*LT; lot ${opt(s.el[1])} is not mapped because the segment carries no per-lot quantity (first lot ${opt(lot.el[1])} was mapped)`,
      });
    else skip(s);
  }
  if (!sn1) return fail(n.seg, `Item HL ${n.id} has no SN1 (quantity)`, { missingSegmentId: 'SN1' });
  const quantity = parseQty(sn1.el[1]);
  if (quantity === undefined) return fail(sn1, `SN102 "${sn1.el[1] ?? ''}" is not a plain decimal quantity`, { element: { position: 2, reason: sn1.el[1] ? 'invalid' : 'missing' } });
  const uom = opt(sn1.el[2]);
  if (!uom) return fail(sn1, 'SN103 (unit of measure) is required', { element: { position: 3, reason: 'missing' } });
  return ok({
    hlId: n.id,
    lineId: lin?.el[0] ?? '',
    productIds: lin ? pairs(lin.el, 1) : {},
    quantity,
    uom,
    description: opt(pid?.el[4]),
    lot: opt(lot?.el[1]) ?? opt(inheritedLot?.el[1]),
    srcIndex: (lot ?? n.seg).index,
  });
}
