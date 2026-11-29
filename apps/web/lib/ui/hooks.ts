'use client';

import { useCallback, useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import type { ApiFailure, ApiResult } from './api';

/** `last` holds the previous key's data while a newer key loads, so a view can stay in place. */
export type Load<T> = { status: 'loading'; last?: T } | { status: 'ok'; data: T } | { status: 'error'; error: ApiFailure };

/**
 * Runs `fn` whenever `key` changes (null = do not run). The result is stored with the key it was
 * fetched for, so a stale response never shows under a newer key and no state is set synchronously
 * inside the effect.
 */
export function useApi<T>(key: string | null, fn: () => Promise<ApiResult<T>>): Load<T> & { retry: () => void } {
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<{ key: string; res: ApiResult<T> } | null>(null);
  const full = key === null ? null : `${key}#${nonce}`;
  const run = useEffectEvent(fn);
  useEffect(() => {
    if (full === null) return;
    let live = true;
    void run().then((res) => {
      if (live) setResult({ key: full, res });
    });
    return () => {
      live = false;
    };
  }, [full]);
  const retry = useCallback(() => setNonce((n) => n + 1), []);
  if (!result || result.key !== full) return result?.res.ok ? { status: 'loading', last: result.res.value, retry } : { status: 'loading', retry };
  return result.res.ok ? { status: 'ok', data: result.res.value, retry } : { status: 'error', error: result.res.error, retry };
}

function mediaStore(query: string) {
  return {
    subscribe(fn: () => void) {
      const m = window.matchMedia(query);
      m.addEventListener('change', fn);
      return () => m.removeEventListener('change', fn);
    },
    get: () => window.matchMedia(query).matches,
  };
}
const reduced = mediaStore('(prefers-reduced-motion: reduce)');
const wide = mediaStore('(min-width: 768px)');

export function useReducedMotion(): boolean {
  return useSyncExternalStore(reduced.subscribe, reduced.get, () => false);
}

/** true at >= 768 px (the map-beside-sidebar layout) */
export function useWide(): boolean {
  return useSyncExternalStore(wide.subscribe, wide.get, () => true);
}

export const TIER_MS = 400;

/**
 * Step counter for the possession spread (UI-R2.4). After `key` changes it counts 1, 2, … one tier
 * every 400 ms; step k means the tiers ranked below k are marked. It stops at steps + 1 ("done"),
 * one tier after the last, so the last tier's drawing can finish. With reduced motion it is done at
 * once. The map renders each element hidden until its tier's step, then gives it a CSS draw.
 */
export function usePossession(key: string | null, steps: number): number {
  const isReduced = useReducedMotion();
  const [anim, setAnim] = useState<{ key: string; step: number }>({ key: '', step: 0 });
  useEffect(() => {
    if (key === null || isReduced || steps === 0) return;
    let step = 1;
    const tick = () => setAnim({ key, step });
    const first = setTimeout(tick, 0);
    const id = setInterval(() => {
      step += 1;
      tick();
      if (step > steps) clearInterval(id);
    }, TIER_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [key, steps, isReduced]);
  if (key === null || isReduced || steps === 0) return steps + 1;
  return anim.key === key ? anim.step : 0;
}
