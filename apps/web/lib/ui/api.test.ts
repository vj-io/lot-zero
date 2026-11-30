import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionData } from '@lotzero/core';
import { exportFile, getHoldLists, ingestX12 } from './api';

// RA-R7.3, RA-R8.1: client additions for the hold lists; ACK-R2.4: the X12 ingest draft 997. Mocked fetch.

const SESSION: SessionData = {
  id: 's1',
  createdAt: '2026-01-01T00:00:00Z',
  events: [],
  lots: [],
  locations: [{ id: 'loc-x', name: 'Test Store', type: 'store' }],
} as unknown as SessionData;

function mockFetch(res: Response) {
  const fn = vi.fn(async (_input: string, _init?: RequestInit) => res);
  vi.stubGlobal('fetch', fn);
  return fn;
}
const call = (fn: ReturnType<typeof mockFetch>) => {
  const [url, init] = fn.mock.calls[0] ?? ['', undefined];
  return { url: String(url), init: init as RequestInit | undefined };
};

afterEach(() => vi.unstubAllGlobals());

describe('exportFile holds kinds (RA-R7.3)', () => {
  it.each([
    ['holds-csv', 'csv'],
    ['holds-html', 'html'],
  ] as const)('RA-R7.3: %s GETs /api/export/holds with format=%s when there is no session', async (kind, format) => {
    const fn = mockFetch(new Response('x', { headers: { 'x-location-count': '27', 'x-generation-ms': '3.5' } }));
    const r = await exportFile(kind, 'TLC-A', null);
    expect(call(fn).url).toBe(`/api/export/holds?tlc=TLC-A&format=${format}`);
    expect(call(fn).init?.method).toBeUndefined();
    expect(r.ok && r.value.count).toBe(27);
    expect(r.ok && r.value.generationMs).toBe(3.5);
    expect(r.ok && r.value.kind).toBe(kind);
  });

  it('RA-R7.3: POSTs tlc, format and session when the session has rows', async () => {
    const fn = mockFetch(new Response('x'));
    await exportFile('holds-html', 'TLC-A', SESSION);
    const { url, init } = call(fn);
    expect(url).toBe('/api/export/holds');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toMatchObject({ tlc: 'TLC-A', format: 'html', session: { id: 's1' } });
  });

  it('RA-R7.3: falls back to lotzero_holds_<tlc>.<ext> and an undefined count without headers', async () => {
    mockFetch(new Response('x'));
    const csv = await exportFile('holds-csv', 'TLC-A', null);
    expect(csv.ok && csv.value.fileName).toBe('lotzero_holds_TLC-A.csv');
    expect(csv.ok && csv.value.count).toBeUndefined();
    mockFetch(new Response('x'));
    const html = await exportFile('holds-html', 'TLC-A', null);
    expect(html.ok && html.value.fileName).toBe('lotzero_holds_TLC-A.html');
  });

  it('RA-R7.3: uses the Content-Disposition file name when present', async () => {
    mockFetch(new Response('x', { headers: { 'content-disposition': 'attachment; filename="lotzero_holds_T_20260101T000000Z.csv"' } }));
    const r = await exportFile('holds-csv', 'T', null);
    expect(r.ok && r.value.fileName).toBe('lotzero_holds_T_20260101T000000Z.csv');
  });
});

describe('getHoldLists (RA-R8.1)', () => {
  const body = { rootTlc: 'TLC-A', generatedAt: '2026-01-01T00:00:00Z', lists: [] };

  it('RA-R8.1: GETs format=json and returns the validated body', async () => {
    const fn = mockFetch(Response.json(body));
    const r = await getHoldLists('TLC-A', null);
    expect(call(fn).url).toBe('/api/export/holds?tlc=TLC-A&format=json');
    expect(r).toEqual({ ok: true, value: body });
  });

  it('RA-R8.1: POSTs the session when it has rows', async () => {
    const fn = mockFetch(Response.json(body));
    await getHoldLists('TLC-A', SESSION);
    expect(call(fn).init?.method).toBe('POST');
    expect(JSON.parse(String(call(fn).init?.body))).toMatchObject({ tlc: 'TLC-A', format: 'json' });
  });

  it('RA-R8.1: rejects an invalid body with BAD_RESPONSE', async () => {
    mockFetch(Response.json({ rootTlc: 'TLC-A', lists: 'nope' }));
    const r = await getHoldLists('TLC-A', null);
    expect(!r.ok && r.error.code).toBe('BAD_RESPONSE');
  });
});

describe('ingestX12 draft 997 (ACK-R2.4)', () => {
  const ACK = { fileName: 'ack_997_000000412.edi', text: 'ISA*00*...~\nAK2*856*0001~\n', status: 'A' };
  const ok856 = { jobId: 'job_1', kind: '856', events: [], lots: [], locations: [], warnings: [], duplicate: false };
  const file = new Blob(['ISA']);

  it('POSTs the file and session as multipart and returns ack997 with the body', async () => {
    const fn = mockFetch(Response.json({ ...ok856, ack997: ACK }));
    const r = await ingestX12(file, 'asn.edi', SESSION);
    const { url, init } = call(fn);
    expect(url).toBe('/api/ingest/x12');
    expect(init?.method).toBe('POST');
    expect((init?.body as FormData).get('session')).toBe(JSON.stringify(SESSION));
    expect(r).toMatchObject({ ok: true, value: { kind: '856', ack997: ACK } });
  });

  it('ack997 stays optional; a malformed one is a BAD_RESPONSE', async () => {
    mockFetch(Response.json(ok856));
    const r = await ingestX12(file, 'asn.edi', SESSION);
    expect(r.ok && r.value.ack997).toBeUndefined();
    mockFetch(Response.json({ ...ok856, ack997: { ...ACK, status: 'X' } }));
    expect(await ingestX12(file, 'asn.edi', SESSION)).toMatchObject({ ok: false, error: { code: 'BAD_RESPONSE' } });
  });

  it('a 422 PARSE_ERROR keeps the ParseError and the rejecting draft on the failure', async () => {
    const parseError = { code: 'HL_PARENT_MISSING', segmentIndex: 21, message: 'HL parent 9 not found' };
    mockFetch(Response.json({ error: { code: 'PARSE_ERROR', message: parseError.message, details: parseError }, ack997: { ...ACK, status: 'R' } }, { status: 422 }));
    const r = await ingestX12(file, 'asn.edi', SESSION);
    expect(r).toEqual({ ok: false, error: { status: 422, code: 'PARSE_ERROR', message: parseError.message, details: parseError, ack997: { ...ACK, status: 'R' } } });
  });

  it('a 422 without a draft, or another status, has no ack997; a network failure is NETWORK', async () => {
    mockFetch(Response.json({ error: { code: 'PARSE_ERROR', message: 'short' } }, { status: 422 }));
    const short = await ingestX12(file, 'asn.edi', SESSION);
    expect(!short.ok && short.error).toEqual({ status: 422, code: 'PARSE_ERROR', message: 'short' });
    mockFetch(Response.json({ error: { code: 'RATE_LIMITED', message: 'slow down' }, ack997: ACK }, { status: 429 }));
    const limited = await ingestX12(file, 'asn.edi', SESSION);
    expect(!limited.ok && limited.error.ack997).toBeUndefined();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    expect(await ingestX12(file, 'asn.edi', SESSION)).toMatchObject({ ok: false, error: { code: 'NETWORK', status: 0 } });
  });
});
