import { describe, expect, it } from 'vitest';
import type { MapEdge, MapNode } from '@lotzero/core';
import { buildDisplayGraph, groupId } from './graph';

const node = (id: string, type: MapNode['type'], tier: number, extra: Partial<MapNode> = {}): MapNode => ({ id, name: id, type, tier, affected: false, quantityLb: 0, tlcs: [], ...extra });
const edge = (from: string, to: string, extra: Partial<MapEdge> = {}): MapEdge => ({
  id: `${from}->${to}`,
  from,
  to,
  affected: false,
  tlcCount: 1,
  affectedTlcs: [],
  sourceFormats: ['seed'],
  eventCount: 1,
  quantityLb: 10,
  ...extra,
});

const nodes = [
  node('farm', 'farm', 0, { affected: true, side: 'root' }),
  node('plant', 'processor', 2, { affected: true, side: 'forward' }),
  node('dc', 'dc', 3, { affected: true, side: 'forward' }),
  node('s1', 'store', 4, { parentId: 'dc', affected: true, side: 'forward' }),
  node('s2', 'store', 4, { parentId: 'dc' }),
];
const edges = [
  edge('farm', 'plant', { affected: true, side: 'root', sourceFormats: ['fax'] }),
  edge('plant', 'dc', { affected: true, side: 'forward', sourceFormats: ['x12'] }),
  edge('dc', 's1', { affected: true, side: 'forward', affectedTlcs: ['A'], sourceFormats: ['csv'] }),
  edge('dc', 's2', { sourceFormats: ['seed'] }),
];

describe('buildDisplayGraph', () => {
  it('UI-R2.1: columns by tier, left to right', () => {
    const g = buildDisplayGraph(nodes, edges, new Set());
    const x = Object.fromEntries(g.nodes.map((n) => [n.id, n.x]));
    expect(x.farm).toBeLessThan(x.plant ?? 0);
    expect(x.plant).toBeLessThan(x.dc ?? 0);
    expect(x.dc).toBeLessThan(x[groupId('dc')] ?? 0);
  });

  it('UI-R2.2: stores collapse into one group per DC with affected / total, and expand on request', () => {
    const g = buildDisplayGraph(nodes, edges, new Set());
    const grp = g.nodes.find((n) => n.id === groupId('dc'));
    expect(grp?.group).toMatchObject({ affected: 1, total: 2, expanded: false });
    expect(g.nodes.some((n) => n.id === 's1')).toBe(false);
    const folded = g.edges.find((e) => e.id === `dc->${groupId('dc')}`);
    expect(folded?.edges).toHaveLength(2);
    expect(folded?.state).toBe('affected');
    expect(folded?.sourceFormats.sort()).toEqual(['csv', 'seed']);

    const open = buildDisplayGraph(nodes, edges, new Set([groupId('dc')]));
    expect(open.nodes.filter((n) => n.node?.type === 'store')).toHaveLength(2);
    expect(open.edges.map((e) => e.id)).toContain('dc->s1');
  });

  it('UI-R2.4: spread ranks follow the marked tiers in order, edges take their target tier', () => {
    const g = buildDisplayGraph(nodes, edges, new Set());
    expect(g.steps).toBe(4); // tiers 0, 2, 3, 4
    const rank = Object.fromEntries(g.nodes.map((n) => [n.id, n.rank]));
    expect([rank.farm, rank.plant, rank.dc, rank[groupId('dc')]]).toEqual([0, 1, 2, 3]);
    expect(g.edges.find((e) => e.id === 'farm->plant')?.rank).toBe(1);
  });

  it('marks back-side nodes as source candidates, never as affected', () => {
    const g = buildDisplayGraph([node('f', 'farm', 0, { affected: true, side: 'back' })], [], new Set());
    expect(g.nodes[0]?.state).toBe('source');
  });
});
