import 'server-only';
import { randomUUID } from 'node:crypto';
import { chatEntryExtraction, type ChatMessage } from '@lotzero/ingest';
import { addInboxEntries, processSenderSalt, type InboxEntryInput } from './chat-inbox';
import { jsonError, readBodyBytes } from './http';
import { rateLimit } from './rate-limit';

export const MAX_WEBHOOK_BYTES = 256 * 1024;

/** Sender_Ref salt: CHAT_SENDER_SALT when set, else the per-process salt (CHAT-R11.2). Call inside a handler. */
export const senderSalt = (): string => process.env.CHAT_SENDER_SALT || processSenderSalt;

/**
 * Shared webhook order: rate limit, not-configured 404, bounded read (413), verify the raw bytes (401), JSON (400).
 * `secretEnv` is read here, at call time. Never logs bodies, headers or sender ids.
 */
export async function readVerifiedWebhook(
  req: Request,
  opts: { secret: string; notConfigured: string; verify: (bytes: Uint8Array, secret: string) => boolean },
): Promise<{ ok: true; body: unknown } | { ok: false; res: Response }> {
  const limited = rateLimit(req, 'ingest-chat-webhook', 120);
  if (limited) return { ok: false, res: limited };
  if (opts.secret === '') return { ok: false, res: jsonError(404, 'NOT_CONFIGURED', opts.notConfigured) };
  const bytes = await readBodyBytes(req, MAX_WEBHOOK_BYTES);
  if (!bytes.ok) {
    return { ok: false, res: bytes.error === 'TOO_LARGE' ? jsonError(413, 'PAYLOAD_TOO_LARGE', 'Request body is over 256 KB') : jsonError(400, 'BAD_REQUEST', 'Could not read the request body') };
  }
  if (!opts.verify(bytes.value, opts.secret)) return { ok: false, res: jsonError(401, 'BAD_SIGNATURE', 'The webhook signature is missing or does not match') };
  try {
    return { ok: true, body: JSON.parse(new TextDecoder().decode(bytes.value)) as unknown };
  } catch {
    return { ok: false, res: jsonError(400, 'BAD_JSON', 'Request body is not valid JSON') };
  }
}

/** Parse each message, queue it as pending, and answer `{ accepted }` (duplicates are not counted). */
export function queueMessages(messages: ChatMessage[]): Response {
  const entries: InboxEntryInput[] = messages.map((m) => ({
    channel: m.channel,
    kind: m.kind,
    messageId: m.messageId,
    senderRef: m.senderRef,
    receivedAt: m.receivedAt,
    ...(m.text !== undefined ? { text: m.text } : {}),
    ...(m.mediaRef !== undefined ? { mediaRef: m.mediaRef } : {}),
    extraction: chatEntryExtraction(m, `job_${randomUUID()}`),
  }));
  return Response.json({ accepted: addInboxEntries(entries, Date.now()) });
}
