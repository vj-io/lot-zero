import { describe, expect, it } from 'vitest';
import type { TraceResult } from '@lotzero/core';
import { refMatchWarning } from './refcheck';

// BFD-R3 / FAX-R3: after a fax confirm, warn when its reference number matches no other record on the lot's routes.

const trace = (edges: { affectedTlcs: string[]; provenance: { eventId: string; refDocNumber?: string }[] }[]) => ({ edges }) as unknown as TraceResult;

describe('refMatchWarning (BFD-R3 / FAX-R3)', () => {
  const lot = 'TLC-ROM-0412';
  const t = trace([
    { affectedTlcs: [lot], provenance: [{ eventId: 'seed-1', refDocNumber: 'BOL-CH-220417' }, { eventId: 'fax-1', refDocNumber: 'BOL-CH-22O417' }] },
    { affectedTlcs: ['TLC-OTHER'], provenance: [{ eventId: 'seed-2', refDocNumber: 'BOL-CH-22O417' }] },
  ]);

  it('BFD-R3 / FAX-R3: a letter O in place of a zero matches no other record, even though the fax event itself carries it', () => {
    const w = refMatchWarning({ reference: 'BOL-CH-22O417', lot, trace: t, ownEventIds: ['fax-1'] });
    expect(w).toContain('BOL-CH-22O417');
    expect(w).toContain(lot);
  });
  it('BFD-R3 / FAX-R3: the right number matches another record: no warning', () => {
    expect(refMatchWarning({ reference: 'BOL-CH-220417', lot, trace: t, ownEventIds: ['fax-1'] })).toBeNull();
    expect(refMatchWarning({ reference: ' bol-ch-220417 ', lot, trace: t, ownEventIds: ['fax-1'] })).toBeNull();
  });
  it('BFD-R3 / FAX-R3: an empty reference gives no warning', () => {
    expect(refMatchWarning({ reference: '  ', lot, trace: t, ownEventIds: [] })).toBeNull();
  });
  it('BFD-R3 / FAX-R3: records of other lots do not count as a match', () => {
    expect(refMatchWarning({ reference: 'BOL-CH-22O417', lot, trace: trace([{ affectedTlcs: ['TLC-OTHER'], provenance: [{ eventId: 'x', refDocNumber: 'BOL-CH-22O417' }] }]), ownEventIds: [] })).not.toBeNull();
  });
});
