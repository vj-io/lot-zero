import { z } from 'zod';
import { Tlc, type SessionData } from '@lotzero/core';
import { scopeShrink } from '@lotzero/export';
import { loadDataset, WithSession } from '@/lib/server/dataset';
import { jsonError, readJson } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

// GET /api/scope?tlc=&windowDays=3 — seed only. POST { tlc, windowDays?, session? } — seed merged with the
// session. Lot-level versus SKU/date-window recall scope (FX-R6).
export const runtime = 'nodejs';

const Query = z.object({ tlc: Tlc, windowDays: z.coerce.number().int().min(0).max(30).default(3) });
const Body = WithSession.extend({ tlc: Tlc, windowDays: z.number().int().min(0).max(30).default(3) });

function run(tlc: string, windowDays: number, session?: SessionData): Response {
  const r = scopeShrink(loadDataset(session).graph, tlc, windowDays);
  if (!r.ok) return jsonError(404, r.error.code, r.error.message);
  return Response.json(r.value, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'scope', 120);
  if (limited) return limited;
  const q = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return jsonError(400, 'BAD_REQUEST', 'Expected a valid tlc and windowDays 0–30', q.error.issues);
  return run(q.data.tlc, q.data.windowDays);
}

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'scope', 120);
  if (limited) return limited;
  const body = await readJson(req, Body);
  if (!body.ok) return body.error;
  return run(body.value.tlc, body.value.windowDays, body.value.session);
}
