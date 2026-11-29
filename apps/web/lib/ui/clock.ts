'use client';

import { useSyncExternalStore } from 'react';

// The Doom Clock (UI-R4): one module-level store so the FDA request keeps counting while the user
// visits Intake or Radar and comes back. All times are performance.now() readings in this tab.

export const DEADLINE_MS = 24 * 60 * 60 * 1000;

export type ClockPhase = 'idle' | 'running' | 'frozen';
export interface ClockState {
  phase: ClockPhase;
  startedAt: number | null;
  frozenAt: number | null;
  now: number;
  /** slowest X-Generation-Ms of the three export files, as reported by the server */
  serverMs: number | undefined;
}

const IDLE: ClockState = { phase: 'idle', startedAt: null, frozenAt: null, now: 0, serverMs: undefined };
let state: ClockState = IDLE;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function set(next: ClockState) {
  state = next;
  listeners.forEach((fn) => fn());
}

function stopTimer() {
  if (timer !== undefined) clearInterval(timer);
  timer = undefined;
}

/** The FDA request arrives: count down from 24:00:00. No-op while already running or frozen. */
export function startClock(): void {
  if (state.phase !== 'idle') return;
  const t = performance.now();
  set({ phase: 'running', startedAt: t, frozenAt: null, now: t, serverMs: undefined });
  stopTimer();
  timer = setInterval(() => set({ ...state, now: performance.now() }), 250);
}

/** Export finished: freeze and keep the measured elapsed time. */
export function freezeClock(serverMs: number | undefined): void {
  if (state.phase !== 'running') return;
  stopTimer();
  const t = performance.now();
  set({ ...state, phase: 'frozen', frozenAt: t, now: t, serverMs });
}

export function resetClock(): void {
  stopTimer();
  set(IDLE);
}

export function elapsedMs(s: ClockState): number {
  if (s.startedAt === null) return 0;
  return Math.max(0, (s.frozenAt ?? s.now) - s.startedAt);
}

/** "23:59:41" — remaining time, rounded up to the second like a countdown display. */
export function formatRemaining(s: ClockState): string {
  const left = Math.max(0, DEADLINE_MS - elapsedMs(s));
  const total = Math.ceil(left / 1000);
  const hh = Math.floor(total / 3600);
  const mm = Math.floor((total % 3600) / 60);
  const ss = total % 60;
  return [hh, mm, ss].map((n) => String(n).padStart(2, '0')).join(':');
}

/** "1.84 s", "312 ms", "2 min 05 s" */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(2)} s`;
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useClock(): ClockState {
  return useSyncExternalStore(subscribe, () => state, () => IDLE);
}
