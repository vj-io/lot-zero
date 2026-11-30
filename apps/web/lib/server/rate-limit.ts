import { jsonError } from './http';

// ponytail: in-memory fixed window per server instance; a shared store (KV/Redis) if limits must hold across instances.
const windows = new Map<string, { start: number; count: number }>(); // insertion order = window start order
const MAX_WINDOWS = 10_000;

/**
 * The caller's IP: `x-real-ip` when a proxy sets it, else the last `x-forwarded-for` hop (the one the platform's
 * proxy appended; earlier hops are client-supplied and can be rotated freely), else 'local'.
 */
export function clientIp(req: Request): string {
  const real = req.headers.get('x-real-ip')?.trim();
  if (real) return real;
  return req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'local';
}

/** Returns a 429 Response when the caller is over `perMinute` for this bucket, else null. */
export function rateLimit(req: Request, bucket: string, perMinute: number): Response | null {
  const key = `${bucket}:${clientIp(req)}`;
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now - w.start >= 60_000) {
    windows.delete(key); // re-insert at the end so the map stays ordered by window start
    windows.set(key, { start: now, count: 1 });
    if (windows.size > MAX_WINDOWS) {
      const oldest = windows.keys().next();
      if (!oldest.done) windows.delete(oldest.value);
    }
    return null;
  }
  w.count += 1;
  if (w.count <= perMinute) return null;
  const retry = Math.ceil((60_000 - (now - w.start)) / 1000);
  const res = jsonError(429, 'RATE_LIMITED', `Too many requests. Try again in ${retry} s.`);
  res.headers.set('Retry-After', String(retry));
  return res;
}
