import { z } from 'zod';
import {
  Ack997Download,
  ApiError,
  CanonicalEvent,
  err,
  GapsResponse,
  HoldListsResponse,
  Location,
  Lot,
  LotList,
  MapGraph,
  ok,
  RadarResponse,
  ScopeResult,
  TraceResult,
  type Result,
  type SessionData,
} from '@lotzero/core';
import { hasRows } from './session';

// Typed fetch wrappers for the route table in docs/build/CONTRACT.md. Every JSON response is
// validated with the core Zod schemas. Read routes use POST-with-session when the browser session
// holds rows, GET otherwise. Nothing here throws: failures come back as ApiFailure.

export type ApiFailure = {
  status: number;
  code: string;
  message: string;
  details?: unknown;
  /** only from `ingestX12`: the draft 997 the server returns next to a 422 PARSE_ERROR (a rejection) */
  ack997?: Ack997Download;
};
export type ApiResult<T> = Result<T, ApiFailure>;

async function failureOf(res: Response): Promise<ApiFailure> {
  const text = await res.text().catch(() => '');
  try {
    const parsed = ApiError.safeParse(JSON.parse(text));
    if (parsed.success) return { status: res.status, ...parsed.data.error };
  } catch {
    // not JSON: a missing route answers with Next's HTML 404 page
  }
  if (res.status === 404) return { status: 404, code: 'ROUTE_MISSING', message: 'This service is not available on the server yet (HTTP 404).' };
  return { status: res.status, code: `HTTP_${res.status}`, message: `The server answered HTTP ${res.status}.` };
}

const NETWORK_FAILURE: ApiFailure = { status: 0, code: 'NETWORK', message: 'Could not reach the server. Check the connection and retry.' };

async function send(input: string, init?: RequestInit): Promise<Result<Response, ApiFailure>> {
  try {
    const res = await fetch(input, { cache: 'no-store', ...init });
    return res.ok ? ok(res) : err(await failureOf(res));
  } catch {
    return err(NETWORK_FAILURE);
  }
}

async function body<S extends z.ZodType>(res: Response, schema: S): Promise<ApiResult<z.infer<S>>> {
  let value: unknown;
  try {
    value = await res.json();
  } catch {
    return err({ status: res.status, code: 'BAD_RESPONSE', message: 'The server sent a response that is not JSON.' });
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    return err({ status: res.status, code: 'BAD_RESPONSE', message: 'The server response did not match the expected shape.', details: parsed.error.issues.slice(0, 5) });
  }
  return ok(parsed.data);
}

async function json<S extends z.ZodType>(input: string, schema: S, init?: RequestInit): Promise<ApiResult<z.infer<S>>> {
  const res = await send(input, init);
  return res.ok ? body(res.value, schema) : res;
}

const postJson = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** GET for the seed, POST `{ session, ...extra }` when the session has rows. */
function readInit(session: SessionData | null, extra: Record<string, unknown> = {}): RequestInit | undefined {
  return hasRows(session) ? postJson({ session, ...extra }) : undefined;
}

const qs = (params: Record<string, string | number | undefined>) =>
  Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');

// ---- read routes ----

export function getNetwork(session: SessionData | null) {
  return json('/api/network', MapGraph, readInit(session));
}

export function getTrace(tlc: string, session: SessionData | null) {
  const path = `/api/trace/${encodeURIComponent(tlc)}`;
  return hasRows(session) ? json(path, TraceResult, readInit(session, { direction: 'both' })) : json(`${path}?direction=both`, TraceResult);
}

export const SCOPE_WINDOW_DAYS = 3;

export function getScope(tlc: string, session: SessionData | null) {
  return hasRows(session)
    ? json('/api/scope', ScopeResult, readInit(session, { tlc, windowDays: SCOPE_WINDOW_DAYS }))
    : json(`/api/scope?${qs({ tlc, windowDays: SCOPE_WINDOW_DAYS })}`, ScopeResult);
}

export function getLots(session: SessionData | null) {
  return json('/api/lots', LotList, readInit(session));
}

export function getGaps(session: SessionData | null) {
  return json('/api/gaps', GapsResponse, readInit(session));
}

export function getHoldLists(tlc: string, session: SessionData | null) {
  return hasRows(session)
    ? json('/api/export/holds', HoldListsResponse, readInit(session, { tlc, format: 'json' }))
    : json(`/api/export/holds?${qs({ tlc, format: 'json' })}`, HoldListsResponse);
}

export function getRadar(since?: string) {
  return json(`/api/radar${since ? `?${qs({ since })}` : ''}`, RadarResponse);
}

// ---- exports ----

export type ExportKind = 'csv' | 'xlsx' | 'fda-template' | 'epcis' | 'holds-csv' | 'holds-html';
export interface ExportFile {
  kind: ExportKind;
  blob: Blob;
  fileName: string;
  /** X-Row-Count (CSV, XLSX), X-Event-Count (EPCIS) or X-Location-Count (hold lists); undefined when the header is absent */
  count: number | undefined;
  /** X-Generation-Ms; undefined when the header is absent */
  generationMs: number | undefined;
}

const num = (h: string | null): number | undefined => {
  if (h === null || h.trim() === '') return undefined;
  const n = Number(h);
  return Number.isFinite(n) ? n : undefined;
};

export async function exportFile(kind: ExportKind, tlc: string, session: SessionData | null): Promise<ApiResult<ExportFile>> {
  const holds = kind === 'holds-csv' || kind === 'holds-html';
  const format = kind === 'holds-html' ? 'html' : 'csv';
  const res = holds
    ? hasRows(session)
      ? await send('/api/export/holds', postJson({ tlc, format, session }))
      : await send(`/api/export/holds?${qs({ tlc, format })}`)
    : kind === 'epcis'
      ? hasRows(session)
        ? await send('/api/export/epcis', postJson({ tlc, session }))
        : await send(`/api/export/epcis?${qs({ tlc })}`)
      : hasRows(session)
        ? await send('/api/export/fda', postJson({ tlc, format: kind, session }))
        : await send(`/api/export/fda?${qs({ tlc, format: kind })}`);
  if (!res.ok) return res;
  const r = res.value;
  const disposition = r.headers.get('content-disposition') ?? '';
  const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? (holds ? `lotzero_holds_${tlc}.${format}` : `lotzero_${kind}_${tlc}.${kind === 'epcis' ? 'jsonld' : kind === 'fda-template' ? 'xlsx' : kind}`);
  const blob = await r.blob();
  return ok({
    kind,
    blob,
    fileName,
    count: num(r.headers.get(holds ? 'x-location-count' : kind === 'epcis' ? 'x-event-count' : 'x-row-count')),
    generationMs: num(r.headers.get('x-generation-ms')),
  });
}

// ---- ingest ----

const X12Warning = z.union([z.string(), z.object({ code: z.string().optional(), message: z.string(), segmentIndex: z.number().optional() })]);
export const X12IngestResponse = z.object({
  jobId: z.string(),
  kind: z.enum(['856', '850']),
  events: z.array(CanonicalEvent),
  lots: z.array(Lot),
  locations: z.array(Location),
  warnings: z.array(X12Warning),
  duplicate: z.boolean(),
  referenceDocuments: z.array(z.unknown()).optional(),
  /** draft 997 for the user to download; never sent (ACK-R2.4) */
  ack997: Ack997Download.optional(),
});
export type X12IngestResponse = z.infer<typeof X12IngestResponse>;

const Ack997OnError = z.object({ ack997: Ack997Download });

/** POST the file; a 422 PARSE_ERROR keeps the server's draft 997 (a rejection) on the failure. */
export async function ingestX12(file: Blob, fileName: string, session: SessionData): Promise<ApiResult<X12IngestResponse>> {
  const form = new FormData();
  form.set('file', file, fileName);
  form.set('session', JSON.stringify(session));
  let res: Response;
  try {
    res = await fetch('/api/ingest/x12', { cache: 'no-store', method: 'POST', body: form });
  } catch {
    return err(NETWORK_FAILURE);
  }
  if (res.ok) return body(res, X12IngestResponse);
  const copy = res.clone();
  const failure = await failureOf(res);
  if (res.status !== 422) return err(failure);
  const extra = Ack997OnError.safeParse(await copy.json().catch(() => null));
  return err(extra.success ? { ...failure, ack997: extra.data.ack997 } : failure);
}

export const RowError = z.object({ row: z.number(), field: z.string().optional(), code: z.string(), message: z.string() });
export type RowError = z.infer<typeof RowError>;
const CsvPreviewRow = z.union([z.object({ row: z.number(), event: CanonicalEvent, orphanLots: z.array(z.string()) }), z.object({ row: z.number(), error: RowError })]);
export type CsvPreviewRow = z.infer<typeof CsvPreviewRow>;

export const CsvPreviewResponse = z.object({
  jobId: z.string(),
  headers: z.array(z.string()),
  proposedMapping: z.record(z.string(), z.string()),
  unmapped: z.array(z.string()),
  mapping: z.record(z.string(), z.string()).optional(),
  preview: z.array(CsvPreviewRow),
  missingRequired: z.array(z.string()),
  rowCount: z.number(),
});
export type CsvPreviewResponse = z.infer<typeof CsvPreviewResponse>;
export const CsvConfirmResponse = z.object({ jobId: z.string(), events: z.array(CanonicalEvent), lots: z.array(Lot), locations: z.array(Location), rowErrors: z.array(RowError) });
export type CsvConfirmResponse = z.infer<typeof CsvConfirmResponse>;

export interface CsvRequest {
  csv: string;
  fileName: string;
  cte: 'receive' | 'ship';
  mapping?: Record<string, string>;
  session: SessionData;
}
export function previewCsv(body: CsvRequest) {
  return json('/api/ingest/csv', CsvPreviewResponse, postJson({ ...body, confirm: false }));
}
export function confirmCsv(body: CsvRequest) {
  return json('/api/ingest/csv', CsvConfirmResponse, postJson({ ...body, confirm: true }));
}

const FaxField = z.object({ value: z.string(), confidence: z.number().min(0).max(1) });
export const FaxExtractResponse = z.object({
  jobId: z.string(),
  status: z.literal('needs_confirmation'),
  provider: z.string(),
  providerLabel: z.string().optional(),
  mediaType: z.string().optional(),
  documentType: z.string(),
  fields: z.record(z.string(), FaxField),
  lowConfidence: z.array(z.string()),
  notes: z.string().nullable().optional(),
});
export type FaxExtractResponse = z.infer<typeof FaxExtractResponse>;

export function extractFax(file: Blob, fileName: string) {
  const form = new FormData();
  form.set('file', file, fileName);
  return json('/api/ingest/fax', FaxExtractResponse, { method: 'POST', body: form });
}

export const FaxConfirmResponse = z.object({ jobId: z.string(), events: z.array(CanonicalEvent), lots: z.array(Lot), locations: z.array(Location), warnings: z.array(z.string()) });
export type FaxConfirmResponse = z.infer<typeof FaxConfirmResponse>;

export interface FaxConfirmRequest {
  jobId: string;
  documentType: string;
  cteChoice?: 'transform' | 'initial_pack';
  fields: Record<string, { value: string; confidence: number; edited: boolean }>;
  session: SessionData;
}
export function confirmFax(body: FaxConfirmRequest) {
  return json('/api/ingest/confirm', FaxConfirmResponse, postJson({ kind: 'fax', ...body }));
}

// ---- chat intake (Spirit Line) ----

const ChatLotField = z.object({ value: z.string(), confidence: z.number().min(0).max(1) });
const ChatLotExtraction = z.object({ tlc: ChatLotField, productName: ChatLotField.optional(), quantity: ChatLotField.optional(), uom: ChatLotField.optional() });
export const ChatDemoResponse = z.object({
  jobId: z.string(),
  status: z.literal('needs_confirmation'),
  provider: z.string(),
  providerLabel: z.string().optional(),
  documentType: z.literal('batch_card'),
  fields: z.record(z.string(), ChatLotField),
  lineName: ChatLotField.optional(),
  inputLots: z.array(ChatLotExtraction),
  outputLots: z.array(ChatLotExtraction),
  lowConfidence: z.array(z.string()),
  notes: z.string().nullable(),
  channel: z.string(),
  simulated: z.literal(true),
  label: z.string(),
});
export type ChatDemoResponse = z.infer<typeof ChatDemoResponse>;

/** Send one simulated chat message; nothing is stored server-side. */
export function sendChatDemo(text: string) {
  return json('/api/ingest/chat/demo', ChatDemoResponse, postJson({ text }));
}

interface ChatConfirmedValue {
  value: string;
  confidence: number;
  edited: boolean;
}
export interface ChatConfirmRequest {
  jobId: string;
  documentType: 'batch_card';
  cteChoice: 'transform' | 'initial_pack';
  fields: Record<string, ChatConfirmedValue>;
  lots: { role: 'input' | 'output'; tlc: ChatConfirmedValue; productName?: ChatConfirmedValue; quantity: ChatConfirmedValue; uom: ChatConfirmedValue }[];
  session: SessionData;
}
export function confirmChat(body: ChatConfirmRequest) {
  return json('/api/ingest/confirm', FaxConfirmResponse, postJson({ kind: 'chat', ...body }));
}

// ---- demo ----

export async function resetDemo(): Promise<ApiResult<null>> {
  const res = await send('/api/demo/reset', { method: 'POST' });
  return res.ok ? ok(null) : res;
}
