import { z } from 'zod';
import { senderRef } from './sender-ref';
import { unixToIso } from './time';
import { ChatMessage, type ChatAdapter } from './types';

// Shapes from the WhatsApp Cloud API webhook docs: text and image messages only.
const Base = { from: z.string().min(1).max(32), id: z.string().min(1).max(200), timestamp: z.string().regex(/^\d{1,12}$/) };
export const WhatsappMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), ...Base, text: z.object({ body: z.string().min(1).max(4096) }) }),
  z.object({ type: z.literal('image'), ...Base, image: z.object({ id: z.string().min(1).max(256), caption: z.string().max(4096).optional() }) }),
]);
export type WhatsappMessage = z.infer<typeof WhatsappMessage>;

// Messages stay `unknown` in the envelope so one malformed element drops only itself.
const Change = z.object({ field: z.string(), value: z.object({ messages: z.array(z.unknown()).max(100).optional() }) });
export const WhatsappWebhook = z.object({
  object: z.literal('whatsapp_business_account'),
  entry: z.array(z.object({ changes: z.array(Change).max(100) })).max(100),
});

export const normaliseWhatsapp: ChatAdapter = (body, { senderSalt }) => {
  const parsed = WhatsappWebhook.safeParse(body);
  if (!parsed.success) return [];
  const out: ChatMessage[] = [];
  for (const entry of parsed.data.entry) {
    for (const change of entry.changes) {
      if (change.field !== 'messages') continue;
      for (const raw of change.value.messages ?? []) {
        const msg = WhatsappMessage.safeParse(raw);
        if (!msg.success) continue;
        const m = msg.data;
        const receivedAt = unixToIso(Number(m.timestamp));
        if (!receivedAt.ok) continue;
        const caption = m.type === 'image' ? m.image.caption : undefined;
        const candidate = {
          channel: 'whatsapp',
          kind: m.type === 'text' ? 'text' : 'photo',
          ...(m.type === 'text' ? { text: m.text.body } : { mediaRef: m.image.id, ...(caption ? { text: caption } : {}) }),
          messageId: m.id,
          receivedAt: receivedAt.value,
          senderRef: senderRef('whatsapp', m.from, senderSalt),
        };
        const checked = ChatMessage.safeParse(candidate);
        if (checked.success) out.push(checked.data);
      }
    }
  }
  return out;
};
