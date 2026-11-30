import Link from 'next/link';
import { EvidenceHero } from '@/components/EvidenceHero';
import { Disclaimer, Plate } from '@/components/Marks';

// Landing (UI-R1, UI-2): one line, one primary action, the three evidence cards, the disclaimer.
// Static: no client data and no map code on this route (UI-R1.3).

export default function Home() {
  return (
    <main id="main" className="mx-auto max-w-[1280px] px-4 pb-16 pt-10 md:px-6 md:pt-16">
      <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
        <section className="lg:col-span-5" aria-labelledby="hero-title">
          <Plate>Plate I · Patient Zero</Plate>
          <div className="double-rule themed-only mt-3 w-24" aria-hidden="true" />
          <h1 id="hero-title" className="brass mt-6 text-[2.75rem] font-semibold leading-[1.05] tracking-[0.01em] md:text-[4rem]">
            The FDA just called. You have 24 hours.
          </h1>
          <p className="mt-6 max-w-[48ch] text-lg" data-testid="hero-lede">
            LOT ZERO traces one contaminated lot from the farm to every store, using the ship notices, faxes, spreadsheets and chat messages you already have, and writes the FDA&apos;s 24-hour spreadsheet.
          </p>
          <div className="mt-10 flex flex-col items-start gap-4">
            <Link href="/seance" className="btn btn-primary min-h-14 px-6 text-lg">
              <span className="themed-only flex flex-col items-start leading-tight">
                <span>Start the Séance</span>
                <span className="text-sm font-medium">Start the demo</span>
              </span>
              <span className="lights-only">Start the demo</span>
            </Link>
            <Link href="/about" className="link flex min-h-11 items-center text-sm">
              How it works and where the numbers come from
            </Link>
          </div>
          <Disclaimer className="mt-10 max-w-[44ch]" />
        </section>
        <div className="lg:col-span-7">
          <EvidenceHero />
        </div>
      </div>
    </main>
  );
}
