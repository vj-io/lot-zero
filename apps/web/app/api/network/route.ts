import { toMapGraph } from '@lotzero/trace';
import { loadDataset, WithSession } from '@/lib/server/dataset';
import { readJson } from '@/lib/server/http';

// GET /api/network — the seed network (no trace). POST { session } — seed merged with the session.
export const runtime = 'nodejs';

export async function GET(): Promise<Response> {
  return Response.json(toMapGraph(loadDataset().graph));
}

export async function POST(req: Request): Promise<Response> {
  const body = await readJson(req, WithSession);
  if (!body.ok) return body.error;
  return Response.json(toMapGraph(loadDataset(body.value.session).graph));
}
