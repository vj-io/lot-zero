import Link from 'next/link';
import { EvidenceHero } from '@/components/EvidenceHero';
import { Disclaimer } from '@/components/Marks';
import { TwoLineButton } from '@/components/TwoLineButton';

// Landing (VR-R9): the headline, one primary action, the three evidence cards sutured to the toe-tag, the disclaimer.
// Static: no client data and no map code on this route (UI-R1.3).

export default function Home() {
  return (
    <main id="main" className="mx-auto max-w-[1440px] px-4 pb-16 pt-10 md:px-8 md:pt-16 lg:px-8">
      <div className="grid items-start gap-12 lg:grid-cols-12 lg:gap-12">
        <section className="lg:col-span-5 lg:pt-6" aria-labelledby="hero-title">
          <h1 id="hero-title" className="text-[40px] font-extrabold leading-[1.03] tracking-[-0.015em] md:text-[64px]">
            The FDA just called. You have 24 hours.
          </h1>
          <p className="mt-6 max-w-[34em] text-lg md:text-xl md:leading-[1.55]" data-testid="hero-lede">
            LOT ZERO traces one contaminated lot from the farm to every store, using the ship notices, faxes, spreadsheets and chat messages you already have, and writes the FDA&apos;s 24-hour spreadsheet.
          </p>
          <div className="mt-9 flex flex-col items-start gap-5">
            <Link href="/seance" className="btn btn-primary two-line-btn px-6 text-[19px]">
              <TwoLineButton plain="Start the demo" themed="Start the Séance" />
            </Link>
            <Link href="/about" className="link flex min-h-11 items-center">
              How it works and where the numbers come from
            </Link>
          </div>
          <Disclaimer className="mt-12 max-w-[34em]" />
        </section>
        <div className="min-w-0 lg:col-span-7">
          <EvidenceHero />
        </div>
      </div>
    </main>
  );
}
