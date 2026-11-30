import type { Ref } from 'react';
import { ROOT_TLC } from './root-tlc';

// The lot toe-tag (VR-R9.5): the one lot the three records name. A clipped paper shape; in Lights On it gets a
// 1 px control-colour outline drawn inside the box (see .toe-tag in globals.css), so nothing moves between themes.

export function TagToe({ className = '', ref }: { className?: string; ref?: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className={`toe-tag draw ${className}`} data-testid="toe-tag">
      <span className="absolute left-[6.6%] top-[44%] h-[22px] w-[22px] rounded-full border-[3px] border-ink bg-bg" aria-hidden="true" />
      <p className="m-0 mono text-[24px] font-semibold leading-[1.15] md:text-[3.6cqw]">
        {ROOT_TLC.slice(0, 8)}
        <wbr />
        {ROOT_TLC.slice(8)}
      </p>
      <p className="m-0 mt-2 text-[15px] md:text-[2.25cqw]">Romaine, whole head</p>
      <p className="m-0 mt-4 inline-flex items-center gap-1.5 text-[16px] font-extrabold text-danger-paper md:text-[2.4cqw]">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 12 12" className="shrink-0">
          <circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="6" cy="6" r="2" fill="currentColor" />
        </svg>
        Patient Zero
      </p>
    </div>
  );
}
