'use client';

import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type { CanonicalEvent, Lot, MapEdge, MapNode, ScopeResult, TraceLocation, TraceResult } from '@lotzero/core';
import type { Load } from '@/lib/ui/hooks';
import { formatDay, formatInt, formatLb, plural } from '@/lib/ui/format';
import { AffectedMark, FORMAT_LABEL, LOW_CONFIDENCE, SourceMark, SourceTag, tagText, Term, UncertainMark } from '../Marks';

// Workspace panels: counts strip, scope meter, table twin, detail panel, affected list + data
// gaps, lot picker, reset. Every number is read from an API response; nothing is recomputed.

const TYPE_LABEL: Record<string, string> = { farm: 'Farm', cooler: 'Cooler', packer: 'Packer', processor: 'Processor', dc: 'DC', store: 'Store' };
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
      label: 'Pounds in lot-level scope',
      value: scope.status === 'ok' ? formatLb(scope.data.lotLevel.lbs) : scope.status === 'error' ? 'unavailable' : '…',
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

export function ScopeMeter({ scope }: { scope: Load<ScopeResult> & { retry: () => void } }) {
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
      {scope.status === 'ok' && <ScopeBars s={scope.data} />}
    </section>
  );
}

function ScopeBars({ s }: { s: ScopeResult }) {
  const lotPct = s.skuLevel.lbs > 0 ? Math.min(100, (s.lotLevel.lbs / s.skuLevel.lbs) * 100) : 0;
  const skus = s.skus.length > 1 ? `${s.skus.slice(0, -1).join(', ')} and ${s.skus.at(-1) ?? ''}` : (s.skus[0] ?? '');
  return (
    <>
      <p className="mt-1 text-sm text-muted">
        Compared with recalling every {skus ? `${skus} lot` : 'lot of the same products'} shipped in the same {s.windowDays}-day window.
      </p>
      <p className="mt-3">
        <span className="mono text-3xl font-medium" data-testid="scope-pct">
          {Math.round(s.shrinkPct)}%
        </span>{' '}
        <span className="text-sm">less food recalled</span>
      </p>
      <div className="mt-3 space-y-3" aria-hidden="true">
        <div>
          <p className="flex justify-between gap-2 text-xs">
            <span>SKU and date-range recall</span>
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
        {plural(s.skuLevel.stores, 'store')}. That is {Math.round(s.shrinkPct)} percent less.
      </p>
    </>
  );
}

// ---------- table twin (UI-R3) ----------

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
        className="inline-flex min-h-11 items-center gap-1 underline-offset-4 hover:underline"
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
    <div className="overflow-auto rounded-md border border-hairline md:max-h-[560px]" role="region" aria-labelledby="table-caption">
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
            {head('lb', 'Pounds', 'text-right')}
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
              <td className="hidden px-3 py-2 text-muted md:table-cell">{TYPE_LABEL[l.type]}</td>
              <td className="mono hidden px-3 py-2 text-xs md:table-cell">
                <span className="flex flex-wrap gap-x-2">
                  {l.tlcs.map((t) => (
                    <span key={t} className="whitespace-nowrap">
                      {t}
                    </span>
                  ))}
                </span>
              </td>
              <td className="mono whitespace-nowrap px-3 py-2 text-right">{formatLb(l.quantityLb)}</td>
              <td className="hidden px-3 py-2 lg:table-cell">
                <span className="flex gap-1">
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
  const mine = sessionEvents.filter((ev) => edgeIdOfEvent(ev) === e.id);
  return (
    <li className="border-t border-hairline py-2 first:border-t-0">
      <p className="flex flex-wrap items-baseline justify-between gap-2">
        <span>{other}</span>
        {e.affected && e.side !== 'back' ? <AffectedMark /> : e.side === 'back' ? <SourceMark /> : null}
      </p>
      {e.affectedTlcs.length > 0 && <p className="mono text-xs">{e.affectedTlcs.join(' ')}</p>}
      <p className="mt-1 flex flex-wrap gap-1">
        {mine.map((ev) => (
          <SourceTag key={ev.id} text={tagText(ev)} uncertain={(ev.sourceFormat === 'fax' || ev.sourceFormat === 'whatsapp') && ev.confidence < LOW_CONFIDENCE} />
        ))}
        {e.sourceFormats.map((f) => (
          <SourceTag key={f} text={FORMAT_LABEL[f]} />
        ))}
      </p>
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
        <h2 id="detail-title" className="panel-title">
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
        <h2 id="detail-title" className="panel-title">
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
  const sortEdges = (list: MapEdge[]) => [...list].sort((a, b) => Number(b.affected) - Number(a.affected) || b.eventCount - a.eventCount);
  return (
    <section aria-labelledby="detail-title" className="panel p-4 md:p-5">
      <h2 id="detail-title" className="panel-title">
        {node.name}
      </h2>
      <p className="mt-1 text-sm text-muted">
        {TYPE_LABEL[node.type]}
        {node.city ? ` · ${node.city}` : ''}
      </p>
      <p className="mt-2 text-sm">
        <Status side={node.affected ? node.side : undefined} />
      </p>
      {(loc || node.quantityLb > 0) && (
        <p className="mt-2 text-sm">
          <span className="mono">{formatLb(loc?.quantityLb ?? node.quantityLb)}</span> of traced lots passed through here
        </p>
      )}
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

// ---------- affected list + data gaps (known vs unknown) ----------

export function KnownAndUnknown({ trace, nodes, sessionEvents, sessionLots }: { trace: TraceResult; nodes: MapNode[]; sessionEvents: CanonicalEvent[]; sessionLots: Lot[] }) {
  const names = new Map(nodes.map((n) => [n.id, n.name]));
  const affected = trace.lots.filter((l) => isAffected(l.side) && !l.isOrphan);
  const sources = trace.lots.filter((l) => l.side === 'back' && !l.isOrphan);
  const orphans = trace.lots.filter((l) => l.isOrphan);
  const traced = new Set(trace.lots.map((l) => l.tlc));
  const uploadedOrphans = sessionLots.filter((l) => l.isOrphan && !traced.has(l.tlc));
  const flagged = trace.massBalance.filter((r) => r.flagged);
  const lowConf = sessionEvents.filter((e) => (e.sourceFormat === 'fax' || e.sourceFormat === 'whatsapp') && e.confidence < LOW_CONFIDENCE);
  const gaps: ReactNode[] = [
    ...orphans.map((l) => (
      <li key={`o-${l.tlc}`} className="rounded-sm border border-dashed border-uncertain p-2">
        <UncertainMark label="Orphan lot" /> <span className="mono">{l.tlc}</span>
        <span className="block text-muted">A record names this lot, but no record says where it came from.</span>
      </li>
    )),
    ...uploadedOrphans.map((l) => (
      <li key={`u-${l.tlc}`} className="rounded-sm border border-dashed border-uncertain p-2">
        <UncertainMark label="Orphan lot in your records" /> <span className="mono">{l.tlc}</span>
        <span className="block text-muted">Your uploaded records name this lot, but no record says where it came from, so no trace can reach it.</span>
      </li>
    )),
    ...flagged.map((r) => (
      <li key={`m-${r.eventId}`} className="rounded-sm border border-dashed border-uncertain p-2">
        <UncertainMark label="Mass balance" />
        <span className="block">
          Transformation at {names.get(r.locationId) ?? r.locationId} on {formatDay(r.eventTime)}: <span className="mono">{formatLb(r.outputLb)}</span> out from <span className="mono">{formatLb(r.inputLb)}</span> in, outside tolerance.
        </span>
      </li>
    )),
    ...lowConf.map((e) => (
      <li key={`c-${e.id}`} className="rounded-sm border border-dashed border-uncertain p-2">
        <UncertainMark label="Low confidence" /> <SourceTag text={tagText(e)} uncertain />
        <span className="block text-muted">
          A {e.cteType.replace('_', ' ')} at {names.get(e.locationId) ?? e.locationId} rests on extracted fields below {LOW_CONFIDENCE}.
        </span>
      </li>
    )),
  ];
  return (
    <section aria-label="Affected lots and data gaps" className="panel grid gap-6 p-4 md:p-5">
      <div>
        <h2 className="panel-title">Affected lots</h2>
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
      </div>
      <div>
        <h2 className="panel-title">Data gaps</h2>
        {gaps.length ? <ul className="mt-2 space-y-2 text-sm">{gaps}</ul> : <p className="mt-2 text-sm text-muted">No gaps found in the records behind this trace.</p>}
      </div>
    </section>
  );
}

// ---------- lot picker ----------

export interface LotOption {
  tlc: string;
  product?: string;
}

export function LotPicker({ tlc, options, candidates, onPick }: { tlc: string; options: LotOption[]; candidates: string[]; onPick: (tlc: string) => void }) {
  function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const raw = String(new FormData(ev.currentTarget).get('tlc') ?? '').trim();
    if (!raw) return;
    const q = raw.toLowerCase();
    const exact = options.find((o) => o.tlc.toLowerCase() === q);
    const byProduct = options.find((o) => o.product?.toLowerCase().includes(q));
    onPick(exact?.tlc ?? byProduct?.tlc ?? raw);
  }
  return (
    <form role="search" aria-label="Choose a lot to trace" onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor="lot-input" className="text-sm text-muted">
        Lot code (TLC) or product
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input key={tlc} id="lot-input" name="tlc" className="field mono sm:max-w-xs" list="lot-options" defaultValue={tlc} autoComplete="off" spellCheck={false} />
        <datalist id="lot-options">
          {options.map((o) => (
            <option key={o.tlc} value={o.tlc} label={o.product} />
          ))}
        </datalist>
        <button type="submit" className="btn btn-secondary">
          <Term themed="Possess" plain="Trace this lot" />
        </button>
      </div>
      {candidates.length > 1 && <CandidateChips tlc={tlc} candidates={candidates} onPick={onPick} />}
    </form>
  );
}

const CHIP_LIMIT = 12;

function CandidateChips({ tlc, candidates, onPick }: { tlc: string; candidates: string[]; onPick: (tlc: string) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? candidates : candidates.slice(0, CHIP_LIMIT);
  return (
    <div className="text-sm">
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
