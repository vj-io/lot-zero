import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { HoldList } from '@lotzero/core';
import { DISCLAIMER, HOLD_HEADING, NO_RECEIPT_NOTE } from './index';
import { escapeHtml, toHoldListsHtml } from './holds-html';

const list: HoldList = {
  locationId: 'loc-s1',
  name: 'Alder Store',
  type: 'store',
  lines: [{ tlc: 'TLC-1', product: 'Kit', quantity: 40, uom: 'CA', lb: 360, receivedAt: '2026-11-24T08:00:00-08:00', shipFrom: 'North DC', refDocType: 'ASN', refDocNumber: 'A-1', via: 'receive', eventIds: ['e1'] }],
  totals: { lots: 1, quantityByUom: [{ uom: 'CA', quantity: 40 }], lb: 360, lbComplete: true },
};
const empty: HoldList = { locationId: 'loc-s2', name: 'Birch Store', type: 'store', lines: [], totals: { lots: 0, quantityByUom: [], lb: 0, lbComplete: true }, note: NO_RECEIPT_NOTE };
const META = { rootTlc: 'TLC-ROOT-9', generatedAt: '2026-11-24T09:00:00-08:00' };

describe('Hold Lists HTML (RA-R9.4)', () => {
  const html = toHoldListsHtml([list, empty], META);

  it('RA-R4.1 / RA-R4.3: Hold Heading and Disclaimer', () => {
    expect(html).toContain(HOLD_HEADING);
    expect(html).toContain(DISCLAIMER);
  });

  it('RA-R4.7: title carries the root TLC, generation time is shown, lang and charset set', () => {
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain('<title>Hold lists · TLC-ROOT-9 · LOT ZERO</title>');
    expect(html).toContain(META.generatedAt);
  });

  it('RA-R4.10 / FX-R7.1: print CSS breaks a page per list and repeats header rows', () => {
    expect(html).toContain('break-after: page');
    expect(html).toContain('page-break-after: always');
    expect(html).toContain('display: table-header-group');
  });

  it('RA-R4.9: no script, link, src attribute, url( or @import', () => {
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<link');
    expect(html).not.toContain(' src=');
    expect(html).not.toContain('url(');
    expect(html).not.toContain('@import');
  });

  it('RA-R4.5: an empty list shows the note; unknown pounds show the incomplete note', () => {
    expect(html).toContain(NO_RECEIPT_NOTE);
    const unknown = toHoldListsHtml([{ ...list, lines: [{ ...(list.lines[0] as HoldList['lines'][number]), lb: null }], totals: { ...list.totals, lb: 0, lbComplete: false } }], META);
    expect(unknown).toContain('pounds incomplete');
  });

  it('RA-R4.13: no lists gives a document with the Disclaimer and no Hold Heading', () => {
    const none = toHoldListsHtml([], META);
    expect(none).not.toContain(HOLD_HEADING);
    expect(none).toContain(DISCLAIMER);
  });

  it('RA-R4.11: escapeHtml encodes & < > " \' and unescaping returns the input', () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
    const unescape = (s: string): string => s.replace(/&lt;|&gt;|&quot;|&#39;|&amp;/g, (m) => ({ '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' })[m] ?? m);
    fc.assert(
      fc.property(fc.string(), (s) => {
        const out = escapeHtml(s);
        expect(out).not.toMatch(/[<>"']/);
        expect(unescape(out)).toBe(s);
      }),
      { numRuns: 100 },
    );
  });
});
