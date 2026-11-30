import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { MAX_UPLOAD_BYTES, readJson, readUpload } from './http';

/** A chunked body with no Content-Length: `chunks` chunks of `size` bytes, produced on demand; counts pulls. */
function chunked(chunks: number, size: number, byte = 0x20) {
  const seen = { pulls: 0, cancelled: false };
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        seen.pulls += 1;
        if (seen.pulls > chunks) controller.close();
        else controller.enqueue(new Uint8Array(size).fill(byte));
      },
      cancel() {
        seen.cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  // duplex is required by Node's fetch for a stream body; not in the DOM RequestInit type
  const init = { method: 'POST', body: stream, duplex: 'half' } as RequestInit;
  return { seen, req: (headers: Record<string, string> = {}) => new Request('http://test/x', { ...init, headers }) };
}

describe('readJson / readUpload body limits (review L3)', () => {
  it('readJson stops reading a chunked body once it passes the limit, without Content-Length', async () => {
    const body = chunked(1000, 1024);
    const req = body.req({ 'content-type': 'application/json' });
    expect(req.headers.get('content-length')).toBeNull();
    const r = await readJson(req, z.unknown(), 4 * 1024);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.status).toBe(413);
    expect(body.seen.pulls).toBeGreaterThan(4); // positive control: the stream was read
    expect(body.seen.pulls).toBeLessThan(10); // ...and abandoned right after the limit, not drained (1000 chunks)
    expect(body.seen.cancelled).toBe(true); // the stream is released, not left half-read
  });

  it('a declared Content-Length over the limit is refused without reading the body', async () => {
    const body = chunked(1, 10);
    const r = await readJson(body.req({ 'content-length': String(10 * 1024 * 1024) }), z.unknown(), 1024);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.status).toBe(413);
    expect(body.seen.pulls).toBe(0);
  });

  it('readJson still parses a chunked body under the limit', async () => {
    const enc = new TextEncoder();
    const parts = ['{"a":', '[1,2,', '3]}'];
    const stream = new ReadableStream<Uint8Array>({
      pull(c) {
        const p = parts.shift();
        if (p === undefined) c.close();
        else c.enqueue(enc.encode(p));
      },
    });
    const req = new Request('http://test/x', { method: 'POST', body: stream, duplex: 'half' } as RequestInit);
    const r = await readJson(req, z.object({ a: z.array(z.number()) }));
    expect(r).toEqual({ ok: true, value: { a: [1, 2, 3] } });
  });

  it('readUpload stops reading a chunked multipart body once it passes the upload limit', async () => {
    const chunk = 64 * 1024;
    const total = Math.ceil((2 * MAX_UPLOAD_BYTES) / chunk);
    const body = chunked(total, chunk, 0x61);
    const r = await readUpload(body.req({ 'content-type': 'multipart/form-data; boundary=x' }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.status).toBe(413);
    expect(((await r.error.json()) as { error: { code: string } }).error.code).toBe('FILE_TOO_LARGE');
    expect(body.seen.pulls).toBeGreaterThan(MAX_UPLOAD_BYTES / chunk);
    expect(body.seen.pulls).toBeLessThan(MAX_UPLOAD_BYTES / chunk + 5); // not the whole 2× body
  });

  it('readUpload still reads a normal multipart upload', async () => {
    const form = new FormData();
    form.set('file', new File(['ISA*00*'], 'a.edi'));
    const r = await readUpload(new Request('http://test/x', { method: 'POST', body: form }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.name).toBe('a.edi');
    expect(new TextDecoder().decode(r.value.bytes)).toBe('ISA*00*');
  });
});
