import { describe, expect, it } from 'vitest';
import { GapsResponse } from '@lotzero/core';
import { GET, POST } from './route';

// Preservation tests (Property 12) for BFC-R7: /api/gaps without a partner id. Passing on the unfixed code, and still after the fix.

describe('BFC-R7 preservation: /api/gaps without an unknown partner (GC-R2.1)', () => {
  it('BFC-R7: GET and POST without a partner id answer 200 with the same gaps (GC-R2.1)', async () => {
    const g = await GET(new Request('http://test/api/gaps'));
    const p = await POST(new Request('http://test/api/gaps', { method: 'POST', body: JSON.stringify({}) }));
    expect(g.status).toBe(200);
    expect(p.status).toBe(200);
    const a = GapsResponse.parse(await g.json()).gaps;
    expect(a.length).toBeGreaterThan(0);
    expect(GapsResponse.parse(await p.json()).gaps).toEqual(a);
  });
  it('BFC-R7: an existing partner answers 200 with its gaps (GC-R2.1)', async () => {
    const r = await GET(new Request('http://test/api/gaps?partnerId=tp-fernhollow-root-co'));
    expect(r.status).toBe(200);
    expect(GapsResponse.parse(await r.json()).gaps.length).toBeGreaterThan(0);
  });
});
