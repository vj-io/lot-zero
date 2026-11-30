'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import type { RadarMatch, RadarReport, RadarResponse } from '@lotzero/core';
import { categoryLeads, type CategoryLead } from '@lotzero/radar/category';
import { getLots, getRadar } from '@/lib/ui/api';
import { plural } from '@/lib/ui/format';
import { orderCandidates } from '@/lib/ui/links';
import { useApi } from '@/lib/ui/hooks';
import { getSession } from '@/lib/ui/session';
import { Plate } from '../Marks';

// Recall Radar (RR-R1 … RR-R4, RR-6, RR-7): public openFDA food enforcement reports, possible
// matches first, other reports collapsed, the bundled sample in its own labelled section.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function ymd(s: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(s);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ''} ${m[1]}` : s;
}
function utc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()] ?? ''} ${d.getUTCFullYear()}, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
}

const SOURCE: Record<RadarResponse['source'], { label: string; note: string; cls: string }> = {
  live: { label: 'Live', note: 'fresh from openFDA (kept for up to 15 minutes)', cls: 'border-ok' },
  cached: { label: 'Cached', note: 'openFDA did not answer; this is the last good copy', cls: 'border-uncertain border-dashed' },
  sample: { label: 'Sample', note: 'bundled sample data only', cls: 'border-accent' },
};

/** The candidate lots (up to 100) travel to the map as switchable chips (RR-R3.1). */
function traceHref(m: RadarMatch, patientZero: string): string {
  // Patient Zero first when it is a candidate (BFD-R7 / RR-R3.1), then the engine's order
  const lots = orderCandidates(m.candidateTlcs, patientZero).slice(0, 100);
  return `/seance?tlc=${encodeURIComponent(lots[0] ?? '')}&lots=${encodeURIComponent(lots.join(','))}`;
}

function ReportFacts({ r }: { r: RadarReport }) {
  return (
    <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[9rem_1fr]">
      <dt className="text-muted">Recalling firm</dt>
      <dd>{r.recallingFirm}</dd>
      <dt className="text-muted">Product</dt>
      <dd className="max-w-[70ch]">{r.productDescription}</dd>
      <dt className="text-muted">Reason</dt>
      <dd className="max-w-[70ch]">{r.reasonForRecall}</dd>
      <dt className="text-muted">Classification</dt>
      <dd>
        {r.classification} · reported {ymd(r.reportDate)}
        {r.status ? ` · ${r.status}` : ''}
      </dd>
      <dt className="text-muted">Recall number</dt>
      <dd className="mono">{r.recallNumber}</dd>
    </dl>
  );
}

function MatchCard({ m, patientZero }: { m: RadarMatch; patientZero: string }) {
  const field = m.matchedField === 'recallingFirm' ? 'recalling firm' : 'product description';
  return (
    <li className="panel p-4 md:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">
          Possible match: {m.matchedName}
          {m.report.sample && <span className="tag ml-2 align-middle">Sample data</span>}
        </h3>
        <p className="text-sm">
          <span className="mono text-lg">{m.score.toFixed(2)}</span> <span className="text-muted">match score</span>
        </p>
      </div>
      <p className="mt-1 text-sm text-muted">
        Matched on the report&apos;s {field} against your {m.matchedPartnerId ? 'trading partner' : 'product'} “{m.matchedName}”. A possible match is not a confirmed link.
      </p>
      <ReportFacts r={m.report} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {m.candidateTlcs.length > 0 ? (
          <>
            <Link className="btn btn-primary" href={traceHref(m, patientZero)}>
              Trace matching lots
            </Link>
            <span className="text-sm text-muted">
              {plural(m.candidateTlcs.length, 'lot')} from that {m.matchedPartnerId ? 'partner' : 'product'} in the window open on the map as switchable lots
              {m.candidateTlcs.length > 100 ? ' (the first 100)' : ''}
            </span>
          </>
        ) : (
          <span className="text-sm text-muted">None of your lots from that {m.matchedPartnerId ? 'partner' : 'product'} fall in the window.</span>
        )}
      </div>
    </li>
  );
}

const CATEGORY_LEAD_LABEL = 'Category lead — not a supplier match';

/** BFS-R9: a report about a food you carry, from none of your partners. No trace link: there is no supplier to follow. */
function LeadCard({ l }: { l: CategoryLead }) {
  return (
    <li className="panel border-dashed p-4 md:p-5">
      <h3 className="font-semibold">
        {CATEGORY_LEAD_LABEL}: {l.commodity}
      </h3>
      <p className="mt-1 text-sm text-muted">
        The report names {l.commodity}, a food your products contain. It does not name any of your trading partners or products, so check whether you carry this firm&apos;s product.
      </p>
      <ReportFacts r={l.report} />
    </li>
  );
}

export function Radar({ patientZero }: { patientZero: string }) {
  const radar = useApi('radar', () => getRadar());
  // the commodities come from the products in your records (seed and this browser's session)
  const lots = useApi('radar-lots', () => getLots(getSession()));
  const products = useMemo(() => (lots.status === 'ok' ? [...new Set(lots.data.lots.filter((l) => !l.isOrphan).map((l) => l.productName))].map((name) => ({ name })) : null), [lots]);
  const leads = useMemo(() => (radar.status === 'ok' && products ? categoryLeads(radar.data.others, products) : null), [radar, products]);
  return (
    <main id="main" className="mx-auto max-w-[1100px] px-4 pb-16 pt-6 md:px-6">
      <Plate>Plate V · The Radar</Plate>
      <h1 className="display mt-1 text-3xl font-semibold md:text-4xl">Recall Radar</h1>
      <p className="mt-2 max-w-[66ch] text-muted">Recent FDA food enforcement reports, checked against your trading partners and products. A match here is a lead to check, never a confirmed link.</p>

      {radar.status === 'loading' && <p className="mt-6 text-muted">Fetching enforcement reports from openFDA…</p>}
      {radar.status === 'error' && (
        <div role="alert" className="panel mt-6 p-4 md:p-5">
          <p className="font-semibold">Enforcement reports are unavailable.</p>
          <p className="mt-1 text-sm">{radar.error.message}</p>
          <button type="button" className="btn btn-secondary mt-3" onClick={radar.retry}>
            Try again
          </button>
        </div>
      )}
      {radar.status === 'ok' && (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm" data-testid="radar-source">
            <span className={`rounded-md border-2 px-2 py-0.5 font-semibold ${SOURCE[radar.data.source].cls}`}>{SOURCE[radar.data.source].label}</span>
            <span>
              openFDA · public FDA data ·{' '}
              <a className="link inline-flex min-h-11 items-center" href="https://open.fda.gov/terms/" target="_blank" rel="noopener noreferrer">
                openFDA terms
              </a>
            </span>
            <span className="text-muted">
              Fetched {utc(radar.data.fetchedAt)} · reports since {ymd(radar.data.since)} · {SOURCE[radar.data.source].note}. The data does not imply FDA endorsement of LOT ZERO.
            </span>
          </div>
          {radar.data.error && <p className="mt-2 text-sm text-muted">Note from the fetch: {radar.data.error}</p>}

          <section aria-labelledby="matches-title" className="mt-8">
            <h2 id="matches-title" className="display text-2xl font-semibold">
              Possible matches <span className="mono text-lg text-muted">({radar.data.matches.length})</span>
            </h2>
            {radar.data.matches.length ? (
              <ul className="mt-3 flex flex-col gap-4">
                {radar.data.matches.map((m) => (
                  <MatchCard key={m.report.recallNumber} m={m} patientZero={patientZero} />
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-muted">No report in this window names one of your trading partners or products.</p>
            )}
          </section>

          {leads && (
            <section aria-labelledby="leads-title" className="double-rule mt-10 pt-8">
              <h2 id="leads-title" className="display text-2xl font-semibold">
                Category leads <span className="mono text-lg text-muted">({leads.length})</span>
              </h2>
              <p className="mt-1 max-w-[66ch] text-sm text-muted">
                {CATEGORY_LEAD_LABEL}. These {SOURCE[radar.data.source].label.toLowerCase()} reports name a food your products contain, from a firm that is none of your trading partners. They are listed apart from the possible matches above and never counted with them.
              </p>
              {leads.length ? (
                <ul className="mt-3 flex flex-col gap-4">
                  {leads.map((l) => (
                    <LeadCard key={l.report.recallNumber} l={l} />
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-muted">No report in this window names a food your products contain.</p>
              )}
            </section>
          )}

          <section aria-labelledby="sample-title" className="double-rule mt-10 pt-8">
            <h2 id="sample-title" className="display text-2xl font-semibold">
              Sample data
            </h2>
            <p className="mt-1 max-w-[66ch] text-sm text-muted">A bundled, invented enforcement report, kept apart from the FDA results above. It shows what a match looks like when the live feed has none.</p>
            {radar.data.sample.matches.length ? (
              <ul className="mt-3 flex flex-col gap-4">
                {radar.data.sample.matches.map((m) => (
                  <MatchCard key={m.report.recallNumber} m={m} patientZero={patientZero} />
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-muted">The sample report matches none of your partners or products.</p>
            )}
          </section>

          <section aria-labelledby="others-title" className="double-rule mt-10 pt-8">
            <h2 id="others-title" className="display text-2xl font-semibold">
              Other reports <span className="mono text-lg text-muted">({radar.data.others.length})</span>
            </h2>
            <p className="mt-1 text-sm text-muted">Reports in the window that match none of your partners or products.</p>
            {radar.data.others.length > 0 && (
              <details className="mt-3">
                <summary className="btn btn-secondary inline-flex cursor-pointer list-none">Show {plural(radar.data.others.length, 'report')}</summary>
                <ul className="mt-3 divide-y divide-hairline rounded-md border border-hairline">
                  {radar.data.others.map((r) => (
                    <li key={r.recallNumber} className="p-3 text-sm">
                      <p className="font-semibold">{r.recallingFirm}</p>
                      <p className="line-clamp-2 max-w-[80ch] text-muted">{r.productDescription}</p>
                      <p className="mono mt-1 text-xs">
                        {r.recallNumber} · {r.classification} · {ymd(r.reportDate)}
                      </p>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        </>
      )}
    </main>
  );
}
