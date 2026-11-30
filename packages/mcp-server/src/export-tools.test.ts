// Adapter logic of the export tools with the @lotzero/export serializers replaced by fakes (server.test.ts runs
// the real package); scopeEvents stays real.
import { describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { getSeedDataset, SCENARIO_TLC } from '@lotzero/seed';
import { buildGraph, trace } from '@lotzero/trace';
import { holdLists } from '@lotzero/export';
import { createLotzeroServer, EpcisResult, FdaSheetResult, HoldListsResult } from './index';

vi.mock('@lotzero/export', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@lotzero/export')>()),
  buildRows: (t: { lots: { tlc: string }[] }) => t.lots.map((l, i) => ({ 'Traceability Lot Code': l.tlc, n: String(i) })),
  toCsv: (rows: unknown[]) => `header\r\n${rows.map(() => 'row').join('\r\n')}`,
  toXlsx: async () => new Uint8Array([0x50, 0x4b, 3, 4]),
  toEpcis: (events: unknown[]) => ({ '@context': ['https://ref.gs1.org/standards/epcis/epcis-context.jsonld'], n: events.length }),
  scopeShrink: () => ({ ok: false, error: { code: 'NOT_FOUND', message: 'fake' } }),
}));

async function call(name: string, args: Record<string, unknown>, exportBaseUrl?: string) {
  const server = createLotzeroServer({ getDataset: getSeedDataset, ...(exportBaseUrl ? { exportBaseUrl } : {}) });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0.0.0' });
  await Promise.all([server.connect(a), client.connect(b)]);
  const r = await client.callTool({ name, arguments: args });
  await client.close();
  return r;
}

describe('export tool adapters (export package faked)', () => {
  const g = buildGraph(getSeedDataset());
  const engine = trace(g, SCENARIO_TLC, 'both');
  if (!engine.ok) throw new Error('engine trace failed');
  const lots = engine.value.lots;

  it('FX-10: export_fda_sheet passes the full trace to buildRows and reports rows, bytes, name and preview', async () => {
    const out = FdaSheetResult.parse((await call('export_fda_sheet', { tlc: SCENARIO_TLC, format: 'xlsx' }, 'http://localhost:3412')).structuredContent);
    expect(out.rowCount).toBe(lots.length);
    expect(out.preview).toHaveLength(Math.min(5, lots.length));
    expect(out.byteLength).toBe(4);
    expect(out.url).toBe(`http://localhost:3412/api/export/fda?tlc=${SCENARIO_TLC}&format=xlsx`);
    expect(out.fileName).toMatch(/^lotzero_fda_TLC-ROM-0412_\d{8}T\d{6}Z\.xlsx$/);
  });

  it('FX-10: no exportBaseUrl means no url; the CSV byte length is reported', async () => {
    const out = FdaSheetResult.parse((await call('export_fda_sheet', { tlc: SCENARIO_TLC, format: 'csv' })).structuredContent);
    expect(out.url).toBeUndefined();
    expect(out.byteLength).toBe(new TextEncoder().encode(`header\r\n${lots.map(() => 'row').join('\r\n')}`).byteLength);
  });

  it('FX-10: characters outside [A-Za-z0-9._-] in a TLC become _ in the file name', async () => {
    const seed = getSeedDataset();
    const ds = { ...seed, lots: [...seed.lots, { tenantId: 'demo', tlc: 'TLC/ODD 1', productName: 'Odd lot', isOrphan: false }] };
    const server = createLotzeroServer({ getDataset: () => ds });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '0.0.0' });
    await Promise.all([server.connect(a), client.connect(b)]);
    const out = FdaSheetResult.parse((await client.callTool({ name: 'export_fda_sheet', arguments: { tlc: 'TLC/ODD 1', format: 'csv' } })).structuredContent);
    await client.close();
    expect(out.fileName).toMatch(/^lotzero_fda_TLC_ODD_1_\d{8}T\d{6}Z\.csv$/);
  });

  it('FX-10: export_epcis hands toEpcis each event of the traced lots once', async () => {
    const out = EpcisResult.parse((await call('export_epcis', { tlc: SCENARIO_TLC })).structuredContent);
    const ids = new Set(lots.flatMap((l) => (g.eventsByTlc.get(l.tlc) ?? []).map((e) => e.id)));
    expect(out.eventCount).toBe(ids.size);
    expect(out.document.n).toBe(ids.size);
  });

  it('FX-10: an engine Result error becomes an isError result with code', async () => {
    const r = await call('scope_shrink', { tlc: SCENARIO_TLC });
    expect(r.isError).toBe(true);
    expect(r._meta).toEqual({ code: 'NOT_FOUND' });
  });
});

describe('hold_lists tool (RA-R6)', () => {
  const g = buildGraph(getSeedDataset());
  const engine = trace(g, SCENARIO_TLC, 'both');
  if (!engine.ok) throw new Error('engine trace failed');
  const expected = holdLists(engine.value, g.dataset);

  it.each(['csv', 'html'] as const)('RA-R6.2: format %s parses with HoldListsResult; 27 locations; preview is the first 5 lists in order', async (format) => {
    const out = HoldListsResult.parse((await call('hold_lists', { tlc: SCENARIO_TLC, format })).structuredContent);
    expect(out.locationCount).toBe(27);
    expect(out.format).toBe(format);
    expect(out.byteLength).toBeGreaterThan(0);
    expect(out.fileName).toMatch(new RegExp(`^lotzero_holds_TLC-ROM-0412_\\d{8}T\\d{6}Z\\.${format}$`));
    expect(out.preview).toHaveLength(5);
    expect(out.preview).toEqual(expected.slice(0, 5).map((l) => ({ name: l.name, type: l.type, lineCount: l.lines.length })));
  });

  it('RA-R6.3: the URL carries tlc and format when a base URL is set, and is absent otherwise', async () => {
    const withUrl = HoldListsResult.parse((await call('hold_lists', { tlc: SCENARIO_TLC, format: 'html' }, 'http://localhost:3412')).structuredContent);
    expect(withUrl.url).toBe(`http://localhost:3412/api/export/holds?tlc=${SCENARIO_TLC}&format=html`);
    expect(HoldListsResult.parse((await call('hold_lists', { tlc: SCENARIO_TLC, format: 'csv' })).structuredContent).url).toBeUndefined();
  });

  it('RA-R6.5: read-only annotations', async () => {
    const server = createLotzeroServer({ getDataset: getSeedDataset });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '0.0.0' });
    await Promise.all([server.connect(a), client.connect(b)]);
    const tool = (await client.listTools()).tools.find((x) => x.name === 'hold_lists');
    await client.close();
    expect(tool?.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
  });

  it('RA-R6.4: an unknown TLC is an isError result with code NOT_FOUND', async () => {
    const r = await call('hold_lists', { tlc: 'TLC-GDK-0999', format: 'csv' });
    expect(r.isError).toBe(true);
    expect(r._meta).toEqual({ code: 'NOT_FOUND' });
  });

  it('RA-R6.1: an invalid format is rejected', async () => {
    const r = await call('hold_lists', { tlc: SCENARIO_TLC, format: 'xlsx' }).catch(() => ({ isError: true }));
    expect(r.isError).toBe(true);
  });
});
