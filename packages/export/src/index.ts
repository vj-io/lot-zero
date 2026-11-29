// CONTRACT STUB — replaced by the export implementation (.kiro/specs/fda-export).
import type { CanonicalEvent, Dataset, Result, ScopeResult, TraceResult } from '@lotzero/core';
import type { LotGraph } from '@lotzero/trace';
export type FdaRow = Record<string, string>;
export interface DateRange { from?: string; to?: string }
export interface XlsxMeta { tlc: string; generatedAt: string; rowCount: number; scope: string }
export type EpcisDocument = Record<string, unknown>;
const todo = (): never => { throw new Error('not implemented'); };
export const COLUMNS: readonly string[] = [];
export function buildRows(_trace: Pick<TraceResult, 'lots'>, _ds: Dataset, _range?: DateRange): FdaRow[] { return todo(); }
export function toCsv(_rows: FdaRow[]): string { return todo(); }
export function toXlsx(_rows: FdaRow[], _meta: XlsxMeta): Promise<Uint8Array> { return todo(); }
export function neutralise(_cell: string): string { return todo(); }
export function toEpcis(_events: CanonicalEvent[], _ds: Dataset): EpcisDocument { return todo(); }
export function fromEpcis(_doc: unknown): Result<CanonicalEvent[], { message: string }> { return todo(); }
export function scopeShrink(_g: LotGraph, _tlc: string, _windowDays = 3): Result<ScopeResult, { code: 'NOT_FOUND'; message: string }> { return todo(); }
