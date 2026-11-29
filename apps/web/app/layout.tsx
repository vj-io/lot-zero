import type { ReactNode } from 'react';
import './globals.css';

export const metadata = { title: 'LOT ZERO', description: 'Find Patient Zero. Exorcise the recall.' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
