'use client';

import Link from 'next/link';
import { Fragment, useEffect, useMemo, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import type { CanonicalEvent, DataGap, GapsResponse, MapEdge, MapNode, ScopeResult, TraceLocation, TraceResult } from '@lotzero/core';
import type { Load } from '@/lib/ui/hooks';
import { formatDay, formatInt, formatLb, formatShrinkPct, locationPounds, outExceedsIn, plural, scopeProductPhrase } from '@/lib/ui/format';
import { Abbr, AffectedMark, FORMAT_LABEL, LOW_CONFIDENCE, provenanceText, SourceMark, SourceTag, tagText, Term, UncertainMark } from '../Marks';

// Workspace panels: counts strip, scope meter, table twin, detail panel, affected list + data
// gaps, lot picker, reset. Every number is read from an API response; nothing is recomputed.

const TYPE_LABEL: Record<string, string> = { farm: 'Farm', cooler: 'Cooler', packer: 'Packer', processor: 'Processor', dc: 'DC', store: 'Store' };
const TypeName = ({ type }: { type: string }) => (type === 'dc' ? <Abbr term="DC">DC</Abbr> : <>{TYPE_LABEL[type]}</>);
const isAffected = (side: string | undefined) => side === 'root' || side === 'forward';

function Status({ side }: { side: string | undefined }) {
  if (isAffected(side)) return <AffectedMark />;
  if (side === 'back') return <SourceMark />;
  return <span className="text-muted">Not reached</span>;
}

// ---------- counts ----------

export function CountsStrip({ trace, scope }: { trace: Load<TraceResult>; scope: Load<ScopeResult> }) {
  const t = trace.status === 'ok' ? trace.data : null;
  const none = trace.status === 'error' ? '—' : '…';
  const items: { label: string; value: string; testId: string }[] = [
    { label: 'Affected lots', value: t ? formatInt(t.lots.filter((l) => isAffected(l.side)).length) : none, testId: 'count-lots' },
    { label: 'Affected locations', value: t ? formatInt(t.locations.filter((l) => isAffected(l.side)).length) : none, testId: 'count-locations' },
    { label: 'Stores', value: t ? formatInt(t.locations.filter((l) => isAffected(l.side) && l.type === 'store').length) : none, testId: 'count-stores' },
    {
      // scopeShrink counts the pounds at stores only; Who pulls what also lists DCs (BFS-R2)
      label: 'Pounds at stores in lot-level scope',
      value: scope.status === 'ok' ? formatLb(scope.data.lotLevel.lbs) : scope.status === 'error' ? 'unavailable' : none,
      testId: 'count-pounds',
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-hairline bg-hairline sm:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className="bg-surface px-4 py-3">
          <dt className="text-xs text-muted">{i.label}</dt>
          <dd className={`mono mt-1 font-medium ${/^[\d,.…—]/.test(i.value) ? 'text-xl sm:text-2xl' : 'text-base'}`} data-testid={i.testId}>
            {i.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// ---------- scope shrink (UI-R5) ----------

export function ScopeMeter({ scope, skuNames }: { scope: Load<ScopeResult> & { retry: () => void }; skuNames: ReadonlyMap<string, string> }) {
  return (
    <section aria-labelledby="scope-title" className="panel p-4 md:p-5">
      <h2 id="scope-title" className="panel-title">
        Scope shrink
      </h2>
      {scope.status === 'loading' && <p className="mt-2 text-sm text-muted">Comparing recall scopes…</p>}
      {scope.status === 'error' && (
        <div className="mt-2 text-sm">
          <p>The scope comparison could not be loaded: {scope.error.message}</p>
          <button type="button" className="btn btn-secondary mt-2" onClick={scope.retry}>
            Retry
          </button>
        </div>
      )}
      {scope.status === 'ok' && <ScopeBars s={scope.data} skuNames={skuNames} />}
    </section>
  );
}

function ScopeBars({ s, skuNames }: { s: ScopeResult; skuNames: ReadonlyMap<string, string> }) {
  const lotPct = s.skuLevel.lbs > 0 ? Math.min(100, (s.lotLevel.lbs / s.skuLevel.lbs) * 100) : 0;
  return (
    <>
      <p className="mt-1 text-sm text-muted">
        Compared with recalling {scopeProductPhrase(s.skus, skuNames)} shipped in the same {s.windowDays} days, whichever lot it belongs to.
      </p>
      <p className="mt-3">
        <span className="mono text-3xl font-medium" data-testid="scope-pct">
          {formatShrinkPct(s.shrinkPct)}
        </span>{' '}
        <span className="text-sm">less food recalled</span>
      </p>
      <div className="mt-3 space-y-3" aria-hidden="true">
        <div>
          <p className="flex justify-between gap-2 text-xs">
            <span>
              <Abbr term="SKU">SKU</Abbr> and date-range recall
            </span>
            <span className="mono">
              {formatLb(s.skuLevel.lbs)} · {plural(s.skuLevel.stores, 'store')}
            </span>
          </p>
          <div className="meter-track mt-1">
            <div className="meter-fill-sku" style={{ width: '100%' }} />
          </div>
        </div>
        <div>
          <p className="flex justify-between gap-2 text-xs">
            <span>Lot-level recall</span>
            <span className="mono">
              {formatLb(s.lotLevel.lbs)} · {plural(s.lotLevel.stores, 'store')}
            </span>
          </p>
          <div className="meter-track mt-1">
            <div className="meter-fill-lot" style={{ width: `${lotPct}%` }} />
          </div>
        </div>
      </div>
      <p className="sr-only">
        A lot-level recall covers {formatLb(s.lotLevel.lbs)} at {plural(s.lotLevel.stores, 'store')}. A recall of every lot of the same products shipped within {plural(s.windowDays, 'day')} covers {formatLb(s.skuLevel.lbs)} at{' '}
        {plural(s.skuLevel.stores, 'store')}. That is {formatShrinkPct(s.shrinkPct).replace('%', ' percent')} less.
      </p>
    </>
  );
}

// ---------- table twin (UI-R3) ----------

/** "4,200 lb in · 4,824 lb out": each figure stays whole, the line may break at the separator. */
function PoundsText({ text }: { text: string }) {
  const parts = text.split(' · ');
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && ' · '}
          <span className="whitespace-nowrap">{p}</span>
        </Fragment>
      ))}
    </>
  );
}

type SortKey = 'status' | 'name' | 'type' | 'lots' | 'lb';
const STATUS_ORDER: Record<string, number> = { root: 0, forward: 1, back: 2 };

export function AffectedTable({
  trace,
  edges,
  selectedId,
  onSelect,
}: {
  trace: TraceResult;
  edges: MapEdge[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'status', dir: 1 });
  const formatsInto = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const e of edges) if (e.affected || e.side === 'back') m.set(e.to, new Set([...(m.get(e.to) ?? []), ...e.sourceFormats.map((f) => FORMAT_LABEL[f])]));
    return m;
  }, [edges]);
  const tierOf = (l: TraceLocation) => ['farm', 'cooler', 'packer', 'processor', 'dc', 'store'].indexOf(l.type);
  const rows = useMemo(() => {
    const cmp: Record<SortKey, (a: TraceLocation, b: TraceLocation) => number> = {
      status: (a, b) => (STATUS_ORDER[a.side] ?? 3) - (STATUS_ORDER[b.side] ?? 3) || tierOf(a) - tierOf(b) || a.name.localeCompare(b.name, 'en', { numeric: true }),
      name: (a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }),
      type: (a, b) => tierOf(a) - tierOf(b) || a.name.localeCompare(b.name, 'en', { numeric: true }),
      lots: (a, b) => a.tlcs.length - b.tlcs.length,
      lb: (a, b) => a.quantityLb - b.quantityLb,
    };
    return [...trace.locations].sort((a, b) => cmp[sort.key](a, b) * sort.dir);
  }, [trace.locations, sort]);

  const head = (key: SortKey, label: string, className = '') => (
    <th scope="col" className={`bg-surface-2 px-3 py-1 text-left font-medium ${className}`} aria-sort={sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        className="inline-flex min-h-11 min-w-11 items-center gap-1 underline-offset-4 hover:underline"
        onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : 1 }))}
      >
        {label}
        <span aria-hidden="true" className="text-muted">
          {sort.key === key ? (sort.dir === 1 ? '▲' : '▼') : '↕'}
        </span>
      </button>
    </th>
  );

  return (
    <div>
    <div className="overflow-x-auto rounded-md border border-hairline" role="region" aria-labelledby="table-caption">
      <table className="w-full border-collapse text-sm">
        <caption id="table-caption" className="px-3 py-2 text-left text-sm text-muted">
          Locations reached by <span className="mono text-text">{trace.rootTlc}</span>, the same data as the map. Sort by any column.
        </caption>
        <thead className="sticky top-0 z-10 bg-surface-2">
          <tr>
            {head('status', 'Status')}
            {head('name', 'Location')}
            {head('type', 'Type', 'hidden md:table-cell')}
            {head('lots', 'Lots', 'hidden md:table-cell')}
            {head('lb', 'Pounds received here', 'text-right')}
            <th scope="col" className="hidden bg-surface-2 px-3 py-2 text-left font-medium lg:table-cell">
              Sources
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.locationId} className={`border-t border-hairline ${selectedId === l.locationId ? 'bg-surface-2' : ''}`}>
              <td className="whitespace-nowrap px-3 py-2">
                <Status side={l.side} />
              </td>
              <th scope="row" className="px-3 py-1 text-left font-normal">
                <button type="button" className="min-h-11 text-left font-semibold md:whitespace-nowrap underline decoration-hairline underline-offset-4 hover:decoration-accent" aria-pressed={selectedId === l.locationId} onClick={() => onSelect(l.locationId)}>
                  {l.name}
                </button>
              </th>
              <td className="hidden px-3 py-2 text-muted md:table-cell">
                <TypeName type={l.type} />
              </td>
              <td className="mono hidden px-3 py-2 text-xs md:table-cell">
                <span className="flex flex-wrap gap-x-2">
                  {l.tlcs.map((t) => (
                    <span key={t} className="whitespace-nowrap">
                      {t}
                    </span>
                  ))}
                </span>
              </td>
              <td className="mono px-3 py-2 text-right">
                <PoundsText text={locationPounds(l)} />
              </td>
              <td className="hidden min-w-[11rem] px-3 py-2 lg:table-cell">
                <span className="flex flex-wrap gap-1">
                  {[...(formatsInto.get(l.locationId) ?? [])].map((f) => (
                    <SourceTag key={f} text={f} />
                  ))}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <p className="mt-2 text-xs text-muted" data-testid="pounds-note">
      <strong className="font-medium text-text">Received here</strong> is what each location recorded as received. “Who pulls what”, below, counts what was shipped to each location, so it can be larger where a shipment has no receiving record.
      {trace.locations.some(outExceedsIn) && ' Kits include other ingredients, so pounds out can exceed pounds in.'}
    </p>
    <p className="mt-1 text-xs text-muted" data-testid="rounding-note">
      Pounds are rounded for each location, so a sum of rows can differ from a total by 1 lb.
    </p>
    </div>
  );
}

// ---------- detail panel ----------

export interface DetailInput {
  selectedId: string | null;
  nodes: MapNode[];
  edges: MapEdge[];
  trace: TraceResult | null;
  sessionEvents: CanonicalEvent[];
  onSelect: (id: string) => void;
}

function EdgeRow({ e, other, sessionEvents }: { e: MapEdge; other: string; sessionEvents: CanonicalEvent[] }) {
  const prov = e.provenance ?? [];
  const shown = new Set(prov.map((p) => p.eventId));
  const mine = sessionEvents.filter((ev) => edgeIdOfEvent(ev) === e.id && !shown.has(ev.id));
  const covered = new Set([...prov.map((p) => p.sourceFormat), ...mine.map((m) => m.sourceFormat)]);
  return (
    <li className="border-t border-hairline py-2 first:border-t-0">
      <p className="flex flex-wrap items-baseline justify-between gap-2">
        <span>{other}</span>
        {e.affected && e.side !== 'back' ? <AffectedMark /> : e.side === 'back' ? <SourceMark /> : null}
      </p>
      {(prov.length > 0 || mine.length > 0) && (
        <ul className="mt-1 space-y-1" aria-label="Records behind this route">
          {prov.map((p) => (
            <li key={p.eventId} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={`mono text-xs ${e.affectedTlcs.includes(p.tlc) ? 'mark-affected' : ''}`}>{p.tlc}</span>
              <span className="text-xs text-muted">{p.cteType}</span>
              <SourceTag text={provenanceText(p)} uncertain={p.confidence < LOW_CONFIDENCE} />
            </li>
          ))}
          {mine.map((ev) => (
            <li key={ev.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="mono text-xs">{ev.lots.map((l) => l.tlc).join(' ')}</span>
              <span className="text-xs text-muted">{ev.cteType} · added by you</span>
              <SourceTag text={tagText(ev)} uncertain={(ev.sourceFormat === 'fax' || ev.sourceFormat === 'whatsapp') && ev.confidence < LOW_CONFIDENCE} />
            </li>
          ))}
        </ul>
      )}
      {e.sourceFormats.some((f) => !covered.has(f)) && (
        <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted">
          Also from:
          {e.sourceFormats
            .filter((f) => !covered.has(f))
            .map((f) => (
              <SourceTag key={f} text={FORMAT_LABEL[f]} />
            ))}
        </p>
      )}
      <p className="mt-1 text-xs text-muted">
        {plural(e.eventCount, 'event')} · {plural(e.tlcCount, 'lot')} moved on this route
      </p>
    </li>
  );
}

export function edgeIdOfEvent(e: CanonicalEvent): string | null {
  if (e.cteType === 'ship' && e.toLocationId) return `${e.locationId}->${e.toLocationId}`;
  if (e.cteType === 'receive' && e.fromLocationId) return `${e.fromLocationId}->${e.locationId}`;
  if (e.fromLocationId && e.toLocationId) return `${e.fromLocationId}->${e.toLocationId}`;
  return null;
}

export function NodeDetail({ selectedId, nodes, edges, trace, sessionEvents, onSelect }: DetailInput) {
  if (!selectedId) {
    return (
      <section aria-labelledby="detail-title" className="panel p-4 md:p-5">
        <h2 id="detail-title" className="panel-title scroll-mt-4">
          Location detail
        </h2>
        <p className="mt-2 text-sm text-muted">Choose a location on the map or in the table to see its lots, pounds and where each record came from.</p>
      </section>
    );
  }
  const names = new Map(nodes.map((n) => [n.id, n.name]));
  if (selectedId.startsWith('group:')) {
    const dcId = selectedId.slice('group:'.length);
    const stores = nodes.filter((n) => n.type === 'store' && (n.parentId ?? 'unassigned') === dcId).sort((a, b) => Number(isAffected(b.side) && b.affected) - Number(isAffected(a.side) && a.affected) || a.name.localeCompare(b.name, 'en', { numeric: true }));
    const hit = stores.filter((s) => s.affected && isAffected(s.side));
    return (
      <section aria-labelledby="detail-title" className="panel p-4 md:p-5">
        <h2 id="detail-title" className="panel-title scroll-mt-4">
          Stores served by {names.get(dcId) ?? 'no distribution centre'}
        </h2>
        <p className="mt-1 text-sm">
          <span className="mono">{hit.length}</span> affected of <span className="mono">{stores.length}</span>
        </p>
        <ul className="mt-3 max-h-72 overflow-y-auto pr-1 text-sm">
          {stores.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-2 border-t border-hairline first:border-t-0">
              <button type="button" className="min-h-11 text-left underline decoration-hairline underline-offset-4 hover:decoration-accent" onClick={() => onSelect(s.id)}>
                {s.name}
              </button>
              {s.affected && isAffected(s.side) ? <AffectedMark /> : <span className="text-xs text-muted">Not reached</span>}
            </li>
          ))}
        </ul>
      </section>
    );
  }
  const node = nodes.find((n) => n.id === selectedId);
  if (!node) return null;
  const loc = trace?.locations.find((l) => l.locationId === selectedId);
  const lotInfo = new Map((trace?.lots ?? []).map((l) => [l.tlc, l]));
  const inbound = edges.filter((e) => e.to === selectedId);
  const outbound = edges.filter((e) => e.from === selectedId);
  const here = sessionEvents.filter((e) => e.locationId === selectedId && !edgeIdOfEvent(e));
  const tlcs = loc?.tlcs ?? node.tlcs;
  const pounds = loc ?? node;
  const split = pounds.inputLb !== undefined && pounds.outputLb !== undefined ? { inputLb: pounds.inputLb, outputLb: pounds.outputLb } : null;
  const sortEdges = (list: MapEdge[]) => [...list].sort((a, b) => Number(b.affected) - Number(a.affected) || b.eventCount - a.eventCount);
  return (
    <section aria-labelledby="detail-title" className="panel p-4 md:p-5">
      <h2 id="detail-title" className="panel-title scroll-mt-4">
        {node.name}
      </h2>
      <p className="mt-1 text-sm text-muted">
        <TypeName type={node.type} />
        {node.city ? ` · ${node.city}` : ''}
      </p>
      <p className="mt-2 text-sm">
        <Status side={node.affected ? node.side : undefined} />
      </p>
      {(loc || node.quantityLb > 0) &&
        (split ? (
          // BFA-R5 / TE-R2.2: at a transformation, quantityLb is inputs plus outputs, so show the split instead.
          <p className="mt-2 text-sm">
            <span className="mono">{formatLb(split.inputLb)}</span> of traced lots went into transformations here and <span className="mono">{formatLb(split.outputLb)}</span> came out{outExceedsIn(split) ? '. Kits include other ingredients, so out can exceed in.' : ''}
          </p>
        ) : (
          <p className="mt-2 text-sm">
            <span className="mono">{formatLb(loc?.quantityLb ?? node.quantityLb)}</span> of traced lots {node.type === 'dc' || node.type === 'store' ? 'received here' : 'passed through here'}
          </p>
        ))}
      {tlcs.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-semibold">Traced lots here</h3>
          <ul className="mt-1 space-y-1 text-sm">
            {tlcs.map((t) => {
              const info = lotInfo.get(t);
              return (
                <li key={t} className={info?.isOrphan ? 'rounded-sm border border-dashed border-uncertain px-2' : ''}>
                  <span className="mono">{t}</span>
                  {info && <span className="text-muted"> · {info.productName}</span>}
                  {info?.isOrphan && (
                    <>
                      {' '}
                      <UncertainMark label="orphan lot" />
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {here.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-semibold">Records you added here</h3>
          <ul className="mt-1 space-y-1 text-sm">
            {here.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-2">
                <span>
                  {e.cteType.replace('_', ' ')} · {formatDay(e.eventTime)}
                </span>
                <SourceTag text={tagText(e)} uncertain={(e.sourceFormat === 'fax' || e.sourceFormat === 'whatsapp') && e.confidence < LOW_CONFIDENCE} />
              </li>
            ))}
          </ul>
        </>
      )}
      {inbound.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-semibold">Shipments in</h3>
          <ul className="mt-1 text-sm">
            {sortEdges(inbound).map((e) => (
              <EdgeRow key={e.id} e={e} other={`From ${names.get(e.from) ?? e.from}`} sessionEvents={sessionEvents} />
            ))}
          </ul>
        </>
      )}
      {outbound.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-semibold">Shipments out</h3>
          <ul className="mt-1 max-h-80 overflow-y-auto pr-1 text-sm">
            {sortEdges(outbound).map((e) => (
              <EdgeRow key={e.id} e={e} other={`To ${names.get(e.to) ?? e.to}`} sessionEvents={sessionEvents} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

// ---------- known (affected lots) and unknown (data gaps), kept apart ----------

export function AffectedLots({ trace }: { trace: TraceResult }) {
  const affected = trace.lots.filter((l) => isAffected(l.side) && !l.isOrphan);
  const sources = trace.lots.filter((l) => l.side === 'back' && !l.isOrphan);
  return (
    <section aria-labelledby="known-title" className="panel p-4 md:p-5">
      <h2 id="known-title" className="panel-title">
        Affected lots
      </h2>
      <p className="mt-1 text-sm text-muted">What the records show.</p>
      <ul className="mt-2 space-y-1 text-sm">
        {affected.map((l) => (
          <li key={l.tlc} className="flex flex-wrap items-baseline gap-x-2">
            <span className="mono">{l.tlc}</span>
            <span className="text-muted">{l.productName}</span>
            {l.side === 'root' && <AffectedMark label="Patient Zero" />}
          </li>
        ))}
      </ul>
      {sources.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-semibold">Source candidates</h3>
          <ul className="mt-1 space-y-1 text-sm">
            {sources.map((l) => (
              <li key={l.tlc}>
                <span className="mono">{l.tlc}</span> <span className="text-muted">{l.productName}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

type GapKind = DataGap['kind'] | 'low_confidence';
const GAP_LABEL: Record<GapKind, string> = {
  missing_ship: 'Missing shipment record',
  no_upstream_events: 'No upstream records',
  orphan_lot: 'Orphan lot',
  missing_kde: 'Missing key data element',
  mass_balance: 'Mass balance outside tolerance',
  missing_cte: 'Missing critical tracking event',
  mass_balance_unknown: 'Mass balance could not be checked',
  low_confidence: 'Low-confidence record you added',
};
const GAP_ORDER: GapKind[] = ['missing_ship', 'missing_cte', 'orphan_lot', 'mass_balance', 'mass_balance_unknown', 'missing_kde', 'low_confidence', 'no_upstream_events'];
/** One plain line under a gap group that uses a term of the trade. */
const GAP_HELP: Partial<Record<GapKind, ReactNode>> = {
  mass_balance: 'The pounds that came out of a transformation do not match the pounds that went in (mass balance).',
  missing_kde: <>A fact the FDA requires for a tracking event (a key data element, <Abbr term="KDE">KDE</Abbr>) is blank.</>,
  missing_cte: <>A tracking event (<Abbr term="CTE">CTE</Abbr>) that should have a record has none.</>,
};
interface GapItem {
  key: string;
  kind: GapKind;
  tlc?: string;
  eventId?: string;
  message: string;
}

/** A sentence that another sentence follows ends with a period (BFS-R6 / 2.15). */
const endSentence = (s: string): string => (/[.!?]$/.test(s.trim()) ? s : `${s.trim()}.`);

function GapGroups({ items }: { items: GapItem[] }) {
  return (
    <div className="mt-2 space-y-3">
      {GAP_ORDER.filter((k) => items.some((i) => i.kind === k)).map((k) => {
        const group = items.filter((i) => i.kind === k);
        return (
          <div key={k}>
            <h4 className="text-sm font-semibold">
              <UncertainMark label={GAP_LABEL[k]} /> <span className="mono text-muted">· {group.length}</span>
            </h4>
            {GAP_HELP[k] && <p className="text-xs text-muted">{GAP_HELP[k]}</p>}
            <ul className="mt-1 space-y-1 text-sm">
              {group.map((g) => (
                <li key={g.key} className="rounded-sm border border-dashed border-uncertain px-2 py-1">
                  {k === 'missing_cte' && /no cool record/.test(g.message) ? endSentence(g.message) : g.message}
                  {k === 'missing_cte' && /no cool record/.test(g.message) && (
                    <>
                      {' '}
                      <Link href="/seance/intake" className="link inline-flex min-h-11 items-center">
                        Add the cooling record
                      </Link>
                    </>
                  )}
                  {/* BFS-R6 / 2.14: the record id is a detail line, not part of the sentence */}
                  {g.eventId && (
                    <span className="mono block text-xs text-muted" data-gap-detail="">
                      Record {g.eventId}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** Data gaps (GC-8): the engine's list from /api/gaps, those touching this trace first. */
export function DataGaps({ trace, gaps, sessionEvents }: { trace: TraceResult; gaps: Load<GapsResponse> & { retry: () => void }; sessionEvents: CanonicalEvent[] }) {
  const inTrace = new Set(trace.lots.map((l) => l.tlc));
  const balance = new Set(trace.massBalance.map((r) => r.eventId));
  const engine: GapItem[] = gaps.status === 'ok' ? gaps.data.gaps.map((g, i) => ({ key: `${g.kind}-${g.tlc ?? ''}-${g.eventId ?? ''}-${i}`, kind: g.kind, tlc: g.tlc, eventId: g.eventId, message: g.message })) : [];
  const lowConf: GapItem[] = sessionEvents
    .filter((e) => (e.sourceFormat === 'fax' || e.sourceFormat === 'whatsapp') && e.confidence < LOW_CONFIDENCE)
    .map((e) => ({ key: `lc-${e.id}`, kind: 'low_confidence', tlc: e.lots[0]?.tlc, message: `${tagText(e)}: a ${e.cteType.replace('_', ' ')} of ${e.lots.map((l) => l.tlc).join(', ')} rests on extracted fields below ${LOW_CONFIDENCE}.` }));
  const touches = (g: GapItem) => (g.tlc !== undefined && inTrace.has(g.tlc)) || (g.eventId !== undefined && balance.has(g.eventId));
  const all = [...engine, ...lowConf];
  const here = all.filter(touches);
  const elsewhere = all.filter((g) => !touches(g));
  return (
    <section aria-labelledby="gaps-title" className="panel p-4 md:p-5">
      <h2 id="gaps-title" className="panel-title">
        Data gaps
      </h2>
      <p className="mt-1 text-sm text-muted">What the records cannot tell you.</p>
      {gaps.status === 'loading' && <p className="mt-2 text-sm text-muted">Checking the records for gaps…</p>}
      {gaps.status === 'error' && (
        <div className="mt-2 text-sm">
          <p>The gap check could not be loaded: {gaps.error.message}</p>
          <button type="button" className="btn btn-secondary mt-2" onClick={gaps.retry}>
            Retry
          </button>
        </div>
      )}
      {gaps.status === 'ok' && (
        <>
          <h3 className="mt-3 text-sm font-semibold">
            In this trace <span className="mono text-muted">({here.length})</span>
          </h3>
          {here.length ? <GapGroups items={here} /> : <p className="mt-1 text-sm text-muted">No gaps in the records behind this trace.</p>}
          {elsewhere.length > 0 && (
            <details className="mt-4">
              <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Elsewhere in the records ({elsewhere.length})</summary>
              <GapGroups items={elsewhere} />
            </details>
          )}
        </>
      )}
    </section>
  );
}

// ---------- lot picker: a combobox over every lot (/api/lots) ----------

export interface LotOption {
  tlc: string;
  product?: string;
  orphan?: boolean;
}

const MAX_SHOWN = 50;

export function LotPicker({ tlc, options, candidates, onPick }: { tlc: string; options: LotOption[]; candidates: string[]; onPick: (tlc: string) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <LotCombo key={tlc} tlc={tlc} options={options} onPick={onPick} />
      {candidates.length > 1 && <CandidateChips tlc={tlc} candidates={candidates} onPick={onPick} />}
    </div>
  );
}

function LotCombo({ tlc, options, onPick }: { tlc: string; options: LotOption[]; onPick: (tlc: string) => void }) {
  const [query, setQuery] = useState(tlc);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const q = query.trim().toLowerCase();
  const matches = useMemo(
    () => (q && q !== tlc.toLowerCase() ? options.filter((o) => o.tlc.toLowerCase().includes(q) || (o.product?.toLowerCase().includes(q) ?? false)) : options),
    [options, q, tlc],
  );
  const shown = matches.slice(0, MAX_SHOWN);
  useEffect(() => {
    if (open && active >= 0) document.getElementById(`lot-opt-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  function pick(o: LotOption) {
    setQuery(o.tlc);
    setOpen(false);
    setActive(-1);
    onPick(o.tlc);
  }
  function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const chosen = open && active >= 0 ? shown[active] : undefined;
    if (chosen) return pick(chosen);
    if (!q) return;
    const exact = options.find((o) => o.tlc.toLowerCase() === q);
    const only = matches.length === 1 ? matches[0] : undefined;
    const byProduct = matches.find((o) => o.product?.toLowerCase().includes(q));
    const target = exact ?? only ?? byProduct;
    if (target) return pick(target);
    setOpen(false);
    onPick(query.trim());
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      setActive((a) => Math.min(a + 1, shown.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      }
    } else if (e.key === 'Home' && open) {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End' && open) {
      e.preventDefault();
      setActive(shown.length - 1);
    }
  }

  return (
    <form id="lot-form" role="search" aria-label="Choose a lot to trace" onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor="lot-input" className="text-sm text-muted">
        Lot code (<Abbr term="TLC">TLC</Abbr>) or product
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative sm:w-96">
          <input
            id="lot-input"
            name="tlc"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls="lot-listbox"
            aria-activedescendant={open && active >= 0 ? `lot-opt-${active}` : undefined}
            aria-describedby="lot-hint"
            className="field mono"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onKeyDown={onKey}
            onBlur={() => setOpen(false)}
            autoComplete="off"
            spellCheck={false}
          />
          <div id="lot-listbox" role="listbox" aria-label="Matching lots" hidden={!open} className="absolute z-30 mt-1 max-h-80 w-full overflow-y-auto rounded-md border border-control bg-surface py-1">
            {shown.map((o, i) => (
              <div
                key={o.tlc}
                id={`lot-opt-${i}`}
                role="option"
                aria-selected={i === active}
                tabIndex={-1}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(o);
                }}
                className={`flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2 px-3 py-1 ${i === active ? 'bg-surface-2 outline outline-2 -outline-offset-2 outline-accent' : 'hover:bg-surface-2'}`}
              >
                <span className="mono">{o.tlc}</span>
                {o.product && <span className="text-sm text-muted">{o.product}</span>}
                {o.orphan && <UncertainMark label="orphan" />}
              </div>
            ))}
            {shown.length === 0 && (
              <div role="option" aria-selected={false} aria-disabled="true" className="px-3 py-2 text-sm text-muted">
                No lot matches “{query.trim()}”. Press Enter to trace it anyway.
              </div>
            )}
            {matches.length > MAX_SHOWN && (
              <div role="option" aria-selected={false} aria-disabled="true" className="px-3 py-2 text-xs text-muted">
                Showing {MAX_SHOWN} of {formatInt(matches.length)}. Type more to narrow.
              </div>
            )}
          </div>
        </div>
        <button type="submit" className="btn btn-secondary">
          <Term themed="Possess" plain="Trace this lot" />
        </button>
      </div>
      <p id="lot-hint" className="text-xs text-muted">
        {formatInt(options.length)} lots. Type part of a code or a product name; arrow keys move through the list.
      </p>
      <p className="sr-only" aria-live="polite">
        {open ? `${plural(matches.length, 'lot')} match.` : ''}
      </p>
    </form>
  );
}

const CHIP_LIMIT = 12;

function CandidateChips({ tlc, candidates, onPick }: { tlc: string; candidates: string[]; onPick: (tlc: string) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? candidates : candidates.slice(0, CHIP_LIMIT);
  return (
    <div className="text-sm" role="group" aria-label="Lots from the radar match">
      <p className="text-muted">
        {plural(candidates.length, 'lot')} from the radar match. Choose one to trace it.
      </p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {shown.map((c) => (
          <li key={c}>
            <button type="button" className={`btn mono min-h-11 px-3 text-sm font-medium ${c === tlc ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={c === tlc} onClick={() => onPick(c)}>
              {c}
            </button>
          </li>
        ))}
        {candidates.length > CHIP_LIMIT && (
          <li>
            <button type="button" className="btn btn-quiet min-h-11 text-sm" aria-expanded={all} onClick={() => setAll((v) => !v)}>
              {all ? 'Show fewer' : `Show all ${candidates.length}`}
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}

// ---------- reset ----------

export function ResetDemo({ onReset }: { onReset: () => Promise<string | null> }) {
  const [phase, setPhase] = useState<'idle' | 'confirm' | 'busy'>('idle');
  const [note, setNote] = useState<string | null>(null);
  return (
    <section aria-labelledby="reset-title" className="panel p-4 text-sm md:p-5">
      <h2 id="reset-title" className="font-semibold">
        Reset demo
      </h2>
      {phase === 'idle' ? (
        <>
          <p className="mt-1 text-muted">Clears the records you uploaded in this browser and restarts the clock.</p>
          <button type="button" className="btn btn-secondary mt-2" onClick={() => setPhase('confirm')}>
            Reset demo
          </button>
        </>
      ) : (
        <>
          <p className="mt-1">Clear this browser&apos;s uploaded records and restart the clock?</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="btn btn-primary"
              disabled={phase === 'busy'}
              onClick={() => {
                setPhase('busy');
                void onReset().then((msg) => {
                  setNote(msg);
                  setPhase('idle');
                });
              }}
            >
              Clear and restart
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setPhase('idle')}>
              Cancel
            </button>
          </div>
        </>
      )}
      {note && (
        <p className="mt-2 text-muted" role="status">
          {note}
        </p>
      )}
    </section>
  );
}
