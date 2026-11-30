import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { senderRef } from './sender-ref';
import { DEMO_CHAT_ID, demoTelegramUpdate, normaliseTelegram } from './telegram';

const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const opts = { senderSalt: 'test-salt' };

describe('normaliseTelegram', () => {
  it('CHAT-R1.1: a text message', () => {
    const [m, ...rest] = normaliseTelegram(fixture('telegram-text.json'), opts);
    expect(rest).toEqual([]);
    expect(m).toMatchObject({ channel: 'telegram', kind: 'text', receivedAt: '2026-11-29T00:00:00-08:00' });
    expect(m?.text).toContain('BATCH Line 1');
    expect(m?.messageId).toBe(`${senderRef('telegram', '100000002', 'test-salt')}:41`);
    expect(m?.senderRef).toBe(senderRef('telegram', '100000002', 'test-salt'));
  });

  it('CHAT-R1.2: a photo picks the largest size and keeps the caption', () => {
    const [m] = normaliseTelegram(fixture('telegram-photo-caption.json'), opts);
    expect(m).toMatchObject({ kind: 'photo', mediaRef: 'AgACAgQAAxkBAAFIXAMPLElarge', text: 'Batch card from line 2' });
  });

  it('CHAT-R1.3: without `from`, the sender falls back to chat.id', () => {
    const [m] = normaliseTelegram(fixture('telegram-photo-caption.json'), opts);
    expect(m?.senderRef).toBe(senderRef('telegram', '100000003', 'test-salt'));
  });

  it('CHAT-R1.2: the first of two equal-size photos wins', () => {
    const body = { update_id: 1, message: { message_id: 1, date: 1, chat: { id: 1 }, photo: [{ file_id: 'first', width: 10, height: 10 }, { file_id: 'second', width: 20, height: 5 }] } };
    expect(normaliseTelegram(body, opts)[0]?.mediaRef).toBe('first');
  });

  it('CHAT-R1.4: edited-message-only and malformed bodies give []', () => {
    expect(normaliseTelegram(fixture('telegram-edited-message.json'), opts)).toEqual([]);
    expect(normaliseTelegram(fixture('telegram-malformed.json'), opts)).toEqual([]);
    expect(normaliseTelegram(null, opts)).toEqual([]);
    expect(normaliseTelegram('x', opts)).toEqual([]);
  });

  it('CHAT-R1.1: demoTelegramUpdate round-trips through the adapter', () => {
    const now = new Date('2026-11-29T08:00:00Z');
    const [m] = normaliseTelegram(demoTelegramUpdate('BATCH x', now), opts);
    expect(m).toMatchObject({ channel: 'telegram', kind: 'text', text: 'BATCH x', receivedAt: '2026-11-29T00:00:00-08:00' });
    expect(DEMO_CHAT_ID).toBe(100000001);
  });

  it('CHAT-R11.3: no fixture raw id appears in the serialised output', () => {
    for (const name of ['telegram-text.json', 'telegram-photo-caption.json']) {
      const out = JSON.stringify(normaliseTelegram(fixture(name), opts));
      expect(out).not.toMatch(/10000000[23]/);
    }
  });
});
