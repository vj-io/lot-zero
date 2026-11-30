import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CopyBlock } from '@/components/CopyBlock';
import { Disclaimer, Plate, Term } from '@/components/Marks';
import { loadKiroEvidence, total, type Count } from '@/lib/server/kiro-evidence';

export const metadata: Metadata = { title: 'Use with Kiro' };

// Static: the "How Kiro built LOT ZERO" numbers are read from docs/kiro-evidence/SUMMARY.md and docs/KIRO_LEDGER.md
// when the page is built, by lib/server/kiro-evidence.ts. Nothing on this page is typed in by hand.
export const dynamic = 'force-static';

const MCP_URL = 'https://lot-zero.onrender.com/api/mcp';
const REPO = 'https://github.com/vj-io/lot-zero';
const CREW_REPO = 'https://github.com/vj-io/lotzero-crew';

const INSTALL_POWER = `git clone ${REPO}.git && kiro-cli powers install lot-zero/powers/lotzero`;
const POWER_URL = `${REPO}/tree/main/powers/lotzero`;
const HEADLESS = `kiro-cli chat --v3 --no-interactive --trust-tools='kiro_powers,@lotzero/*' "Trace TLC-ROM-0412 both ways and list the affected stores."`;
const MCP_JSON = JSON.stringify({ mcpServers: { lotzero: { url: MCP_URL } } }, null, 2);
const CREW_INSTALL = `kirocrew app install ${CREW_REPO}`;
const CREW_ENABLE = 'kirocrew app enable lotzero-crew';

const TOOLS = [
  ['trace_lot', 'trace a TLC backward, forward or both; affected lots and locations'],
  ['scope_shrink', 'lot-level recall against a SKU and date-range recall, in pounds and stores'],
  ['export_fda_sheet', 'the FDA sortable spreadsheet as CSV, XLSX or FDA’s template (fda-template)'],
  ['export_epcis', 'a GS1 EPCIS 2.0 JSON-LD document of the trace'],
  ['list_data_gaps', 'missing KDEs, orphan lots, receipts with no ship record, mass-balance flags'],
  ['hold_lists', 'per-store hold lists for every affected DC and store, as CSV or a printable HTML pack'],
  ['openfda_search', 'FDA food enforcement reports matched against trading partners'],
  ['ingest_edi', 'preview an X12 856 or 850 as CTEs (nothing is stored)'],
] as const;

const fmt = (n: number) => n.toLocaleString('en-US');

function Breakdown({ items, testId }: { items: Count[]; testId: string }) {
  if (items.length === 0) return <p className="mt-1 text-sm text-muted">None recorded.</p>;
  return (
    <ul className="mt-2 space-y-1 text-sm" data-testid={testId}>
      {items.map((c) => (
        <li key={c.name} className="flex flex-wrap justify-between gap-x-3">
          <code className="break-all text-muted">{c.name}</code>
          <span className="mono">{fmt(c.count)}</span>
        </li>
      ))}
    </ul>
  );
}

function Section({ id, n, themed, plain, children }: { id: string; n: string; themed: string; plain: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="double-rule mt-14 pt-10" data-testid={`section-${id}`}>
      <h2 id={id} className="display text-2xl font-semibold">
        <span className="mono mr-2 text-base text-muted" aria-hidden="true">
          {n}
        </span>
        <Term themed={themed} plain={plain} wrap />
      </h2>
      {children}
    </section>
  );
}

export default function KiroPage() {
  const ev = loadKiroEvidence();
  return (
    <main id="main" className="mx-auto max-w-[880px] px-4 pb-20 pt-10 md:px-6 md:pt-14">
      <Plate>Plate VI · The Bindings</Plate>
      <h1 className="brass mt-3 text-4xl font-semibold leading-tight md:text-5xl">Use LOT ZERO from Kiro</h1>
      <p className="mt-6 max-w-[64ch] text-lg">
        A QA team that already works in Kiro can trace a TLC, list affected locations and draft the FDA sortable spreadsheet from chat, with nothing to build. The tools run on the hosted LOT ZERO engine over the synthetic demo chain.
      </p>

      <Section id="power" n="I" themed="Summon" plain="Install the LOT ZERO power in Kiro">
        <p className="mt-4 max-w-[66ch] text-muted">
          The power bundles the hosted MCP server, an FSMA 204 glossary (TLC, TLC Source, CTE, KDE, Transformation) and guidance on which tool answers which question. It activates when a prompt mentions a trace, a recall, a TLC or the FDA spreadsheet.
        </p>
        <CopyBlock primary testId="copy-power" label="Install command (Kiro CLI)" text={INSTALL_POWER} />
        <p className="mt-4 max-w-[66ch] text-sm text-muted">
          In the Kiro IDE: Powers panel → Add Custom Power → Import power from a repository URL, then paste <code className="break-all text-text">{POWER_URL}</code>. Remove it with <code className="text-text">kiro-cli powers uninstall lotzero</code>.
        </p>
        <CopyBlock label="Headless check (trusts only the power and its tools)" text={HEADLESS} />
        <h3 className="mt-6 font-semibold">Prompts to try</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
          <li>Trace TLC-ROM-0412 both ways and list the affected stores.</li>
          <li>Draft the FDA sortable spreadsheet for TLC-ROM-0412 in FDA’s template.</li>
          <li>Which trading partners have data gaps, and what is missing for each?</li>
          <li>Run a mock recall for TLC-ROM-0412: trace, scope, data gaps and the FDA spreadsheet.</li>
        </ul>
      </Section>

      <Section id="mcp" n="II" themed="Open the line" plain="Connect any MCP client">
        <p className="mt-4 max-w-[66ch] text-muted">
          Any client that speaks MCP over Streamable HTTP can use the same eight tools. No key is needed; every tool reads the synthetic demo tenant, and only the export tools create files.
        </p>
        <CopyBlock testId="copy-mcp-url" label="Remote MCP URL" text={MCP_URL} />
        <CopyBlock testId="copy-mcp-json" label="MCP config (for example .kiro/settings/mcp.json)" text={MCP_JSON} />
        <h3 className="mt-6 font-semibold">Tools</h3>
        <dl className="mt-2 space-y-2 text-sm">
          {TOOLS.map(([name, what]) => (
            <div key={name} className="grid gap-x-4 sm:grid-cols-[11rem_1fr]">
              <dt>
                <code>{name}</code>
              </dt>
              <dd className="text-muted">{what}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="crew" n="III" themed="Post the Warden" plain="Run the Recall Warden in Kiro Crew">
        <p className="mt-4 max-w-[66ch] text-muted">
          The Recall Warden is a Kiro Crew app: a weekly mock-recall drill, one worker per supplier for data gaps, and a daily openFDA watch. Every outward action is a draft for a person. Source and setup notes:{' '}
          <a className="link break-all" href={CREW_REPO}>
            github.com/vj-io/lotzero-crew
          </a>
          .
        </p>
        <CopyBlock testId="copy-crew-install" label="Install the app" text={CREW_INSTALL} />
        <CopyBlock testId="copy-crew-enable" label="Enable it (after trusting it in the Crew dashboard)" text={CREW_ENABLE} />
      </Section>

      <Section id="built" n="IV" themed="The ledger" plain="How Kiro built LOT ZERO">
        {ev.ok ? (
          <>
            <p className="mt-4 max-w-[66ch] text-muted">
              Counted from the raw Kiro CLI transcripts and the build ledger when this page was built. Source files: <code className="text-text">docs/kiro-evidence/SUMMARY.md</code> and <code className="text-text">docs/KIRO_LEDGER.md</code>.
            </p>
            <dl className="mt-6 grid gap-6 sm:grid-cols-2">
              <div className="panel p-4">
                <dt className="text-sm text-muted">Recorded Kiro sessions</dt>
                <dd className="mono mt-1 text-3xl" data-testid="kiro-sessions">
                  {fmt(ev.value.sessions)}
                </dd>
              </div>
              <div className="panel p-4">
                <dt className="text-sm text-muted">Spec-task sub-agents</dt>
                <dd className="mono mt-1 text-3xl" data-testid="kiro-subagents">
                  {fmt(ev.value.specSubagents)}
                </dd>
              </div>
              <div className="panel p-4">
                <dt className="text-sm text-muted">Hook fires</dt>
                <dd className="mono mt-1 text-3xl" data-testid="kiro-hook-total">
                  {fmt(total(ev.value.hookFires))}
                </dd>
                <dd>
                  <Breakdown items={ev.value.hookFires} testId="kiro-hooks" />
                </dd>
              </div>
              <div className="panel p-4">
                <dt className="text-sm text-muted">MCP tool calls</dt>
                <dd className="mono mt-1 text-3xl" data-testid="kiro-mcp-total">
                  {fmt(total(ev.value.mcpCalls))}
                </dd>
                <dd>
                  <Breakdown items={ev.value.mcpCalls} testId="kiro-mcp" />
                </dd>
              </div>
              <div className="panel p-4">
                <dt className="text-sm text-muted">Specs run by Kiro’s spec workflow</dt>
                <dd className="mono mt-1 text-3xl" data-testid="kiro-specs-count">
                  {fmt(ev.value.kiroSpecs.length)}
                </dd>
                <dd>
                  <ul className="mt-2 space-y-1 text-sm" data-testid="kiro-specs">
                    {ev.value.kiroSpecs.map((s) => (
                      <li key={s.name} className="flex flex-wrap justify-between gap-x-3">
                        <code className="break-all text-muted">{s.name}</code>
                        <span className="mono">
                          {fmt(s.done)} / {fmt(s.total)} tasks
                        </span>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
              <div className="panel p-4">
                <dt className="text-sm text-muted">Build ledger rows (one per Kiro spec task)</dt>
                <dd className="mono mt-1 text-3xl" data-testid="kiro-ledger-rows">
                  {fmt(ev.value.ledgerRows)}
                </dd>
              </div>
            </dl>
          </>
        ) : (
          <p className="mt-4 max-w-[66ch]" role="alert">
            The build numbers could not be read: {ev.error}
          </p>
        )}
      </Section>

      <section className="double-rule mt-14 pt-10">
        <p className="text-muted">
          <Link className="link" href="/about">
            How LOT ZERO works
          </Link>{' '}
          ·{' '}
          <Link className="link" href="/seance">
            Open the workspace
          </Link>
        </p>
        <Disclaimer className="mt-3" />
      </section>
    </main>
  );
}
