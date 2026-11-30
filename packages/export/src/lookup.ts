// Shared lookups for the sortable rows and the FDA template sheets (FXT-R2.1, FX-R1.1). Not exported from index.
import type { Dataset, Location, TraceResult } from '@lotzero/core';

export interface Lookup {
  /** trace productName, else the first ds.lots record for the TLC, else '' */
  product(tlc: string): string;
  /** location by id */
  location(id: string): Location | undefined;
  /** location by GLN, then by id (tlc_source, harvest_location hold either) */
  source(ref: string): Location | undefined;
}

export function lookup(trace: Pick<TraceResult, 'lots'>, ds: Dataset): Lookup {
  const inTrace = new Map(trace.lots.map((l) => [l.tlc, l.productName]));
  // first record per TLC, as buildGraph does
  const lotProduct = new Map<string, string>();
  for (const l of ds.lots) if (!lotProduct.has(l.tlc)) lotProduct.set(l.tlc, l.productName);
  const byId = new Map(ds.locations.map((l) => [l.id, l]));
  const byGln = new Map(ds.locations.flatMap((l) => (l.gln ? [[l.gln, l] as const] : [])));
  return {
    product: (tlc) => inTrace.get(tlc) ?? lotProduct.get(tlc) ?? '',
    location: (id) => byId.get(id),
    source: (ref) => byGln.get(ref) ?? byId.get(ref),
  };
}
