import fc from 'fast-check';

// 200 runs locally, 2,000 in the nightly soak (`pnpm test:soak`), per docs/PBT_PLAN.md.
// Ordinary runs (CI on every push, `pnpm test`) use one fixed seed, so a property's positive controls ("branch X never
// ran") cannot fail by chance on an unrelated commit: CI hit that on dc2b020 and a7c7077, where a branch drawn about 4
// times in 600 runs was missed in about 3% of seeds. The nightly soak draws a fresh seed every run, and FC_SEED=<n>
// replays any seed fast-check reports.
const soak = process.env.FC_NUM_RUNS !== undefined;
fc.configureGlobal({
  numRuns: Number(process.env.FC_NUM_RUNS ?? 200),
  ...(process.env.FC_SEED ? { seed: Number(process.env.FC_SEED) } : soak ? {} : { seed: 20261201 }),
});
