import { describe, expect, it } from 'vitest';
import { computeRanks } from './spread';

describe('computeRanks (VR-R14)', () => {
  it('has no steps for an empty graph', () => {
    const r = computeRanks([], []);
    expect(r.steps).toBe(0);
    expect(r.nodeRanks.size).toBe(0);
    expect(r.edgeRanks.size).toBe(0);
  });

  it('ranks nothing when every node is neutral', () => {
    const r = computeRanks([{ id: 'a', tier: 0, state: 'neutral' }], [{ id: 'e', targetTier: 1, state: 'neutral' }]);
    expect(r.steps).toBe(0);
    expect(r.nodeRanks.size).toBe(0);
    expect(r.edgeRanks.size).toBe(0);
  });

  it('gives a single marked tier rank 0', () => {
    const r = computeRanks(
      [
        { id: 'a', tier: 2, state: 'affected' },
        { id: 'b', tier: 2, state: 'source' },
        { id: 'c', tier: 3, state: 'neutral' },
      ],
      [{ id: 'e', targetTier: 2, state: 'affected' }],
    );
    expect(r.steps).toBe(1);
    expect(r.nodeRanks.get('a')).toBe(0);
    expect(r.nodeRanks.get('b')).toBe(0);
    expect(r.nodeRanks.has('c')).toBe(false);
    expect(r.edgeRanks.get('e')).toBe(0);
  });

  it('compresses non-adjacent tiers to consecutive ranks', () => {
    const r = computeRanks(
      [
        { id: 'a', tier: 0, state: 'affected' },
        { id: 'b', tier: 3, state: 'affected' },
        { id: 'c', tier: 4, state: 'affected' },
      ],
      [
        { id: 'e1', targetTier: 3, state: 'affected' },
        { id: 'e2', targetTier: 4, state: 'affected' },
        { id: 'e3', targetTier: 4, state: 'neutral' },
      ],
    );
    expect(r.steps).toBe(3);
    expect([r.nodeRanks.get('a'), r.nodeRanks.get('b'), r.nodeRanks.get('c')]).toEqual([0, 1, 2]);
    expect(r.edgeRanks.get('e1')).toBe(1);
    expect(r.edgeRanks.get('e2')).toBe(2);
    expect(r.edgeRanks.has('e3')).toBe(false);
  });
});
