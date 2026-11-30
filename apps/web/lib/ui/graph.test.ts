import { describe, expect, it } from 'vitest';
import type { MapEdge, MapNode } from '@lotzero/core';
import { buildDisplayGraph, GROUP_EDGE_PX, GROUP_ROW_H, groupId, groupView, STORE_ROW_H, type DisplayGraph, type DisplayNode } from './graph';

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

describe('BFS-R5 groupView: the viewport for a just-opened store group', () => {
  const NODE = { w: 186, h: 84 };
  const many = [
    node('dc', 'dc', 3, { affected: true, side: 'forward' }),
    ...Array.from({ length: 24 }, (_, i) => node(`s${String(i + 1).padStart(2, '0')}`, 'store', 4, { parentId: 'dc' })),
    node('other', 'dc', 3),
    node('o1', 'store', 4, { parentId: 'other' }),
  ];
  const manyEdges = many.filter((n) => n.type === 'store').map((s) => edge(s.parentId ?? '', s.id));

  it('BFS-R5 / 2.12: a small group that fits is centred on its bounds, at zoom >= the minimum and <= 1', () => {
    const g = buildDisplayGraph(nodes, edges, new Set([groupId('dc')]));
    const v = groupView(g, 'dc', { w: 1000, h: 640 }, 0.6, NODE);
    expect(v).not.toBeNull();
    if (!v) return;
    expect(v.zoom).toBeGreaterThanOrEqual(0.6);
    expect(v.zoom).toBeLessThanOrEqual(1);
    const members = g.nodes.filter((n) => n.id === groupId('dc') || n.node?.parentId === 'dc');
    const top = Math.min(...members.map((n) => n.y));
    const bottom = Math.max(...members.map((n) => n.y + (n.kind === 'group' ? GROUP_ROW_H : STORE_ROW_H)));
    expect(v.centerY).toBeCloseTo((top + bottom) / 2);
  });

  it('BFS-R5 / 2.12: a group too tall for the pane keeps the minimum zoom and keeps the group node (with its Collapse control) in view', () => {
    const g = buildDisplayGraph(many, manyEdges, new Set([groupId('dc')]));
    const v = groupView(g, 'dc', { w: 900, h: 640 }, 0.6, NODE);
    expect(v).not.toBeNull();
    if (!v) return;
    expect(v.zoom).toBe(0.6);
    const grp = g.nodes.find((n) => n.id === groupId('dc'));
    if (!grp) throw new Error('no group node');
    // the whole group card, toggle included, lies inside the visible frame
    const halfH = 640 / 2 / v.zoom;
    expect(grp.y).toBeGreaterThanOrEqual(v.centerY - halfH);
    expect(grp.y + GROUP_ROW_H).toBeLessThanOrEqual(v.centerY + halfH);
    const halfW = 900 / 2 / v.zoom;
    expect(grp.x).toBeGreaterThanOrEqual(v.centerX - halfW);
    expect(grp.x + NODE.w).toBeLessThanOrEqual(v.centerX + halfW);
  });

  it('BFS-R5: an unknown DC gives null', () => {
    const g = buildDisplayGraph(nodes, edges, new Set([groupId('dc')]));
    expect(groupView(g, 'nope', { w: 900, h: 640 }, 0.6, NODE)).toBeNull();
  });

  it('BFS-R5.2 / 2.12: a group card at the bottom of a tall stack is in the window, and the window is filled with its own stores', () => {
    // a hand-laid column: 24 stores above, the group card last (as when the card sorts to the end of its stack)
    const stores: DisplayNode[] = Array.from({ length: 24 }, (_, i) => ({
      id: `s${i}`,
      kind: 'location',
      tier: 4,
      x: 896,
      y: i * STORE_ROW_H,
      state: 'neutral',
      rank: -1,
      node: node(`s${i}`, 'store', 4, { parentId: 'dc' }),
    }));
    const card: DisplayNode = { id: groupId('dc'), kind: 'group', tier: 4, x: 896, y: 24 * STORE_ROW_H, state: 'neutral', rank: -1 };
    const g: DisplayGraph = { nodes: [...stores, card], edges: [], steps: 0 };
    const frame = { w: 900, h: 638 };
    const v = groupView(g, 'dc', frame, 0.6, NODE);
    if (!v) throw new Error('no view');
    expect(v.zoom).toBe(0.6);
    // the visible frame in flow units; it may pass the members' extent only by the small edge margin
    const half = frame.h / (2 * v.zoom);
    const edge = GROUP_EDGE_PX / v.zoom;
    const top = 0;
    const bottom = card.y + GROUP_ROW_H;
    // the card, Collapse control included, inside the frame
    expect(card.y).toBeGreaterThanOrEqual(v.centerY - half - 1e-9);
    expect(card.y + GROUP_ROW_H).toBeLessThanOrEqual(v.centerY + half - edge + 1e-9);
    // the frame inside the members' extent: no empty half, at most the edge margin at the card end
    expect(v.centerY - half).toBeGreaterThanOrEqual(top - 1e-9);
    expect(v.centerY + half).toBeLessThanOrEqual(bottom + edge + 1e-9);
    // the same with the card at the top of its stack
    const flipped: DisplayGraph = { ...g, nodes: [{ ...card, y: -GROUP_ROW_H }, ...stores] };
    const w = groupView(flipped, 'dc', frame, 0.6, NODE);
    if (!w) throw new Error('no view');
    expect(w.centerY - half).toBeGreaterThanOrEqual(-GROUP_ROW_H - edge - 1e-9);
    expect(w.centerY - half).toBeLessThanOrEqual(-GROUP_ROW_H + 1e-9);
    expect(w.centerY + half).toBeLessThanOrEqual(24 * STORE_ROW_H + 1e-9);
  });
});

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
