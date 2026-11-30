import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { getSeedDataset } from '@lotzero/seed';
import { createLotzeroServer, IngestEdiResult } from './index';
import { edi, item, SHIP_FROM_DC, SHIP_TO_STORE } from '../../x12/src/testing/bfc-edi';

// Bug-condition test for BFC-R7 (GC-R2.1, TE-R4.2). Written before the fix.

describe('BFC-R7: list_data_gaps with an unknown partner is an error (GC-R2.1, TE-R4.2)', () => {
  const ds = getSeedDataset();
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
  it('BFC-R7: an unknown partnerId is isError with _meta.code NOT_FOUND (GC-R2.1)', async () => {
    const r = await client.callTool({ name: 'list_data_gaps', arguments: { partnerId: 'tp-does-not-exist' } });
    expect(r.isError).toBe(true);
    expect(r._meta).toEqual({ code: 'NOT_FOUND' });
  });
});

describe('BFC-R1: ingest_edi uses the dataset lots for TLC Source (EDI-R1.1)', () => {
  const ds = getSeedDataset();
  it('BFC-R1: a DC re-shipping a seed lot previews the lot\'s own TLC Source (EDI-R1.1)', async () => {
    const server = createLotzeroServer({ getDataset: () => ds });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '0.0.0' });
    await Promise.all([server.connect(a), client.connect(b)]);
    const content = edi({ shipFrom: SHIP_FROM_DC, shipTo: SHIP_TO_STORE, loops: [item(3, 2, 40, 'TLC-CSK-0931')] });
    const r = await client.callTool({ name: 'ingest_edi', arguments: { content } });
    expect(IngestEdiResult.parse(r.structuredContent).events[0]?.kdes.tlc_source).toBe('0999900000017');
    await client.close();
  });
});
