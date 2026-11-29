import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SEED, generateSeed, scenarioSummary } from './index';

// TE-10: the scenario recomputed from generateSeed(412) must equal the golden fixture written by `pnpm seed`.
const GOLDEN = resolve(import.meta.dirname, '../../../fixtures/golden/scenario-0412.json');

describe('TE-10 golden scenario 0412', () => {
  it('TE-R7: recomputed scenario deep-equals fixtures/golden/scenario-0412.json', () => {
    expect(existsSync(GOLDEN), 'run `pnpm seed -- --seed 412` to write the fixture').toBe(true);
    const golden: unknown = JSON.parse(readFileSync(GOLDEN, 'utf8'));
    const now = scenarioSummary(generateSeed(DEFAULT_SEED), DEFAULT_SEED);
    expect(now.ok).toBe(true);
    if (now.ok) expect(JSON.parse(JSON.stringify(now.value))).toEqual(golden);
  });
});
