import { z } from 'zod';
import { IsoDateTime } from '@lotzero/core';

export const CHAT_CHANNELS = ['telegram', 'whatsapp'] as const;
export type ChatChannel = (typeof CHAT_CHANNELS)[number];

/** One normalised chat message. `senderRef` is a salted hash; the provider's raw sender id never appears here. */
export const ChatMessage = z
  .object({
    channel: z.enum(CHAT_CHANNELS),
    kind: z.enum(['text', 'photo']),
    text: z.string().min(1).max(4096).optional(),
    mediaRef: z.string().min(1).max(256).optional(),
    messageId: z.string().min(1).max(200),
    receivedAt: IsoDateTime,
    senderRef: z.string().regex(/^[0-9a-f]{16}$/),
  })
  .refine((m) => (m.kind === 'text' ? m.text !== undefined : m.mediaRef !== undefined), 'text needs text; photo needs mediaRef');
export type ChatMessage = z.infer<typeof ChatMessage>;

/** One provider's webhook body to messages. Total: never throws, returns [] for anything it cannot read. */
export type ChatAdapter = (body: unknown, opts: { senderSalt: string }) => ChatMessage[];
