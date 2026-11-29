// CONTRACT STUB — replaced by the seed generator (docs/SEED_DATA_SPEC.md).
import type { Dataset } from '@lotzero/core';
export const DEFAULT_SEED = 412;
export const SCENARIO_TLC = 'TLC-ROM-0412';
export function generateSeed(_seed: number = DEFAULT_SEED): Dataset { throw new Error('not implemented'); }
let cached: Dataset | undefined;
/** Memoized seed 412 — the read-only `demo` tenant. */
export function getSeedDataset(): Dataset { return (cached ??= generateSeed(DEFAULT_SEED)); }
