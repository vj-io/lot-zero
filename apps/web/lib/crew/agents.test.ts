import { describe, expect, it } from 'vitest';
import type { TraceSummary } from '@lotzero/mcp-server';
import { getSeedDataset, SCENARIO_TLC } from '@lotzero/seed';
import { buildGraph, dataGaps, trace } from '@lotzero/trace';
import { DRAFT_FOOTER, heraldFacts, heraldNoNotice, parseCover, tracerFacts, tracerLists, tracerTemplate } from './agents';

const facts = { rootTlc: 'TLC-T-1', rootProduct: 'Raw leaf', lots: [{ tlc: 'TLC-T-2', product: 'Leaf kit' }], recipients: [{ name: 'Store S', type: 'store' as const }] };

describe('Herald cover and no-notice rules', () => {
  it('GC-R1.4: with no DC or store reached, the note says no customer notice is needed', () => {
    expect(heraldNoNotice({ ...facts, lots: [], recipients: [] })).toBe(`Our trace found no DC or store that received lots made from TLC-T-1, so no customer notice is needed.\n\n${DRAFT_FOOTER}`);
  });
  it('GC-R3: a model cover gets a stray subject line dropped', () => {
    expect(parseCover('Subject: Hold\n\nPlease find and hold the lots below.')).toBe('Please find and hold the lots below.');
    expect(parseCover(`Please find and hold the lots below.\n\n${DRAFT_FOOTER}`)).toBe('Please find and hold the lots below.');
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

  it('BFA-R3 / TE-R3.1, BFS-R6 / 2.14: a flagged row keeps the flagged sentence even when other rows are unknown, with no record id', () => {
    expect(sentence(summary([flagged, unknown]))).toBe('Mass balance: 1 transformation over tolerance (the transformation at Plant P, 110 lb out of 100 lb in).');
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
    expect(tracerTemplate(facts)).toMatch(/Mass balance: 1 transformation over tolerance \(the transformation at [^,]+, 1,734 lb out of 1,640 lb in\)\./);
    // BFS-R6 / 2.14: the ids stay in the facts object for grounding, never in the sentence
    expect(facts.massBalanceFlags.map((m) => m.eventId)).toEqual(['ev-04266']);
    expect(tracerTemplate(facts)).not.toMatch(/\bevt?-[\w-]+/);
  });
});

// BFS-R10: one Herald draft per Hold Location, each with that location's own lots and quantities, copied by code from
// holdLists (the engine's hold lists), never written by a model, and labelled as a draft that is not sent.
import type { HoldList } from '@lotzero/core';
import { holdLists } from '@lotzero/export';
import { coverViolation, HeraldDraft, heraldCoverTemplate, heraldDrafts } from './agents';

describe('BFS-R10 Herald drafts per location', () => {
  const ds = getSeedDataset();
  const r = trace(buildGraph(ds), SCENARIO_TLC, 'both');
  if (!r.ok) throw new Error('engine trace failed');
  const t: TraceSummary = { rootTlc: r.value.rootTlc, direction: r.value.direction, lots: r.value.lots, locations: r.value.locations, massBalance: r.value.massBalance, truncated: r.value.truncated, durationMs: 1 };
  const lists = holdLists(t, ds);
  const withLines = lists.filter((l) => l.lines.length > 0);
  const f = heraldFacts(t);
  const cover = heraldCoverTemplate(f);
  const drafts = heraldDrafts(f, lists, cover);

  it('BFS-R10 / 2.24: one draft per hold list with lines, in hold-list order', () => {
    expect(withLines.length).toBeGreaterThan(1);
    expect(drafts.map((d) => d.locationId)).toEqual(withLines.map((l) => l.locationId));
    for (const d of drafts) expect(HeraldDraft.safeParse(d).success).toBe(true);
  });

  it("BFS-R10 / 2.24: each draft's lines are its own hold list's lines, copied by code", () => {
    for (const [i, d] of drafts.entries()) {
      const l = withLines[i];
      expect(d.lines).toEqual(l?.lines.map((x) => ({ tlc: x.tlc, product: x.product, quantity: x.quantity, uom: x.uom, lb: x.lb })));
      const named = new Set(d.body.match(/TLC-[A-Z]+-\d+/g) ?? []);
      expect([...named].sort()).toEqual([...new Set(d.lines.map((x) => x.tlc))].sort());
      expect(d.body).toContain(d.name);
      for (const x of d.lines) expect(d.body).toContain(`- ${x.tlc} — ${x.product} — ${x.quantity} ${x.uom}`);
    }
  });

  it('BFS-R10 / 2.25: every draft is labelled as a draft that is not sent', () => {
    for (const d of drafts) {
      expect(d.sent).toBe(false);
      expect(d.subject.startsWith('Draft hold request for ')).toBe(true);
      expect(d.body.endsWith(DRAFT_FOOTER)).toBe(true);
    }
  });

  it('BFS-R10: a line with no pounds says so; a location with no lines gets no draft', () => {
    const one: HoldList = {
      locationId: 'loc-x',
      name: 'Store X',
      type: 'store',
      lines: [{ tlc: 'TLC-X-1', product: 'Kit', quantity: 3, uom: 'CA', lb: null, receivedAt: '2026-11-27T06:40:00-08:00', shipFrom: '', refDocType: '', refDocNumber: '', via: 'receive', eventIds: ['e1'] }],
      totals: { lots: 1, quantityByUom: [{ uom: 'CA', quantity: 3 }], lb: 0, lbComplete: false },
    };
    const empty: HoldList = { locationId: 'loc-y', name: 'Store Y', type: 'store', lines: [], totals: { lots: 0, quantityByUom: [], lb: 0, lbComplete: true }, note: 'none' };
    const ds2 = heraldDrafts(f, [one, empty], cover);
    expect(ds2).toHaveLength(1);
    expect(ds2[0]?.body).toContain('- TLC-X-1 — Kit — 3 CA (pounds not recorded)');
  });

  it('BFS-R10 / 2.24: a model cover note may not carry lots or quantities', () => {
    expect(coverViolation('Please hold TLC-CSK-0931 at your store.', f)).toMatch(/lot code/);
    expect(coverViolation('Please hold the 12 CA you received.', f)).toMatch(/quantity/);
    expect(coverViolation('Please hold 160 lb.', f)).toMatch(/quantity/);
    expect(coverViolation('As a precaution while we review a supplier lot, please find and hold the lots listed below.', f)).toBeUndefined();
    expect(coverViolation(cover, f)).toBeUndefined();
  });
});
