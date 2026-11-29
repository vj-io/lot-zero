import { z } from 'zod';
import { CanonicalEvent, DEMO_TENANT, Location, Lot, type Dataset } from './model';

// Demo tenancy (docs/ARCHITECTURE.md "Demo tenancy"), adapted for a stateless server:
// the browser holds its session tenant (sess_<uuid>) in localStorage and sends it with each
// request; the server validates it, merges it over the read-only seed and never stores it.
// ponytail: session lives client-side (no DB), capped at MAX_SESSION_EVENTS; a Postgres session
// store (supabase/migrations) is the upgrade path if sessions must survive across browsers.

export const MAX_SESSION_EVENTS = 2000;
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export const SessionId = z.string().regex(/^sess_[0-9a-f-]{36}$/);

export const SessionData = z.object({
  id: SessionId,
  createdAt: z.iso.datetime({ offset: true }),
  locations: z.array(Location).max(500),
  lots: z.array(Lot).max(MAX_SESSION_EVENTS),
  events: z.array(CanonicalEvent).max(MAX_SESSION_EVENTS),
});
export type SessionData = z.infer<typeof SessionData>;

/** Rows produced by an ingest or confirm call; the client appends them to its SessionData. */
export const SessionDelta = z.object({
  locations: z.array(Location),
  lots: z.array(Lot),
  events: z.array(CanonicalEvent),
});
export type SessionDelta = z.infer<typeof SessionDelta>;

/**
 * Merge a session over the seed. The seed is read-only: session rows can only add, never replace
 * (a session row whose key collides with a seed row is dropped). Session rows must carry the
 * session's own tenant id; anything claiming another tenant is dropped (TE-R8).
 */
export function mergeDataset(seed: Dataset, session: SessionData | undefined): Dataset {
  if (!session) return seed;
  const own = <T extends { tenantId: string }>(r: T) => r.tenantId === session.id && r.tenantId !== DEMO_TENANT;
  const locIds = new Set(seed.locations.map((l) => l.id));
  const lotKeys = new Set(seed.lots.map((l) => l.tlc));
  const evIds = new Set(seed.events.map((e) => e.id));
  return {
    locations: [...seed.locations, ...session.locations.filter((l) => own(l) && !locIds.has(l.id))],
    lots: [...seed.lots, ...session.lots.filter((l) => own(l) && !lotKeys.has(l.tlc))],
    events: [...seed.events, ...session.events.filter((e) => own(e) && !evIds.has(e.id))],
    products: seed.products,
    partners: seed.partners,
  };
}
