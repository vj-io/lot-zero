import { z } from 'zod';
import { Tlc, type SessionData } from '@lotzero/core';
import { buildRows, buildTemplateSheets, toCsv, toTemplateXlsx, toXlsx } from '@lotzero/export';
import { trace } from '@lotzero/trace';
import { loadDataset, WithSession } from '@/lib/server/dataset';
import { jsonError, readJson } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { fileHeaders, fileName, EXPORT_PER_MINUTE } from '../shared';

// GET /api/export/fda?tlc=&format=csv|xlsx|fda-template&from=&to= — seed only. POST { tlc, format, from?, to?, session? } —
// seed merged with the session. FDA sortable spreadsheet of the full back-and-forward trace (FX-R1…FX-R5), or the
// FDA template workbook with one tab per CTE (FXT-R7).
export const runtime = 'nodejs';

const Params = z.object({
  tlc: Tlc,
  format: z.enum(['csv', 'xlsx', 'fda-template']).default('csv'),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
const Body = WithSession.extend(Params.shape);
type Params = z.infer<typeof Params>;

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

async function run(p: Params, session?: SessionData): Promise<Response> {
  if (p.from && p.to && p.from > p.to) return jsonError(400, 'BAD_REQUEST', '`from` is after `to`');
  const { graph } = loadDataset(session);
  const t0 = performance.now();
  const t = trace(graph, p.tlc, 'both'); // the engine decides scope
  if (!t.ok) return jsonError(t.error.code === 'NOT_FOUND' ? 404 : 400, t.error.code, t.error.message);
  const at = new Date();
  const range = p.from || p.to ? `, events from ${p.from ?? 'the start'} to ${p.to ?? 'the end'}` : '';
  const scope = `Full back-and-forward trace of ${p.tlc}: ${t.value.lots.length} lots${range}`;
  const dates = { from: p.from, to: p.to };
  if (p.format === 'fda-template') {
    const sheets = buildTemplateSheets(t.value, graph.dataset, dates);
    const rowCount = sheets.reduce((n, s) => n + s.rows.length, 0);
    const r = await toTemplateXlsx(sheets, { tlc: p.tlc, direction: 'both', lotCount: t.value.lots.length, scope, generatedAt: at.toISOString() });
    if (!r.ok) return jsonError(500, 'INTERNAL', r.error.message);
    const ms = performance.now() - t0;
    return new Response(r.value, { headers: fileHeaders(XLSX, fileName('fda-template', p.tlc, at, 'xlsx'), { 'X-Row-Count': rowCount }, ms) });
  }
  const rows = buildRows(t.value, graph.dataset, dates);
  const body =
    p.format === 'csv'
      ? toCsv(rows)
      : await toXlsx(rows, {
          tlc: p.tlc,
          generatedAt: at.toISOString(),
          rowCount: rows.length,
          scope,
          direction: 'both',
          lotCount: t.value.lots.length,
        });
  const ms = performance.now() - t0;
  const type = p.format === 'csv' ? 'text/csv; charset=utf-8' : XLSX;
  return new Response(body, {
    headers: fileHeaders(type, fileName('fda', p.tlc, at, p.format), { 'X-Row-Count': rows.length }, ms),
  });
}

export async function GET(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'export', EXPORT_PER_MINUTE);
  if (limited) return limited;
  const q = Params.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return jsonError(400, 'BAD_REQUEST', 'Expected tlc, format csv|xlsx|fda-template and optional from/to as YYYY-MM-DD', q.error.issues);
  return run(q.data);
}

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'export', EXPORT_PER_MINUTE);
  if (limited) return limited;
  const body = await readJson(req, Body);
  if (!body.ok) return body.error;
  const { session, ...p } = body.value;
  return run(p, session);
}
