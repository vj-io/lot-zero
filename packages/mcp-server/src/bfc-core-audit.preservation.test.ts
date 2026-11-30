import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { getSeedDataset, SCENARIO_TLC } from '@lotzero/seed';
import { buildGraph, dataGaps, trace } from '@lotzero/trace';
import { holdLists, scopeShrink } from '@lotzero/export';
import { createLotzeroServer, DataGapsResult } from './index';

// Preservation tests (Property 12): scope, Hold Lists and gaps on seed 412. Passing on the unfixed code, and still after the fix.
// The Hold Lists digest was taken from the unfixed code.

const digest = (x: unknown): string => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);

describe('BFC-R7, R8 preservation: seed scope, Hold Lists and gaps (TE-R2.2, GC-R2.1)', () => {
  const ds = getSeedDataset();
  const g = buildGraph(ds);
  let client: Client;
  beforeAll(async () => {
    const server = createLotzeroServer({ getDataset: () => ds });
    const [a, b] = InMemoryTransport.createLinkedPair();
    client = new Client({ name: 'test', version: '0.0.0' });
    await Promise.all([server.connect(a), client.connect(b)]);
  });
  afterAll(async () => {
    await client.close();
  });

  it('BFC-R8: scopeShrink keeps 2,544 lb at 25 stores for TLC-ROM-0412 and 810 lb at 7 stores for TLC-GDK-3089 (TE-R2.2)', () => {
    const rom = scopeShrink(g, SCENARIO_TLC, 3);
    const gdk = scopeShrink(g, 'TLC-GDK-3089', 3);
    expect(rom.ok && [rom.value.lotLevel.lbs, rom.value.lotLevel.stores]).toEqual([2544, 25]);
    expect(gdk.ok && [gdk.value.lotLevel.lbs, gdk.value.lotLevel.stores]).toEqual([810, 7]);
  });
  it('BFC-R8: the Hold Lists of the scenario lot equal the unfixed values (TE-R2.2)', () => {
    const t = trace(g, SCENARIO_TLC, 'both');
    if (!t.ok) throw new Error(t.error.message);
    expect(digest(holdLists(t.value, ds))).toBe('ca88d91137620f6b');
  });
  it('BFC-R7: list_data_gaps without a partner id and with an existing partner returns the engine gaps (GC-R2.1)', async () => {
    const all = DataGapsResult.parse((await client.callTool({ name: 'list_data_gaps', arguments: {} })).structuredContent);
    expect(all.gaps).toEqual(dataGaps(ds));
    const fern = DataGapsResult.parse((await client.callTool({ name: 'list_data_gaps', arguments: { partnerId: 'tp-fernhollow-root-co' } })).structuredContent);
    expect(fern.count).toBeGreaterThan(0);
    expect(fern.gaps.every((x) => x.kind === 'no_upstream_events')).toBe(true);
  });
  it('BFC-R7: trace_lot and scope_shrink on an unknown TLC stay NOT_FOUND (TE-R4.2)', async () => {
    for (const name of ['trace_lot', 'scope_shrink']) {
      const r = await client.callTool({ name, arguments: { tlc: 'TLC-NOPE-0000' } });
      expect(r.isError).toBe(true);
      expect(r._meta).toEqual({ code: 'NOT_FOUND' });
    }
  });
});
