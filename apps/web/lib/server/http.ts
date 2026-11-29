import type { z } from 'zod';
import { err, ok, type Result } from '@lotzero/core';

// Shared route-handler helpers. Errors: { error: { code, message, details? } } (docs/ARCHITECTURE.md).

export function jsonError(status: number, code: string, message: string, details?: unknown): Response {
  return Response.json({ error: { code, message, ...(details === undefined ? {} : { details }) } }, { status });
}

export const MAX_JSON_BYTES = 2 * 1024 * 1024;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // .kiro/steering/security.md

/** Read and validate a JSON body. Never throws; returns a ready 4xx Response on failure. */
export async function readJson<S extends z.ZodType>(req: Request, schema: S, maxBytes = MAX_JSON_BYTES): Promise<Result<z.infer<S>, Response>> {
  const len = Number(req.headers.get('content-length') ?? '0');
  if (len > maxBytes) return err(jsonError(413, 'PAYLOAD_TOO_LARGE', `Request body is over ${Math.round(maxBytes / 1024)} KB`));
  let text: string;
  try {
    text = await req.text();
  } catch {
    return err(jsonError(400, 'BAD_REQUEST', 'Could not read the request body'));
  }
  if (text.length > maxBytes) return err(jsonError(413, 'PAYLOAD_TOO_LARGE', `Request body is over ${Math.round(maxBytes / 1024)} KB`));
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
  const len = Number(req.headers.get('content-length') ?? '0');
  if (len > MAX_UPLOAD_BYTES + 64 * 1024) return err(jsonError(413, 'FILE_TOO_LARGE', 'Files over 5 MB are not accepted'));
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return err(jsonError(400, 'BAD_REQUEST', 'Expected multipart form data with a file'));
  }
  const file = form.get(field);
  if (!(file instanceof File)) return err(jsonError(400, 'NO_FILE', `Missing form field "${field}"`));
  if (file.size > MAX_UPLOAD_BYTES) return err(jsonError(413, 'FILE_TOO_LARGE', 'Files over 5 MB are not accepted'));
  if (file.size === 0) return err(jsonError(400, 'EMPTY_FILE', 'The uploaded file is empty'));
  return ok({ name: file.name.slice(0, 200), bytes: new Uint8Array(await file.arrayBuffer()), form });
}
