import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Bodoni_Moda, IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google';
import { SiteHeader } from '@/components/SiteHeader';
import { THEME_SCRIPT } from '@/lib/ui/theme';
import './globals.css';

const bodoni = Bodoni_Moda({ subsets: ['latin'], display: 'swap', variable: '--font-bodoni', weight: ['500', '600', '700'] });
const plexSans = IBM_Plex_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-plex-sans', weight: ['400', '500', '600'] });
const plexMono = IBM_Plex_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-plex-mono', weight: ['400', '500', '600'] });

export const metadata: Metadata = {
  title: { default: 'LOT ZERO', template: '%s · LOT ZERO' },
  description: 'Trace a contaminated lot through X12, fax, CSV and chat records and produce the FDA 24-hour spreadsheet.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="haunted" suppressHydrationWarning className={`${bodoni.variable} ${plexSans.variable} ${plexMono.variable}`}>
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
