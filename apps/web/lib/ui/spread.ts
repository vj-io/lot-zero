// Spread ranking (UI-R2, VR-R14.2, VR-R14.3): one step per tier that holds a marked node. Pure, no React.

export type SpreadState = 'affected' | 'source' | 'neutral';

export interface SpreadRanks {
  /** node id -> step rank; absent when the node is not marked */
  nodeRanks: ReadonlyMap<string, number>;
  /** edge id -> step rank (the rank of its target's tier); absent when the edge is not marked */
  edgeRanks: ReadonlyMap<string, number>;
  /** number of distinct tiers holding a marked node */
  steps: number;
}

export function computeRanks(
  nodes: readonly { id: string; tier: number; state: SpreadState }[],
  edgeTiers: readonly { id: string; targetTier: number; state: SpreadState }[],
): SpreadRanks {
  const markedTiers = [...new Set(nodes.filter((n) => n.state !== 'neutral').map((n) => n.tier))].sort((a, b) => a - b);
  const rankOf = new Map(markedTiers.map((t, i) => [t, i]));
  const nodeRanks = new Map<string, number>();
  for (const n of nodes) {
    const r = n.state !== 'neutral' ? rankOf.get(n.tier) : undefined;
    if (r !== undefined) nodeRanks.set(n.id, r);
  }
  const edgeRanks = new Map<string, number>();
  for (const e of edgeTiers) {
    const r = e.state !== 'neutral' ? rankOf.get(e.targetTier) : undefined;
    if (r !== undefined) edgeRanks.set(e.id, r);
  }
  return { nodeRanks, edgeRanks, steps: markedTiers.length };
}
