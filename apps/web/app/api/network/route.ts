import { toMapGraph } from '@lotzero/trace';
import { loadDataset, WithSession } from '@/lib/server/dataset';
import { readJson } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

// GET /api/network — the seed network (no trace). POST { session } — seed merged with the session.
// Rate limit 120 per minute per IP across both (review L1).
export const runtime = 'nodejs';

export async function GET(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'network', 120);
  if (limited) return limited;
  return Response.json(toMapGraph(loadDataset().graph));
}

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'network', 120);
  if (limited) return limited;
  const body = await readJson(req, WithSession);
  if (!body.ok) return body.error;
  return Response.json(toMapGraph(loadDataset(body.value.session).graph));
}
