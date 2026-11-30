import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionData } from '@lotzero/core';
import { exportFile, getHoldLists } from './api';

// RA-R7.3, RA-R8.1: client additions for the hold lists, with a mocked fetch.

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
