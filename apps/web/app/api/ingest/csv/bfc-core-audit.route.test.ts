import { describe, expect, it, vi } from 'vitest';
import { mergeDataset, type SessionData } from '@lotzero/core';
import { testDataset } from '../../../../../../packages/ingest/src/testing/dataset';

vi.mock('@/lib/server/dataset', () => ({ loadDataset: (session?: SessionData) => ({ ds: mergeDataset(testDataset(), session) }) }));
import { POST } from './route';

const call = (body: unknown, ip: string) => POST(new Request('http://x/api/ingest/csv', { method: 'POST', headers: { 'x-forwarded-for': ip }, body: JSON.stringify(body) }));

describe('BFC-R10, R11: POST /api/ingest/csv (FAX-R3, FAX-R3.1)', () => {
  it('BFC-R11: the preview maps the CTE date header and lists duplicate headers as ambiguous (FAX-R3.1)', async () => {
    const csv = 'Date Shipped,Date Received,Store,Supplier,Lot,Lot,Qty,Unit\n2026-11-26,2026-11-27,Lantern Market #07,Northgate DC,TLC-CSK-0931,TLC-OTHER,5,CA\n';
    const j = await (await call({ csv, fileName: 'dup.csv', cte: 'receive' }, '3.3.3.1')).json();
    expect(j.proposedMapping.eventDate).toBe('Date Received');
    expect(j.ambiguous).toEqual(['Lot']);
    expect(j.preview[0].event.eventTime).toBe('2026-11-27T00:00:00-08:00');
    expect(j.preview[0].event.lots[0].tlc).toBe('TLC-CSK-0931');
  });
  it('BFC-R10: a 12-hour time is read and an unreadable one is a row error (FAX-R3)', async () => {
    const head = 'Date,Time,Store,Supplier,Lot,Qty,Unit\n';
    const csv = `${head}2026-11-27,07:15 PM,Lantern Market #07,Northgate DC,TLC-CSK-0931,5,CA\n2026-11-27,later,Lantern Market #07,Northgate DC,TLC-CSK-0931,5,CA\n`;
    const j = await (await call({ csv, fileName: 't.csv' }, '3.3.3.2')).json();
    expect(j.preview[0].event.eventTime).toBe('2026-11-27T19:15:00-08:00');
    expect(j.preview[1].error).toMatchObject({ row: 2, code: 'BAD_VALUE', field: 'eventTime' });
  });
});
