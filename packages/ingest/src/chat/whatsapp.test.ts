import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { senderRef } from './sender-ref';
import { normaliseWhatsapp } from './whatsapp';

const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const opts = { senderSalt: 'test-salt' };

describe('normaliseWhatsapp', () => {
  it('CHAT-R2.1: a text message', () => {
    const [m] = normaliseWhatsapp(fixture('whatsapp-text.json'), opts);
    expect(m).toMatchObject({ channel: 'whatsapp', kind: 'text', messageId: 'wamid.SAMPLE0001', receivedAt: '2026-11-29T00:00:00-08:00', senderRef: senderRef('whatsapp', '15550100001', 'test-salt') });
    expect(m?.text).toContain('OUT TLC-CSK-1129');
  });

  it('CHAT-R2.2: an image with a caption', () => {
    const [m] = normaliseWhatsapp(fixture('whatsapp-image.json'), opts);
    expect(m).toMatchObject({ kind: 'photo', mediaRef: '100000000000003', text: 'Batch card, line 2' });
  });

  it('CHAT-R2.3: statuses-only gives []', () => {
    expect(normaliseWhatsapp(fixture('whatsapp-statuses-only.json'), opts)).toEqual([]);
  });

  it('CHAT-R2.5: a malformed body gives []', () => {
    expect(normaliseWhatsapp(fixture('whatsapp-malformed.json'), opts)).toEqual([]);
    expect(normaliseWhatsapp(undefined, opts)).toEqual([]);
  });

  it('CHAT-R2.5: one bad element is dropped, the valid ones stay in order; an unsupported type is skipped', () => {
    const text = fixture('whatsapp-text.json') as { entry: { changes: { value: { messages: unknown[] } }[] }[] };
    const image = fixture('whatsapp-image.json') as typeof text;
    const a = text.entry[0]?.changes[0]?.value.messages[0];
    const b = image.entry[0]?.changes[0]?.value.messages[0];
    const body = {
      object: 'whatsapp_business_account',
      entry: [{ changes: [{ field: 'messages', value: { messages: [a, { type: 'text', from: 1 }, { type: 'audio', from: '15550100009', id: 'wamid.A', timestamp: '1795939200', audio: {} }, b, 'junk'] } }] }],
    };
    expect(normaliseWhatsapp(body, opts).map((m) => m.messageId)).toEqual(['wamid.SAMPLE0001', 'wamid.SAMPLE0002']);
  });

  it('CHAT-R11.3: no raw phone number appears in the output', () => {
    expect(JSON.stringify(normaliseWhatsapp(fixture('whatsapp-text.json'), opts))).not.toContain('1555010');
  });
});
