'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { MapGraph, SessionData, TraceResult } from '@lotzero/core';
import { getGaps, getHoldLists, getLots, getNetwork, getScope, getTrace, resetDemo } from '@/lib/ui/api';
import { bindClock, restartClock } from '@/lib/ui/clock';
import { buildDisplayGraph, groupId } from '@/lib/ui/graph';
import { useApi, usePossession, useWide } from '@/lib/ui/hooks';
import { getSession, resetSession, useSession } from '@/lib/ui/session';
import { FORMAT_LABEL, LOW_CONFIDENCE, Plate, tagText, Term, type EdgeTag } from '../Marks';
import { ExorcisePanel } from './ExorcisePanel';
import { Guide } from './Guide';
import { PullTable } from './PullTable';
import { GhostCrewPanel } from '../crew/GhostCrewPanel';
import { AffectedLots, AffectedTable, CountsStrip, DataGaps, edgeIdOfEvent, LotPicker, NodeDetail, ResetDemo, ScopeMeter, type LotOption } from './Panels';

const SupplyMap = dynamic(() => import('./SupplyMap'), { ssr: false, loading: () => <MapMessage>Loading the map…</MapMessage> });

// /seance workspace (UI-R1.2 … UI-R8): map 2/3 + sidebar 1/3 with the clock top-right; under 768 px
// the table comes first and the map sits behind a tab. The FDA request starts the clock on arrival.

const SEEN_KEY = 'lotzero.seen-events.v1';

function readSeen(): Set<string> | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (raw === null) return null;
    const ids: unknown = JSON.parse(raw);
    return Array.isArray(ids) ? new Set(ids.filter((x): x is string => typeof x === 'string')) : null;
  } catch {
    return null;
  }
}

function writeSeen(session: SessionData | null) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(session?.events.map((e) => e.id) ?? []));
  } catch {
    // storage blocked: every visit then counts as the first
  }
}

/** Session rows added since this browser last showed the map, as "New · X12" labels. */
function freshSince(session: SessionData | null) {
  const edges = new Map<string, string[]>();
  const nodes = new Map<string, string[]>();
  const seen = readSeen() ?? new Set<string>();
  for (const e of session?.events ?? []) {
    if (seen.has(e.id)) continue;
    const label = FORMAT_LABEL[e.sourceFormat];
    const edgeId = edgeIdOfEvent(e);
    const target = edgeId ? edges : nodes;
    const key = edgeId ?? e.locationId;
    target.set(key, [...new Set([...(target.get(key) ?? []), label])]);
  }
  return { edges, nodes };
}

function MapMessage({ children }: { children: ReactNode }) {
  return <div className="flex h-full min-h-60 items-center justify-center p-6 text-center text-sm text-muted">{children}</div>;
}

/** The whole network, with the trace's flagged nodes and edges laid over it. */
function mergeGraph(base: MapGraph | null, t: TraceResult | null): MapGraph | null {
  if (!base) return t ? { nodes: t.nodes, edges: t.edges } : null;
  if (!t) return base;
  const tn = new Map(t.nodes.map((n) => [n.id, n]));
  const te = new Map(t.edges.map((e) => [e.id, e]));
  const ids = new Set(base.nodes.map((n) => n.id));
  const eids = new Set(base.edges.map((e) => e.id));
  return {
    nodes: [...base.nodes.map((n) => tn.get(n.id) ?? n), ...t.nodes.filter((n) => !ids.has(n.id))],
    edges: [...base.edges.map((e) => te.get(e.id) ?? e), ...t.edges.filter((e) => !eids.has(e.id))],
  };
}

export default function Workspace({ initialTlc, scenarioTlc, candidates }: { initialTlc: string; scenarioTlc: string; candidates: string[] }) {
  const session = useSession();
  const sessionKey = session ? `${session.id}:${session.events.length}:${session.lots.length}:${session.locations.length}` : 'none';
  const [tlc, setTlc] = useState(initialTlc);
  const traceKey = `${tlc}|${sessionKey}`;
  const trace = useApi(traceKey, () => getTrace(tlc, getSession()));
  const scope = useApi(traceKey, () => getScope(tlc, getSession()));
  const holds = useApi(traceKey, () => getHoldLists(tlc, getSession()));
  const network = useApi(sessionKey, () => getNetwork(getSession()));
  const lots = useApi(`lots|${sessionKey}`, () => getLots(getSession()));
  const gaps = useApi(`gaps|${sessionKey}`, () => getGaps(getSession()));
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<'table' | 'map'>('table');
  const [fresh] = useState(() => freshSince(getSession()));
  const wide = useWide();

  // BFD-R1 / BFD-R4: the clock belongs to one lot and session, and starts only once that trace has loaded
  const clockKey = traceKey;
  const traced = trace.status === 'ok';
  useEffect(() => {
    bindClock(clockKey, traced);
  }, [clockKey, traced]);
  useEffect(() => {
    writeSeen(session);
  }, [session]);

  const netData = network.status === 'ok' ? network.data : null;
  const t = trace.status === 'ok' ? trace.data : null;
  const graphData = useMemo(() => mergeGraph(netData, t), [netData, t]);
  const graph = useMemo(() => (graphData ? buildDisplayGraph(graphData.nodes, graphData.edges, expanded) : null), [graphData, expanded]);
  const spreadKey = trace.status === 'ok' ? traceKey : null;
  const step = usePossession(spreadKey, graph?.steps ?? 0);
  const animating = spreadKey !== null && step <= (graph?.steps ?? 0);

  const edgeTags = useMemo(() => {
    const m = new Map<string, EdgeTag[]>();
    for (const e of session?.events ?? []) {
      const id = edgeIdOfEvent(e);
      if (!id) continue;
      const tag = { text: tagText(e), uncertain: (e.sourceFormat === 'fax' || e.sourceFormat === 'whatsapp') && e.confidence < LOW_CONFIDENCE };
      const list = m.get(id) ?? [];
      if (!list.some((t) => t.text === tag.text)) m.set(id, [...list, tag]);
    }
    return m;
  }, [session]);

  const select = useCallback(
    (id: string) => {
      setSelectedId(id);
      const n = graphData?.nodes.find((x) => x.id === id);
      if (n?.type === 'store') setExpanded((s) => new Set([...s, groupId(n.parentId ?? 'unassigned')]));
      // on narrow screens the detail panel sits below the table: bring it into view
      if (!wide) requestAnimationFrame(() => document.getElementById('detail-title')?.scrollIntoView({ block: 'start' }));
    },
    [graphData, wide],
  );
  const toggleGroup = useCallback((gid: string) => {
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(gid)) next.delete(gid);
      else next.add(gid);
      return next;
    });
  }, []);

  const pick = useCallback((next: string) => {
    setTlc(next);
    setSelectedId(null);
    const url = new URL(window.location.href);
    url.searchParams.set('tlc', next);
    window.history.replaceState(null, '', url);
  }, []);

  const onReset = useCallback(async () => {
    const res = await resetDemo();
    resetSession();
    writeSeen(null);
    restartClock();
    setExpanded(new Set());
    setSelectedId(null);
    pick(scenarioTlc);
    return res.ok ? 'Demo reset. The seed records and the scenario lot are back.' : `Cleared this browser's records. The server reset did not answer: ${res.error.message}`;
  }, [pick, scenarioTlc]);

  const lotList = lots.status === 'ok' ? lots.data.lots : lots.status === 'loading' ? lots.last?.lots : undefined;
  const options = useMemo<LotOption[]>(() => {
    const m = new Map<string, LotOption>();
    for (const c of candidates) m.set(c, { tlc: c });
    for (const l of t?.lots ?? []) m.set(l.tlc, { tlc: l.tlc, product: l.productName, orphan: l.isOrphan });
    for (const l of lotList ?? []) m.set(l.tlc, { tlc: l.tlc, product: l.productName, orphan: l.isOrphan });
    return [...m.values()].sort((a, b) => a.tlc.localeCompare(b.tlc));
  }, [candidates, lotList, t]);

  // product names for the SKU codes the scope text mentions, from the lot list
  const skuNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of lotList ?? []) if (l.sku && !m.has(l.sku)) m.set(l.sku, l.productName);
    return m;
  }, [lotList]);

  const root = t?.lots.find((l) => l.side === 'root');
  const notFound = trace.status === 'error' && trace.error.code === 'NOT_FOUND';

  const traceStatus = (
    <div className="text-sm" aria-live="polite">
      {trace.status === 'loading' && (
        <p className="text-muted">
          Tracing <span className="mono">{tlc}</span>…
        </p>
      )}
      {notFound && (
        <div role="alert" data-testid="trace-not-found" className="rounded-md border border-hairline bg-surface p-3">
          <p>
            No lot with the code <span className="mono">{tlc}</span> is in the demo records. Check the code, or choose a lot from the list.
          </p>
          {tlc !== scenarioTlc && (
            <button type="button" className="btn btn-secondary mt-2" onClick={() => pick(scenarioTlc)}>
              Trace {scenarioTlc} instead
            </button>
          )}
        </div>
      )}
      {trace.status === 'error' && !notFound && (
        <div role="alert" className="alert p-3">
          <p>The trace could not be loaded: {trace.error.message}</p>
          <button type="button" className="btn btn-secondary mt-2" onClick={trace.retry}>
            Retry the trace
          </button>
        </div>
      )}
      {t && graph && (
        <p className="text-muted">
          {animating ? (
            <>
              <Term themed="Possession spreading" plain="Marking affected locations" />: tier <span className="mono">{Math.max(1, step)}</span> of <span className="mono">{graph.steps}</span>
            </>
          ) : (
            <>
              Traced in <span className="mono">{t.durationMs < 1000 ? Math.max(1, Math.round(t.durationMs)) : (t.durationMs / 1000).toFixed(2)}</span> {t.durationMs < 1000 ? 'ms' : 's'} on the server · all{' '}
              <span className="mono">{graph.steps}</span> tiers marked
              {t.truncated && ' · the trace hit its depth limit; some lots may be missing'}
            </>
          )}
        </p>
      )}
    </div>
  );

  const map = (
    <div className={`panel relative overflow-hidden ${expanded.size ? 'h-[640px]' : 'h-[420px]'}`}>
      {graph && graph.nodes.length > 0 ? (
        <SupplyMap
          graph={graph}
          spreadKey={spreadKey ?? 'network'}
          selectedId={selectedId}
          animating={animating}
          step={step}
          onSelect={select}
          onToggleGroup={toggleGroup}
          edgeTags={edgeTags}
          expandedCount={expanded.size}
          newEdges={fresh.edges}
          newNodes={fresh.nodes}
        />
      ) : graph ? (
        <MapMessage>There are no records to show. Reset the demo to reload the seed records.</MapMessage>
      ) : network.status === 'error' && trace.status === 'error' ? (
        <MapMessage>
          <span>
            The map could not load: {network.error.message}{' '}
            <button type="button" className="btn btn-secondary ml-2" onClick={network.retry}>
              Retry
            </button>
          </span>
        </MapMessage>
      ) : (
        <MapMessage>Loading the supply chain…</MapMessage>
      )}
      <p className="sr-only">Map columns from left to right: farm, cooler, processor, distribution centre, store. The table lists the same locations.</p>
    </div>
  );

  const table = t ? (
    <AffectedTable trace={t} edges={graphData?.edges ?? []} selectedId={selectedId} onSelect={select} />
  ) : (
    <div className="panel p-4 text-sm text-muted">{trace.status === 'loading' ? 'The table appears when the trace has loaded.' : 'No trace to list.'}</div>
  );

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const next = tab === 'table' ? 'map' : 'table';
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  const heading = (
    <div>
      <Plate>Plate II · The Possession</Plate>
      <h1 className="display mt-1 text-3xl font-semibold md:text-4xl">
        <Term themed="Possession" plain="Lot trace" />
      </h1>
      <p className="mt-1 text-lg">
        <span className="mono">{tlc}</span>
        {root && <span className="text-muted"> · {root.productName}</span>}
      </p>
    </div>
  );

  // BFD-R4: a lot that does not exist gets one clear state, no clock and none of the panels that need a trace
  if (notFound) {
    return (
      <main id="main" className="mx-auto max-w-[1440px] px-4 pb-16 pt-6 md:px-6">
        <div className="flex max-w-3xl flex-col gap-4">
          {heading}
          <LotPicker tlc={tlc} options={options} candidates={candidates} onPick={pick} />
          {traceStatus}
          <ResetDemo onReset={onReset} />
        </div>
      </main>
    );
  }

  return (
    <main id="main" className="mx-auto max-w-[1440px] px-4 pb-16 pt-6 md:px-6">
      <div className="grid gap-6 lg:grid-cols-3 lg:grid-rows-[auto_1fr]">
        {/* clock: top-right from 1024 px, first above that column on narrower screens */}
        <div className="lg:col-start-3 lg:row-start-1">
          <ExorcisePanel key={tlc} tlc={tlc} clockKey={clockKey} ready={trace.status === 'ok'} />
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {heading}
          <Guide />
          <LotPicker tlc={tlc} options={options} candidates={candidates} onPick={pick} />
          {traceStatus}
          <CountsStrip trace={trace} scope={scope} />

          {wide ? (
            <>
              <section aria-label="Supply chain map">{map}</section>
              <section aria-label="Affected locations table">{table}</section>
            </>
          ) : (
            <div>
              <div role="tablist" aria-label="Trace views" className="mb-3 flex gap-2">
                {(['table', 'map'] as const).map((k) => (
                  <button
                    key={k}
                    id={`tab-${k}`}
                    type="button"
                    role="tab"
                    aria-selected={tab === k}
                    aria-controls={`panel-${k}`}
                    tabIndex={tab === k ? 0 : -1}
                    className={`btn btn-secondary flex-1 ${tab === k ? 'tab-on' : ''}`}
                    onClick={() => setTab(k)}
                    onKeyDown={onTabKey}
                  >
                    {k === 'table' ? 'Table' : 'Map'}
                  </button>
                ))}
              </div>
              <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
                {tab === 'table' ? table : map}
              </div>
            </div>
          )}
          <section aria-labelledby="pull-title">
            <PullTable holds={holds} />
          </section>
          {/* Ghost Crew: agents that explain and audit the trace; the engine still decides what is affected */}
          <GhostCrewPanel key={tlc} tlc={tlc} session={session} />
        </div>

        <div className="flex min-w-0 flex-col gap-4 md:grid md:grid-cols-2 md:items-stretch lg:col-start-3 lg:row-start-2 lg:flex lg:items-stretch">
          <ScopeMeter scope={scope} skuNames={skuNames} />
          <NodeDetail selectedId={selectedId} nodes={graphData?.nodes ?? []} edges={graphData?.edges ?? []} trace={t} sessionEvents={session?.events ?? []} onSelect={select} />
          {t && <AffectedLots trace={t} />}
          {t && <DataGaps trace={t} gaps={gaps} sessionEvents={session?.events ?? []} />}
          <ResetDemo onReset={onReset} />
        </div>
      </div>
    </main>
  );
}
