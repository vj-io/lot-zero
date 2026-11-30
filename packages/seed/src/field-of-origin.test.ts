import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { generateSeed, SCENARIO_TLC } from './index';

// BFS-R3: Patient Zero has one field of origin. The landing hero and the faxed cooling record say "Marrow Field, Block 7",
// so the seed's harvest of TLC-ROM-0412 says Block 7 too; every other value of seed 412 is unchanged.

const ds = generateSeed(412);
const isScenarioHarvest = (e: (typeof ds.events)[number]) => e.cteType === 'harvest' && e.lots.some((l) => l.tlc === SCENARIO_TLC);

/** sha256 of seed 412 with the one pinned value masked, computed on the unfixed generator before the fix (BFS-R3 / 3.4). */
const BEFORE_FIX_MASKED_SHA256 = 'c68ca6dd9087c0a81c2abf8b97c6a6af015e643778a19670080ec7fe15af9e07';

describe('BFS-R3 field of origin of TLC-ROM-0412', () => {
  it('BFS-R3 / 2.5: the harvest of TLC-ROM-0412 is from Block 7', () => {
    const h = ds.events.filter(isScenarioHarvest);
    expect(h).toHaveLength(1);
    expect(h[0]?.kdes.field_name).toBe('Block 7');
  });

  it('BFS-R3 / 3.4: every other harvest still draws its block from the RNG (Block 1 to 12)', () => {
    const others = ds.events.filter((e) => e.cteType === 'harvest' && !isScenarioHarvest(e));
    expect(others.length).toBeGreaterThan(10);
    for (const e of others) expect(e.kdes.field_name).toMatch(/^Block (\d|1[0-2])$/);
    expect(new Set(others.map((e) => e.kdes.field_name)).size).toBeGreaterThan(3);
  });

  it('BFS-R3 / 3.4: with that one value masked, seed 412 is byte-identical to the unfixed generator (the RNG stream did not shift)', () => {
    const masked = { ...ds, events: ds.events.map((e) => (isScenarioHarvest(e) ? { ...e, kdes: { ...e.kdes, field_name: '<masked>' } } : e)) };
    expect(createHash('sha256').update(JSON.stringify(masked)).digest('hex')).toBe(BEFORE_FIX_MASKED_SHA256);
  });
});
