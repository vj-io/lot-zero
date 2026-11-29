import { describe, expect, it } from 'vitest';
import { compareSets, stringsIn, ungroundedMentions } from './checks';

describe('GC-4 set comparison', () => {
  it('GC-R2.2: identical sets agree', () => {
    const s = { affectedLots: ['TLC-A', 'TLC-B'], affectedLocations: ['loc-x'] };
    expect(compareSets(s, { affectedLots: ['TLC-B', 'TLC-A'], affectedLocations: ['loc-x'] })).toEqual({ agree: true, onlyTracer: [], onlyAuditor: [] });
  });

  it('GC-R2.2: a lot the Tracer dropped is listed under onlyAuditor; an extra one under onlyTracer', () => {
    const r = compareSets({ affectedLots: ['TLC-A', 'TLC-Z'], affectedLocations: ['loc-x'] }, { affectedLots: ['TLC-A', 'TLC-B'], affectedLocations: ['loc-x', 'loc-y'] });
    expect(r).toEqual({ agree: false, onlyTracer: ['TLC-Z'], onlyAuditor: ['TLC-B', 'loc-y'] });
  });
});

describe('GC-4 grounding check', () => {
  const known = stringsIn([{ lots: [{ tlc: 'TLC-ROM-0412' }, { tlc: 'TLC-CSK-0931' }], locations: [{ locationId: 'loc-northgate-dc', name: 'Northgate DC' }, { name: 'Lantern Market #12' }] }]);
  const names = ['Northgate DC', 'Southmere DC', 'Lantern Market #01', 'Lantern Market #12'];

  it('stringsIn collects every nested string', () => {
    expect([...known].sort()).toEqual(['Lantern Market #12', 'Northgate DC', 'TLC-CSK-0931', 'TLC-ROM-0412', 'loc-northgate-dc']);
  });

  it('GC-R2.3: text that names only tool-result TLCs and locations is grounded', () => {
    expect(ungroundedMentions(['TLC-ROM-0412 went to Northgate DC (loc-northgate-dc) and Lantern Market #12; TLC-CSK-0931.'], known, names)).toEqual([]);
  });

  it('GC-R2.3: invented TLCs, unknown location ids and dataset locations outside the results are flagged', () => {
    const text = 'TLC-ROM-0412 also reached TLC-GDK-9999 at Southmere DC (loc-southmere-dc).';
    expect(ungroundedMentions([text], known, names)).toEqual(['Southmere DC', 'TLC-GDK-9999', 'loc-southmere-dc']);
  });

  it('GC-R2.3: "Lantern Market #1" style names do not match inside a longer store number', () => {
    expect(ungroundedMentions(['Held at Lantern Market #12.'], known, [...names, 'Lantern Market #1'])).toEqual([]);
    expect(ungroundedMentions(['Held at Lantern Market #1.'], known, [...names, 'Lantern Market #1'])).toEqual(['Lantern Market #1']);
  });
});
