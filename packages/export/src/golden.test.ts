import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateSeed, SCENARIO_TLC } from '@lotzero/seed';
import { buildGraph, trace } from '@lotzero/trace';
import { buildRows, parseCsv, toCsv } from './index';

// FX-9: a fresh FDA export of the scenario (seed 412, trace both of TLC-ROM-0412) must equal the protected
// golden CSV byte for byte. The fixture was written once from this same pipeline; never edit it by hand.
const GOLDEN = resolve(import.meta.dirname, '../../../fixtures/golden/scenario-0412.csv');

describe('FX-9 golden CSV, scenario 0412', () => {
  it('FX-R1: fresh export equals fixtures/golden/scenario-0412.csv', () => {
    expect(existsSync(GOLDEN)).toBe(true);
    const g = buildGraph(generateSeed(412));
    const t = trace(g, SCENARIO_TLC, 'both');
    expect(t.ok).toBe(true);
    if (!t.ok) return;
    const csv = toCsv(buildRows(t.value, g.dataset));
    const golden = readFileSync(GOLDEN, 'utf8');
    expect(parseCsv(golden).length).toBeGreaterThan(1); // the fixture holds rows, not just a header
    expect(csv).toBe(golden);
  });
});
