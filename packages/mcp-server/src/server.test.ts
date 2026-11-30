import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Ack997Download, RadarResponse, ScopeResult } from '@lotzero/core';
import { getSeedDataset, SCENARIO_TLC } from '@lotzero/seed';
import { buildGraph, dataGaps, trace } from '@lotzero/trace';
import { buildRows, scopeShrink } from '@lotzero/export';
import { clearCache } from '@lotzero/radar';
import { createLotzeroServer, DataGapsResult, EpcisResult, FdaSheetResult, IngestEdiResult, TOOL_NAMES, TraceSummary, type LotzeroServerOpts } from './index';

async function connect(opts: LotzeroServerOpts): Promise<Client> {
  const server = createLotzeroServer(opts);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0.0.0' });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

const text = (r: unknown) => ((r as { content?: { text?: string }[] }).content ?? []).map((c) => c.text ?? '').join('');

describe('lotzero-mcp tools (in-memory client)', () => {
  const ds = getSeedDataset();
  const g = buildGraph(ds);
  let client: Client;
  beforeAll(async () => {
    client = await connect({ getDataset: () => ds, exportBaseUrl: 'https://lotzero.test/' });
  });
  afterAll(async () => {
    await client.close();
  });

  it('GC-R6: lists the eight tools with input schemas', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...TOOL_NAMES].sort());
    const traceTool = tools.find((t) => t.name === 'trace_lot');
    expect(traceTool?.inputSchema.required).toEqual(['tlc']);
    expect(Object.keys(traceTool?.inputSchema.properties ?? {})).toEqual(['tlc', 'direction']);
    expect(traceTool?.outputSchema).toBeDefined();
  });

  it('TE-R1, TE-R2: trace_lot returns the engine trace without map nodes/edges', async () => {
    const r = await client.callTool({ name: 'trace_lot', arguments: { tlc: SCENARIO_TLC } });
    expect(r.isError).toBeFalsy();
    const s = TraceSummary.strict().parse(r.structuredContent);
    const engine = trace(g, SCENARIO_TLC, 'both');
    if (!engine.ok) throw new Error('engine trace failed');
    expect(s.direction).toBe('both');
    expect(s.lots).toEqual(engine.value.lots);
    expect(s.locations).toEqual(engine.value.locations);
    expect(s.massBalance).toEqual(engine.value.massBalance);
    expect(s.lots.length).toBeGreaterThan(1);
    expect(JSON.parse(text(r))).toEqual(r.structuredContent);
  });

  it('TE-R4: trace_lot on an unknown TLC is an isError result with the engine message', async () => {
    const r = await client.callTool({ name: 'trace_lot', arguments: { tlc: 'TLC-NOPE-0000' } });
    expect(r.isError).toBe(true);
    expect(text(r)).toBe('No lot or event references TLC TLC-NOPE-0000');
    expect(r._meta).toEqual({ code: 'NOT_FOUND' });
  });

  it('TE-R4: export tools on an unknown TLC are isError results with code NOT_FOUND', async () => {
    for (const [name, args] of [['export_fda_sheet', { format: 'csv' }], ['export_epcis', {}], ['scope_shrink', {}]] as const) {
      const r = await client.callTool({ name, arguments: { tlc: 'TLC-NOPE-0000', ...args } });
      expect(r.isError, name).toBe(true);
      expect(r._meta, name).toEqual({ code: 'NOT_FOUND' });
    }
  });

  it('FX-10: inputs are validated by the Zod schemas', async () => {
    const r = await client.callTool({ name: 'trace_lot', arguments: { tlc: SCENARIO_TLC, direction: 'sideways' } });
    expect(r.isError).toBe(true);
    expect(text(r)).toMatch(/Input validation error/);
    const s = await client.callTool({ name: 'scope_shrink', arguments: { tlc: SCENARIO_TLC, windowDays: 99 } });
    expect(s.isError).toBe(true);
  });

  it('GC-8: list_data_gaps returns the engine gaps, optionally per partner', async () => {
    const all = DataGapsResult.parse((await client.callTool({ name: 'list_data_gaps', arguments: {} })).structuredContent);
    expect(all.count).toBe(dataGaps(ds).length);
    expect(all.count).toBeGreaterThan(0);
    const fern = DataGapsResult.parse((await client.callTool({ name: 'list_data_gaps', arguments: { partnerId: 'tp-fernhollow-root-co' } })).structuredContent);
    expect(fern.gaps).toEqual(dataGaps(ds, 'tp-fernhollow-root-co'));
    expect(fern.count).toBeGreaterThan(0);
    expect(fern.gaps.every((x) => x.kind === 'no_upstream_events')).toBe(true);
  });

  it('EDI-9: ingest_edi previews the sample 856 as canonical events and stores nothing', async () => {
    const r = await client.callTool({ name: 'ingest_edi', arguments: { content: readFileSync('samples/asn_856_synthetic.edi', 'utf8') } });
    expect(r.isError).toBeFalsy();
    const out = IngestEdiResult.parse(r.structuredContent);
    expect(out.kind).toBe('856');
    expect(out.persisted).toBe(false);
    expect(out.events.length).toBeGreaterThan(0);
    expect(out.events.every((e) => e.sourceFormat === 'x12')).toBe(true);
    expect(ds.events.some((e) => e.tenantId === 'mcp_preview')).toBe(false);
    // ACK-R2.4, R5.3: draft 997, control numbers from the received ISA13; returned, not sent
    expect(out.ack997).toMatchObject({ fileName: 'ack_997_000000412.edi', status: 'A' });
    expect(out.ack997?.text).toMatch(/^ISA\*.*\*000000412\*0\*T\*>~\nGS\*FA\*NORTHGATEDC\*HOLLOWCREEK\*\d{8}\*\d{4}\*412\*/);
    expect(out.ack997?.text).toContain('AK2*856*0001~\nAK5*A~');
  });

  it('EDI-9, ACK-R3.2: ingest_edi drafts an E 997 when a set carries warnings', async () => {
    const sample = readFileSync('samples/asn_856_synthetic.edi', 'utf8');
    const noisy = sample.replace('CTT*5~', 'ZZZ*mystery*1~\nCTT*5~').replace('SE*31*', 'SE*32*');
    const out = IngestEdiResult.parse((await client.callTool({ name: 'ingest_edi', arguments: { content: noisy } })).structuredContent);
    expect(out.ack997?.status).toBe('E');
  });

  it('EDI-9, ACK-R3.4: a parse error inside the set returns the rejecting draft 997 in _meta', async () => {
    const sample = readFileSync('samples/asn_856_synthetic.edi', 'utf8');
    const r = await client.callTool({ name: 'ingest_edi', arguments: { content: sample.replace('HL*4*2*I', 'HL*4*9*I') } });
    expect(r.isError).toBe(true);
    const meta = r._meta as { parseError: { code: string }; ack997: unknown };
    expect(meta.parseError.code).toBe('HL_PARENT_MISSING');
    const ack = Ack997Download.parse(meta.ack997);
    expect(ack.status).toBe('R');
    expect(ack.text).toContain('AK5*R*5~');
  });

  it('EDI-9: ingest_edi maps an 850 to reference documents with no events', async () => {
    const sample = readFileSync('samples/asn_856_synthetic.edi', 'utf8');
    const po =
      sample.split('\n').slice(0, 2).join('\n') +
      '\nST*850*0001~\nBEG*00*SA*PO-NG-551207**20261120~\nPO1*1*120*CA*10.5*PE*UP*099990004120~\nCTT*1~\nSE*5*0001~\nGE*1*412~\nIEA*1*000000412~\n';
    const r = await client.callTool({ name: 'ingest_edi', arguments: { content: po } });
    expect(r.isError, text(r)).toBeFalsy();
    const out = IngestEdiResult.parse(r.structuredContent);
    expect(out.kind).toBe('850');
    expect(out.events).toEqual([]);
    expect(out.referenceDocuments).toMatchObject([{ type: 'PO', number: 'PO-NG-551207' }]);
    expect(out.ack997?.text).toContain('AK2*850*0001~');
  });

  it('EDI-9: ingest_edi returns the ParseError for a broken interchange', async () => {
    const r = await client.callTool({ name: 'ingest_edi', arguments: { content: 'ISA*00*not an interchange' } });
    expect(r.isError).toBe(true);
    const meta = r._meta as { parseError: { code: string; segmentIndex: number } };
    expect(meta.parseError.code).toBe('ISA_TOO_SHORT');
    expect(text(r)).toContain('ISA_TOO_SHORT at segment 0');
    expect(r._meta).not.toHaveProperty('ack997'); // ACK-R1.5: nobody to address it to
  });

  it('EDI-9: ingest_edi returns the first 100 warnings and the total count', async () => {
    const sample = readFileSync('samples/asn_856_synthetic.edi', 'utf8');
    const noisy = sample.replace('HL*1**S~', `HL*1**S~\n${'ZZZ*1~\n'.repeat(250)}`);
    const r = await client.callTool({ name: 'ingest_edi', arguments: { content: noisy } });
    expect(r.isError, text(r)).toBeFalsy();
    const out = IngestEdiResult.parse(r.structuredContent);
    expect(out.warningCount).toBe(251); // 250 unknown segments + the SE count mismatch they cause
    expect(out.warnings).toHaveLength(100);
    expect(out.warnings.filter((w) => w.code === 'UNKNOWN_SEGMENT')).toHaveLength(99);
    expect(out.events.length).toBeGreaterThan(0); // still mapped
  });

  it('EDI-9: ingest_edi surfaces the parser TOO_LARGE error as an isError result', async () => {
    const sample = readFileSync('samples/asn_856_synthetic.edi', 'utf8');
    const huge = sample.replace('HL*1**S~', `HL*1**S~${'ZZZ*1~'.repeat(50_001)}`);
    const r = await client.callTool({ name: 'ingest_edi', arguments: { content: huge } });
    expect(r.isError).toBe(true);
    expect((r._meta as { parseError: { code: string } }).parseError.code).toBe('TOO_LARGE');
    expect(text(r)).toMatch(/^TOO_LARGE at segment \d+: /);
  });

  it('RR-R5.2: openfda_search exposes the radar response', async () => {
    clearCache();
    const report = {
      recall_number: 'F-0001-2027',
      recalling_firm: 'Marrow Field',
      product_description: 'Romaine lettuce, whole head',
      reason_for_recall: 'Synthetic test record',
      classification: 'Class II',
      report_date: '20261120',
    };
    const fetchStub = (async () => Response.json({ results: [report] })) as unknown as typeof fetch;
    const c = await connect({ getDataset: () => ds, fetch: fetchStub });
    const r = await c.callTool({ name: 'openfda_search', arguments: { since: '20261101', query: 'romaine' } });
    await c.close();
    expect(r.isError).toBeFalsy();
    const out = RadarResponse.parse(r.structuredContent);
    expect(out.source).toBe('live');
    expect([...out.matches.map((m) => m.report.recallNumber), ...out.others.map((o) => o.recallNumber)]).toEqual(['F-0001-2027']);
    clearCache();
  });

  // The tools below call the real @lotzero/export.
  it('FX-10: export_fda_sheet row count equals the export package rows for the full trace', async () => {
    const engine = trace(g, SCENARIO_TLC, 'both');
    if (!engine.ok) throw new Error('engine trace failed');
    const expected = buildRows(engine.value, g.dataset);
    for (const format of ['csv', 'xlsx'] as const) {
      const r = await client.callTool({ name: 'export_fda_sheet', arguments: { tlc: SCENARIO_TLC, format } });
      expect(r.isError, text(r)).toBeFalsy();
      const out = FdaSheetResult.parse(r.structuredContent);
      expect(out.rowCount).toBe(expected.length);
      expect(out.rowCount).toBeGreaterThan(0);
      expect(out.preview).toEqual(expected.slice(0, 5));
      expect(out.fileName).toMatch(new RegExp(`^lotzero_fda_${SCENARIO_TLC}_\\d{8}T\\d{6}Z\\.${format}$`));
      expect(out.url).toBe(`https://lotzero.test/api/export/fda?tlc=${SCENARIO_TLC}&format=${format}`);
      expect(out.byteLength).toBeGreaterThan(0);
    }
  });

  it('FXT-R8.1, FXT-R8.2, FXT-R8.3: export_fda_sheet format fda-template returns the template workbook with the sortable row count', async () => {
    const engine = trace(g, SCENARIO_TLC, 'both');
    if (!engine.ok) throw new Error('engine trace failed');
    const expected = buildRows(engine.value, g.dataset);
    const r = await client.callTool({ name: 'export_fda_sheet', arguments: { tlc: SCENARIO_TLC, format: 'fda-template' } });
    expect(r.isError, text(r)).toBeFalsy();
    const out = FdaSheetResult.parse(r.structuredContent);
    expect(out.format).toBe('fda-template');
    expect(out.rowCount).toBe(expected.length);
    expect(out.preview).toEqual(expected.slice(0, 5));
    expect(out.fileName).toMatch(new RegExp(`^lotzero_fda-template_${SCENARIO_TLC}_\\d{8}T\\d{6}Z\\.xlsx$`));
    expect(out.url).toBe(`https://lotzero.test/api/export/fda?tlc=${SCENARIO_TLC}&format=fda-template`);
    expect(out.byteLength).toBeGreaterThan(0);
  });

  it('FXT-R8.1, FXT-R8.4: export_fda_sheet lists fda-template, stays read-only and rejects other formats', async () => {
    const { tools } = await client.listTools();
    const tool = tools.find((t) => t.name === 'export_fda_sheet');
    expect((tool?.inputSchema.properties?.format as { enum?: string[] } | undefined)?.enum).toEqual(['csv', 'xlsx', 'fda-template']);
    expect(tool?.annotations?.readOnlyHint).toBe(true);
    const bad = await client.callTool({ name: 'export_fda_sheet', arguments: { tlc: SCENARIO_TLC, format: 'pdf' } });
    expect(bad.isError).toBe(true);
    expect(text(bad)).toMatch(/Input validation error/);
  });

  it('FX-10: export_epcis covers every event of the traced lots', async () => {
    const r = await client.callTool({ name: 'export_epcis', arguments: { tlc: SCENARIO_TLC } });
    expect(r.isError, text(r)).toBeFalsy();
    const out = EpcisResult.parse(r.structuredContent);
    const engine = trace(g, SCENARIO_TLC, 'both');
    if (!engine.ok) throw new Error('engine trace failed');
    const ids = new Set(engine.value.lots.flatMap((l) => (g.eventsByTlc.get(l.tlc) ?? []).map((e) => e.id)));
    expect(out.eventCount).toBe(ids.size);
    expect(out.document['@context']).toBeDefined();
  });

  it('FX-R6: scope_shrink returns the export package scope', async () => {
    const r = await client.callTool({ name: 'scope_shrink', arguments: { tlc: SCENARIO_TLC } });
    expect(r.isError, text(r)).toBeFalsy();
    const expected = scopeShrink(g, SCENARIO_TLC, 3);
    if (!expected.ok) throw new Error('scope failed');
    expect(ScopeResult.parse(r.structuredContent)).toEqual(expected.value);
  });
});
