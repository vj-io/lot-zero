import 'server-only';
import { z } from 'zod';
import { mergeDataset, SessionData, type Dataset } from '@lotzero/core';
import { getSeedDataset } from '@lotzero/seed';
import { buildGraph, type LotGraph } from '@lotzero/trace';

// Seed (read-only `demo` tenant) + the caller's session, merged per request. Seed graph memoized.

let seedGraph: LotGraph | undefined;

export function loadDataset(session?: SessionData): { ds: Dataset; graph: LotGraph } {
  if (!session || session.events.length + session.lots.length + session.locations.length === 0) {
    seedGraph ??= buildGraph(getSeedDataset());
    return { ds: seedGraph.dataset, graph: seedGraph };
  }
  const ds = mergeDataset(getSeedDataset(), session);
  return { ds, graph: buildGraph(ds) };
}

/** Body shape for POST variants of read routes: `{ session?: SessionData, ... }`. */
export const WithSession = z.object({ session: SessionData.optional() });
