// Shared content for every mock-up. Every word and number is copied from the live app
// (https://lot-zero.onrender.com, /api/trace/TLC-ROM-0412, /api/scope?tlc=TLC-ROM-0412, fetched 2026-11-30)
// or from the repo's component strings. Each mock styles it with its own CSS.

// theme from ?theme=light|dark (default dark)
(function () {
  const t = new URLSearchParams(location.search).get('theme');
  document.documentElement.dataset.theme = t === 'light' ? 'light' : 'dark';
})();

const LZ = {
  tlc: 'TLC-ROM-0412',
  product: 'Romaine, whole head',
  clock: '23:58:41', // a running-state reading; the live clock counts down from 24:00:00
  counts: [
    ['Affected lots', '7'],
    ['Affected locations', '30'],
    ['Stores', '25'],
    ['Pounds at stores in lot-level scope', '2,544 lb'],
  ],
  scope: { pct: '96.7%', sku: '76,704 lb', skuStores: '40 stores', lot: '2,544 lb', lotStores: '25 stores', ratio: 0.0332 },
  scopeNote: 'Compared with recalling every Caesar Kit 12 oz, Garden Kit 10 oz and Shredded Romaine 2 lb lot shipped in the same 3 days, whichever lot it belongs to.',
  rows: [
    { status: 'Patient Zero', name: 'Marrow Field', type: 'Farm', lots: ['TLC-ROM-0412'], lb: '4,200 lb', src: [] },
    { status: 'Affected', name: 'Coldharbour Cooling', type: 'Cooler', lots: ['TLC-ROM-0412'], lb: '4,200 lb', src: ['CSV', 'FAX', 'CHAT'] },
    { status: 'Affected', name: 'Hollow Creek Plant 1', type: 'Processor', lots: ['TLC-CSK-0931', 'TLC-CSK-4390', '+5'], lb: '9,024 lb', src: ['X12', 'CSV', 'FAX'] },
    { status: 'Affected', name: 'Northgate DC', type: 'DC', lots: ['TLC-CSK-4390', 'TLC-SRM-5268'], lb: '1,149 lb', src: ['X12', 'CSV'] },
  ],
  guide: [
    ['Possess', 'Trace a lot', 'Pick the lot the FDA asked about.'],
    ['Exorcise', 'Generate the FDA export', 'Six files, made on the server.'],
    ['Séance Intake', 'Add the fax', 'Records that came on paper, CSV or chat.'],
    ['Recall Radar', 'Check the Radar', 'Public FDA recalls that match your partners.'],
  ],
  nav: ['Workspace', 'Upload records', 'Recall Radar', 'Use with Kiro', 'About'],
};

// ---- the lot map: columns by tier, stores grouped per DC (haunted-ux rule 7) ----
const COLS = ['Farm', 'Cooler', 'Processor', 'DC', 'Stores'];
const NODES = [
  { id: 'ash', col: 0, y: 10, name: 'Ashgrove Farm', sub: 'Not reached', aff: false },
  { id: 'mar', col: 0, y: 130, name: 'Marrow Field', sub: '4,200 lb', aff: true, zero: true },
  { id: 'wick', col: 0, y: 250, name: 'Wickerby Acres', sub: 'Not reached', aff: false },
  { id: 'cold', col: 1, y: 130, name: 'Coldharbour Cooling', sub: '4,200 lb', aff: true },
  { id: 'hol', col: 2, y: 130, name: 'Hollow Creek Plant 1', sub: '9,024 lb', aff: true },
  { id: 'ng', col: 3, y: 60, name: 'Northgate DC', sub: '1,149 lb', aff: true },
  { id: 'sm', col: 3, y: 200, name: 'Southmere DC', sub: '1,395 lb', aff: true },
  { id: 'ngs', col: 4, y: 60, name: '13 affected / 24', sub: 'Northgate stores', aff: true, group: true },
  { id: 'sms', col: 4, y: 200, name: '12 affected / 16', sub: 'Southmere stores', aff: true, group: true },
];
const EDGES = [
  ['ash', 'cold', false],
  ['wick', 'cold', false],
  ['mar', 'cold', true, 'CHAT · 0.91  FAX · 0.94'],
  ['cold', 'hol', true],
  ['hol', 'ng', true, 'X12 · ASN-HC-20261125-03'],
  ['hol', 'sm', true],
  ['ng', 'ngs', true],
  ['sm', 'sms', true],
];

function renderMap(el, o = {}) {
  const W = o.W ?? 900, H = o.H ?? 316, NW = o.nodeW ?? 150, NH = o.nodeH ?? 56, gap = (W - 5 * NW) / 4;
  const x = (c) => c * (NW + gap);
  const by = Object.fromEntries(NODES.map((n) => [n.id, n]));
  const ns = 'http://www.w3.org/2000/svg';
  let s = `<svg xmlns="${ns}" viewBox="0 -34 ${W} ${H + 34}" width="100%" role="img" aria-label="Supply chain map: ${LZ.tlc} reached 2 DCs and 25 of 40 stores">`;
  s += o.defs ?? '';
  COLS.forEach((c, i) => (s += `<text class="m-col" x="${x(i)}" y="-14">${c}</text>`));
  for (const [a, b, aff, label] of EDGES) {
    const A = by[a], B = by[b];
    const x1 = x(A.col) + NW, y1 = A.y + NH / 2, x2 = x(B.col), y2 = B.y + NH / 2, mx = (x1 + x2) / 2;
    const d = `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
    if (aff) {
      s += `<path class="m-edge-aff" d="${d}"/>`;
      if (o.stitch) s += `<path class="m-stitch" d="${d}"/>`;
    } else s += `<path class="m-edge" d="${d}"/>`;
    if (label && o.edgeLabels !== false) s += `<text class="m-elabel" x="${mx}" y="${(y1 + y2) / 2 - 10}" text-anchor="middle">${label}</text>`;
  }
  for (const n of NODES) {
    const cls = `m-node ${n.aff ? 'is-aff' : 'is-off'} ${n.group ? 'is-group' : ''} ${n.zero ? 'is-zero' : ''}`;
    s += `<g class="${cls}" transform="translate(${x(n.col)},${n.y})">`;
    s += `<rect class="m-box" width="${NW}" height="${NH}" rx="${o.rx ?? 4}"/>`;
    if (n.aff) {
      s += `<g class="m-mark" transform="translate(12,${n.group ? 18 : 18})"><circle r="5" class="m-ring"/><circle r="2" class="m-dot"/></g>`;
      s += `<text class="m-name" x="24" y="23">${n.name}</text>`;
    } else s += `<text class="m-name" x="12" y="23">${n.name}</text>`;
    s += `<text class="m-sub" x="${n.aff ? 24 : 12}" y="42">${n.zero ? 'Patient Zero · ' : ''}${n.sub}</text>`;
    s += `</g>`;
  }
  s += `</svg>`;
  el.innerHTML = s;
}

function renderRows(el, o = {}) {
  el.innerHTML = LZ.rows
    .map(
      (r) => `<tr>
  <td class="t-status"><span class="mark-aff"><svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="6" cy="6" r="2" fill="currentColor"/></svg>${r.status}</span></td>
  <th scope="row" class="t-name">${r.name}</th>
  <td class="t-type">${r.type}</td>
  <td class="t-lots mono">${r.lots.join(' ')}</td>
  <td class="t-lb mono">${r.lb}</td>
  <td class="t-src">${r.src.map((f) => `<span class="tag">${f}</span>`).join(' ')}</td>
</tr>`,
    )
    .join('');
}

// the three source records on the landing page (copied from the live landing page)
const EVIDENCE = {
  x12: `ST*856*0001~BSN*00*ASN-HC-20261126-07*20261126*0715~HL*1**S~TD5*B*2*SYNT*M*SYNTHETIC CARRIER~REF*BM*BOL-HC-778812~N1*SF*HOLLOW CREEK PLANT 1~N1*ST*NORTHGATE DC~HL*3*2*I~LIN*1*UP*099990004120~SN1*1*120*CA~PID*F****CAESAR KIT 12 OZ~<b>REF*LT*TLC-CSK-0931~</b>HL*4*2*I~PID*F****GARDEN KIT 10 OZ~REF*LT*TLC-GDK-0644~`,
  fax: [
    ['Product', 'Romaine, whole head'],
    ['Lot No.', '<b>TLC-ROM-0412</b>'],
    ['Grower / Field', 'Marrow Field, Block 7'],
    ['Harvest date', '11/23/2026'],
    ['Received', '11/23/2026  18:40'],
    ['Cooling complete', '11/23/2026  21:05'],
    ['Pulp temp out', '36 F'],
    ['Quantity', '4,200 LB   (7 bins)'],
  ],
  chat: { who: 'Plant 1 line lead · batch card photo', when: 'Line 2 · 25 Nov 2026', inn: 'TLC-ROM-0412', out: 'TLC-CSK-0931 · TLC-GDK-0644 · TLC-SRM-0277' },
};

function faxRows() {
  return EVIDENCE.fax.map(([k, v]) => `<div class="fx-row"><span>${k}</span><span>${v}</span></div>`).join('');
}
