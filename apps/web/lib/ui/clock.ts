'use client';

import { useSyncExternalStore } from 'react';
import type { ExportFile } from './api';

// The Doom Clock (UI-R4): one module-level store so the FDA request keeps counting while the user
// visits Intake or Radar and comes back. All times are performance.now() readings in this tab.
// BFD-R1: the store belongs to one key (lot code + session version). A different key resets it, and the
// export files live here with the clock, so coming back to the same lot and session shows the downloads.

export const DEADLINE_MS = 24 * 60 * 60 * 1000;

export type ClockPhase = 'idle' | 'running' | 'frozen';
/** One finished export file and the object URL its download link uses. */
export interface ClockFile {
  file: ExportFile;
  url: string;
}
export interface ClockState {
  /** the lot and session this clock belongs to; null before the first bind */
  key: string | null;
  /** the export files of the frozen request; their object URLs are revoked on replace, key change and reset */
  files: ClockFile[];
  phase: ClockPhase;
  startedAt: number | null;
  frozenAt: number | null;
  now: number;
  /** slowest X-Generation-Ms of the export files, as reported by the server */
  serverMs: number | undefined;
  /** from the Generate click to the last file arriving, measured in this browser (BFS-R4) */
  exportMs: number | undefined;
}

export const IDLE_CLOCK: ClockState = { key: null, files: [], phase: 'idle', startedAt: null, frozenAt: null, now: 0, serverMs: undefined, exportMs: undefined };
let state: ClockState = IDLE_CLOCK;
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

function revokeAll(files: ClockFile[]) {
  for (const f of files) URL.revokeObjectURL(f.url);
}

export function getClock(): ClockState {
  return state;
}

/** The FDA request arrives: count down from 24:00:00. No-op while already running or frozen. */
export function startClock(): void {
  if (state.phase !== 'idle') return;
  const t = performance.now();
  set({ ...state, phase: 'running', startedAt: t, frozenAt: null, now: t, serverMs: undefined, exportMs: undefined });
  stopTimer();
  timer = setInterval(() => set({ ...state, now: performance.now() }), 250);
}

/**
 * Tie the clock to a lot and session (BFD-R1 / UI-R4). A different key resets it to idle for that key;
 * the clock then starts only once the trace has loaded, so a lot that does not exist never gets a clock.
 * The same key again changes nothing: a running clock keeps counting and a frozen one keeps its files.
 */
export function bindClock(key: string, loaded: boolean): void {
  if (state.key !== key) {
    stopTimer();
    revokeAll(state.files);
    set({ ...IDLE_CLOCK, key });
  }
  if (loaded) startClock();
}

/** Keep the export files with the clock. The previous files' object URLs are revoked. */
export function setClockFiles(files: ClockFile[]): void {
  revokeAll(state.files);
  set({ ...state, files });
}

/** Export finished: freeze and keep the measured elapsed time, the server's generation time and the click-to-last-file time. */
export function freezeClock(serverMs: number | undefined, exportMs?: number): void {
  if (state.phase !== 'running') return;
  stopTimer();
  const t = performance.now();
  set({ ...state, phase: 'frozen', frozenAt: t, now: t, serverMs, exportMs });
}

const COUNT_WORD = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

/** "Six files generated", "One file generated" (BFS-R4). */
export function filesGenerated(files: number): string {
  return `${COUNT_WORD[files] ?? String(files)} ${files === 1 ? 'file' : 'files'} generated`;
}

/**
 * BFS-R4: the export headline is the server's generation time of the files ("Six files generated in 216 ms"), never the
 * time since the page loaded. With no server time reported, it names the files and invents no number.
 */
export function exportHeadline(files: number, serverMs: number | undefined): string {
  const what = filesGenerated(files);
  return serverMs === undefined ? what : `${what} in ${formatDuration(serverMs)}`;
}

export function resetClock(): void {
  stopTimer();
  revokeAll(state.files);
  set(IDLE_CLOCK);
}

/** A new FDA request for the same lot and session: reset, then count again from 24:00:00. */
export function restartClock(): void {
  const key = state.key;
  resetClock();
  if (key !== null) bindClock(key, true);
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
  return useSyncExternalStore(subscribe, () => state, () => IDLE_CLOCK);
}
