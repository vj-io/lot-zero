// GC-4 guardrails, done in code, never by a model (ghost-crew-agents design "Guardrails").

export interface AffectedSets {
  affectedLots: readonly string[];
  affectedLocations: readonly string[];
}

/** GC-R2.2: the Auditor's independently traced sets against the Tracer's stated sets. */
export function compareSets(tracer: AffectedSets, auditor: AffectedSets): { agree: boolean; onlyTracer: string[]; onlyAuditor: string[] } {
  const t = new Set([...tracer.affectedLots, ...tracer.affectedLocations]);
  const a = new Set([...auditor.affectedLots, ...auditor.affectedLocations]);
  const onlyTracer = [...t].filter((x) => !a.has(x)).sort();
  const onlyAuditor = [...a].filter((x) => !t.has(x)).sort();
  return { agree: onlyTracer.length === 0 && onlyAuditor.length === 0, onlyTracer, onlyAuditor };
}

/** Every string anywhere in the run's tool results. */
export function stringsIn(results: readonly unknown[]): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown): void => {
    if (typeof v === 'string') out.add(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk); // arrays included
  };
  results.forEach(walk);
  return out;
}

// TLCs look like TLC-ROM-0412 (also session TLCs from uploads); location ids like loc-northgate-dc.
const TLC_RE = /\bTLC-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g;
const LOC_ID_RE = /\bloc-[a-z0-9]+(?:-[a-z0-9]+)*/g;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * GC-R2.3: TLCs, location ids and known location names mentioned in agent text that do not appear in this run's
 * tool results. `locationNames` are the dataset's names: a name outside the tool results (a store the trace never
 * reached) is flagged; a name nobody knows cannot be recognised as a location and is left to the reader.
 */
export function ungroundedMentions(texts: readonly string[], known: ReadonlySet<string>, locationNames: readonly string[]): string[] {
  const flagged = new Set<string>();
  for (const text of texts) {
    for (const m of text.matchAll(TLC_RE)) if (!known.has(m[0])) flagged.add(m[0]);
    for (const m of text.matchAll(LOC_ID_RE)) if (!known.has(m[0])) flagged.add(m[0]);
    for (const name of locationNames) {
      if (known.has(name)) continue;
      // "Lantern Market #1" must not match inside "Lantern Market #12"
      if (new RegExp(`(?<![\\w#])${escape(name)}(?![\\w])`).test(text)) flagged.add(name);
    }
  }
  return [...flagged].sort();
}
