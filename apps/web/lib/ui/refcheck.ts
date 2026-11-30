import type { TraceResult } from '@lotzero/core';

// BFD-R3 / FAX-R3: after a fax is confirmed, check its reference number against the other records on the
// routes of the confirmed lot. A misread number (letter O for zero) matches nothing else. Pure.

const norm = (s: string) => s.trim().toUpperCase();

/**
 * A warning text when no other record on the lot's routes carries `reference`, else null.
 * `ownEventIds` are the events the confirm just added: they carry the number themselves and do not count.
 * The trace returns at most 5 records per route, so the wording says "no other record shows", not "wrong".
 */
export function refMatchWarning({ reference, lot, trace, ownEventIds }: { reference: string; lot: string; trace: TraceResult; ownEventIds: readonly string[] }): string | null {
  const want = norm(reference);
  if (!want) return null;
  const own = new Set(ownEventIds);
  for (const edge of trace.edges) {
    if (!edge.affectedTlcs.includes(lot)) continue;
    for (const p of edge.provenance ?? []) {
      if (!own.has(p.eventId) && p.refDocNumber !== undefined && norm(p.refDocNumber) === want) return null;
    }
  }
  return `No other record of ${lot} shows the reference number ${reference.trim()}. Compare it with the BOL on the fax: O and 0 are easy to misread.`;
}
