import { Tlc, TraceDirection, type SessionData } from '@lotzero/core';
import { trace } from '@lotzero/trace';
import { loadDataset, WithSession } from '@/lib/server/dataset';
import { jsonError, readJson } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

// GET /api/trace/{tlc}?direction=back|forward|both — seed only. POST with { session?, direction? } — merged (TE-R6, TE-R4).
// ponytail: no database at runtime, so no trace_runs row is recorded (TE-R6.2 deviation); durationMs is returned.
export const runtime = 'nodejs';

type Ctx = { params: Promise<{ tlc: string }> };
const Body = WithSession.extend({ direction: TraceDirection.optional() });

async function run(ctx: Ctx, direction: unknown, session?: SessionData): Promise<Response> {
  const tlc = Tlc.safeParse((await ctx.params).tlc);
  if (!tlc.success) return jsonError(400, 'BAD_REQUEST', 'Invalid traceability lot code', tlc.error.issues);
  const dir = TraceDirection.safeParse(direction ?? 'both');
  if (!dir.success) return jsonError(400, 'BAD_REQUEST', 'direction must be back, forward or both');
  const { graph } = loadDataset(session);
  const t0 = performance.now();
  const r = trace(graph, tlc.data, dir.data); // includes toMapGraph
  const durationMs = performance.now() - t0;
  if (!r.ok) return jsonError(r.error.code === 'NOT_FOUND' ? 404 : 400, r.error.code, r.error.message);
  return Response.json({ ...r.value, durationMs });
}

export async function GET(req: Request, ctx: Ctx): Promise<Response> {
  const limited = rateLimit(req, 'trace', 120);
  if (limited) return limited;
  return run(ctx, new URL(req.url).searchParams.get('direction') ?? undefined);
}

export async function POST(req: Request, ctx: Ctx): Promise<Response> {
  const limited = rateLimit(req, 'trace', 120);
  if (limited) return limited;
  const body = await readJson(req, Body);
  if (!body.ok) return body.error;
  return run(ctx, body.value.direction, body.value.session);
}
