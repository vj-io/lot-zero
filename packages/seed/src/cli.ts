// pnpm seed -- --seed 412 [--force]
// Prints the seed's counts and writes fixtures/golden/scenario-0412.json (only if absent, unless --force).
// Every number in the fixture is computed by the trace engine from the generated seed.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { DEFAULT_SEED, generateSeed, scenarioSummary } from './index';

export const GOLDEN_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/golden/scenario-0412.json');

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: { seed: { type: 'string' }, force: { type: 'boolean', default: false } },
});
const seed = Number(values.seed ?? DEFAULT_SEED);
if (!Number.isInteger(seed)) {
  console.error(`--seed must be an integer, got "${values.seed}"`);
  process.exit(2);
}

const ds = generateSeed(seed);
const tally = (keys: string[]) => Object.fromEntries([...keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>())].sort());
console.log(`seed ${seed}: ${ds.locations.length} locations, ${ds.lots.length} lots, ${ds.events.length} events`);
console.log('locations by type', tally(ds.locations.map((l) => l.type)));
console.log('events by CTE', tally(ds.events.map((e) => e.cteType)));
console.log('events by source format', tally(ds.events.map((e) => e.sourceFormat)));

const summary = scenarioSummary(ds, seed);
if (!summary.ok) {
  console.error(`scenario trace failed: ${summary.error.message}`);
  process.exit(1);
}
const s = summary.value;
console.log(
  `scenario ${s.patientZero.tlc}: ${s.affectedLots.length} affected lots, ${s.affectedDcs.length} DCs, ${s.affectedStores.length} stores, ` +
    `${s.pounds.receivedAtAffectedStores} lb at stores, ${s.massBalanceFlagged.length} mass-balance flag(s), orphans ${s.orphanLots.join(', ') || 'none'}`,
);

if (seed !== DEFAULT_SEED) {
  console.log(`golden fixture is for seed ${DEFAULT_SEED}; not written for seed ${seed}`);
} else if (existsSync(GOLDEN_PATH) && !values.force) {
  console.log(`${GOLDEN_PATH} exists; not overwritten (use --force)`);
} else {
  mkdirSync(dirname(GOLDEN_PATH), { recursive: true });
  writeFileSync(GOLDEN_PATH, `${JSON.stringify(s, null, 2)}\n`);
  console.log(`wrote ${GOLDEN_PATH}`);
}
