import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Dataset } from '@lotzero/core';
import { holdLists, NO_RECEIPT_NOTE } from './holds';
import { escapeHtml, toHoldListsHtml } from './holds-html';
import { arbHoldDataset, caseOf } from './holds.testing';

const META = { generatedAt: '2026-11-24T09:00:00-08:00' };
const TAGS = new Set(['!doctype', 'html', 'head', 'meta', 'title', 'style', 'body', 'section', 'h1', 'p', 'dl', 'dt', 'dd', 'span', 'table', 'caption', 'thead', 'tbody', 'tr', 'th', 'td']);
const HOSTILE = ['&', '<', '>', '"', "'", '<script>alert(1)</script>', '</section>', '</td></tr>', 'onclick=x', 'src=x', '<img src=x onerror=1>', '&amp;'] as const;
const arbPicks = fc.array(fc.nat(HOSTILE.length - 1), { minLength: 1, maxLength: 8 });

/** Wrap location names, product names and reference document values in hostile snippets. */
function hostile(ds: Dataset, picks: number[]): { ds: Dataset; used: string[] } {
  const used: string[] = [];
  let i = 0;
  const p = (s: string): string => {
    const h = HOSTILE[picks[i++ % picks.length] ?? 0] ?? '';
    used.push(h);
    return `${h}${s}${h}`;
  };
  return {
    used,
    ds: {
      ...ds,
      locations: ds.locations.map((l) => ({ ...l, name: p(l.name) })),
      lots: ds.lots.map((l) => ({ ...l, productName: p(l.productName) })),
      events: ds.events.map((ev) => ({ ...ev, kdes: { ...ev.kdes, ref_doc_type: p('ASN'), ref_doc_number: p('N-1') } })),
    },
  };
}

describe('Hold Lists HTML properties (RA-R9.2)', () => {
  it('RA-R4.2 / RA-R4.13: one well-formed section per Hold List', () => {
    // Feature: recall-action-pack, Property 7: HTML has one well-formed section per Hold List
    fc.assert(
      fc.property(arbHoldDataset, (c) => {
        const { ds, root, trace } = caseOf(c);
        const lists = holdLists(trace, ds);
        const html = toHoldListsHtml(lists, { rootTlc: root, ...META });
        expect(html.split('class="hold-heading"').length - 1).toBe(lists.length);
        expect(html.split('class="disclaimer"').length - 1).toBe(Math.max(1, lists.length));
        const sections = html.split('<section class="hold"').slice(1);
        expect(sections).toHaveLength(lists.length);
        const sites = [...html.matchAll(/<p class="site">(.*?)<\/p>/g)].map((m) => m[1]);
        expect(sites).toEqual(lists.map((l) => escapeHtml(l.name)));
        sections.forEach((s, i) => {
          const list = lists[i];
          if (list === undefined) return;
          const tbody = s.slice(s.indexOf('<tbody>'), s.indexOf('</tbody>'));
          expect(tbody.split('<tr>').length - 1).toBe(Math.max(1, list.lines.length));
          if (list.lines.length === 0) expect(s).toContain(escapeHtml(NO_RECEIPT_NOTE));
          expect(s.includes('pounds incomplete')).toBe(!list.totals.lbComplete);
        });
        if (lists.length === 0) expect(html).not.toContain('hold-heading');
      }),
      { numRuns: 100 },
    );
  });

  it('RA-R4.11 / RA-R4.12: every dataset value is escaped and no markup is injected', () => {
    // Feature: recall-action-pack, Property 8: Every dataset value in the HTML is escaped, no markup injected
    fc.assert(
      fc.property(arbHoldDataset, arbPicks, (c, picks) => {
        const h = hostile(c.ds, picks);
        const { ds, root, trace } = caseOf({ ...c, ds: h.ds });
        const lists = holdLists(trace, ds);
        const rootTlc = `${root}<b>&"'`;
        const html = toHoldListsHtml(lists, { rootTlc, ...META });
        const lt = html.split('<').length - 1;
        const tags = html.match(/<[^>]*>/g) ?? [];
        expect(tags).toHaveLength(lt); // every `<` opens a tag, none sits in text
        for (const tag of tags) {
          const name = /^<\/?([a-z0-9!]+)/.exec(tag)?.[1];
          expect(name !== undefined && TAGS.has(name)).toBe(true);
          expect(tag).not.toMatch(/\s(src|href|on[a-z]+)=/);
        }
        expect(html).not.toMatch(/<(script|link)/i);
        expect(html).not.toContain('url(');
        expect(html).not.toContain('@import');
        expect(html).toContain(escapeHtml(rootTlc));
        for (const v of new Set(h.used)) {
          if (v.startsWith('<s') || v.startsWith('<i')) {
            expect(html).not.toContain(v);
          }
        }
        for (const l of lists) expect(html).toContain(escapeHtml(l.name));
      }),
      { numRuns: 100 },
    );
  });
});
