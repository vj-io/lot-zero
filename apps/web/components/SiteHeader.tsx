'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LightsToggle } from './LightsToggle';

const NAV = [
  { href: '/seance', label: 'Workspace' },
  { href: '/seance/intake', label: 'Upload records' },
  { href: '/seance/radar', label: 'Recall Radar' },
  { href: '/kiro', label: 'Use with Kiro' },
  { href: '/about', label: 'About' },
] as const;

export function SiteHeader() {
  const path = usePathname();
  return (
    <header className="border-b border-hairline bg-bg lg:sticky lg:top-0 lg:z-40">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 md:px-6 lg:gap-x-6">
        <Link href="/" className="display flex min-h-11 items-center gap-2 text-lg tracking-[0.18em] text-text no-underline">
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22">
            <circle cx="11" cy="11" r="9" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="11" cy="11" r="2.5" fill="var(--danger)" />
          </svg>
          LOT ZERO
        </Link>
        <nav aria-label="Main" className="order-3 w-full md:order-none md:w-auto">
          <ul className="flex flex-wrap text-[13px] md:text-sm lg:gap-x-1">
            {NAV.map((n) => {
              const current = n.href === '/seance' ? path === '/seance' : path.startsWith(n.href);
              return (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    aria-current={current ? 'page' : undefined}
                    className={`flex min-h-11 items-center rounded-md px-1.5 lg:px-2 ${current ? 'text-text underline decoration-accent decoration-2 underline-offset-[6px]' : 'text-muted hover:text-text'}`}
                  >
                    {n.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="ml-auto">
          <LightsToggle />
        </div>
      </div>
    </header>
  );
}
