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
      <div className="mx-auto flex min-h-16 max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1 md:px-8 lg:gap-x-8">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 text-xl font-extrabold tracking-[0.04em] text-text no-underline">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" className="text-danger">
            <circle cx="9" cy="9" r="7.5" fill="none" stroke="currentColor" strokeWidth="2" />
            <circle cx="9" cy="9" r="2.5" fill="currentColor" />
          </svg>
          LOT ZERO
        </Link>
        <nav aria-label="Main" className="order-3 w-full md:order-none md:w-auto">
          <ul className="flex flex-wrap gap-x-1 text-[14px] lg:text-[15px]">
            {NAV.map((n) => {
              const current = n.href === '/seance' ? path === '/seance' : path.startsWith(n.href);
              return (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    aria-current={current ? 'page' : undefined}
                    className={`flex min-h-11 items-center rounded-md px-2 text-text lg:px-3 ${current ? 'bg-surface-2 font-bold' : 'hover:bg-surface-2'}`}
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
