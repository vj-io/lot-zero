// Deterministic seed generator (docs/SEED_DATA_SPEC.md). The seed is the read-only `demo` tenant.
import type { Dataset } from '@lotzero/core';
import { DEFAULT_SEED, generateSeed } from './generate';

export {
  ABSENT_TLC,
  dayIndexOf,
  DEFAULT_SEED,
  GENERATOR_VERSION,
  generateSeed,
  gs1CheckDigit,
  LOC,
  mulberry32,
  PARTNERS,
  PINNED_GLNS,
  PRODUCTS,
  SCENARIO_LIVE_TLCS,
  SCENARIO_TLC,
  SEED_ORPHAN_TLC,
  storeId,
  TIMELINE_DAYS,
  TIMELINE_START,
} from './generate';
export { scenarioSummary, type ScenarioSummary } from './scenario';

let cached: Dataset | undefined;
/** Memoized seed 412 — the read-only `demo` tenant. */
export function getSeedDataset(): Dataset {
  return (cached ??= generateSeed(DEFAULT_SEED));
}
