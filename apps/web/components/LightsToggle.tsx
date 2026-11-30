'use client';

import { useSyncExternalStore } from 'react';
import { applyTheme, readTheme, type Theme } from '@/lib/ui/theme';

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/**
 * "Lights On" switch (VR-R8): a real toggle button whose pressed state is the plain theme. The accessible name stays
 * "Lights On" and aria-pressed carries the state. The visible state is the track-and-knob graphic: off is the knob on
 * the left, hollow, in an outlined track; on is the knob on the right, filled, in a track filled with the accent.
 * No generated state word follows the label. `lights-state` and `data-state` stay as hooks.
 */
export function LightsToggle() {
  const theme = useSyncExternalStore<Theme>(subscribe, readTheme, () => 'haunted');
  const on = theme === 'lights';
  return (
    <button
      type="button"
      className="btn btn-secondary lights-state lights-switch px-3 text-sm"
      data-state={on ? 'on' : 'off'}
      aria-pressed={on}
      aria-label="Lights On"
      onClick={() => {
        applyTheme(on ? 'haunted' : 'lights');
        listeners.forEach((fn) => fn());
      }}
    >
      <svg aria-hidden="true" width="32" height="18" viewBox="0 0 32 18" className="shrink-0">
        <rect className="lights-track" x="1" y="1" width="30" height="16" rx="8" />
        <circle className="lights-knob" cx={on ? 23 : 9} cy="9" r="5" />
      </svg>
      Lights On
    </button>
  );
}
