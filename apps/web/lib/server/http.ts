import type { z } from 'zod';
import { err, ok, type Result } from '@lotzero/core';

// Shared route-handler helpers. Errors: { error: { code, message, details? } } (docs/ARCHITECTURE.md).

export function jsonError(status: number, code: string, message: string, details?: unknown): Response {
  return Response.json({ error: { code, message, ...(details === undefined ? {} : { details }) } }, { status });
}

export const MAX_JSON_BYTES = 2 * 1024 * 1024;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // .kiro/steering/security.md

/**
 * Read at most `maxBytes` of a request body. A declared Content-Length over the limit is refused unread; otherwise the
 * stream is read with a byte counter and cancelled as soon as more than `maxBytes` has arrived (chunked bodies too).
 */
export async function readBodyBytes(req: Request, maxBytes: number): Promise<Result<Uint8Array<ArrayBuffer>, 'TOO_LARGE' | 'UNREADABLE'>> {
  if (Number(req.headers.get('content-length') ?? '0') > maxBytes) return err('TOO_LARGE');
  if (!req.body) return ok(new Uint8Array());
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    const reader = req.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return err('TOO_LARGE');
      }
      chunks.push(value);
    }
  } catch {
    return err('UNREADABLE');
  }
  return ok(new Uint8Array(Buffer.concat(chunks)));
}

/** Read and validate a JSON body. Never throws; returns a ready 4xx Response on failure. */
export async function readJson<S extends z.ZodType>(req: Request, schema: S, maxBytes = MAX_JSON_BYTES): Promise<Result<z.infer<S>, Response>> {
  const body = await readBodyBytes(req, maxBytes);
  if (!body.ok) {
    return err(
      body.error === 'TOO_LARGE'
        ? jsonError(413, 'PAYLOAD_TOO_LARGE', `Request body is over ${Math.round(maxBytes / 1024)} KB`)
        : jsonError(400, 'BAD_REQUEST', 'Could not read the request body'),
    );
  }
  const text = new TextDecoder().decode(body.value);
  let raw: unknown = {};
  if (text.trim()) {
    try {
      raw = JSON.parse(text);
    } catch {
      return err(jsonError(400, 'BAD_JSON', 'Request body is not valid JSON'));
    }
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return err(jsonError(400, 'VALIDATION_FAILED', 'Request body failed validation', parsed.error.issues.slice(0, 20)));
  return ok(parsed.data);
}

/** Read an uploaded file from multipart form data, enforcing the 5 MB limit. */
export async function readUpload(req: Request, field = 'file'): Promise<Result<{ name: string; bytes: Uint8Array; form: FormData }, Response>> {
  const body = await readBodyBytes(req, MAX_UPLOAD_BYTES + 64 * 1024); // + multipart framing
  if (!body.ok) {
    return err(body.error === 'TOO_LARGE' ? jsonError(413, 'FILE_TOO_LARGE', 'Files over 5 MB are not accepted') : jsonError(400, 'BAD_REQUEST', 'Could not read the request body'));
  }
  let form: FormData;
  try {
    form = await new Response(body.value, { headers: { 'content-type': req.headers.get('content-type') ?? '' } }).formData();
  } catch {
    return err(jsonError(400, 'BAD_REQUEST', 'Expected multipart form data with a file'));
  }
  const file = form.get(field);
  if (!(file instanceof File)) return err(jsonError(400, 'NO_FILE', `Missing form field "${field}"`));
  if (file.size > MAX_UPLOAD_BYTES) return err(jsonError(413, 'FILE_TOO_LARGE', 'Files over 5 MB are not accepted'));
  if (file.size === 0) return err(jsonError(400, 'EMPTY_FILE', 'The uploaded file is empty'));
  return ok({ name: file.name.slice(0, 200), bytes: new Uint8Array(await file.arrayBuffer()), form });
}
