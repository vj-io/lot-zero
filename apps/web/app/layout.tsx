import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Atkinson_Hyperlegible_Mono, Atkinson_Hyperlegible_Next } from 'next/font/google';
import { SiteHeader } from '@/components/SiteHeader';
import { THEME_SCRIPT } from '@/lib/ui/theme';
import './globals.css';

const sans = Atkinson_Hyperlegible_Next({ subsets: ['latin'], display: 'swap', variable: '--font-ahln', weight: ['400', '700', '800'] });
const mono = Atkinson_Hyperlegible_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-ahlm', weight: ['400', '600'] });

export const metadata: Metadata = {
  title: { default: 'LOT ZERO', template: '%s · LOT ZERO' },
  description: 'Trace a contaminated lot through X12, fax, CSV and chat records and produce the FDA 24-hour spreadsheet.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="haunted" suppressHydrationWarning className={`${sans.variable} ${mono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 btn btn-primary">
          Skip to content
        </a>
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
