import { describe, expect, it } from 'vitest';
import { lotToOpen, orderCandidates, workspaceHref } from './links';

describe('links (BFD-R7 / UI-R6.1, RR-R3.1)', () => {
  it('BFD-R7 / RR-R3.1: Patient Zero is listed first when it is a candidate; the others keep their order', () => {
    expect(orderCandidates(['TLC-ROM-3284', 'TLC-ROM-6731', 'TLC-ROM-0412', 'TLC-ROM-9000'], 'TLC-ROM-0412')).toEqual(['TLC-ROM-0412', 'TLC-ROM-3284', 'TLC-ROM-6731', 'TLC-ROM-9000']);
  });
  it('BFD-R7 / RR-R3.1: the order is unchanged when Patient Zero is not a candidate or already first', () => {
    expect(orderCandidates(['a', 'b'], 'TLC-ROM-0412')).toEqual(['a', 'b']);
    expect(orderCandidates(['TLC-ROM-0412', 'b'], 'TLC-ROM-0412')).toEqual(['TLC-ROM-0412', 'b']);
    expect(orderCandidates([], 'TLC-ROM-0412')).toEqual([]);
  });
  it('BFD-R7 / UI-R6.1: the lot to open is the first lot of the first event', () => {
    expect(lotToOpen([{ lots: [{ tlc: 'TLC-CSK-0931' }, { tlc: 'TLC-GDK-0644' }] }, { lots: [{ tlc: 'TLC-X' }] }])).toBe('TLC-CSK-0931');
    expect(lotToOpen([{ lots: [] }, { lots: [{ tlc: 'TLC-X' }] }])).toBe('TLC-X');
    expect(lotToOpen([])).toBeUndefined();
  });
  it('BFD-R7 / UI-R6.1: the workspace link carries the lot, encoded', () => {
    expect(workspaceHref('TLC-ROM-0412')).toBe('/seance?tlc=TLC-ROM-0412');
    expect(workspaceHref('a b&c')).toBe('/seance?tlc=a%20b%26c');
    expect(workspaceHref(undefined)).toBe('/seance');
  });
});
