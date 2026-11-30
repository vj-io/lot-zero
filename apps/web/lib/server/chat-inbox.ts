import 'server-only';
import { randomBytes, randomUUID } from 'node:crypto';
import type { ChatChannel, InboxExtraction } from '@lotzero/ingest';

export const INBOX_TTL_MS = 24 * 60 * 60 * 1000;
// ponytail: per-instance in-memory inbox, lost on restart and not shared between instances; a shared store (KV/Redis) if the inbox must survive restarts or span instances.
export const INBOX_MAX = 100;

/** Salt for Sender_Ref when CHAT_SENDER_SALT is unset: random per process, so refs do not survive a restart (CHAT-R11.2). */
export const processSenderSalt: string = randomBytes(32).toString('hex');

export interface InboxEntry {
  id: string; // chat_<uuid>
  channel: ChatChannel;
  kind: 'text' | 'photo';
  messageId: string;
  senderRef: string; // never the raw id
  receivedAt: string;
  queuedAt: string;
  text?: string;
  mediaRef?: string;
  extraction: InboxExtraction;
}
export type InboxEntryInput = Omit<InboxEntry, 'id' | 'queuedAt'>;

type Stored = { entry: InboxEntry; queuedMs: number };
const store = new Map<string, Stored>(); // insertion order = queue order

const expired = (s: Stored, now: number): boolean => now - s.queuedMs >= INBOX_TTL_MS;

/** Purges expired entries, skips keys already queued, inserts the rest, evicts the oldest beyond INBOX_MAX. Returns the count inserted. */
export function addInboxEntries(entries: InboxEntryInput[], now: number): number {
  for (const [k, s] of store) if (expired(s, now)) store.delete(k);
  let added = 0;
  for (const e of entries) {
    const key = `${e.channel}:${e.messageId}`;
    if (store.has(key)) continue;
    store.set(key, { entry: { ...e, id: `chat_${randomUUID()}`, queuedAt: new Date(now).toISOString() }, queuedMs: now });
    added += 1;
  }
  for (const k of store.keys()) {
    if (store.size <= INBOX_MAX) break;
    store.delete(k);
  }
  return added;
}

/** Non-expired entries, newest first (insertion order breaks ties). Never mutates the store. */
export function listInbox(now: number): InboxEntry[] {
  return [...store.values()].filter((s) => !expired(s, now)).reverse().sort((a, b) => b.queuedMs - a.queuedMs).map((s) => s.entry);
}

export function resetInboxForTests(): void {
  store.clear();
}
