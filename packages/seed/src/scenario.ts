// The scenario numbers the UI, video and golden fixture show — computed by the trace engine, never typed.
import { err, ok, roundLb } from '@lotzero/core';
import type { Dataset, MassBalanceRow, Result } from '@lotzero/core';
import { buildGraph, trace, type TraceError } from '@lotzero/trace';
import { GENERATOR_VERSION, SCENARIO_TLC } from './generate';

export interface ScenarioSummary {
  seed: number;
  generatorVersion: string;
  eventCount: number;
  patientZero: { tlc: string; productName: string; sourceLocationId?: string; harvestDate?: string; harvestedLb: number };
  /** forward trace of patient zero, including itself */
  affectedLots: string[];
  affectedFinishedLotsBySku: Record<string, string[]>;
  affectedDcs: { id: string; name: string }[];
  affectedStores: { id: string; name: string }[];
  pounds: { affectedFinishedProduced: number; receivedAtAffectedStores: number };
  massBalanceFlagged: MassBalanceRow[];
  orphanLots: string[];
}

export function scenarioSummary(ds: Dataset, seed: number, tlc = SCENARIO_TLC): Result<ScenarioSummary, TraceError> {
  const g = buildGraph(ds);
  const r = trace(g, tlc, 'forward');
  if (!r.ok) return r;
  const t = r.value;
  const root = g.lots.get(tlc);
  if (!root) return err({ code: 'NOT_FOUND', message: `No lot record for ${tlc}` });
  const harvests = (g.eventsByTlc.get(tlc) ?? []).filter((e) => e.cteType === 'harvest');
  const lbIn = (cte: string, role: string, tlcs: Set<string>) => {
    let sum = 0;
    for (const x of tlcs) for (const e of g.eventsByTlc.get(x) ?? []) if (e.cteType === cte) for (const l of e.lots) if (l.tlc === x && l.role === role) sum += l.quantityLb ?? 0;
    return roundLb(sum);
  };
  const finishedSkus = new Set(ds.products.filter((p) => p.kind === 'finished').map((p) => p.sku));
  const bySku: Record<string, string[]> = {};
  const finished = new Set<string>();
  for (const l of t.lots) {
    if (l.side !== 'forward' || !l.sku || !finishedSkus.has(l.sku)) continue;
    (bySku[l.sku] ??= []).push(l.tlc);
    finished.add(l.tlc);
  }
  const affectedBySku = Object.fromEntries(Object.entries(bySku).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, v.sort()]));
  const affected = t.locations.filter((l) => l.side !== 'back');
  const pick = (type: string) => affected.filter((l) => l.type === type).map((l) => ({ id: l.locationId, name: l.name })).sort((a, b) => a.id.localeCompare(b.id));
  return ok({
    seed,
    generatorVersion: GENERATOR_VERSION,
    eventCount: ds.events.length,
    patientZero: {
      tlc,
      productName: root.productName,
      ...(root.sourceLocationId ? { sourceLocationId: root.sourceLocationId } : {}),
      ...(harvests[0]?.kdes.harvest_date ? { harvestDate: harvests[0].kdes.harvest_date } : {}),
      harvestedLb: lbIn('harvest', 'subject', new Set([tlc])),
    },
    affectedLots: t.lots.map((l) => l.tlc).sort(),
    affectedFinishedLotsBySku: affectedBySku,
    affectedDcs: pick('dc'),
    affectedStores: pick('store'),
    pounds: {
      affectedFinishedProduced: lbIn('transform', 'output', finished),
      receivedAtAffectedStores: roundLb(affected.filter((l) => l.type === 'store').reduce((s, l) => s + l.quantityLb, 0)),
    },
    massBalanceFlagged: t.massBalance.filter((m) => m.flagged),
    orphanLots: [...g.lots.values()].filter((l) => l.isOrphan).map((l) => l.tlc).sort(),
  });
}
