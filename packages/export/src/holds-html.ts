// Printable Hold Lists document (RA-R4, FX-R7.1): one page per DC or store, no script, no external resource.
// Every dataset or trace value goes through escapeHtml and is written as element text only.
import type { HoldLine, HoldList } from '@lotzero/core';
import { HOLD_HEADING, NO_RECEIPT_NOTE } from './holds';
import { DISCLAIMER } from './xlsx';

export interface HoldHtmlMeta {
  rootTlc: string;
  /** ISO 8601 with offset, given by the caller (RA-R4.7) */
  generatedAt: string;
}

const ENTITY: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Escape & < > " ' (RA-R4.11). */
export const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => ENTITY[c] ?? c);

const PRINT_CSS = `@page { margin: 12mm; }
html { color: #000; background: #fff; font: 11pt/1.35 system-ui, sans-serif; }
.mono { font-family: ui-monospace, monospace; }
section.hold { break-after: page; page-break-after: always; }
section.hold:last-of-type { break-after: auto; page-break-after: auto; }
.hold-heading { font-size: 16pt; margin: 0 0 4pt; border-bottom: 2pt solid #000; }
table { width: 100%; border-collapse: collapse; }
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
th, td { border: 0.75pt solid #000; padding: 3pt 4pt; text-align: left; vertical-align: top; }
td.box { width: 14mm; height: 8mm; }
td.write { width: 22mm; }
caption { text-align: left; font-weight: 600; padding: 4pt 0; }
.disclaimer { font-size: 9pt; margin-top: 8pt; }`;

const HEADERS = ['Found', 'Not found', 'Quantity held', 'TLC', 'Product', 'Quantity', 'Unit', 'Pounds', 'Received', 'Ship-from', 'Reference document'];
const e = escapeHtml;

const lineRow = (l: HoldLine): string => {
  const ref = [l.refDocType, l.refDocNumber].filter((v) => v !== '').join(' ');
  return (
    '<tr><td class="box"></td><td class="box"></td><td class="write"></td>' +
    `<td class="mono">${e(l.tlc)}</td><td>${e(l.product)}</td><td class="mono">${e(String(l.quantity))}</td><td>${e(l.uom)}</td>` +
    `<td class="mono">${l.lb === null ? '' : e(String(l.lb))}</td><td class="mono">${e(l.receivedAt)}</td><td>${e(l.shipFrom)}</td><td>${e(ref)}</td></tr>`
  );
};

function section(list: HoldList, n: number, meta: HoldHtmlMeta): string {
  const t = list.totals;
  const qty = t.quantityByUom.map((q) => `${q.quantity} ${q.uom}`).join('; ');
  const totals = [`${t.lots} ${t.lots === 1 ? 'lot' : 'lots'}`, qty === '' ? '0' : qty, `${t.lb} lb`, ...(t.lbComplete ? [] : ['pounds incomplete: at least one line has no recorded pounds'])];
  const body = list.lines.length === 0 ? `<tr><td colspan="${HEADERS.length}">${e(list.note ?? NO_RECEIPT_NOTE)}</td></tr>` : list.lines.map(lineRow).join('\n');
  return [
    `<section class="hold" aria-labelledby="hold-${n}">`,
    `<h1 class="hold-heading" id="hold-${n}">${e(HOLD_HEADING)}</h1>`,
    `<p class="site">${e(list.name)}</p>`,
    `<dl class="meta"><dt>Type</dt><dd>${list.type === 'dc' ? 'Distribution centre' : 'Store'}</dd><dt>Location ID</dt><dd>${e(list.locationId)}</dd>` +
      `${list.gln ? `<dt>GLN</dt><dd>${e(list.gln)}</dd>` : ''}${list.city ? `<dt>City</dt><dd>${e(list.city)}</dd>` : ''}</dl>`,
    `<p class="ref">Recall reference: root TLC <span class="mono">${e(meta.rootTlc)}</span> · generated <span class="mono">${e(meta.generatedAt)}</span></p>`,
    '<table>',
    `<caption>Lots to pull at ${e(list.name)}</caption>`,
    `<thead><tr>${HEADERS.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>`,
    `<tbody>\n${body}\n</tbody>`,
    '</table>',
    `<p class="totals">${e(totals.join(' · '))}</p>`,
    `<p class="disclaimer">${e(DISCLAIMER)}</p>`,
    '</section>',
  ].join('\n');
}

export function toHoldListsHtml(lists: readonly HoldList[], meta: HoldHtmlMeta): string {
  const body =
    lists.length === 0
      ? `<p>No distribution centre or store received a traced lot. Root TLC <span class="mono">${e(meta.rootTlc)}</span> · generated <span class="mono">${e(meta.generatedAt)}</span></p>\n<p class="disclaimer">${e(DISCLAIMER)}</p>`
      : lists.map((l, i) => section(l, i + 1, meta)).join('\n');
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${e(`Hold lists · ${meta.rootTlc} · LOT ZERO`)}</title>`,
    `<style>\n${PRINT_CSS}\n</style>`,
    '</head>',
    '<body>',
    body,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}
