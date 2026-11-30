import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { BATCH_CARD_PROVIDER, demoTelegramUpdate, normaliseTelegram, parseBatchCard, toPendingExtraction } from '@lotzero/ingest';
import { jsonError, readJson } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';

const DemoBody = z.object({ text: z.string().min(1).max(2000) });
// Fixed and public: the demo sender is fictional, so its ref hides nothing.
const DEMO_SENDER_SALT = 'lotzero-demo-sender';

/** Simulated chat message: no secrets, nothing stored, nothing becomes an event (CHAT-R8). */
export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'ingest-chat-demo', 20);
  if (limited) return limited;
  const body = await readJson(req, DemoBody);
  if (!body.ok) return body.error;
  const [message] = normaliseTelegram(demoTelegramUpdate(body.value.text, new Date()), { senderSalt: DEMO_SENDER_SALT });
  const parsed = parseBatchCard(message?.text ?? body.value.text);
  if (!parsed.ok) return jsonError(422, 'NOT_A_BATCH_CARD', parsed.error.message, { field: parsed.error.missing });
  return Response.json({
    ...toPendingExtraction(parsed.value, { jobId: `job_${randomUUID()}`, provider: BATCH_CARD_PROVIDER }),
    channel: 'telegram',
    simulated: true,
    label: 'Simulated chat message',
  });
}
