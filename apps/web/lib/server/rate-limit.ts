import { jsonError } from './http';

// ponytail: in-memory fixed window per server instance; a shared store (KV/Redis) if limits must hold across instances.
const windows = new Map<string, { start: number; count: number }>();

export function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local';
}

/** Returns a 429 Response when the caller is over `perMinute` for this bucket, else null. */
export function rateLimit(req: Request, bucket: string, perMinute: number): Response | null {
  const key = `${bucket}:${clientIp(req)}`;
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now - w.start >= 60_000) {
    windows.set(key, { start: now, count: 1 });
    if (windows.size > 10_000) windows.clear();
    return null;
  }
  w.count += 1;
  if (w.count <= perMinute) return null;
  const retry = Math.ceil((60_000 - (now - w.start)) / 1000);
  const res = jsonError(429, 'RATE_LIMITED', `Too many requests. Try again in ${retry} s.`);
  res.headers.set('Retry-After', String(retry));
  return res;
}
