'use client';

import { useSyncExternalStore } from 'react';
import { MAX_SESSION_EVENTS, SESSION_TTL_MS, SessionData, type SessionDelta } from '@lotzero/core';

// Client-held session tenant (docs/build/CONTRACT.md decision 2). Lives in localStorage; the
// server validates it on every POST and never stores it. Purged after 24 h (SESSION_TTL_MS).

export const SESSION_KEY = 'lotzero.session.v1';

const listeners = new Set<() => void>();
let cacheRaw: string | null | undefined;
let cacheValue: SessionData | null = null;

function readRaw(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function writeRaw(value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(SESSION_KEY);
    else localStorage.setItem(SESSION_KEY, value);
  } catch {
    // storage blocked: the session lives only in memory for this page
  }
  cacheRaw = value;
  cacheValue = value === null ? null : parse(value);
  listeners.forEach((fn) => fn());
}

function parse(raw: string): SessionData | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const res = SessionData.safeParse(json);
  if (!res.success) return null;
  if (Date.now() - Date.parse(res.data.createdAt) > SESSION_TTL_MS) return null;
  return res.data;
}

/** Current session, or null when none exists, it is invalid, or it is older than 24 h. */
export function getSession(): SessionData | null {
  const raw = readRaw();
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cacheValue = raw === null ? null : parse(raw);
    if (raw !== null && cacheValue === null) {
      // purge expired or corrupt data; no notify, since this may run inside a render
      try {
        localStorage.removeItem(SESSION_KEY);
      } catch {
        // storage blocked
      }
      cacheRaw = null;
    }
  }
  return cacheValue;
}

export function hasRows(s: SessionData | null): s is SessionData {
  return !!s && s.events.length + s.lots.length + s.locations.length > 0;
}

/** The session, created on first need. Its id tags rows the ingest routes return. */
export function ensureSession(): SessionData {
  const current = getSession();
  if (current) return current;
  const fresh: SessionData = { id: `sess_${crypto.randomUUID()}`, createdAt: new Date().toISOString(), locations: [], lots: [], events: [] };
  writeRaw(JSON.stringify(fresh));
  return fresh;
}

export type AppendResult = { ok: true; added: { locations: number; lots: number; events: number } } | { ok: false; message: string };

/** Append a SessionDelta, de-duplicated by location id, lot TLC and event id. */
export function appendDelta(delta: SessionDelta): AppendResult {
  const s = ensureSession();
  const locIds = new Set(s.locations.map((l) => l.id));
  const tlcs = new Set(s.lots.map((l) => l.tlc));
  const evIds = new Set(s.events.map((e) => e.id));
  const locations = delta.locations.filter((l) => !locIds.has(l.id) && (locIds.add(l.id), true));
  const lots = delta.lots.filter((l) => !tlcs.has(l.tlc) && (tlcs.add(l.tlc), true));
  const events = delta.events.filter((e) => !evIds.has(e.id) && (evIds.add(e.id), true));
  const next = { ...s, locations: [...s.locations, ...locations], lots: [...s.lots, ...lots], events: [...s.events, ...events] };
  const checked = SessionData.safeParse(next);
  if (!checked.success) {
    return {
      ok: false,
      message: next.events.length > MAX_SESSION_EVENTS ? `This browser session is full (${MAX_SESSION_EVENTS} events). Reset the demo to start again.` : 'These records could not be added to the session.',
    };
  }
  writeRaw(JSON.stringify(checked.data));
  return { ok: true, added: { locations: locations.length, lots: lots.length, events: events.length } };
}

export function resetSession(): void {
  writeRaw(null);
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SESSION_KEY || e.key === null) fn();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', onStorage);
  };
}

/** React binding: re-renders when this or another tab changes the session. */
export function useSession(): SessionData | null {
  return useSyncExternalStore(subscribe, getSession, () => null);
}
