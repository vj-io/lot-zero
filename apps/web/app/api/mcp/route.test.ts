import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { FdaSheetResult, TOOL_NAMES, TraceSummary } from '@lotzero/mcp-server';
import { SCENARIO_TLC } from '@lotzero/seed';
import { DELETE, GET, POST } from './route';

const ORIGIN = 'http://lotzero.test';

/** Routes the SDK client's HTTP calls straight into the handlers. */
const handlerFetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
  const req = new Request(input, init);
  if (req.method === 'POST') return POST(req);
  return req.method === 'GET' ? GET() : DELETE();
};

async function connect(ip: string): Promise<Client> {
  const client = new Client({ name: 'route-test', version: '0.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${ORIGIN}/api/mcp`), { fetch: handlerFetch, requestInit: { headers: { 'x-forwarded-for': ip } } }),
  );
  return client;
}

describe('POST /api/mcp (Streamable HTTP, stateless)', () => {
  it('GC-R6: an SDK client lists the tools and traces the scenario lot', async () => {
    const client = await connect('10.0.1.1');
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...TOOL_NAMES].sort());
    const r = await client.callTool({ name: 'trace_lot', arguments: { tlc: SCENARIO_TLC } });
    expect(r.isError).toBeFalsy();
    const s = TraceSummary.parse(r.structuredContent);
    expect(s.rootTlc).toBe(SCENARIO_TLC);
    expect(s.lots.length).toBeGreaterThan(1);
    await client.close();
  });

  it('FX-10: export results link to the export route on the same origin', async () => {
    const client = await connect('10.0.1.2');
    const r = await client.callTool({ name: 'export_fda_sheet', arguments: { tlc: SCENARIO_TLC, format: 'csv' } });
    const out = FdaSheetResult.parse(r.structuredContent);
    expect(out.url).toBe(`${ORIGIN}/api/export/fda?tlc=${SCENARIO_TLC}&format=csv`);
    expect(out.rowCount).toBeGreaterThan(0);
    await client.close();
  });

  it('GC-R5: rate limit is 60 requests per minute per IP', async () => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' });
    const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'x-forwarded-for': '10.0.1.3' };
    const statuses: number[] = [];
    for (let i = 0; i < 61; i++) statuses.push((await POST(new Request(`${ORIGIN}/api/mcp`, { method: 'POST', headers, body }))).status);
    expect(statuses.slice(0, 60).every((s) => s !== 429)).toBe(true);
    expect(statuses[60]).toBe(429);
  });

  it('review M3: a JSON-RPC batch is refused with a JSON-RPC error and runs nothing', async () => {
    const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'x-forwarded-for': '10.0.1.4' };
    const call = (id: number) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'export_fda_sheet', arguments: { tlc: SCENARIO_TLC, format: 'csv' } } });
    const res = await POST(new Request(`${ORIGIN}/api/mcp`, { method: 'POST', headers, body: JSON.stringify([call(1), call(2), call(3)]) }));
    expect(res.status).toBe(400);
    const body = (await res.json()) as { jsonrpc: string; id: unknown; error: { code: number; message: string } };
    expect(body).toMatchObject({ jsonrpc: '2.0', id: null, error: { code: -32600 } });
    expect(body.error.message).toMatch(/batch/i);
    // positive control: the same message sent alone is answered
    const one = await POST(new Request(`${ORIGIN}/api/mcp`, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'ping' }) }));
    expect(one.status).toBe(200);
  });

  it('review M3: request bodies over 1 MB are refused (413), with or without Content-Length', async () => {
    const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'x-forwarded-for': '10.0.1.5' };
    const big = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { pad: 'x'.repeat(1024 * 1024) } });
    expect((await POST(new Request(`${ORIGIN}/api/mcp`, { method: 'POST', headers, body: big }))).status).toBe(413);
    const bytes = new TextEncoder().encode(big);
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < bytes.length; i += 64 * 1024) c.enqueue(bytes.slice(i, i + 64 * 1024));
        c.close();
      },
    });
    const chunked = new Request(`${ORIGIN}/api/mcp`, { method: 'POST', headers, body: stream, duplex: 'half' } as RequestInit);
    expect((await POST(chunked)).status).toBe(413);
  });

  it('review M3: invalid JSON is a JSON-RPC parse error', async () => {
    const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'x-forwarded-for': '10.0.1.6' };
    const res = await POST(new Request(`${ORIGIN}/api/mcp`, { method: 'POST', headers, body: '{"jsonrpc":' }));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { code: number } }).error.code).toBe(-32700);
  });

  it('GET and DELETE answer 405 (no sessions, no standalone stream)', async () => {
    expect(GET().status).toBe(405);
    expect(DELETE().headers.get('Allow')).toBe('POST');
  });
});

describe('export links use the public origin', () => {
  it('prefers RENDER_EXTERNAL_URL over the internal request origin', async () => {
    const before = process.env.RENDER_EXTERNAL_URL;
    process.env.RENDER_EXTERNAL_URL = 'https://lot-zero.example';
    try {
      const res = await POST(
        new Request('http://localhost:10000/api/mcp', {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'export_fda_sheet', arguments: { tlc: 'TLC-ROM-0412', format: 'csv' } } }),
        }),
      );
      const text = await res.text();
      expect(text).toContain('https://lot-zero.example/api/export/fda');
      expect(text).not.toContain('localhost:10000');
    } finally {
      if (before === undefined) delete process.env.RENDER_EXTERNAL_URL;
      else process.env.RENDER_EXTERNAL_URL = before;
    }
  });
});
