import { describe, expect, it } from 'vitest';
import { SENDER_REF_LENGTH, senderRef } from './sender-ref';

describe('senderRef', () => {
  it('CHAT-R11.3: 16 lowercase hex characters', () => {
    const r = senderRef('telegram', '100000001', 'salt');
    expect(r).toHaveLength(SENDER_REF_LENGTH);
    expect(r).toMatch(/^[0-9a-f]{16}$/);
  });
  it('CHAT-R1.3: deterministic for equal inputs', () => {
    expect(senderRef('whatsapp', '15550100001', 's')).toBe(senderRef('whatsapp', '15550100001', 's'));
  });
  it('CHAT-R2.4: the channel prefix separates equal ids', () => {
    expect(senderRef('telegram', '15550100001', 's')).not.toBe(senderRef('whatsapp', '15550100001', 's'));
  });
  it('CHAT-R11.2: a different salt changes the output', () => {
    expect(senderRef('telegram', '100000001', 'a')).not.toBe(senderRef('telegram', '100000001', 'b'));
  });
});
