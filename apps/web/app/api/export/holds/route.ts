import { z } from 'zod';
import { HoldListsResponse, Tlc, type SessionData } from '@lotzero/core';
import { holdLists, toHoldListsCsv, toHoldListsHtml } from '@lotzero/export';
import { trace } from '@lotzero/trace';
import { loadDataset, WithSession } from '@/lib/server/dataset';
import { jsonError, readJson } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { countHeaders, fileHeaders, fileName, EXPORT_PER_MINUTE } from '../shared';

// GET /api/export/holds?tlc=&format=csv|html|json — seed only. POST { tlc, format, session? } — seed merged with the
// session. Per-location Hold Lists of the full back-and-forward trace (RA-R5).
export const runtime = 'nodejs';

const Params = z.object({ tlc: Tlc, format: z.enum(['csv', 'html', 'json']).default('csv') });
const Body = WithSession.extend(Params.shape);
type Params = z.infer<typeof Params>;

function run(p: Params, session?: SessionData): Response {
  const { graph } = loadDataset(session);
  const t0 = performance.now();
  const t = trace(graph, p.tlc, 'both'); // the engine decides scope
  if (!t.ok) return jsonError(t.error.code === 'NOT_FOUND' ? 404 : 400, t.error.code, t.error.message);
  const lists = holdLists(t.value, graph.dataset);
  const at = new Date();
  const counts = { 'X-Location-Count': lists.length };
  if (p.format === 'json') {
    const body = HoldListsResponse.parse({ rootTlc: p.tlc, generatedAt: at.toISOString(), lists });
    const h = countHeaders(counts, performance.now() - t0);
    h.set('Content-Type', 'application/json; charset=utf-8');
    return new Response(JSON.stringify(body), { headers: h });
  }
  const body = p.format === 'csv' ? toHoldListsCsv(lists, p.tlc) : toHoldListsHtml(lists, { rootTlc: p.tlc, generatedAt: at.toISOString() });
  const type = p.format === 'csv' ? 'text/csv; charset=utf-8' : 'text/html; charset=utf-8';
  return new Response(body, { headers: fileHeaders(type, fileName('holds', p.tlc, at, p.format), counts, performance.now() - t0) });
}

export async function GET(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'export', EXPORT_PER_MINUTE);
  if (limited) return limited;
  const q = Params.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return jsonError(400, 'BAD_REQUEST', 'Expected tlc and format csv|html|json', q.error.issues);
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
