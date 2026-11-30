import { createHmac } from 'node:crypto';
import type { ChatChannel } from './types';

export const SENDER_REF_LENGTH = 16;

/** HMAC-SHA256(salt, `${channel}:${rawId}`) as lowercase hex, first 16 characters. The raw id is hash input only. */
export function senderRef(channel: ChatChannel, rawId: string, salt: string): string {
  return createHmac('sha256', salt).update(`${channel}:${rawId}`).digest('hex').slice(0, SENDER_REF_LENGTH);
}
