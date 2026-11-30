import { Tlc } from '@lotzero/core';
import { modelFromEnv } from '@/lib/crew/model';
import { runInvestigation } from '@/lib/crew/run';
import { WithSession } from '@/lib/server/dataset';
import { readJson } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

// POST /api/crew/investigate { tlc, session? } → text/event-stream of CrewEvent (GC-5). Each message is
// `data: <CrewEvent JSON>\n\n`; the stream ends with a `done` event. An unknown TLC streams a Tracer `error`
// ("Not found: …") then `done`. Rate limit 6 starts per minute per IP (GC-R5.1).
export const runtime = 'nodejs';

const Body = WithSession.extend({ tlc: Tlc });

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'crew', 6);
  if (limited) return limited;
  const body = await readJson(req, Body);
  if (!body.ok) return body.error;
  const events = runInvestigation(body.value.tlc, body.value.session, { model: modelFromEnv(), exportBaseUrl: new URL(req.url).origin, signal: req.signal });
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await events.next();
      if (next.done) controller.close();
      else controller.enqueue(enc.encode(`data: ${JSON.stringify(next.value)}\n\n`));
    },
    async cancel() {
      await events.return(undefined);
    },
  });
  return new Response(stream, {
    headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' },
  });
}
