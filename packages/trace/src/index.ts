// CONTRACT STUB — replaced by the trace-engine implementation (.kiro/specs/trace-engine).
import type { CanonicalEvent, DataGap, Dataset, Lot, MapGraph, MassBalanceRow, Result, TraceDirection, TraceLocation, TraceResult } from '@lotzero/core';

export interface LotGraph {
  dataset: Dataset;
  lots: Map<string, Lot>;
  /** child tlc -> parent tlcs (derived from transform events) */
  parents: Map<string, Set<string>>;
  /** parent tlc -> child tlcs */
  children: Map<string, Set<string>>;
  /** tlc -> events that touch it */
  eventsByTlc: Map<string, CanonicalEvent[]>;
}
export type TraceError = { code: 'NOT_FOUND' | 'BAD_REQUEST'; message: string };
export interface Walk { lots: Map<string, number>; truncated: boolean }

const todo = (): never => { throw new Error('not implemented'); };
export function buildGraph(_ds: Dataset): LotGraph { return todo(); }
export function back(_g: LotGraph, _tlc: string, _maxDepth = 64): Result<Walk, TraceError> { return todo(); }
export function forward(_g: LotGraph, _tlc: string, _maxDepth = 64): Result<Walk, TraceError> { return todo(); }
/** Full trace minus durationMs (the caller measures). */
export function trace(_g: LotGraph, _tlc: string, _direction: TraceDirection): Result<Omit<TraceResult, 'durationMs'>, TraceError> { return todo(); }
export function locationsFor(_g: LotGraph, _tlcs: Iterable<string>): TraceLocation[] { return todo(); }
export function massBalance(_g: LotGraph, _tlcs: Iterable<string>, _tolerance = 0.02): MassBalanceRow[] { return todo(); }
/** Whole network; with a trace, nodes/edges carry affected flags. */
export function toMapGraph(_g: LotGraph, _trace?: Omit<TraceResult, 'durationMs' | 'nodes' | 'edges'>): MapGraph { return todo(); }
export function dataGaps(_ds: Dataset, _partnerId?: string): DataGap[] { return todo(); }
