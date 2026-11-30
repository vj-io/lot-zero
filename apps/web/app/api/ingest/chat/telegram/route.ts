import { normaliseTelegram, TELEGRAM_SECRET_HEADER, verifyTelegramSecret } from '@lotzero/ingest';
import { queueMessages, readVerifiedWebhook, senderSalt } from '@/lib/server/chat-webhook';

export const runtime = 'nodejs';

/** Telegram webhook. Queues pending extractions only; nothing becomes an event here (CHAT-R7.5). */
export async function POST(req: Request): Promise<Response> {
  const header = req.headers.get(TELEGRAM_SECRET_HEADER);
  const r = await readVerifiedWebhook(req, {
    secret: process.env.TELEGRAM_WEBHOOK_SECRET ?? '',
    notConfigured: 'Telegram chat intake is not configured on this server',
    verify: (_bytes, secret) => verifyTelegramSecret(header, secret),
  });
  if (!r.ok) return r.res;
  return queueMessages(normaliseTelegram(r.body, { senderSalt: senderSalt() }));
}
