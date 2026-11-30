import type { MapEdge, MapNode, SourceFormat } from '@lotzero/core';

// Map view model (UI-R2.1, UI-R2.2): stores collapse into one group per DC, columns by tier left to
// right, rows ordered by the mean row of each node's upstream neighbours to cut edge crossings.
// Pure: no React, no DOM. Checked by graph.test.ts.

export type MarkState = 'affected' | 'source' | 'neutral';

export interface StoreGroup {
  dcId: string;
  dcName: string;
  stores: MapNode[];
  affected: number;
  total: number;
  expanded: boolean;
}

export interface DisplayNode {
  id: string;
  kind: 'location' | 'group';
  tier: number;
  x: number;
  y: number;
  state: MarkState;
  /** spread step this node is marked at; -1 when it is not part of the trace */
  rank: number;
  node?: MapNode;
  group?: StoreGroup;
}

export interface DisplayEdge {
  id: string;
  source: string;
  target: string;
  state: MarkState;
  rank: number;
  /** the network edges folded into this one (several when stores are grouped) */
  edges: MapEdge[];
  affectedTlcs: string[];
  sourceFormats: SourceFormat[];
  eventCount: number;
}

export interface DisplayGraph {
  nodes: DisplayNode[];
  edges: DisplayEdge[];
  /** number of spread steps (distinct tiers holding marked nodes) */
  steps: number;
}

export const COL_W = 224;
export const ROW_H = 128;
export const STORE_ROW_H = 84;
/** Store-group card (≈85 px) plus its "Show n stores" toggle at the largest size SupplyMap scales it to (TOGGLE_MAX_H). */
export const GROUP_ROW_H = 168;

export const groupId = (dcId: string) => `group:${dcId}`;

export function nodeState(n: Pick<MapNode, 'affected' | 'side'>): MarkState {
  if (n.side === 'back') return 'source';
  return n.affected ? 'affected' : 'neutral';
}

export function edgeState(e: Pick<MapEdge, 'affected' | 'side'>): MarkState {
  if (e.side === 'back') return 'source';
  return e.affected ? 'affected' : 'neutral';
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en', { numeric: true });

export function buildDisplayGraph(mapNodes: MapNode[], mapEdges: MapEdge[], expanded: ReadonlySet<string>): DisplayGraph {
  const byId = new Map(mapNodes.map((n) => [n.id, n]));
  const shown = new Map<string, DisplayNode>();
  const displayIdOf = new Map<string, string>();

  // stores fold into their DC's group unless that group is expanded
  const groups = new Map<string, MapNode[]>();
  for (const n of mapNodes) {
    if (n.type === 'store') {
      const dc = n.parentId ?? 'unassigned';
      groups.set(dc, [...(groups.get(dc) ?? []), n]);
    }
  }
  for (const n of mapNodes) {
    if (n.type === 'store') continue;
    shown.set(n.id, { id: n.id, kind: 'location', tier: n.tier, x: 0, y: 0, state: nodeState(n), rank: -1, node: n });
    displayIdOf.set(n.id, n.id);
  }
  for (const [dcId, stores] of groups) {
    const gid = groupId(dcId);
    const isOpen = expanded.has(gid);
    const affected = stores.filter((s) => nodeState(s) === 'affected').length;
    const anySource = stores.some((s) => nodeState(s) === 'source');
    const group: StoreGroup = { dcId, dcName: byId.get(dcId)?.name ?? 'No distribution centre', stores: [...stores].sort(byName), affected, total: stores.length, expanded: isOpen };
    shown.set(gid, { id: gid, kind: 'group', tier: 4, x: 0, y: 0, state: affected > 0 ? 'affected' : anySource ? 'source' : 'neutral', rank: -1, group });
    for (const s of stores) {
      if (isOpen) {
        shown.set(s.id, { id: s.id, kind: 'location', tier: s.tier, x: 0, y: 0, state: nodeState(s), rank: -1, node: s });
        displayIdOf.set(s.id, s.id);
      } else displayIdOf.set(s.id, gid);
    }
  }

  // fold edges onto displayed endpoints
  const folded = new Map<string, DisplayEdge>();
  for (const e of mapEdges) {
    const source = displayIdOf.get(e.from);
    const target = displayIdOf.get(e.to);
    if (!source || !target || source === target) continue;
    const id = `${source}->${target}`;
    const cur = folded.get(id);
    if (!cur) {
      folded.set(id, { id, source, target, state: edgeState(e), rank: -1, edges: [e], affectedTlcs: [...e.affectedTlcs], sourceFormats: [...e.sourceFormats], eventCount: e.eventCount });
    } else {
      cur.edges.push(e);
      cur.affectedTlcs = [...new Set([...cur.affectedTlcs, ...e.affectedTlcs])];
      cur.sourceFormats = [...new Set([...cur.sourceFormats, ...e.sourceFormats])];
      cur.eventCount += e.eventCount;
      const s = edgeState(e);
      if (s === 'affected' || (s === 'source' && cur.state === 'neutral')) cur.state = s;
    }
  }
  const edges = [...folded.values()];

  // columns, ordered by upstream barycentre
  const incoming = new Map<string, string[]>();
  for (const e of edges) incoming.set(e.target, [...(incoming.get(e.target) ?? []), e.source]);
  const row = new Map<string, number>();
  const columns: DisplayNode[][] = [];
  for (let t = 0; t <= 4; t++) {
    const col = [...shown.values()].filter((n) => n.tier === t);
    const bary = (n: DisplayNode) => {
      const ups = (incoming.get(n.id) ?? []).map((u) => row.get(u)).filter((r): r is number => r !== undefined);
      return ups.length ? ups.reduce((a, b) => a + b, 0) / ups.length : Number.POSITIVE_INFINITY;
    };
    const label = (n: DisplayNode) => n.node?.name ?? `~${n.group?.dcName ?? ''}`;
    col.sort((a, b) => bary(a) - bary(b) || label(a).localeCompare(label(b), 'en', { numeric: true }));
    col.forEach((n, i) => row.set(n.id, i));
    columns.push(col);
  }

  // positions: x by tier, y centred per column
  for (const col of columns) {
    const heights = col.map((n) => (n.kind === 'group' ? GROUP_ROW_H : n.node?.type === 'store' ? STORE_ROW_H : ROW_H));
    const total = heights.reduce((a, b) => a + b, 0);
    let y = -total / 2;
    col.forEach((n, i) => {
      n.x = n.tier * COL_W;
      n.y = y;
      y += heights[i] ?? ROW_H;
    });
  }

  // spread ranks: one step per tier that holds a marked node
  const nodes = columns.flat();
  const markedTiers = [...new Set(nodes.filter((n) => n.state !== 'neutral').map((n) => n.tier))].sort((a, b) => a - b);
  const rankOf = new Map(markedTiers.map((t, i) => [t, i]));
  for (const n of nodes) if (n.state !== 'neutral') n.rank = rankOf.get(n.tier) ?? -1;
  const tierOf = new Map(nodes.map((n) => [n.id, n.tier]));
  for (const e of edges) if (e.state !== 'neutral') e.rank = rankOf.get(tierOf.get(e.target) ?? -1) ?? -1;

  return { nodes, edges, steps: markedTiers.length };
}

export interface GroupView {
  zoom: number;
  /** the flow coordinate to put at the centre of the frame (React Flow setCenter) */
  centerX: number;
  centerY: number;
}

/** Share of the frame left free around a fitted group, as React Flow's own fit padding. */
export const GROUP_FIT_MARGIN = 0.08;
/** When an opened group is too tall to fit, its card stays this many screen pixels from the pane edge (BFS-R5.2). */
export const GROUP_EDGE_PX = 12;

/**
 * Viewport for a just-opened store group (BFS-R5 / 2.12). The zoom never goes below `minZoom` (the user pans rather than
 * reads 4 px labels) and never above 1. If the group node and its stores fit the frame at that zoom their bounds are
 * centred. Otherwise the frame is clamped into the members' extent around the group card, so the card with its Collapse
 * control is in view (GROUP_EDGE_PX from the edge) and the rest of the frame shows the group's own stores (BFS-R5.2); the far
 * stores are reached by panning. Pure; `null` when the DC has no group node in the graph.
 */
export function groupView(graph: DisplayGraph, dcId: string, frame: { w: number; h: number }, minZoom: number, nodeSize: { w: number; h: number }): GroupView | null {
  const group = graph.nodes.find((n) => n.id === groupId(dcId));
  if (!group || frame.w <= 0 || frame.h <= 0) return null;
  const members = [group, ...graph.nodes.filter((n) => n.kind === 'location' && n.node?.type === 'store' && (n.node.parentId ?? 'unassigned') === dcId)];
  const heightOf = (n: DisplayNode) => (n.kind === 'group' ? GROUP_ROW_H : Math.max(STORE_ROW_H, nodeSize.h));
  const left = Math.min(...members.map((n) => n.x));
  const right = Math.max(...members.map((n) => n.x + nodeSize.w));
  const top = Math.min(...members.map((n) => n.y));
  const bottom = Math.max(...members.map((n) => n.y + heightOf(n)));
  const free = 1 - 2 * GROUP_FIT_MARGIN;
  const fit = Math.min((frame.w * free) / (right - left), (frame.h * free) / (bottom - top));
  const zoom = Math.max(minZoom, Math.min(1, fit));
  // half the frame in flow units, less the edge margin; a centre clamped into [lo + half, hi - half] keeps the frame
  // inside [lo, hi] up to that margin, so the card end gets a 12 px gap and the rest of the frame shows the group's stores
  const halfW = Math.max(0, frame.w / 2 - GROUP_EDGE_PX) / zoom;
  const halfH = Math.max(0, frame.h / 2 - GROUP_EDGE_PX) / zoom;
  const clamp = (want: number, lo: number, hi: number, half: number) => (hi - lo <= 2 * half ? (lo + hi) / 2 : Math.min(Math.max(want, lo + half), hi - half));
  return {
    zoom,
    centerX: clamp(group.x + nodeSize.w / 2, left, right, halfW),
    centerY: clamp(group.y + GROUP_ROW_H / 2, top, bottom, halfH),
  };
}
