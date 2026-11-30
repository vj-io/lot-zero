// lotzero-mcp (docs/ARCHITECTURE.md "MCP server"): one server, three consumers — Kiro (stdio, src/bin.ts),
// the web app's Ghost Crew (in-memory) and the Crew app (Streamable HTTP, apps/web/app/api/mcp). GC-R6, FX-10.
// Thin adapter: every answer comes from the engine packages; tools are read-only except in-memory export generation.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import {
  Ack997Download,
  CanonicalEvent,
  DataGap,
  Location,
  RadarResponse,
  ScopeResult,
  Tlc,
  TraceDirection,
  TraceResult,
  type Dataset,
  type Result,
} from '@lotzero/core';
import { buildGraph, dataGaps, dataGapsForPartner, trace, type LotGraph } from '@lotzero/trace';
import {
  buildRows,
  buildTemplateSheets,
  holdLists,
  scopeEvents,
  scopeShrink,
  toCsv,
  toEpcis,
  toHoldListsCsv,
  toHoldListsHtml,
  toTemplateXlsx,
  toXlsx,
} from '@lotzero/export';
import { searchRadar } from '@lotzero/radar';
import { asnToEvents, draftAck997, parseX12, type ParseError, type X12Document, type X12Warning } from '@lotzero/x12';

export interface LotzeroServerOpts {
  getDataset: () => Dataset;
  /** origin of the web app, e.g. https://lotzero.example; export results then carry a download URL */
  exportBaseUrl?: string;
  /** used by openfda_search (tests inject a stub) */
  fetch?: typeof fetch;
}

export const TOOL_NAMES = ['trace_lot', 'export_fda_sheet', 'export_epcis', 'openfda_search', 'ingest_edi', 'scope_shrink', 'list_data_gaps', 'hold_lists'] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

/** `trace_lot` output: the engine's TraceResult without the map nodes/edges. */
export const TraceSummary = TraceResult.omit({ nodes: true, edges: true });
export type TraceSummary = z.infer<typeof TraceSummary>;

export const FdaSheetResult = z.object({
  tlc: z.string(),
  format: z.enum(['csv', 'xlsx', 'fda-template']),
  rowCount: z.number().int().nonnegative(),
  generationMs: z.number().nonnegative(),
  fileName: z.string(),
  byteLength: z.number().int().nonnegative(),
  url: z.string().optional(),
  /** first 5 rows */
  preview: z.array(z.record(z.string(), z.string())),
});
export type FdaSheetResult = z.infer<typeof FdaSheetResult>;

export const EpcisResult = z.object({
  tlc: z.string(),
  eventCount: z.number().int().nonnegative(),
  generationMs: z.number().nonnegative(),
  fileName: z.string(),
  url: z.string().optional(),
  document: z.record(z.string(), z.unknown()),
});
export type EpcisResult = z.infer<typeof EpcisResult>;

export const HoldListsResult = z.object({
  tlc: z.string(),
  format: z.enum(['csv', 'html']),
  locationCount: z.number().int().nonnegative(),
  generationMs: z.number().nonnegative(),
  fileName: z.string(),
  byteLength: z.number().int().nonnegative(),
  url: z.string().optional(),
  /** first 5 Hold Lists */
  preview: z.array(z.object({ name: z.string(), type: z.enum(['dc', 'store']), lineCount: z.number().int().nonnegative() })),
});
export type HoldListsResult = z.infer<typeof HoldListsResult>;

export const DataGapsResult = z.object({ count: z.number().int().nonnegative(), gaps: z.array(DataGap) });
export type DataGapsResult = z.infer<typeof DataGapsResult>;

const X12WarningOut = z.object({ code: z.string(), message: z.string(), segmentIndex: z.number().optional() });
export const IngestEdiResult = z.object({
  kind: z.enum(['856', '850']),
  events: z.array(CanonicalEvent),
  newLocations: z.array(Location),
  referenceDocuments: z.array(z.record(z.string(), z.unknown())),
  /** the first MAX_WARNINGS warnings */
  warnings: z.array(X12WarningOut),
  /** every warning, including those not returned */
  warningCount: z.number().int().nonnegative(),
  /** always false: a preview, nothing is stored */
  persisted: z.literal(false),
  /** draft X12 997 acknowledgment for the user to send; absent when the interchange cannot be addressed. Nothing is sent. */
  ack997: Ack997Download.optional(),
});
export type IngestEdiResult = z.infer<typeof IngestEdiResult>;

const MAX_EDI_CHARS = 5 * 1024 * 1024; // .kiro/steering/security.md upload limit
/** one warning per unknown segment adds up fast; same cap as POST /api/ingest/x12 */
const MAX_WARNINGS = 100;
const capped = <W>(warnings: W[]) => ({ warnings: warnings.slice(0, MAX_WARNINGS), warningCount: warnings.length });
const PREVIEW_TENANT = 'mcp_preview';

/**
 * Same rule as POST /api/ingest/x12: control numbers from the received ISA13 (`ack997ControlNumbers`), date and time
 * from this call's clock in UTC. Returned, never sent (.kiro/steering/security.md: no tool contacts third parties).
 */
function ack997(content: string, parse: Result<X12Document, ParseError>, extraWarnings: readonly X12Warning[] = []): { ack997?: Ack997Download } {
  const r = draftAck997(content, parse, extraWarnings, new Date());
  return r.ok ? { ack997: { fileName: r.value.fileName, text: r.value.text, status: r.value.status } } : {};
}

// Graph per dataset object (the seed's is built once; a merged session dataset gets its own).
const graphs = new WeakMap<Dataset, LotGraph>();
function graphOf(ds: Dataset): LotGraph {
  let g = graphs.get(ds);
  if (!g) graphs.set(ds, (g = buildGraph(ds)));
  return g;
}

const ok = (value: Record<string, unknown>): CallToolResult => ({ content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value });
/**
 * Errors carry the engine's message; details (e.g. `code: 'NOT_FOUND'`, a ParseError) go in `_meta`, because MCP
 * clients validate an error's structuredContent against the tool's outputSchema too.
 */
const fail = (message: string, meta?: Record<string, unknown>): CallToolResult => ({
  content: [{ type: 'text', text: message }],
  isError: true,
  ...(meta ? { _meta: meta } : {}),
});

const ms = (t0: number) => Math.round((performance.now() - t0) * 100) / 100;
/** 2026-11-30T12:00:05.123Z -> 20261130T120005Z */
const stamp = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d+/, '');
const safeName = (tlc: string) => tlc.replace(/[^A-Za-z0-9._-]/g, '_');

export function createLotzeroServer(opts: LotzeroServerOpts): McpServer {
  const server = new McpServer(
    { name: 'lotzero-mcp', version: '0.1.0' },
    { instructions: 'LOT ZERO food traceability tools over synthetic demo data. The trace engine is the source of truth for every lot, location and count.' },
  );
  const url = (path: string, params: Record<string, string>) =>
    opts.exportBaseUrl ? `${opts.exportBaseUrl.replace(/\/$/, '')}${path}?${new URLSearchParams(params).toString()}` : undefined;
  const readOnly = { readOnlyHint: true, destructiveHint: false } as const;

  server.registerTool(
    'trace_lot',
    {
      description: 'Trace a lot (TLC) backward to its sources and/or forward to every lot and location it reached. Returns lots, locations, mass-balance rows, truncation flag and the engine time in ms.',
      inputSchema: { tlc: Tlc, direction: TraceDirection.default('both') },
      outputSchema: TraceSummary,
      annotations: readOnly,
    },
    ({ tlc, direction }) => {
      const g = graphOf(opts.getDataset());
      const t0 = performance.now();
      const r = trace(g, tlc, direction);
      const durationMs = ms(t0);
      if (!r.ok) return fail(r.error.message, { code: r.error.code });
      const { rootTlc, lots, locations, massBalance, truncated } = r.value;
      return ok({ rootTlc, direction: r.value.direction, lots, locations, massBalance, truncated, durationMs } satisfies TraceSummary);
    },
  );

  server.registerTool(
    'export_fda_sheet',
    {
      description:
        "Generate the FDA FSMA 204 sortable spreadsheet for the full back-and-forward trace of a TLC: 'csv' or 'xlsx' (one sheet with a CTE column), or 'fda-template' (XLSX in FDA's illustrative template layout, one tab per CTE with FDA's column names). Returns row count, generation time, file name, a download URL when the web app is known, and the first 5 sortable rows.",
      inputSchema: { tlc: Tlc, format: z.enum(['csv', 'xlsx', 'fda-template']) },
      outputSchema: FdaSheetResult,
      annotations: readOnly,
    },
    async ({ tlc, format }) => {
      const g = graphOf(opts.getDataset());
      const t0 = performance.now();
      const t = trace(g, tlc, 'both');
      if (!t.ok) return fail(t.error.message, { code: t.error.code });
      const rows = buildRows(t.value, g.dataset);
      const generatedAt = new Date().toISOString();
      const scope = `Full back-and-forward trace of ${tlc}: ${t.value.lots.length} lots`;
      if (format === 'fda-template') {
        const sheets = buildTemplateSheets(t.value, g.dataset);
        const r = await toTemplateXlsx(sheets, { tlc, direction: 'both', lotCount: t.value.lots.length, scope, generatedAt });
        if (!r.ok) return fail(r.error.message, { code: r.error.code });
        const link = url('/api/export/fda', { tlc, format });
        return ok({
          tlc,
          format,
          rowCount: sheets.reduce((n, s) => n + s.rows.length, 0),
          generationMs: ms(t0),
          fileName: `lotzero_fda-template_${safeName(tlc)}_${stamp(generatedAt)}.xlsx`,
          byteLength: r.value.byteLength,
          ...(link ? { url: link } : {}),
          preview: rows.slice(0, 5),
        } satisfies FdaSheetResult);
      }
      const bytes =
        format === 'csv'
          ? new TextEncoder().encode(toCsv(rows))
          : await toXlsx(rows, { tlc, generatedAt, rowCount: rows.length, scope });
      const generationMs = ms(t0);
      const link = url('/api/export/fda', { tlc, format });
      return ok({
        tlc,
        format,
        rowCount: rows.length,
        generationMs,
        fileName: `lotzero_fda_${safeName(tlc)}_${stamp(generatedAt)}.${format}`,
        byteLength: bytes.byteLength,
        ...(link ? { url: link } : {}),
        preview: rows.slice(0, 5),
      } satisfies FdaSheetResult);
    },
  );

  server.registerTool(
    'export_epcis',
    {
      description: 'Generate a GS1 EPCIS 2.0 JSON-LD document of every event touching the full back-and-forward trace of a TLC.',
      inputSchema: { tlc: Tlc },
      outputSchema: EpcisResult,
      annotations: readOnly,
    },
    ({ tlc }) => {
      const g = graphOf(opts.getDataset());
      const t0 = performance.now();
      const t = trace(g, tlc, 'both');
      if (!t.ok) return fail(t.error.message, { code: t.error.code });
      const events = scopeEvents(t.value, g.dataset);
      const document = toEpcis(events, g.dataset);
      const generationMs = ms(t0);
      const link = url('/api/export/epcis', { tlc });
      return ok({
        tlc,
        eventCount: events.length,
        generationMs,
        fileName: `lotzero_epcis_${safeName(tlc)}_${stamp(new Date().toISOString())}.jsonld`,
        ...(link ? { url: link } : {}),
        document,
      } satisfies EpcisResult);
    },
  );

  server.registerTool(
    'openfda_search',
    {
      description: 'Search openFDA food enforcement reports since a date (YYYYMMDD), optionally filtered by words, and match them against this tenant\'s partners and products. `source` says whether data is live, cached or the bundled sample.',
      inputSchema: { since: z.string().regex(/^\d{8}$/, 'since must be YYYYMMDD'), query: z.string().max(200).optional() },
      outputSchema: RadarResponse,
      annotations: { ...readOnly, openWorldHint: true },
    },
    async ({ since, query }) => {
      const r = await searchRadar({ since, dataset: opts.getDataset(), ...(query ? { query } : {}), ...(opts.fetch ? { fetch: opts.fetch } : {}) });
      if (!r.ok) return fail(`${r.error.message}. No cached reports yet, try again.`);
      return ok(r.value);
    },
  );

  server.registerTool(
    'ingest_edi',
    {
      description:
        'Parse an X12 856 (ASN) or 850 (PO) interchange into canonical traceability events. Preview only: nothing is stored. Also returns `ack997`, a draft X12 997 acknowledgment (status A accepted, E accepted with errors, R rejected, P partial) that is never sent. Parse failures return the ParseError with its segment index, and the rejecting draft 997 in `_meta.ack997`.',
      inputSchema: { content: z.string().min(1).max(MAX_EDI_CHARS) },
      outputSchema: IngestEdiResult,
      annotations: readOnly,
    },
    ({ content }) => {
      const doc = parseX12(content);
      if (!doc.ok) return fail(`${doc.error.code} at segment ${doc.error.segmentIndex}: ${doc.error.message}`, { parseError: { ...doc.error }, ...ack997(content, doc) });
      if (doc.value.kind === '850') {
        const { po } = doc.value;
        return ok({
          kind: '850',
          events: [],
          newLocations: [],
          referenceDocuments: [{ type: 'PO', number: po.poNumber, date: po.date, lines: po.lines }],
          ...capped(doc.value.warnings),
          persisted: false,
          ...ack997(content, doc),
        } satisfies IngestEdiResult);
      }
      const ds = opts.getDataset();
      const mapped = asnToEvents(doc.value.asn, { tenantId: PREVIEW_TENANT, fileName: 'mcp-input.edi', locations: ds.locations, products: ds.products, lots: ds.lots });
      return ok({
        kind: '856',
        events: mapped.events,
        newLocations: mapped.newLocations,
        referenceDocuments: [],
        ...capped([...doc.value.warnings, ...mapped.warnings]),
        persisted: false,
        ...ack997(content, doc, mapped.warnings),
      } satisfies IngestEdiResult);
    },
  );

  server.registerTool(
    'scope_shrink',
    {
      description: 'Compare a lot-level recall of a TLC (forward trace) with a naive SKU/date-range recall (same SKUs within ±windowDays): pounds and stores of each, and the percentage saved.',
      inputSchema: { tlc: Tlc, windowDays: z.number().int().min(0).max(30).default(3) },
      outputSchema: ScopeResult,
      annotations: readOnly,
    },
    ({ tlc, windowDays }) => {
      const r = scopeShrink(graphOf(opts.getDataset()), tlc, windowDays);
      if (!r.ok) return fail(r.error.message, { code: r.error.code });
      return ok(r.value);
    },
  );

  server.registerTool(
    'list_data_gaps',
    {
      description: 'List data gaps: orphan lots, events missing required KDEs, receipts with no matching ship record, lots with no upstream events, transformations over mass-balance tolerance. Optionally only those of one trading partner.',
      inputSchema: { partnerId: z.string().min(1).max(200).optional() },
      outputSchema: DataGapsResult,
      annotations: readOnly,
    },
    ({ partnerId }) => {
      if (partnerId === undefined) {
        const gaps = dataGaps(opts.getDataset());
        return ok({ count: gaps.length, gaps } satisfies DataGapsResult);
      }
      // an unknown partner is an error, not "no gaps" (BFC-R7 · GC-R2.1)
      const r = dataGapsForPartner(opts.getDataset(), partnerId);
      if (!r.ok) return fail(r.error.message, { code: r.error.code });
      return ok({ count: r.value.length, gaps: r.value } satisfies DataGapsResult);
    },
  );

  server.registerTool(
    'hold_lists',
    {
      description: 'Prepare the per-location hold lists (what to pull) for the full back-and-forward trace of a TLC: one list per affected DC and store, as CSV or a printable HTML pack. Returns location count, generation time, file name, byte length, a download URL when the web app is known, and the first 5 lists. Nothing is sent or stored.',
      inputSchema: { tlc: Tlc, format: z.enum(['csv', 'html']) },
      outputSchema: HoldListsResult,
      annotations: readOnly,
    },
    ({ tlc, format }) => {
      const g = graphOf(opts.getDataset());
      const t0 = performance.now();
      const t = trace(g, tlc, 'both');
      if (!t.ok) return fail(t.error.message, { code: t.error.code });
      const lists = holdLists(t.value, g.dataset);
      const generatedAt = new Date().toISOString();
      const text = format === 'csv' ? toHoldListsCsv(lists, tlc) : toHoldListsHtml(lists, { rootTlc: tlc, generatedAt });
      const generationMs = ms(t0);
      const link = url('/api/export/holds', { tlc, format });
      return ok({
        tlc,
        format,
        locationCount: lists.length,
        generationMs,
        fileName: `lotzero_holds_${safeName(tlc)}_${stamp(generatedAt)}.${format}`,
        byteLength: new TextEncoder().encode(text).byteLength,
        ...(link ? { url: link } : {}),
        preview: lists.slice(0, 5).map((l) => ({ name: l.name, type: l.type, lineCount: l.lines.length })),
      } satisfies HoldListsResult);
    },
  );

  return server;
}
