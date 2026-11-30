import { describe, expect, it, vi } from 'vitest';
import { clientIp } from './rate-limit';

const req = (headers: Record<string, string>) => new Request('http://test/x', { headers });

describe('rate limiter (review L1)', () => {
  it('client IP: cf-connecting-ip first, never x-real-ip, else the last x-forwarded-for hop, else local', () => {
    expect(clientIp(req({ 'x-forwarded-for': '6.6.6.6, 10.0.0.1, 203.0.113.9' }))).toBe('203.0.113.9');
    expect(clientIp(req({ 'x-forwarded-for': '203.0.113.9' }))).toBe('203.0.113.9');
    expect(clientIp(req({ 'cf-connecting-ip': '198.51.100.4', 'x-forwarded-for': '6.6.6.6, 203.0.113.9' }))).toBe('198.51.100.4');
    expect(clientIp(req({ 'x-real-ip': '6.6.6.6', 'x-forwarded-for': '6.6.6.6, 203.0.113.9' }))).toBe('203.0.113.9');
    expect(clientIp(req({ 'x-forwarded-for': ' , ' }))).toBe('local');
    expect(clientIp(req({}))).toBe('local');
  });

  it('a client rotating its own first x-forwarded-for hop stays in one window', async () => {
    vi.resetModules();
    const { rateLimit } = await import('./rate-limit');
    const statuses = ['1.1.1.1', '2.2.2.2', '3.3.3.3'].map((spoof) => rateLimit(req({ 'x-forwarded-for': `${spoof}, 203.0.113.50` }), 'rot', 2)?.status ?? 200);
    expect(statuses).toEqual([200, 200, 429]);
  });

  it('a full table evicts the oldest window, not every window', async () => {
    vi.resetModules();
    const { rateLimit } = await import('./rate-limit');
    const MAX_WINDOWS = 10_000; // the table size in rate-limit.ts
    const hit = (ip: string) => rateLimit(req({ 'cf-connecting-ip': ip }), 'evict', 1)?.status ?? 200;
    for (let i = 0; i < MAX_WINDOWS - 1; i++) hit(`10.1.${i >> 8}.${i & 255}`);
    expect(hit('victim')).toBe(200);
    expect(hit('victim')).toBe(429); // positive control: limited before the table fills
    hit('one-more'); // table passes MAX_WINDOWS
    expect(hit('victim')).toBe(429); // still limited: only the oldest filler window went
    expect(hit('10.1.0.0')).toBe(200); // the oldest window was the one evicted
  });

  it('a window that restarts counts as new for eviction', async () => {
    vi.resetModules();
    const { rateLimit } = await import('./rate-limit');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-11-30T10:00:00Z') });
    try {
      const hit = (ip: string) => rateLimit(req({ 'cf-connecting-ip': ip }), 'restart', 1)?.status ?? 200;
      hit('early'); // first window in the table
      for (let i = 0; i < 10_000 - 1; i++) hit(`10.2.${i >> 8}.${i & 255}`);
      vi.setSystemTime(Date.now() + 61_000);
      expect(hit('early')).toBe(200); // a new window starts: now the newest entry
      expect(hit('early')).toBe(429);
      hit('one-more'); // past the table size: the oldest entry (a filler) goes
      expect(hit('early')).toBe(429);
    } finally {
      vi.useRealTimers();
    }
  });
});
