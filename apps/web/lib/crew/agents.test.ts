import { describe, expect, it } from 'vitest';
import { DRAFT_FOOTER, heraldTemplate, parseHeraldDraft, tracerLists, type HeraldFacts } from './agents';

const facts: HeraldFacts = { rootTlc: 'TLC-T-1', rootProduct: 'Raw leaf', lots: [{ tlc: 'TLC-T-2', product: 'Leaf kit' }], recipients: [{ name: 'Store S', type: 'store' }] };

describe('Herald draft rules', () => {
  it('GC-R3: a model draft gets its subject line split off and the draft footer appended when missing', () => {
    expect(parseHeraldDraft('Subject: Hold TLC-T-2\n\nPlease hold TLC-T-2.', facts)).toEqual({ subject: 'Hold TLC-T-2', body: `Please hold TLC-T-2.\n\n${DRAFT_FOOTER}` });
    expect(parseHeraldDraft(`Please hold TLC-T-2.\n\n${DRAFT_FOOTER}`, facts)).toEqual({ subject: 'Draft hold request: 1 lot (Leaf kit)', body: `Please hold TLC-T-2.\n\n${DRAFT_FOOTER}` });
  });

  it('GC-R1.4: with no DC or store reached, the template says no customer notice is needed', () => {
    const t = heraldTemplate({ ...facts, lots: [], recipients: [] });
    expect(t.body).toBe(`Our trace found no DC or store that received lots made from TLC-T-1, so no customer notice is needed.\n\n${DRAFT_FOOTER}`);
    expect(heraldTemplate(facts).body).toContain('- TLC-T-2 — Leaf kit');
  });
});

describe('Tracer lists', () => {
  it('GC-R1.2: TLC Sources are the furthest-back lots, not every lot behind the root', () => {
    const lot = (tlc: string, depth: number, side: 'root' | 'back', sourceLocationId?: string) => ({ tlc, depth, side, isOrphan: false, productName: tlc, ...(sourceLocationId ? { sourceLocationId } : {}) });
    const lists = tracerLists(
      {
        rootTlc: 'TLC-F',
        direction: 'both',
        lots: [lot('TLC-F', 0, 'root', 'loc-plant'), lot('TLC-MID', 1, 'back', 'loc-plant'), lot('TLC-RAW-1', 2, 'back', 'loc-farm-1'), lot('TLC-RAW-2', 2, 'back')],
        locations: [],
        massBalance: [],
        truncated: false,
        durationMs: 1,
      },
      [],
    );
    expect(lists.sourceLots).toEqual(['TLC-RAW-1', 'TLC-RAW-2']);
    expect(lists.sourceLocations).toEqual(['loc-farm-1']);
  });
});
