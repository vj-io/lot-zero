import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { MAX_SESSION_EVENTS, mergeDataset, type SessionData } from '@lotzero/core';
import { testDataset } from '../../../../../../packages/ingest/src/testing/dataset';

// @lotzero/seed is built by another worker; routes are exercised against a hand-built dataset (+ the session, as in prod).
vi.mock('@/lib/server/dataset', () => ({ loadDataset: (session?: SessionData) => ({ ds: mergeDataset(testDataset(), session) }) }));
import { POST } from './route';

const csv = readFileSync(new URL('../../../../../../samples/receiving_log_synthetic.csv', import.meta.url), 'utf8');
const call = (body: unknown, ip = '1.1.1.1') =>
  POST(new Request('http://x/api/ingest/csv', { method: 'POST', headers: { 'x-forwarded-for': ip }, body: JSON.stringify(body) }));

describe('POST /api/ingest/csv', () => {
  it('FAX-R3: preview proposes the mapping and shows mapped rows', async () => {
    const res = await call({ csv, fileName: 'receiving_log_synthetic.csv' });
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.rowCount).toBe(6);
    expect(j.missingRequired).toEqual([]);
    expect(j.proposedMapping.tlc).toBe('Lot #');
    expect(j.preview).toHaveLength(6);
    expect(j.preview[0].event.locationId).toBe('loc-lantern-market-07');
  });
  it('FAX-R3.2: preview is capped at 10 rows', async () => {
    const big = [csv.split('\n')[0], ...Array.from({ length: 25 }, () => csv.split('\n')[1])].join('\n');
    const j = await (await call({ csv: big, fileName: 'big.csv' }, '1.1.1.2')).json();
    expect(j.rowCount).toBe(25);
    expect(j.preview).toHaveLength(10);
  });
  it('FAX-R3: confirm returns events, the orphan lot and no created locations', async () => {
    const res = await call({ csv, fileName: 'receiving_log_synthetic.csv', confirm: true }, '1.1.1.3');
    const j = await res.json();
    expect(res.status).toBe(200);
    expect(j.events).toHaveLength(6);
    expect(j.lots.map((l: { tlc: string; isOrphan: boolean }) => [l.tlc, l.isOrphan])).toEqual([['TLC-GDK-0999', true]]);
    expect(j.locations).toEqual([]);
    expect(j.rowErrors).toEqual([]);
  });
  it('FAX-R3.3: unmapped required field blocks confirmation and is named', async () => {
    const res = await call({ csv, fileName: 'f.csv', confirm: true, mapping: { tlc: 'Lot #', quantity: 'Qty' } }, '1.1.1.4');
    const j = await res.json();
    expect(res.status).toBe(422);
    expect(j.error.code).toBe('UNMAPPED_REQUIRED');
    expect(j.error.details.missingRequired).toEqual(['uom', 'eventDate', 'location', 'fromLocation']);
  });
  it('FAX-R3: a mapping naming a column not in the file is a 400', async () => {
    const res = await call({ csv, fileName: 'f.csv', mapping: { tlc: 'Nope' } }, '1.1.1.5');
    expect(res.status).toBe(400);
  });
  it('FAX-R3.4: row errors are reported, valid rows still confirmed', async () => {
    const bad = csv.replace('Lantern Market #12', 'Nowhere Mart');
    const j = await (await call({ csv: bad, fileName: 'f.csv', confirm: true }, '1.1.1.6')).json();
    expect(j.events).toHaveLength(5);
    expect(j.rowErrors).toHaveLength(1);
    expect(j.rowErrors[0]).toMatchObject({ row: 3, code: 'UNKNOWN_LOCATION' });
  });
  it('FAX-R5: oversized body is 413; bad JSON is 400', async () => {
    const big = POST(new Request('http://x', { method: 'POST', headers: { 'content-length': String(6 * 1024 * 1024) }, body: '{}' }));
    expect((await big).status).toBe(413);
    expect((await POST(new Request('http://x', { method: 'POST', body: 'nope' }))).status).toBe(400);
  });
  it('FAX-R5.2: rate limit 30/min per IP', async () => {
    let last = 0;
    for (let i = 0; i < 31; i++) last = (await call({ csv: 'a,b\n1,2', fileName: 'r.csv' }, '9.9.9.9')).status;
    expect(last).toBe(429);
  });

  // review 2026-11-30 H2 / M2
  it('FAX-R5: a 4,000-column CSV is a 400 BAD_CSV with a plain message, quickly', async () => {
    const t0 = performance.now();
    const res = await call({ csv: Array(4000).fill('a').join(',') + '\n' + 'x\n'.repeat(10_000), fileName: 'w.csv' }, '1.1.2.1');
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatchObject({ code: 'BAD_CSV', message: expect.stringContaining('4,000 columns') });
  });
  it(`FAX-R5: more than ${MAX_SESSION_EVENTS} rows is a 400 BAD_CSV on preview and on confirm`, async () => {
    const big = 'lot,qty,unit,date,store,supplier\n' + 'L1,1,LB,2026-11-27,Lantern Market #07,Coldharbour Cooling\n'.repeat(MAX_SESSION_EVENTS + 1);
    for (const [confirm, ip] of [[false, '1.1.2.2'], [true, '1.1.2.3']] as const) {
      const res = await call({ csv: big, fileName: 'big.csv', confirm }, ip);
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatchObject({ code: 'BAD_CSV', message: expect.stringContaining('2,001 data rows') });
    }
  });
  it(`FAX-R3: confirming ${MAX_SESSION_EVENTS} rows against a session with 500 locations takes under a second`, async () => {
    const id = 'sess_123e4567-e89b-12d3-a456-426614174000';
    const locations = Array.from({ length: 500 }, (_, i) => ({ id: `loc-p-${i}`, tenantId: id, name: `Probe Location ${i} ${'x'.repeat(150)}`, type: 'store' as const }));
    const session = { id, createdAt: '2026-11-28T10:00:00-08:00', locations, lots: [], events: [] };
    const rows = Array.from({ length: MAX_SESSION_EVENTS }, (_, i) => `TLC-BIG-${i},1,LB,2026-11-27,Probe Location 499 ${'x'.repeat(150)},Coldharbour Cooling\n`).join('');
    const t0 = performance.now();
    const res = await call({ csv: 'lot,qty,unit,date,store,supplier\n' + rows, fileName: 'big.csv', confirm: true, session }, '1.1.2.4');
    const j = await res.json();
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(res.status).toBe(200);
    expect(j.rowErrors).toEqual([]);
    expect(j.events).toHaveLength(MAX_SESSION_EVENTS);
    expect(j.events[0]).toMatchObject({ locationId: 'loc-p-499', fromLocationId: 'loc-coldharbour-cooling', tenantId: id });
  });
});
