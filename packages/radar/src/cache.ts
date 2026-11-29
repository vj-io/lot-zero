import type { RadarReport } from '@lotzero/core';

export const FRESH_MS = 15 * 60_000;

export interface Cached {
  fetchedAt: string;
  reports: RadarReport[];
}

// ponytail: per-server-instance cache; a shared KV if instances must agree.
const store = new Map<string, Cached>();

export const getCached = (since: string): Cached | undefined => store.get(since);
export const setCached = (since: string, c: Cached): void => void store.set(since, c);
export const isFresh = (c: Cached, now = Date.now()): boolean => now - Date.parse(c.fetchedAt) < FRESH_MS;
export const clearCache = (): void => store.clear();
