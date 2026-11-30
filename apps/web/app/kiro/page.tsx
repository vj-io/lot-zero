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
const EVIDENCE = `${REPO}/blob/main/docs/kiro-evidence`;

// Which Kiro surfaces built LOT ZERO, each with the evidence a reader can open.
const SURFACES: { name: string; what: string; links: [string, string][] }[] = [
  {
    name: 'Kiro CLI',
    what: 'every headless session on this machine: audits, spec-mode work, custom agents, the power, hardening and guard probes',
    links: [['Session counts (SUMMARY.md)', `${EVIDENCE}/SUMMARY.md`]],
  },
  {
    name: 'Kiro Web',
    what: 'cloud sessions started from the CLI: a spec reconcile, a live check of this app and the Recall Warden’s history page, each merged as a pull request',
    links: [
      ['Spec reconcile', `${EVIDENCE}/19-spec-reconcile.md`],
      ['Live check', `${EVIDENCE}/20-web-live-check.md`],
    ],
  },
  {
    name: 'Kiro Crew',
    what: 'the Recall Warden app, trusted and run on a live gateway; its drill result is in the Crew dashboard',
    links: [
      ['Runtime fix and drills', `${CREW_REPO}/blob/main/docs/kiro-evidence/01-crew-runtime.md`],
      ['Drill run', `${EVIDENCE}/22-crew-drill-run.png`],
    ],
  },
  { name: 'Kiro IDE', what: 'not used: the CLI loads the same .kiro folder', links: [] },
];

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
        </span>{' '}
        <Term themed={themed} plain={plain} wrap />
      </h2>
      {children}
    </section>
  );
}

export default function KiroPage() {
  const ev = loadKiroEvidence();
  // Sub-agent kinds that end in "failed" are calls that never ran (the spec-task runner's "child is not ready", an agent not found).
  const subagentFailures = ev.ok ? total(ev.value.subagentKinds.filter((k) => / failed$/.test(k.name))) : 0;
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
            <div key={name} className="grid grid-cols-1 gap-x-4 sm:grid-cols-[11rem_1fr]">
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
          The Recall Warden is a Kiro Crew app: a weekly mock-recall drill, one worker per supplier for data gaps, and a daily openFDA watch. Its drill has run on a live Kiro Crew gateway against the hosted MCP server; the read-only trace tools run unattended, while exports, worker spawns and memory saves wait for the owner’s approval — with those approved, the full drill (two supplier workers in parallel, the summary saved) ran end to end on 30 Nov. Every outward action is a draft for a person. Source and setup notes:{' '}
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
              Counted from the raw Kiro CLI and Kiro Web transcripts, the spec folders, the build ledger and the git history when this page was built. Source files: <code className="text-text">docs/kiro-evidence/SUMMARY.md</code> (written by <code className="text-text">scripts/kiro-evidence.mjs</code>) and <code className="text-text">docs/KIRO_LEDGER.md</code>. The first implementation was written with Claude Code; Kiro’s part is counted below.
            </p>
            <h3 className="mt-6 font-semibold">Kiro surfaces used</h3>
            <ul className="mt-2 space-y-2 text-sm" data-testid="kiro-surfaces">
              {SURFACES.map((x) => (
                <li key={x.name}>
                  <span className="font-semibold">{x.name}</span> <span className="text-muted">— {x.what}</span>
                  {x.links.map(([label, href]) => (
                    <span key={href}>
                      {' · '}
                      <a className="link" href={href}>
                        {label}
                      </a>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
            <dl className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="panel p-4">
                <dt className="text-sm text-muted">Kiro sessions with a transcript</dt>
                <dd className="mono mt-1 text-3xl" data-testid="kiro-sessions">
                  {fmt(ev.value.sessions)}
                </dd>
                <dd className="mt-1 text-sm text-muted" data-testid="kiro-runs">
                  {fmt(ev.value.runs)} runs (a resumed session is one session, several runs)
                </dd>
                <dd>
                  <ul className="mt-2 space-y-1 text-sm" data-testid="kiro-surface-counts">
                    {ev.value.surfaces.map((x) => (
                      <li key={x.name} className="flex flex-wrap justify-between gap-x-3">
                        <span className="text-muted">{x.name}</span>
                        <span className="mono">
                          {fmt(x.sessions)} sessions · {fmt(x.runs)} runs
                        </span>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
              <div className="panel p-4">
                <dt className="text-sm text-muted">Credits used in those runs</dt>
                <dd className="mono mt-1 text-3xl" data-testid="kiro-credits">
                  {ev.value.credits.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </dd>
                <dd className="mt-1 text-sm text-muted">summed from each transcript’s metering; Kiro Crew’s own turns leave no transcript here</dd>
              </div>
              <div className="panel p-4">
                <dt className="text-sm text-muted">Sub-agent calls, by kind</dt>
                <dd className="mono mt-1 text-3xl" data-testid="kiro-subagents">
                  {fmt(ev.value.specSubagents)}
                </dd>
                <dd className="mt-1 text-sm text-muted" data-testid="kiro-subagent-outcomes">
                  {fmt(ev.value.specSubagents - subagentFailures)} ran · {fmt(subagentFailures)} failed to start or run
                </dd>
                <dd>
                  <Breakdown items={ev.value.subagentKinds} testId="kiro-subagent-kinds" />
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
                <dd className="mt-2 text-sm text-muted" data-testid="kiro-hook-blocks">
                  Calls a hook refused: {ev.value.hookBlocks.map((c) => `${c.name} ${fmt(c.count)}`).join(' · ') || 'none'}
                </dd>
                <dd className="mt-1 text-sm text-muted" data-testid="kiro-permission-blocks">
                  Calls an agent’s permission rules refused: {ev.value.permissionBlocks.map((c) => `${c.name} ${fmt(c.count)}`).join(' · ') || 'none'}
                </dd>
              </div>
              <div className="panel p-4">
                <dt className="text-sm text-muted">MCP tool calls</dt>
                <dd className="mono mt-1 text-3xl" data-testid="kiro-mcp-total">
                  {fmt(total(ev.value.mcpCalls))}
                </dd>
                <dd className="mt-1 text-sm text-muted" data-testid="kiro-mcp-outcomes">
                  {fmt(total(ev.value.mcpCalls) - total(ev.value.mcpErrors))} answered · {fmt(total(ev.value.mcpErrors))} returned an error
                </dd>
                <dd>
                  <Breakdown items={ev.value.mcpCalls} testId="kiro-mcp" />
                </dd>
                {ev.value.mcpErrors.length > 0 && (
                  <dd className="mt-2 text-sm text-muted" data-testid="kiro-mcp-errors">
                    Answered with an error: {ev.value.mcpErrors.map((c) => `${c.name} ${fmt(c.count)}`).join(' · ')}
                  </dd>
                )}
              </div>
              <div className="panel p-4">
                <dt className="text-sm text-muted">Specs written by Kiro’s spec-workflow sub-agents</dt>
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
                <dt className="text-sm text-muted">Build ledger rows (one per spec task Kiro ticked)</dt>
                <dd className="mono mt-1 text-3xl" data-testid="kiro-ledger-rows">
                  {fmt(ev.value.ledgerRows)}
                </dd>
                <dd className="mt-1 text-sm text-muted">Rebuilt from the specs’ task lists: Kiro CLI’s after-task hook passes no task, and it does not fire when Kiro edits through the shell, so the ledger says how each row was made.</dd>
              </div>
            </dl>
            <h3 className="mt-8 font-semibold">Kiro’s share of the repository</h3>
            <p className="mt-1 max-w-[66ch] text-sm text-muted">
              Commits whose message carries a <code className="text-text">Built-with: Kiro CLI</code> or <code className="text-text">Built-with: Kiro Web</code> trailer, against the whole git history.
            </p>
            <table className="mt-3 w-full text-sm" data-testid="kiro-share">
              <thead>
                <tr className="text-left text-muted">
                  <th scope="col" className="py-1 pr-3 font-normal">
                    What
                  </th>
                  <th scope="col" className="py-1 pr-3 text-right font-normal">
                    Kiro
                  </th>
                  <th scope="col" className="py-1 pr-3 text-right font-normal">
                    All
                  </th>
                  <th scope="col" className="py-1 text-right font-normal">
                    Share
                  </th>
                </tr>
              </thead>
              <tbody>
                {ev.value.share.map((r) => (
                  <tr key={r.what} className="border-t border-hairline">
                    <th scope="row" className="break-words py-1 pr-3 text-left font-normal">
                      {r.what}
                    </th>
                    <td className="mono py-1 pr-3 text-right">{fmt(r.kiro)}</td>
                    <td className="mono py-1 pr-3 text-right">{fmt(r.all)}</td>
                    <td className="mono py-1 text-right">{r.all ? `${Math.round((r.kiro / r.all) * 100)}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
