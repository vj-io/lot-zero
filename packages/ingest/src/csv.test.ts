import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_SESSION_EVENTS } from '@lotzero/core';
import { applyMapping, MAX_CSV_COLUMNS, missingRequired, parseCsv, proposeMapping } from './csv';
import { testDataset } from './testing/dataset';

const sample = readFileSync(new URL('../../../samples/receiving_log_synthetic.csv', import.meta.url), 'utf8');
const ds = testDataset();
const parsed = (() => {
  const p = parseCsv(sample);
  if (!p.ok) throw new Error(p.error);
  return p.value;
})();
const opts = { cte: 'receive' as const, dataset: ds, tenantId: 'sess_x', fileName: 'receiving_log_synthetic.csv' };

describe('parseCsv', () => {
  it('FAX-R3: parses the sample incl. the quoted comma row', () => {
    expect(parsed.headers).toEqual(['Date Recvd', 'Time', 'Store', 'Supplier / From', 'Item Desc', 'Lot #', 'Qty', 'Unit', 'BOL No']);
    expect(parsed.rows).toHaveLength(6);
    expect(parsed.rows[3]?.['Item Desc']).toBe('Shredded Romaine, 2 lb');
  });
  it('FAX-R3: tolerates BOM, CRLF and ragged rows', () => {
    const p = parseCsv('﻿lot,qty\r\nA,1\r\nB\r\n');
    expect(p.ok && p.value.headers).toEqual(['lot', 'qty']);
    expect(p.ok && p.value.rows).toEqual([{ lot: 'A', qty: '1' }, { lot: 'B', qty: '' }]);
  });
  it('FAX-R3: a file with no header is an error, not a throw', () => {
    expect(parseCsv('').ok).toBe(false);
  });
});

describe('proposeMapping', () => {
  it('FAX-R3.1: maps the sample headers by heuristics', () => {
    const { mapping, unmapped } = proposeMapping(parsed.headers);
    expect(mapping).toEqual({
      eventDate: 'Date Recvd', eventTime: 'Time', location: 'Store', fromLocation: 'Supplier / From',
      productName: 'Item Desc', tlc: 'Lot #', quantity: 'Qty', uom: 'Unit', refDocNumber: 'BOL No',
    });
    expect(unmapped).toEqual([]);
  });
  it('FAX-R3.1: synonyms lot no / batch / recvd', () => {
    expect(proposeMapping(['Lot No', 'Whatever']).mapping.tlc).toBe('Lot No');
    expect(proposeMapping(['Batch']).mapping.tlc).toBe('Batch');
    expect(proposeMapping(['Whatever']).unmapped).toEqual(['Whatever']);
  });
  it('FAX-R3.3: names missing required fields per CTE', () => {
    expect(missingRequired({ tlc: 'a' }, 'receive')).toEqual(['quantity', 'uom', 'eventDate', 'location', 'fromLocation']);
    expect(missingRequired({ tlc: 'a', quantity: 'q', uom: 'u', eventDate: 'd', location: 'l', fromLocation: 'f' }, 'ship')).toEqual(['toLocation']);
  });
});

describe('applyMapping on the sample', () => {
  const { mapping } = proposeMapping(parsed.headers);
  const out = applyMapping(parsed.rows, mapping, opts);

  it('FAX-R3.4: every sample row yields an event; the four stores resolve', () => {
    const events = out.flatMap((r) => (r.ok ? [r.value.event] : []));
    expect(events).toHaveLength(6);
    expect(new Set(events.map((e) => e.locationId))).toEqual(
      new Set(['loc-lantern-market-07', 'loc-lantern-market-12', 'loc-lantern-market-19', 'loc-lantern-market-23']),
    );
    expect(events.every((e) => e.fromLocationId === 'loc-northgate-dc' && e.sourceFormat === 'csv' && e.confidence === 1)).toBe(true);
    expect(events[0]?.eventTime).toBe('2026-11-27T06:40:00-08:00');
    // BFC-R5: a known lot also carries its TLC Source (the test dataset's locations have no GLN, so the id)
    expect(events[0]?.kdes).toEqual({ tlc_source: 'loc-hollow-creek-plant-1', ref_doc_type: 'BOL', ref_doc_number: 'BOL-NG-100231' });
    expect(events[0]?.rawRef).toBe('receiving_log_synthetic.csv#row1');
  });
  it('FAX-R3: CA converts with the products case weights, LB passes through', () => {
    const lb = out.map((r) => (r.ok ? r.value.event.lots[0]?.quantityLb : undefined));
    expect(lb).toEqual([12 * 9, 8 * 7.5, 10 * 9, 40, 14 * 9, 6 * 7.5]);
  });
  it('TE-R4.1: TLC-GDK-0999 becomes an orphan lot, known TLCs do not', () => {
    const lots = out.flatMap((r) => (r.ok ? r.value.newLots : []));
    expect(lots).toHaveLength(1);
    expect(lots[0]).toMatchObject({ tlc: 'TLC-GDK-0999', isOrphan: true, sku: 'GDK', tenantId: 'sess_x' });
  });
  it('FAX-R3: re-ingest is idempotent (same ids), distinct rows differ', () => {
    const again = applyMapping(parsed.rows, mapping, opts);
    const ids = (rs: typeof out) => rs.map((r) => (r.ok ? r.value.event.id : 'x'));
    expect(ids(again)).toEqual(ids(out));
    expect(new Set(ids(out)).size).toBe(6);
  });
  it('FAX-R3.4: a bad row is reported and the rest survive', () => {
    const rows = [...parsed.rows, { ...parsed.rows[0], Store: 'Nowhere Mart #99' }, { ...parsed.rows[0], Qty: 'twelve' }, { ...parsed.rows[0], 'Date Recvd': '2026-02-31' }, { ...parsed.rows[0], Unit: 'PALLET' }];
    const r = applyMapping(rows, mapping, opts);
    expect(r.filter((x) => x.ok)).toHaveLength(6);
    expect(r.slice(6).map((x) => (x.ok ? 'ok' : `${x.error.code}:${x.error.field}`))).toEqual([
      'UNKNOWN_LOCATION:location', 'BAD_VALUE:quantity', 'BAD_VALUE:eventDate', 'UNKNOWN_UOM:uom',
    ]);
  });
  it('FAX-R3: ship needs toLocation, and builds a ship event', () => {
    const shipMap = { ...mapping, toLocation: 'Store', location: 'Supplier / From' };
    const r = applyMapping(parsed.rows.slice(0, 1), shipMap, { ...opts, cte: 'ship' });
    expect(r[0]?.ok && r[0].value.event).toMatchObject({ cteType: 'ship', locationId: 'loc-northgate-dc', toLocationId: 'loc-lantern-market-07' });
  });
  it('BFS-R1 / 2.1: a receive is at its receiving location (toLocationId) and a ship at its shipping location (fromLocationId)', () => {
    const events = out.flatMap((r) => (r.ok ? [r.value.event] : []));
    for (const e of events) expect(e).toMatchObject({ toLocationId: e.locationId, fromLocationId: 'loc-northgate-dc' });
    const shipMap = { ...mapping, toLocation: 'Store', location: 'Supplier / From' };
    const ships = applyMapping(parsed.rows, shipMap, { ...opts, cte: 'ship' }).flatMap((r) => (r.ok ? [r.value.event] : []));
    expect(ships).toHaveLength(6);
    for (const e of ships) expect(e.fromLocationId).toBe(e.locationId);
  });
});

// review 2026-11-30 H2 (parse cost was columns x rows) and M2 (per-row location/lot rescans)
const timed = <T,>(f: () => T): [T, number] => {
  const t0 = performance.now();
  const v = f();
  return [v, performance.now() - t0];
};

describe('CSV size limits', () => {
  it(`FAX-R5: a 4,000-column CSV is rejected quickly with a plain error (cap ${MAX_CSV_COLUMNS}; 4,000 x 10,000 took 4.3 s)`, () => {
    const [r, ms] = timed(() => parseCsv(Array(4000).fill('a').join(',') + '\n' + 'x\n'.repeat(10_000)));
    expect(r).toEqual({ ok: false, error: `The CSV has 4,000 columns; at most ${MAX_CSV_COLUMNS} are supported` });
    expect(ms).toBeLessThan(1000);
    expect(parseCsv(Array(MAX_CSV_COLUMNS).fill('a').join(',') + '\nx').ok).toBe(true);
  });

  it(`FAX-R5: more than MAX_SESSION_EVENTS (${MAX_SESSION_EVENTS}) data rows is rejected; exactly that many parse`, () => {
    const csv = (n: number) => 'lot,qty\n' + 'A,1\n'.repeat(n);
    expect(parseCsv(csv(MAX_SESSION_EVENTS + 1))).toEqual({ ok: false, error: 'The CSV has 2,001 data rows; at most 2,000 fit in a session, so split the file' });
    const ok = parseCsv(csv(MAX_SESSION_EVENTS) + '\n\n');
    expect(ok.ok && ok.value.rows).toHaveLength(MAX_SESSION_EVENTS);
  });

  it('FAX-R3: applyMapping over 2,000 rows and 547 locations stays under a second (was 2.7 s)', () => {
    const big = testDataset();
    big.locations.push(...Array.from({ length: 500 }, (_, i) => ({ id: `loc-p-${i}`, tenantId: 'demo', name: `Probe Location ${i} ${'x'.repeat(150)}`, type: 'store' as const })));
    const rows = Array.from({ length: MAX_SESSION_EVENTS }, (_, i) => ({ lot: `TLC-BIG-${i}`, qty: '1', unit: 'LB', date: '2026-11-27', store: `Probe Location 499 ${'x'.repeat(150)}`, supplier: 'Coldharbour Cooling' }));
    const map = proposeMapping(['lot', 'qty', 'unit', 'date', 'store', 'supplier']).mapping;
    const [r, ms] = timed(() => applyMapping(rows, map, { ...opts, dataset: big }));
    expect(r.every((x) => x.ok && x.value.event.locationId === 'loc-p-499' && x.value.newLots.length === 1)).toBe(true);
    expect(ms).toBeLessThan(1000);
  });
});
