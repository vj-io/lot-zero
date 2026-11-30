import type { MapGraph, ScopeResult, TraceLocation, TraceResult } from '@lotzero/core';
import { formatInt, formatLb } from '@/lib/ui/format';
import type { Load } from '@/lib/ui/hooks';
import { Abbr } from '../Marks';

// The one-sentence answer above the map (VR-R10). Every number is read from a response the page already loads:
//   N locations, M stores, L lots  <- the trace (TraceResult.locations / .lots)
//   D DCs                          <- the affected DCs in the trace (TraceResult.locations, type 'dc')
//   T stores in the network        <- MapGraph.nodes (the network response)
//   P pounds                       <- ScopeResult.lotLevel.lbs
// Each data-testid element holds only its number text.

const isAffected = (side: string | undefined) => side === 'root' || side === 'forward';
const reached = (l: TraceLocation) => isAffected(l.side);

export function AnswerSentence({ trace, scope, network }: { trace: Load<TraceResult>; scope: Load<ScopeResult>; network: Load<MapGraph> }) {
  const t = trace.status === 'ok' ? trace.data : null;
  const net = network.status === 'ok' ? network.data : null;
  const none = trace.status === 'error' ? '—' : '…';
  const locations = t ? t.locations.filter(reached).length : null;
  const stores = t ? t.locations.filter((l) => reached(l) && l.type === 'store').length : null;
  const dcs = t ? t.locations.filter((l) => reached(l) && l.type === 'dc').length : null;
  const lots = t ? t.lots.filter((l) => isAffected(l.side)).length : null;
  const storeTotal = net ? net.nodes.filter((n) => n.type === 'store').length : null;
  const fmt = (n: number | null, fallback = none) => (n === null ? fallback : formatInt(n));
  const pounds = scope.status === 'ok' ? formatLb(scope.data.lotLevel.lbs) : scope.status === 'error' ? 'unavailable' : none;
  return (
    <p className="answer-sentence m-0" aria-live="polite">
      Reached <b data-testid="count-locations">{fmt(locations)}</b> {locations === 1 ? 'location' : 'locations'} and <b className="text-danger" data-testid="count-stores">{fmt(stores)}</b> of{' '}
      <b>{fmt(storeTotal, network.status === 'error' ? '—' : '…')}</b> stores through <b>{fmt(dcs)}</b> <Abbr term="DC">DC</Abbr>
      {dcs === 1 ? '' : 's'}. <b data-testid="count-lots">{fmt(lots)}</b> affected {lots === 1 ? 'lot' : 'lots'}. <b data-testid="count-pounds">{pounds}</b> at stores in lot-level scope.
    </p>
  );
}
