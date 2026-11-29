import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { POST } from './route';

const png = readFileSync(new URL('../../../../../../samples/fax_coa_synthetic.png', import.meta.url));
const upload = (bytes: Uint8Array | string, name = 'fax.png', ip = '2.2.2.1') => {
  const form = new FormData();
  form.set('file', new File([bytes as BlobPart], name));
  return POST(new Request('http://x/api/ingest/fax', { method: 'POST', headers: { 'x-forwarded-for': ip }, body: form }));
};

describe('POST /api/ingest/fax (no ANTHROPIC_API_KEY)', () => {
  it('FAX-R1: the sample PNG returns labelled fixture fields pending confirmation, low-confidence flagged', async () => {
    expect(process.env.ANTHROPIC_API_KEY).toBeUndefined();
    const res = await upload(png);
    const j = await res.json();
    expect(res.status).toBe(200);
    expect(j).toMatchObject({ status: 'needs_confirmation', provider: 'sample-fixture', providerLabel: 'Bundled sample extraction — no vision model configured', documentType: 'cooling_record' });
    expect(j.fields.tlc.value).toBe('TLC-ROM-0412');
    expect(j.lowConfidence).toEqual(['refDocNumber']);
    expect(j.events).toBeUndefined();
  });
  it('FAX-R1: any other image gets 422 NO_EXTRACTOR', async () => {
    const res = await upload(new Uint8Array([...png, 0]), 'other.png', '2.2.2.2');
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatchObject({ code: 'NO_EXTRACTOR', message: 'No vision model is configured on this server; this demo can read only the bundled sample fax.' });
  });
  it('FAX-R5.1: sniffing is by content: a text file named .png is 415, the PNG named .txt is accepted', async () => {
    expect((await upload('hello world', 'fax.png', '2.2.2.3')).status).toBe(415);
    expect((await upload(png, 'notes.txt', '2.2.2.4')).status).toBe(200);
  });
  it('FAX-R5.1: TIFF is rejected plainly (415)', async () => {
    const res = await upload(new Uint8Array([0x49, 0x49, 0x2a, 0x00, 1, 2, 3]), 'scan.tif', '2.2.2.5');
    expect(res.status).toBe(415);
  });
  it('FAX-R5.1: files over 5 MB are 413', async () => {
    expect((await upload(new Uint8Array(5 * 1024 * 1024 + 1), 'big.png', '2.2.2.6')).status).toBe(413);
  });
  it('FAX-R5.2: rate limit 10/min per IP', async () => {
    let last = 0;
    for (let i = 0; i < 11; i++) last = (await upload('x', 'a.png', '8.8.8.8')).status;
    expect(last).toBe(429);
  });
});
