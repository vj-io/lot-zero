import { describe, expect, it } from 'vitest';
import { compareSets, modelTextProblem, stringsIn, ungroundedMentions } from './checks';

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

describe('review M5: model text guard', () => {
  const facts = { lots: [{ tlc: 'TLC-ROM-0412', lb: 4200 }, { tlc: 'TLC-CSK-0931' }], ms: 1.5 };
  const o = { facts, template: '2 lots (1 downstream)', maxChars: 500 };
  it('numbers compare by value; list lengths and template numbers count as facts', () => {
    expect(modelTextProblem('TLC-ROM-0412 (4,200 lb) and 1 more: 2 lots in 1.5 ms.', o)).toBeUndefined();
    expect(modelTextProblem('Recall 3 lots by 2026-12-01.', o)).toBe('it states numbers that are not in the facts (3, 2026, 12)');    // a count that exists only as a list's length (3 recipients; no 3 anywhere in facts or template)
    const herald = { facts: { recipients: [{ name: 'Store A' }, { name: 'Store B' }, { name: 'Store C' }] }, template: 'Hold the lots.', maxChars: 500 };
    expect(modelTextProblem('Please ask the 3 stores to hold the lots.', herald)).toBeUndefined();
    expect(modelTextProblem('Please ask the 4 stores to hold the lots.', herald)).toBe('it states numbers that are not in the facts (4)');
  });
  it('links and over-long text are refused', () => {
    expect(modelTextProblem('See www.example.org', o)).toBe('it contains a link');
    expect(modelTextProblem('Visit recall-help.com now', o)).toBe('it contains a link');
    expect(modelTextProblem('Reply to ftp://x', o)).toBe('it contains a link');
    expect(modelTextProblem('x'.repeat(501), o)).toBe('it is longer than 500 characters');
    expect(modelTextProblem('x'.repeat(500), o)).toBeUndefined();
  });
});
