import { z } from 'zod';
import { Tlc, type SessionData } from '@lotzero/core';
import { scopeEvents, toEpcis } from '@lotzero/export';
import { trace } from '@lotzero/trace';
import { loadDataset, WithSession } from '@/lib/server/dataset';
import { jsonError, readJson } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { fileHeaders, fileName, EXPORT_PER_MINUTE } from '../shared';

// GET /api/export/epcis?tlc= — seed only. POST { tlc, session? } — seed merged with the session.
// EPCIS 2.0 JSON-LD of every event that touches a lot in the full back-and-forward trace (FX-R4, FX-R5).
export const runtime = 'nodejs';

const Params = z.object({ tlc: Tlc });
const Body = WithSession.extend(Params.shape);

async function run(tlc: string, session?: SessionData): Promise<Response> {
  const { graph } = loadDataset(session);
  const t0 = performance.now();
  const t = trace(graph, tlc, 'both'); // the engine decides scope
  if (!t.ok) return jsonError(t.error.code === 'NOT_FOUND' ? 404 : 400, t.error.code, t.error.message);
  const events = scopeEvents(t.value, graph.dataset);
  const at = new Date();
  const body = JSON.stringify(toEpcis(events, graph.dataset, at.toISOString()));
  const ms = performance.now() - t0;
  return new Response(body, { headers: fileHeaders('application/ld+json', fileName('epcis', tlc, at, 'jsonld'), { 'X-Event-Count': events.length }, ms) });
}

export async function GET(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'export', EXPORT_PER_MINUTE);
  if (limited) return limited;
  const q = Params.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return jsonError(400, 'BAD_REQUEST', 'Expected a valid tlc', q.error.issues);
  return run(q.data.tlc);
}

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'export', EXPORT_PER_MINUTE);
  if (limited) return limited;
  const body = await readJson(req, Body);
  if (!body.ok) return body.error;
  return run(body.value.tlc, body.value.session);
}
