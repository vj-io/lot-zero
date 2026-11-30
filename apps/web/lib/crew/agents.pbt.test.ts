import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { TraceSummary } from '@lotzero/mcp-server';
import { holdLists } from '@lotzero/export';
import { getSeedDataset } from '@lotzero/seed';
import { buildGraph, trace } from '@lotzero/trace';
import { heraldCoverTemplate, heraldDrafts, heraldFacts } from './agents';

// BFS-R10 property: for any seed lot, the Herald drafts carry exactly the hold lists' lines — no line lost, none added,
// each under its own location — and a location with no lines gets no draft.

const ds = getSeedDataset();
const g = buildGraph(ds);
const tlcs = ds.lots.filter((l) => !l.isOrphan).map((l) => l.tlc);

describe('BFS-R10 heraldDrafts (property)', () => {
  it('BFS-R10 / 2.24: the drafts are the hold lists with lines, line for line', () => {
    fc.assert(
      fc.property(fc.constantFrom(...tlcs), (tlc) => {
        const r = trace(g, tlc, 'both');
        if (!r.ok) return;
        const t: TraceSummary = { rootTlc: r.value.rootTlc, direction: r.value.direction, lots: r.value.lots, locations: r.value.locations, massBalance: r.value.massBalance, truncated: r.value.truncated, durationMs: 1 };
        const lists = holdLists(t, ds);
        const f = heraldFacts(t);
        const drafts = heraldDrafts(f, lists, heraldCoverTemplate(f));
        const key = (loc: string, x: { tlc: string; uom: string; quantity: number }) => `${loc}|${x.tlc}|${x.uom}|${x.quantity}`;
        expect(drafts.flatMap((d) => d.lines.map((x) => key(d.locationId, x))).sort()).toEqual(lists.flatMap((l) => l.lines.map((x) => key(l.locationId, x))).sort());
        expect(drafts.every((d) => d.lines.length > 0 && !d.sent)).toBe(true);
      }),
      { numRuns: 40 },
    );
  });
});
