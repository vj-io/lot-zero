import { z } from 'zod';
import { senderRef } from './sender-ref';
import { unixToIso } from './time';
import { ChatMessage, type ChatAdapter } from './types';

// Only the fields the adapter reads, from the Telegram Bot API `Update` / `Message` / `PhotoSize` docs.
// Unknown keys are stripped, so `edited_message`, `callback_query` and the rest parse as "no message".
const PhotoSize = z.object({ file_id: z.string().min(1).max(256), width: z.number().int().nonnegative(), height: z.number().int().nonnegative() });
const TgMessage = z.object({
  message_id: z.number().int().nonnegative(),
  date: z.number().int().nonnegative(),
  chat: z.object({ id: z.number().int() }),
  from: z.object({ id: z.number().int() }).optional(),
  text: z.string().optional(),
  caption: z.string().optional(),
  photo: z.array(PhotoSize).max(20).optional(),
});
export const TelegramUpdate = z.object({ update_id: z.number().int(), message: TgMessage.optional() });
export type TelegramUpdate = z.infer<typeof TelegramUpdate>;

/** Fictional chat id used by the demo route; it identifies nobody. */
export const DEMO_CHAT_ID = 100000001;

export const normaliseTelegram: ChatAdapter = (body, { senderSalt }) => {
  const parsed = TelegramUpdate.safeParse(body);
  const m = parsed.success ? parsed.data.message : undefined;
  if (!m) return [];
  const receivedAt = unixToIso(m.date);
  if (!receivedAt.ok) return [];

  let kind: 'text' | 'photo';
  let text: string | undefined;
  let mediaRef: string | undefined;
  if (m.text) {
    kind = 'text';
    text = m.text;
  } else if (m.photo && m.photo.length > 0) {
    kind = 'photo';
    text = m.caption || undefined;
    // largest by width x height; first wins on a tie
    let best = m.photo[0];
    for (const p of m.photo) if (best && p.width * p.height > best.width * best.height) best = p;
    mediaRef = best?.file_id;
  } else return [];

  const candidate = {
    channel: 'telegram',
    kind,
    ...(text !== undefined ? { text } : {}),
    ...(mediaRef !== undefined ? { mediaRef } : {}),
    messageId: `${senderRef('telegram', String(m.chat.id), senderSalt)}:${m.message_id}`,
    receivedAt: receivedAt.value,
    senderRef: senderRef('telegram', String(m.from?.id ?? m.chat.id), senderSalt),
  };
  const checked = ChatMessage.safeParse(candidate);
  return checked.success ? [checked.data] : [];
};

/** Synthetic Update for the demo route (CHAT-R8.1). `date` is floor(now / 1000). */
export function demoTelegramUpdate(text: string, now: Date): TelegramUpdate {
  return {
    update_id: 1,
    message: { message_id: 1, date: Math.floor(now.getTime() / 1000), chat: { id: DEMO_CHAT_ID }, from: { id: DEMO_CHAT_ID }, text },
  };
}
