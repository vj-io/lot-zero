'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { MapGraph, SessionData, TraceResult } from '@lotzero/core';
import { getGaps, getHoldLists, getLots, getNetwork, getScope, getTrace, resetDemo } from '@/lib/ui/api';
import { bindClock, restartClock } from '@/lib/ui/clock';
import { afterTrace } from '@/lib/ui/gate';
import { buildDisplayGraph, groupId } from '@/lib/ui/graph';
import { useApi, usePossession, useReducedMotion, useWide } from '@/lib/ui/hooks';
import { getSession, resetSession, useSession } from '@/lib/ui/session';
import { detailNeedsScroll, scrollBehavior } from '@/lib/ui/viewport';
import { FORMAT_LABEL, LOW_CONFIDENCE, tagText, Term, type EdgeTag } from '../Marks';
import type { MapFocus } from './SupplyMap';
import { AnswerSentence } from './AnswerSentence';
import { ExorcisePanel } from './ExorcisePanel';
import { Guide } from './Guide';
import { MapLegend } from './MapLegend';
import { PullTable } from './PullTable';
import { GhostCrewPanel } from '../crew/GhostCrewPanel';
import { AffectedLots, AffectedTable, DataGaps, edgeIdOfEvent, LotPicker, NodeDetail, ResetDemo, ScopeMeter, type LotOption } from './Panels';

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
  // BFS-R8 / 2.20: scope and hold lists only once the trace for this key answered, so an unknown lot (404) asks for neither
  const scopeKey = afterTrace(trace, traceKey);
  const scope = useApi(scopeKey, () => getScope(tlc, getSession()));
  const holds = useApi(scopeKey, () => getHoldLists(tlc, getSession()));
  const network = useApi(sessionKey, () => getNetwork(getSession()));
  const lots = useApi(`lots|${sessionKey}`, () => getLots(getSession()));
  const gaps = useApi(`gaps|${sessionKey}`, () => getGaps(getSession()));
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const reduced = useReducedMotion();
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
      if (n?.type === 'store') {
        const gid = groupId(n.parentId ?? 'unassigned');
        if (!expanded.has(gid)) {
          setExpanded((s) => new Set([...s, gid]));
          setFocus((f) => ({ dcId: n.parentId ?? 'unassigned', nonce: (f?.nonce ?? 0) + 1 }));
        }
      }
      // BFS-R5 / 2.11: bring the detail into view once it shows the new location (two frames: render, then layout),
      // unless its heading already sits in the upper half of the viewport; never smooth with reduced motion
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const heading = document.getElementById('detail-title');
          if (heading && detailNeedsScroll(heading.getBoundingClientRect().top, window.innerHeight)) heading.scrollIntoView({ block: 'start', behavior: scrollBehavior(reduced) });
        }),
      );
    },
    [graphData, expanded, reduced],
  );
  const toggleGroup = useCallback(
    (gid: string) => {
      const opening = !expanded.has(gid);
      setExpanded((s) => {
        const next = new Set(s);
        if (next.has(gid)) next.delete(gid);
        else next.add(gid);
        return next;
      });
      // BFS-R5 / 2.12: an opened group is brought into the pane; closing one returns to fitting the whole map
      setFocus((f) => (opening ? { dcId: gid.slice('group:'.length), nonce: (f?.nonce ?? 0) + 1 } : null));
    },
    [expanded],
  );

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
    setFocus(null);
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

  // product names for the SKU codes the scope text mentions: from the trace's own lots first (they arrive with the
  // trace, before the lot list), then the lot list (BFS-R6 / 2.17)
  const skuNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of [...(t?.lots ?? []), ...(lotList ?? [])]) if (l.sku && !l.isOrphan && !m.has(l.sku)) m.set(l.sku, l.productName);
    return m;
  }, [lotList, t]);

  const root = t?.lots.find((l) => l.side === 'root');
  const notFound = trace.status === 'error' && trace.error.code === 'NOT_FOUND';

  // loading, not-found and error states (plain words); the spread status lives in the map panel's header
  const traceAlerts = (
    <div className="text-sm" aria-live="polite">
      {trace.status === 'loading' && (
        <p className="text-muted">
          Tracing <span className="mono lot-code">{tlc}</span>…
        </p>
      )}
      {notFound && (
        <div role="alert" data-testid="trace-not-found" className="rounded-md border border-hairline bg-surface p-3">
          <p>
            No lot with the code <span className="mono lot-code">{tlc}</span> is in the demo records. Check the code, or choose a lot from the list.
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
    </div>
  );

  const spreadStatus =
    t && graph ? (
      <p className="m-0 text-[13px] text-muted" aria-live="polite">
        {animating ? (
          <>
            <Term themed="Possession spreading" plain="Marking affected locations" />: tier <span className="mono">{Math.max(1, step)}</span> of <span className="mono">{graph.steps}</span>
          </>
        ) : (
          <>
            {/* BFS-R7 / 2.18: this page's own trace request, timed on the server (the Ghost Crew Tracer makes its own call) */}
            Page trace request: <span className="mono">{t.durationMs < 1000 ? Math.max(1, Math.round(t.durationMs)) : (t.durationMs / 1000).toFixed(2)}</span> {t.durationMs < 1000 ? 'ms' : 's'} on the server · all{' '}
            <span className="mono">{graph.steps}</span> tiers marked
            {t.truncated && ' · the trace hit its depth limit; some lots may be missing'}
          </>
        )}
      </p>
    ) : null;

  const map = (
    <section aria-label="Supply chain map" className="panel flex flex-col gap-3 pb-2 lg:h-full">
      <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
        <h2 className="panel-title">Where the lot went</h2>
        <MapLegend />
      </div>
      {spreadStatus}
      <div className="relative -mx-2 flex-1 overflow-hidden" style={{ minHeight: expanded.size ? 640 : 380 }}>
        <div className="absolute inset-0">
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
            focus={focus}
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
        </div>
        <p className="sr-only">Map columns from left to right: farm, cooler, processor, distribution centre, store. The table lists the same locations.</p>
      </div>
    </section>
  );

  const table = t ? (
    <AffectedTable trace={t} edges={graphData?.edges ?? []} selectedId={selectedId} onSelect={select} />
  ) : (
    <div className="panel text-sm text-muted">{trace.status === 'loading' ? 'The table appears when the trace has loaded.' : 'No trace to list.'}</div>
  );

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const next = tab === 'table' ? 'map' : 'table';
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  const heading = (
    <div>
      <h1 className="text-[30px] font-extrabold leading-[1.1]">
        <Term themed="Possession" plain="Lot trace" />
      </h1>
      <p className="mt-1 text-[17px]">
        <span className="mono lot-code font-semibold">{tlc}</span>
        {root && <span> · {root.productName}</span>}
      </p>
    </div>
  );

  // BFD-R4: a lot that does not exist gets one clear state, no clock and none of the panels that need a trace
  if (notFound) {
    return (
      <main id="main" className="mx-auto max-w-[1440px] px-4 pb-16 pt-5 md:px-8">
        <div className="flex max-w-3xl flex-col gap-4">
          {heading}
          <LotPicker tlc={tlc} options={options} candidates={candidates} onPick={pick} />
          {traceAlerts}
          <ResetDemo onReset={onReset} />
        </div>
      </main>
    );
  }

  const tabs = (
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
  );

  // From 1024 px the grid is: title, answer, then map + (clock, scope), the table under both, then guide and the rest
  // on the left with the detail panels on the right. Below 1024 px everything stacks, the clock first (VR-R11.5).
  const area = { clock: 'lg:[grid-area:clock]', map: 'lg:[grid-area:map]', scope: 'lg:[grid-area:scope]', table: 'lg:[grid-area:table]', main: 'lg:[grid-area:main]', side: 'lg:[grid-area:side]' } as const;
  return (
    <main id="main" className="mx-auto max-w-[1440px] px-4 pb-16 pt-4 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        {heading}
        <LotPicker tlc={tlc} options={options} candidates={candidates} onPick={pick} />
      </div>
      <div className="mt-2">
        <AnswerSentence trace={trace} scope={scope} network={network} />
      </div>
      {trace.status !== 'ok' && <div className="mt-3">{traceAlerts}</div>}

      <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-x-5 xl:grid-cols-[minmax(0,1fr)_400px] lg:[grid-template-areas:'map_clock''map_scope''table_table''main_side']">
        <div className={`min-w-0 ${area.clock}`}>
          <ExorcisePanel key={tlc} tlc={tlc} clockKey={clockKey} ready={trace.status === 'ok'} />
        </div>

        <div className={`min-w-0 ${area.map}`}>{wide ? map : tabs}</div>

        <div className={`min-w-0 ${area.scope}`}>
          {/* BFS-R8: scope and hold lists wait for the trace; when it failed there is nothing to compare */}
          {trace.status !== 'error' && <ScopeMeter scope={scope} skuNames={skuNames} />}
        </div>

        {wide && (
          <section aria-label="Affected locations table" className={`min-w-0 ${area.table}`}>
            {table}
          </section>
        )}

        <div className={`flex min-w-0 flex-col gap-4 ${area.main}`}>
          <Guide />
          {trace.status !== 'error' && (
            <section aria-labelledby="pull-title">
              <PullTable holds={holds} />
            </section>
          )}
          {/* Ghost Crew: agents that explain and audit the trace; the engine still decides what is affected */}
          <GhostCrewPanel key={tlc} tlc={tlc} session={session} />
        </div>

        <div className={`flex min-w-0 flex-col gap-4 ${area.side}`}>
          <NodeDetail selectedId={selectedId} nodes={graphData?.nodes ?? []} edges={graphData?.edges ?? []} trace={t} sessionEvents={session?.events ?? []} onSelect={select} />
          {t && <AffectedLots trace={t} />}
          {t && <DataGaps trace={t} gaps={gaps} sessionEvents={session?.events ?? []} />}
          <ResetDemo onReset={onReset} />
        </div>
      </div>
    </main>
  );
}
