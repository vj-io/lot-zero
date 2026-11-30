// Links between pages (BFD-R7). Pure.

/** Patient Zero first when it is among the candidates; the others keep their order (RR-R3.1). */
export function orderCandidates(tlcs: readonly string[], first: string): string[] {
  return tlcs.includes(first) ? [first, ...tlcs.filter((t) => t !== first)] : [...tlcs];
}

/** The lot "See it on the map" opens: the first lot of the first added event that has one (UI-R6.1). */
export function lotToOpen(events: readonly { lots: readonly { tlc: string }[] }[]): string | undefined {
  for (const e of events) {
    const first = e.lots[0];
    if (first) return first.tlc;
  }
  return undefined;
}

export const workspaceHref = (tlc: string | undefined): string => (tlc ? `/seance?tlc=${encodeURIComponent(tlc)}` : '/seance');
