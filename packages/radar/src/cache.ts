import type { RadarReport } from '@lotzero/core';

export const FRESH_MS = 15 * 60_000;

export interface Cached {
  fetchedAt: string;
  reports: RadarReport[];
}

// ponytail: per-server-instance LRU (Map insertion order = recency); a shared KV if instances must agree.
const store = new Map<string, Cached>();
const MAX_ENTRIES = 10; // review M4: each entry can hold up to 1,000 reports

export const getCached = (since: string): Cached | undefined => {
  const c = store.get(since);
  if (c) setCached(since, c);
  return c;
};
export const setCached = (since: string, c: Cached): void => {
  store.delete(since);
  store.set(since, c);
  if (store.size > MAX_ENTRIES) {
    const oldest = store.keys().next();
    if (!oldest.done) store.delete(oldest.value);
  }
};
export const isFresh = (c: Cached, now = Date.now()): boolean => now - Date.parse(c.fetchedAt) < FRESH_MS;
export const clearCache = (): void => store.clear();
