import type { Metadata } from 'next';
import Link from 'next/link';
import { Disclaimer, Plate } from '@/components/Marks';

export const metadata: Metadata = { title: 'About' };

// UI-14: how it works, the statistics with sources and years, what is synthetic, how Kiro was used.
// Only figures with a cited source or a count taken from this repository appear here.

const STEPS = [
  {
    title: 'Read the formats the supply chain still runs on',
    body: 'An X12 856 advance ship notice is parsed segment by segment. A CSV export has its headers mapped to Key Data Elements, and a person confirms the mapping. A faxed certificate is read by a vision model, or by the bundled sample extraction when no model is configured, and a person confirms every field before it counts. A chat message with a photo of a batch card is read the same way and confirmed field by field.',
  },
  {
    title: 'Stitch them into one EPCIS graph',
    body: 'Every record becomes a Critical Tracking Event (harvest, cool, initial pack, ship, receive, transformation) keyed by its Traceability Lot Code (TLC), with its source format and confidence kept beside it. The same graph exports as GS1 EPCIS 2.0 JSON-LD.',
  },
  {
    title: 'Trace the lot both ways',
    body: 'A deterministic engine walks backward to the TLC Source and forward through every transformation to each location that received the lot, and checks mass balance at each transformation. Models never decide what is affected.',
  },
  {
    title: 'Hand the FDA its spreadsheet',
    body: 'The trace becomes the electronic sortable spreadsheet FSMA 204 asks for, as CSV and XLSX, and the Doom Clock shows how long it took, measured in the browser.',
  },
] as const;

export default function About() {
  return (
    <main id="main" className="mx-auto max-w-[880px] px-4 pb-20 pt-10 md:px-6 md:pt-14">
      <Plate>Plate IV · The Method</Plate>
      <h1 className="brass mt-3 text-4xl font-semibold leading-tight md:text-5xl">How LOT ZERO works</h1>
      <p className="mt-6 max-w-[64ch] text-lg">
        When a lot of food makes people sick, the records that say where it went arrive as EDI files, faxes, spreadsheets and chat photos. LOT ZERO reads them, joins them into one traceability graph, finds every place the lot reached and writes the file the FDA asks for.
      </p>

      <section aria-labelledby="how" className="mt-14">
        <h2 id="how" className="display text-2xl font-semibold">
          From four formats to one FDA file
        </h2>
        <ol className="mt-6 space-y-6">
          {STEPS.map((s, i) => (
            <li key={s.title} className="grid grid-cols-[2.5rem_1fr] gap-4">
              <span className="display text-2xl text-muted" aria-hidden="true">
                {['I', 'II', 'III', 'IV'][i]}
              </span>
              <div>
                <h3 className="font-semibold">{s.title}</h3>
                <p className="mt-1 max-w-[66ch] text-muted">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="why" className="double-rule mt-14 pt-10">
        <h2 id="why" className="display text-2xl font-semibold">
          Why 24 hours matters
        </h2>
        <dl className="mt-6 grid gap-6 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-muted">Foodborne illness in the US each year</dt>
            <dd className="mono mt-1 text-xl">
              <span className="block">48 million ill</span>
              <span className="block">128,000 hospitalised</span>
              <span className="block">3,000 deaths</span>
            </dd>
            <dd className="mt-1 text-sm text-muted">CDC estimates, published 2011</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">FSMA 204 records deadline</dt>
            <dd className="mono mt-1 text-xl">24 hours</dd>
            <dd className="mt-1 text-sm text-muted">21 CFR Part 1 Subpart S: an electronic sortable spreadsheet within 24 hours of an FDA request. Compliance date moved to 20 July 2028.</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Average direct cost of a recall</dt>
            <dd className="mono mt-1 text-xl">about $10 million</dd>
            <dd className="mt-1 text-sm text-muted">2010 study for FMI, GMA and GS1 US. Dated: treat it as an order of magnitude.</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="synthetic" className="double-rule mt-14 pt-10">
        <h2 id="synthetic" className="display text-2xl font-semibold">
          What is synthetic
        </h2>
        <p className="mt-4 max-w-[66ch] text-muted">
          Everything in the demo chain is invented: Hollow Creek Salad Co., its farms, cooler, plant, distribution centres and the forty Lantern Market stores, every lot code, every GLN (all start with the unassigned prefix 09999) and every sample file. The records are generated the same way on every visit from one fixed seed. The only real data is on the Recall Radar page, which reads public FDA enforcement reports from openFDA and labels anything cached or bundled.
        </p>
      </section>

      <section aria-labelledby="kiro" className="double-rule mt-14 pt-10">
        <h2 id="kiro" className="display text-2xl font-semibold">
          Built with Kiro
        </h2>
        <ul className="mt-4 max-w-[66ch] list-disc space-y-2 pl-5 text-muted">
          <li>
            <span className="text-text">Specs:</span> fifteen specs (eleven features and four bugfixes) with EARS requirements and a task list each; eight of them were created in Kiro, and requirement IDs appear in test names.
          </li>
          <li>
            <span className="text-text">Steering:</span> seven steering files hold the product rules, the FSMA 204 glossary, the X12 grammar and the interface rules this page follows.
          </li>
          <li>
            <span className="text-text">Hooks:</span> seven agent hooks, among them property tests on parser save, a guard on golden fixtures for both file writes and shell commands, and an accessibility check on components.
          </li>
          <li>
            <span className="text-text">Custom agents:</span> three path-scoped agents (an EDI parser specialist, a read-only FDA auditor and a costume designer for this interface).
          </li>
          <li>
            <span className="text-text">MCP:</span> the <code>lotzero-mcp</code> server gives Kiro live access to the trace engine and exports while they are built.
          </li>
          <li>
            <span className="text-text">Property-based tests:</span> parsers, the trace engine and the exports are checked with generated inputs; any counterexample the checks find is kept as a regression test.
          </li>
        </ul>
      </section>

      <section className="double-rule mt-14 pt-10">
        <p className="text-muted">
          Open source under the MIT licence.{' '}
          <Link className="link inline-flex min-h-11 items-center" href="/seance">
            Open the workspace
          </Link>
        </p>
        <Disclaimer className="mt-3" />
      </section>
    </main>
  );
}
