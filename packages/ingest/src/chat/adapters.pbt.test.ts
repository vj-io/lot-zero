import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { arbRawTelegramId, arbTelegramNearValid, arbTelegramUpdate, arbWhatsappBody, arbWhatsappNearValid } from './testing/arbitraries';
import { senderRef } from './sender-ref';
import { normaliseTelegram } from './telegram';
import { unixToIso } from './time';
import { ChatMessage } from './types';
import { normaliseWhatsapp } from './whatsapp';

const salt = 'pbt-salt';
const opts = { senderSalt: salt };

describe('chat adapter properties', () => {
  // Feature: chat-intake, Property 1: Chat adapters are total
  it('CHAT-R1.5/R2.6: chat adapters are total', () => {
    fc.assert(
      fc.property(fc.oneof(fc.jsonValue(), arbTelegramNearValid, arbWhatsappNearValid, arbWhatsappBody, arbTelegramUpdate), (body) => {
        for (const adapter of [normaliseTelegram, normaliseWhatsapp]) {
          const out = adapter(body, opts);
          expect(Array.isArray(out)).toBe(true);
          for (const m of out) expect(ChatMessage.safeParse(m).success).toBe(true);
        }
      }),
    );
  });

  // Feature: chat-intake, Property 2: Telegram adapter preserves message content
  it('CHAT-R1.1/R1.2/R1.3: Telegram adapter preserves message content', () => {
    fc.assert(
      fc.property(arbTelegramUpdate, (u) => {
        const out = normaliseTelegram(u, opts);
        expect(out).toHaveLength(1);
        const m = out[0];
        const msg = u.message as { message_id: number; date: number; chat: { id: number }; from?: { id: number }; text?: string; caption?: string; photo?: { file_id: string; width: number; height: number }[] };
        expect(m?.channel).toBe('telegram');
        expect(m?.kind).toBe(msg.text !== undefined ? 'text' : 'photo');
        expect(m?.text).toBe(msg.text ?? msg.caption);
        if (msg.photo && msg.text === undefined) {
          const maxArea = Math.max(...msg.photo.map((p) => p.width * p.height));
          expect(m?.mediaRef).toBe(msg.photo.find((p) => p.width * p.height === maxArea)?.file_id);
        } else expect(m?.mediaRef).toBeUndefined();
        expect(m?.senderRef).toBe(senderRef('telegram', String(msg.from?.id ?? msg.chat.id), salt));
        expect(m?.messageId).toBe(`${senderRef('telegram', String(msg.chat.id), salt)}:${msg.message_id}`);
        expect(Date.parse(m?.receivedAt ?? '')).toBe(msg.date * 1000);
      }),
    );
  });

  // Feature: chat-intake, Property 3: WhatsApp adapter matches a reference flattening
  it('CHAT-R2.1-R2.5: WhatsApp adapter matches a reference flattening', () => {
    type Raw = { type?: string; from?: unknown; id?: unknown; timestamp?: unknown; text?: { body?: unknown }; image?: { id?: unknown; caption?: unknown } };
    const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length >= 1 && v.length <= max;
    const reference = (body: { entry: { changes: { field: string; value: { messages?: unknown[] } }[] }[] }) => {
      const out: unknown[] = [];
      for (const e of body.entry)
        for (const c of e.changes) {
          if (c.field !== 'messages') continue;
          for (const raw of c.value.messages ?? []) {
            const m = (typeof raw === 'object' && raw !== null ? raw : {}) as Raw;
            const common = str(m.from, 32) && str(m.id, 200) && typeof m.timestamp === 'string' && /^\d{1,12}$/.test(m.timestamp);
            if (!common) continue;
            const at = unixToIso(Number(m.timestamp));
            if (!at.ok) continue;
            const base = { channel: 'whatsapp', messageId: m.id, receivedAt: at.value, senderRef: senderRef('whatsapp', m.from as string, salt) };
            if (m.type === 'text' && typeof m.text === 'object' && m.text !== null && str(m.text.body, 4096)) out.push({ ...base, kind: 'text', text: m.text.body });
            else if (m.type === 'image' && typeof m.image === 'object' && m.image !== null && str(m.image.id, 256) && (m.image.caption === undefined || (typeof m.image.caption === 'string' && m.image.caption.length <= 4096))) {
              out.push({ ...base, kind: 'photo', mediaRef: m.image.id, ...(m.image.caption ? { text: m.image.caption } : {}) });
            }
          }
        }
      return out;
    };
    fc.assert(
      fc.property(arbWhatsappBody, (b) => {
        expect(normaliseWhatsapp(b, opts)).toEqual(reference(b as never));
      }),
    );
  });

  // Feature: chat-intake, Property 4: Sender_Ref is a salted hash that never exposes the raw id
  it('CHAT-R1.3/R2.4/R11.2/R11.3: Sender_Ref is a salted hash that never exposes the raw id', () => {
    fc.assert(
      fc.property(fc.constantFrom('telegram', 'whatsapp'), fc.string({ minLength: 1, maxLength: 30 }), fc.string({ minLength: 1 }), fc.string({ minLength: 1 }), (channel, raw, s1, s2) => {
        const a = senderRef(channel, raw, s1);
        expect(a).toMatch(/^[0-9a-f]{16}$/);
        expect(senderRef(channel, raw, s1)).toBe(a);
        if (s1 !== s2) expect(senderRef(channel, raw, s2)).not.toBe(a);
      }),
    );
    fc.assert(
      fc.property(arbRawTelegramId, fc.stringMatching(/^1555010[0-9]{4}$/), (tgId, phone) => {
        const tg = { update_id: 1, message: { message_id: 7, date: 1795939200, chat: { id: tgId }, text: 'BATCH x' } };
        const wa = { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { messages: [{ type: 'text', from: phone, id: 'wamid.X1', timestamp: '1795939200', text: { body: 'hi' } }] } }] }] };
        const out = JSON.stringify([...normaliseTelegram(tg, opts), ...normaliseWhatsapp(wa, opts)]);
        expect(out).not.toContain(String(tgId));
        expect(out).not.toContain(phone);
      }),
    );
  });
});
