import { describe, expect, it } from 'vitest';
import type { TraceSummary } from '@lotzero/mcp-server';
import { getSeedDataset, SCENARIO_TLC } from '@lotzero/seed';
import { buildGraph, dataGaps, trace } from '@lotzero/trace';
import { DRAFT_FOOTER, heraldTemplate, parseHeraldDraft, tracerFacts, tracerLists, tracerTemplate, type HeraldFacts } from './agents';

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

describe('Tracer briefing mass balance sentence', () => {
  const summary = (massBalance: TraceSummary['massBalance']): TraceSummary => ({
    rootTlc: 'TLC-T-1',
    direction: 'both',
    lots: [{ tlc: 'TLC-T-1', depth: 0, side: 'root', isOrphan: false, productName: 'Raw leaf' }],
    locations: [{ locationId: 'loc-p', name: 'Plant P', type: 'processor', quantityLb: 10, tlcs: ['TLC-T-1'], side: 'root' }],
    massBalance,
    truncated: false,
    durationMs: 1,
  });
  const sentence = (t: TraceSummary) => {
    const text = tracerTemplate(tracerFacts(t, tracerLists(t, [])));
    return text.slice(text.indexOf('Mass balance:'), text.indexOf(' No data gaps'));
  };
  const ok = { eventId: 'ev-1', eventTime: '2026-11-24T08:00:00-08:00', locationId: 'loc-p', inputLb: 100, outputLb: 100, flagged: false };
  const unknown = { ...ok, eventId: 'ev-2', outputLb: 0, status: 'unknown' as const, unknownLbTlcs: ['TLC-B'] };
  const flagged = { ...ok, eventId: 'ev-3', outputLb: 110, flagged: true };

  it('BFA-R3 / TE-R3.1: unknown rows and no flag say how many transformations could not be checked', () => {
    expect(sentence(summary([ok, unknown, { ...unknown, eventId: 'ev-4' }]))).toBe('Mass balance: no transformation over tolerance; 2 could not be checked (missing pounds).');
  });

  it('BFA-R3 / TE-R3.1: a flagged row keeps the flagged sentence even when other rows are unknown', () => {
    expect(sentence(summary([flagged, unknown]))).toBe('Mass balance: 1 transformation over tolerance (ev-3 at Plant P, 110 lb out of 100 lb in).');
  });

  it('BFA-R3 / TE-R3.1: computed rows within tolerance keep the within-tolerance sentence', () => {
    expect(sentence(summary([ok]))).toBe('Mass balance: every transformation on this path is within tolerance.');
  });

  it('BFA-R3 / GC-8: the scenario 0412 briefing keeps its flagged sentence', () => {
    const ds = getSeedDataset();
    const r = trace(buildGraph(ds), SCENARIO_TLC, 'both');
    if (!r.ok) throw new Error('engine trace failed');
    const t: TraceSummary = { rootTlc: r.value.rootTlc, direction: r.value.direction, lots: r.value.lots, locations: r.value.locations, massBalance: r.value.massBalance, truncated: r.value.truncated, durationMs: 1 };
    const facts = tracerFacts(t, tracerLists(t, dataGaps(ds)));
    expect(facts.massBalanceUnknown).toBe(0);
    expect(tracerTemplate(facts)).toMatch(/Mass balance: 1 transformation over tolerance \(ev-04266 at [^,]+, 1734 lb out of 1640 lb in\)\./);
  });
});
