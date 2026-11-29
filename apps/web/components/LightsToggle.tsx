'use client';

import { useSyncExternalStore } from 'react';
import { applyTheme, readTheme, type Theme } from '@/lib/ui/theme';

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** "Lights On" switch (UI-R6.1): a real toggle button whose pressed state is the plain theme. */
export function LightsToggle() {
  const theme = useSyncExternalStore<Theme>(subscribe, readTheme, () => 'haunted');
  const on = theme === 'lights';
  return (
    <button
      type="button"
      className="btn btn-secondary px-3 text-sm"
      aria-pressed={on}
      onClick={() => {
        applyTheme(on ? 'haunted' : 'lights');
        listeners.forEach((fn) => fn());
      }}
    >
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="shrink-0">
        <circle cx="8" cy="8" r="3.25" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6 13 13M3 13l1.4-1.4M11.6 4.4 13 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      Lights On
    </button>
  );
}
