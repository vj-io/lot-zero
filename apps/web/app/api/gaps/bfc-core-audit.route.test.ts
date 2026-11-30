import { describe, expect, it } from 'vitest';
import { GET, POST } from './route';

// Bug-condition test for BFC-R7 (GC-R2.1, TE-R4.2). Written before the fix.

describe('BFC-R7: /api/gaps with an unknown partner answers 404 (GC-R2.1, TE-R4.2)', () => {
  it('BFC-R7: GET ?partnerId=tp-nobody is 404 NOT_FOUND (GC-R2.1)', async () => {
    const r = await GET(new Request('http://test/api/gaps?partnerId=tp-nobody'));
    expect(r.status).toBe(404);
    expect(await r.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });
  it('BFC-R7: POST with an unknown partnerId is 404 NOT_FOUND (GC-R2.1)', async () => {
    const r = await POST(new Request('http://test/api/gaps', { method: 'POST', body: JSON.stringify({ partnerId: 'tp-nobody' }) }));
    expect(r.status).toBe(404);
  });
});
