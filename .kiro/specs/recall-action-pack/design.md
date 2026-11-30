# Design Document: Recall Action Pack (per-location Hold Lists)

## Overview

After a trace, the QA manager has to tell each distribution centre (DC) and store what to pull. This feature adds Hold Lists: one per affected DC and store, naming the traced lots that site received, with quantity, unit, pounds, receipt time, ship-from location and reference document.

The work splits into:

1. `packages/core`: Zod schemas `HoldLine`, `HoldTotals`, `HoldList`, `HoldListsResponse` in `api.ts`, next to `TraceResult` and `ScopeResult`, so the route, the MCP tool and the browser validate one shape.
2. `packages/export`: a pure builder `holdLists(trace, ds)`, the constant `HOLD_COLUMNS`, a row mapper `holdRows`, and two renderers `toHoldListsCsv` and `toHoldListsHtml`. No I/O, no new dependency.
3. `apps/web`: `GET`/`POST /api/export/holds` (`format=csv|html|json`), two new `ExportKind`s, a fifth card in the Exorcise panel, and a "Who pulls what" table in the workspace.
4. `packages/mcp-server`: an eighth read-only tool, `hold_lists`.
5. `README.md` and `apps/web/app/kiro/page.tsx`: 8 tools, `hold_lists` listed.

Scope comes only from the engine (product rule 1, TE-R2): `holdLists` reads the set of Hold Locations from `trace.locations` and the set of listable lots from `trace.lots`. It reads the dataset only to count what each of those locations received and to resolve names.

### Research findings that shape the design

- **Engine output** (`packages/trace/src/index.ts`). `trace(g, tlc, 'both')` returns `lots` with `side` `root | forward | back` (forward wins over back on a rework cycle) and `locations` from `locationsFor`. `locationsFor` adds every `locationId`, `fromLocationId` and `toLocationId` of every event of a traced lot, gives the location the strongest side of the lots touching it, and drops ids that are not in `g.dataset.locations`. So a DC that is only the `fromLocationId` of a traced lot's shipment is affected too; Assumption 5 covers it with an empty Hold List.
- **Receipt rule** (`packages/export/src/scope.ts`, FX-R6). `scopeShrink` counts a store as having received lot `t` through a `receive` with `locationId` = store or a `ship` with `toLocationId` = store; per (lot, store) it takes the receives, else the ships. `holdLists` uses the same rule per (location, lot), extended to DCs and split by Unit of Measure. `scopeShrink` treats a missing `quantityLb` as 0; `holdLists` marks it unknown instead (RA-R2.4), which cannot differ on the seed because every seed line carries `quantityLb`.
- **Pounds.** `EventLot.quantityLb` is set at ingest through `toPounds` in `packages/core/src/units.ts` and is absent when the unit is not convertible. `holdLists` never converts again and never estimates: it sums `quantityLb` and rounds once with `roundLb` from `core/units.ts`. This keeps one conversion path (tech steering) and satisfies RA-R2.4.
- **Seed scenario.** `TLC-ROM-0412` traced `both` on seed 412 reaches 2 DCs and 25 stores, with `receive` events in `CA` and reference types `ASN` and `BOL`. The stores receive only finished lots of the forward trace, so the store Hold Lists' count and pounds equal `scopeShrink(...).lotLevel.stores` and `.lbs` (RA-R9.3). This equality is a seed example, not a general property: `scopeShrink` counts only finished-SKU lots.
- **CSV framing** (`packages/export/src/csv.ts`). `toCsv` quotes fields matching `/[",\r\n]/`, doubles inner quotes, ends lines with CRLF and neutralises every cell; `parseCsv` is its inverse. The Hold Lists CSV reuses the same line function, so the two CSVs cannot drift.
- **`arbSupplyDag`** (`packages/trace/src/testing/arbitraries.ts`) makes locations of types `farm`, `cooler`, `processor` and `store` (never `dc`), all quantities in `LB` with `quantityLb`, and a `ship` + `receive` pair for every move. On its own it would never exercise DCs, ship-only receipts, mixed units or unknown pounds. The property tests therefore wrap it in a test-only mutator (`arbHoldDataset`, see Testing Strategy) that retypes some processors to `dc`, drops some `receive` events, re-units some lines to `CA` and removes some `quantityLb`. The exported generator shapes stay unchanged, as `arbitraries.ts` asks.
- **Print CSS.** `break-after: page` is the current property; `page-break-after: always` is the legacy alias that older print engines honour, so the stylesheet sets both. `thead { display: table-header-group }` repeats header rows on each printed page in Chromium, Firefox and WebKit ([MDN: break-after](https://developer.mozilla.org/en-US/docs/Web/CSS/break-after), [MDN: page-break-after](https://developer.mozilla.org/en-US/docs/Web/CSS/page-break-after)).
- **HTML escaping.** Escaping `& < > " '` in every text and attribute value is the OWASP rule for HTML contexts ([OWASP XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)). The template puts dataset values only in element text, never in attribute names, `href`, `style` or `<style>`, so entity escaping is enough.
- **Scrollable tables and axe.** axe's `scrollable-region-focusable` rule (serious) fails a scrollable container that keyboard users cannot reach. The existing `AffectedTable` wrapper has `role="region"`; the Pull_Table wrapper also gets `tabIndex={0}` so it can be focused and scrolled with arrow keys (RA-R8.2, RA-R9.7).

## Architecture

```mermaid
flowchart LR
  subgraph core["@lotzero/core"]
    Z[HoldList / HoldListsResponse<br/>Zod, api.ts]
    U[roundLb<br/>units.ts]
  end
  subgraph engine["@lotzero/trace"]
    T["trace(g, tlc, 'both')"]
  end
  subgraph exp["@lotzero/export"]
    HB[holdLists<br/>holds.ts]
    HR[holdRows + HOLD_COLUMNS<br/>holds-csv.ts]
    HC[toHoldListsCsv<br/>holds-csv.ts]
    HH[toHoldListsHtml<br/>holds-html.ts]
    CL[csvLine<br/>csv.ts]
    N[neutralise<br/>sanitize.ts]
    LK[lookup<br/>lookup.ts]
  end
  T --> HB
  LK --> HB
  U --> HB
  HB --> HR --> HC
  CL --> HC
  N --> CL
  HB --> HH
  HC --> R["/api/export/holds<br/>csv | html | json"]
  HH --> R
  HB --> R
  HC --> M["MCP hold_lists"]
  HH --> M
  R --> EP[ExorcisePanel<br/>5th card]
  R --> PT[PullTable<br/>Who pulls what]
  Z --> R
  Z --> PT
```

Dependency direction is unchanged: `core` ← `trace` ← `export` ← `mcp-server`, `apps/web`. `packages/export` does not import from `apps`.

Request flow for one Exorcise click:

```mermaid
sequenceDiagram
  participant P as ExorcisePanel
  participant A as lib/ui/api exportFile
  participant F as /api/export/fda, /epcis
  participant H as /api/export/holds
  P->>A: 6 requests in parallel (csv, xlsx, fda-template, epcis, holds-csv, holds-html)
  A->>F: 4 requests (unchanged)
  A->>H: format=csv, format=html (GET, or POST with session)
  H->>H: rateLimit 'export' 60 → Zod → trace both → holdLists → render
  H-->>A: body + X-Location-Count + X-Generation-Ms
  F-->>A: bodies + X-Row-Count / X-Event-Count
  A-->>P: 6 Results
  P->>P: any failure → error list + retry; else freeze clock at max(generationMs), show 5 cards
```

### Design decisions

| Decision | Alternatives | Why |
|----------|--------------|-----|
| `holdLists(trace, ds)` takes the engine's `TraceResult` (only `lots` and `locations`) and never walks the graph itself. | Take the graph and call `forward`. | Product rule 1: the engine decides scope. Taking the trace result makes "no location the trace did not mark" true by construction, and the property tests still check it. |
| Counted lines decided per shipment (BFR-R1, `countedLines` in `receipts.ts`): every receive, plus every ship that no receive matches on (TLC, ship-from, trimmed reference document number), paired one-to-one in time order; then split by Unit of Measure. | Decide receive vs ship per (location, lot), or per (location, lot, unit). | Shared with `scopeShrink` (FX-R6) and Assumption 2. Per (location, lot) dropped a second, unreceived shipment of the same lot (BFR-R1). Units are not in the match key, so a receive in `CA` and a ship in `LB` for the same delivery still count once. |
| Pounds summed from `quantityLb`; unknown when any counted line lacks it. | Convert `quantity` with `toPounds` and the product master. | One conversion path (ingest, `core/units.ts`). RA-R2.4 forbids estimated pounds. |
| Pure `holdRows` (strings) between `holdLists` and `toHoldListsCsv`. | Format inside the CSV writer. | Mirrors `buildRows` / `toCsv`. The round-trip property compares parsed records with `holdRows` output without re-deriving formatting. |
| Reuse the CSV line function by exporting `csvLine` from `csv.ts` (not from `index.ts`). | Copy the quoting code. | One RFC 4180 framing for both CSVs. `toCsv` output stays byte-identical (golden test). |
| HTML built by string templates with one `esc` function; no DOM library. | A templating or sanitising package. | RA-R10.1 (no new dependency). The template is small and fixed, and every dataset value passes through `esc` at one call site per field. |
| Hold List schemas in `packages/core/src/api.ts`. | Types only in `packages/export`. | The browser validates the `format=json` response with Zod (tech steering), like `TraceResult` and `ScopeResult`. `core` is the package all three consumers share. |
| `format=json` on the same route. | A separate `/api/holds` read route. | Same rate-limit bucket, same trace, same timing headers as the files, so the Pull_Table numbers are the file numbers (Assumption 11). |
| The hold lists card is one card with two links, backed by two `ExportKind`s (`holds-csv`, `holds-html`). | One request returning a zip. | No zip dependency. Two kinds reuse `exportFile`, the Blob URL lifecycle and the failure list unchanged. |
| `PullTable` in its own file `components/seance/PullTable.tsx`. | Add it to `Panels.tsx` (769 lines). | Keeps `Panels.tsx` from growing; the glossary allows "Workspace.tsx and its panels". |

## Components and Interfaces

### `packages/core/src/api.ts` (changed)

Adds the schemas of Data Models below and their inferred types: `HoldLine`, `HoldTotals`, `HoldList`, `HoldListsResponse`. Exported through `core/src/index.ts` (`export * from './api'`, already present).

### `packages/export/src/holds.ts` (new, pure)

```ts
import type { Dataset, HoldList, HoldLine, TraceResult } from '@lotzero/core';

export const HOLD_HEADING = 'Hold and segregate — do not sell, ship or use';
export const NO_RECEIPT_NOTE = 'No receipt or inbound shipment of a traced lot was recorded at this location.';

/** Hold Lists of a trace (RA-R1, RA-R2). Scope from the trace only; the dataset is read for receipts and names. */
export function holdLists(trace: Pick<TraceResult, 'lots' | 'locations'>, ds: Dataset): HoldList[];
```

Algorithm (all comparisons with `cmp` from `rows.ts`, times with `Date.parse`):

1. **Listable lots** `L = { l.tlc | l ∈ trace.lots, l.side ∈ {root, forward} }` (RA-R1.5).
2. **Hold Locations** `H = [ t ∈ trace.locations | t.side ∈ {root, forward} ∧ t.type ∈ {dc, store} ]`, de-duplicated by `locationId` (the engine already returns each id once; the `Map` makes RA-R1.3 independent of that). Location metadata (`gln`, `city`) comes from `ds.locations` by id; `name` and `type` from the trace location (RA-R1.1, RA-R1.2, RA-R1.4).
3. **Candidate receipts.** One pass over `ds.events` in array order. For each event `e` and each line `l` of `e.lots` with `l.tlc ∈ L`:
   - `e.cteType === 'receive'` → target `e.locationId`, via `receive`;
   - `e.cteType === 'ship'` and `e.toLocationId` defined → target `e.toLocationId`, via `ship`;
   - otherwise skip. Skip unless the target is in `H`.
   The line is appended to `acc[target][l.tlc][via]` as `{ event: e, line: l }`.
4. **Counted Events** per shipment (BFR-R1, `countedLines` in `receipts.ts`): every `receive` entry, plus every `ship` entry that no `receive` entry matches on (TLC, target, ship-from, trimmed `ref_doc_number`), paired one-to-one in time order. Ship-from is `e.fromLocationId ?? e.locationId` for a ship and `e.fromLocationId` for a receive; units are not part of the match (Assumption 2, RA-R2.2).
5. **Hold Lines.** Group the counted entries by `l.uom`. Per group:
   - `quantity` = sum of `l.quantity` in step-3 order;
   - `lb` = `roundLb(Σ l.quantityLb)` when every line has `quantityLb`, else `null` (RA-R2.4);
   - `receivedAt` = `eventTime` of the earliest counted event of the group (by `Date.parse`, then event id), as recorded;
   - `shipFrom`, `refDocType`, `refDocNumber` = distinct non-empty values over the group's events, events sorted by time then id, joined by `; `. `shipFrom` resolves `e.fromLocationId` with `lookup(...).location(id)?.name`, else the id as recorded (RA-R2.5);
   - `product` = `lookup(trace, ds).product(tlc)` (Assumption 8);
   - `via` and `eventIds` (distinct, in time order) are kept for tests and the JSON response.
6. **Totals** from the list's own lines (RA-R2.6): `lots` = distinct TLCs; `quantityByUom` = per unit, sorted by `cmp(uom)`; `lb` = `roundLb(Σ known lb)`; `lbComplete` = every line has `lb !== null`.
7. **Empty lists.** A Hold Location with no counted entries gets `lines: []`, zero totals, `lbComplete: true` and `note: NO_RECEIPT_NOTE` (RA-R1.6).
8. **Order** (RA-R1.7): lists by `TYPE_RANK = { dc: 0, store: 1 }`, then `cmp(name)`, then `cmp(locationId)`; lines by `Date.parse(receivedAt)`, then `cmp(tlc)`, then `cmp(uom)`.

The function never throws on a valid `Dataset`; it allocates per call and keeps no module state, so the same inputs give the same output (RA-R2.7). Complexity is O(events × lines + output log output).

### `packages/export/src/csv.ts` (changed)

Exports the existing private `line` as `csvLine(cells: readonly string[]): string` (quote + neutralise + CRLF). `toCsv` calls it unchanged, so its output and `fixtures/golden/` stay identical. `csvLine` is not added to `index.ts`.

### `packages/export/src/holds-csv.ts` (new, pure)

```ts
export const HOLD_COLUMNS = [
  'Location Type',
  'Location Name',
  'Location ID',
  'Location GLN',
  'Traceability Lot Code',
  'Product Description',
  'Quantity',
  'Unit of Measure',
  'Pounds',
  'Received Date/Time',
  'Ship-From Location',
  'Reference Document Type',
  'Reference Document Number',
  'Root TLC',
] as const;
export type HoldColumn = (typeof HOLD_COLUMNS)[number];
export type HoldRow = Record<HoldColumn, string>;

/** One row per Hold Line; one location-only row for a Hold List with no lines (RA-R3.3). */
export function holdRows(lists: readonly HoldList[], rootTlc: string): HoldRow[];
/** Header HOLD_COLUMNS, then holdRows in order, through csvLine (RA-R3.1, RA-R3.4, RA-R3.5). */
export function toHoldListsCsv(lists: readonly HoldList[], rootTlc: string): string;
```

Field formatting: `Location Type` is `dc` or `store` as stored; `Quantity` is `String(quantity)` (as `buildRows`); `Pounds` is `String(lb)` or `''` when `lb === null` (RA-R3.7); empty GLN is `''`; `Root TLC` is `rootTlc` on every row. No cell is ever `N/A`.

### `packages/export/src/holds-html.ts` (new, pure)

```ts
export interface HoldHtmlMeta {
  rootTlc: string;
  /** ISO 8601 with offset, given by the caller (RA-R4.7) */
  generatedAt: string;
}
/** Escape & < > " ' (RA-R4.11). */
export function escapeHtml(s: string): string;
export function toHoldListsHtml(lists: readonly HoldList[], meta: HoldHtmlMeta): string;
```

Document shape (dataset and trace values are written only as element text, always through `escapeHtml`; ids and classes are fixed or index-based):

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hold lists · {rootTlc} · LOT ZERO</title>
<style>/* PRINT_CSS, below */</style>
</head>
<body>
<section class="hold" aria-labelledby="hold-1">
  <h1 class="hold-heading" id="hold-1">Hold and segregate — do not sell, ship or use</h1>
  <p class="site">{name}</p>
  <dl class="meta"><dt>Type</dt><dd>Distribution centre | Store</dd><dt>Location ID</dt><dd>{id}</dd>
    [<dt>GLN</dt><dd>{gln}</dd>] [<dt>City</dt><dd>{city}</dd>]</dl>
  <p class="ref">Recall reference: root TLC <span class="mono">{rootTlc}</span> · generated <span class="mono">{generatedAt}</span></p>
  <table>
    <caption>Lots to pull at {name}</caption>
    <thead><tr><th scope="col">Found</th><th scope="col">Not found</th><th scope="col">Quantity held</th>
      <th scope="col">TLC</th><th scope="col">Product</th><th scope="col">Quantity</th><th scope="col">Unit</th>
      <th scope="col">Pounds</th><th scope="col">Received</th><th scope="col">Ship-from</th>
      <th scope="col">Reference document</th></tr></thead>
    <tbody>
      <tr><td class="box"></td><td class="box"></td><td class="write"></td><td class="mono">{tlc}</td>…</tr>
      <!-- or, with no lines: <tr><td colspan="11">{NO_RECEIPT_NOTE}</td></tr> -->
    </tbody>
  </table>
  <p class="totals">{n} lots · {qty UOM; …} · {lb} lb[ · pounds incomplete: at least one line has no recorded pounds]</p>
  <p class="disclaimer">Demonstration software with synthetic data. Not legal or regulatory advice.</p>
</section>
…one section per Hold List…
</body>
</html>
```

When `lists` is empty the body holds one `<p>` saying no DC or store received a traced lot, plus the Disclaimer, and no Hold Heading (RA-R4.13: zero lists, zero headings).

`Reference document` shows `refDocType refDocNumber`; an unknown pound value shows an empty cell plus the totals note. `PRINT_CSS` (a constant string, no `url(`, no `@import`, no `@font-face`):

```css
@page { margin: 12mm; }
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
.disclaimer { font-size: 9pt; margin-top: 8pt; }
```

The colours are literal because the file is a standalone printable document, not a themed component; it is black on white in both app themes (RA-R4.10). The haunted-ux token rule applies to `apps/web` components, which this file is not.

### `packages/export/src/index.ts` (changed)

```ts
export { HOLD_HEADING, holdLists, NO_RECEIPT_NOTE } from './holds';
export { HOLD_COLUMNS, holdRows, toHoldListsCsv, type HoldColumn, type HoldRow } from './holds-csv';
export { escapeHtml, toHoldListsHtml, type HoldHtmlMeta } from './holds-html';
```

`DISCLAIMER` is already exported from `xlsx.ts`; `holds-html.ts` imports it from there so the text has one source.

### `apps/web/app/api/export/shared.ts` (changed)

- `fileName` kind union gains `'holds'`.
- New `countHeaders(counts, generationMs): Headers` returns `Cache-Control: no-store`, `X-Generation-Ms`, the count headers and `Access-Control-Expose-Headers`. `fileHeaders` calls it, then adds `Content-Type` and `Content-Disposition`, so existing responses keep the same headers.

### `apps/web/app/api/export/holds/route.ts` (new)

```ts
export const runtime = 'nodejs';
const Params = z.object({ tlc: Tlc, format: z.enum(['csv', 'html', 'json']).default('csv') });
const Body = WithSession.extend(Params.shape);

async function run(p: Params, session?: SessionData): Promise<Response> {
  const { graph } = loadDataset(session);
  const t0 = performance.now();
  const t = trace(graph, p.tlc, 'both');                      // RA-R5.5: the engine decides scope
  if (!t.ok) return jsonError(t.error.code === 'NOT_FOUND' ? 404 : 400, t.error.code, t.error.message);
  const lists = holdLists(t.value, graph.dataset);
  const at = new Date();
  const counts = { 'X-Location-Count': lists.length };
  if (p.format === 'json') {
    const body = HoldListsResponse.parse({ rootTlc: p.tlc, generatedAt: at.toISOString(), lists });
    const h = countHeaders(counts, performance.now() - t0);
    h.set('Content-Type', 'application/json; charset=utf-8');
    return new Response(JSON.stringify(body), { headers: h });
  }
  const body = p.format === 'csv' ? toHoldListsCsv(lists, p.tlc) : toHoldListsHtml(lists, { rootTlc: p.tlc, generatedAt: at.toISOString() });
  const type = p.format === 'csv' ? 'text/csv; charset=utf-8' : 'text/html; charset=utf-8';
  return new Response(body, { headers: fileHeaders(type, fileName('holds', p.tlc, at, p.format), counts, performance.now() - t0) });
}
```

`GET` calls `rateLimit(req, 'export', EXPORT_PER_MINUTE)` (60), parses `searchParams` with `Params` (400 `BAD_REQUEST` naming `tlc` and `format csv|html|json`), and runs on the seed. `POST` calls the same rate limit, `readJson(req, Body)`, and runs on the seed merged with the session (`loadDataset` → `mergeDataset`). `HoldListsResponse.parse` on the server output is a self-check; a failure there is a bug and surfaces as Next's 500.

### `packages/mcp-server/src/index.ts` (changed)

- `TOOL_NAMES` gains `'hold_lists'` (8 names).
- New output schema:

```ts
export const HoldListsResult = z.object({
  tlc: z.string(),
  format: z.enum(['csv', 'html']),
  locationCount: z.number().int().nonnegative(),
  generationMs: z.number().nonnegative(),
  fileName: z.string(),
  byteLength: z.number().int().nonnegative(),
  url: z.string().optional(),
  /** first 5 Hold Lists */
  preview: z.array(z.object({ name: z.string(), type: z.enum(['dc', 'store']), lineCount: z.number().int().nonnegative() })),
});
```

- Registration, following `export_fda_sheet`: `inputSchema: { tlc: Tlc, format: z.enum(['csv', 'html']) }`, `outputSchema: HoldListsResult`, `annotations: readOnly`. Handler: `trace(graphOf(ds), tlc, 'both')`; on error `fail(message, { code })`; else `holdLists`, render, `byteLength` from `TextEncoder`, `fileName` `lotzero_holds_${safeName(tlc)}_${stamp(generatedAt)}.${format}`, `url('/api/export/holds', { tlc, format })` when `exportBaseUrl` is set. It sends nothing and stores nothing (RA-R6.5).

### `apps/web/lib/ui/api.ts` (changed)

- `ExportKind` becomes `'csv' | 'xlsx' | 'fda-template' | 'epcis' | 'holds-csv' | 'holds-html'`.
- `exportFile` routes `holds-csv` / `holds-html` to `/api/export/holds` with `format` `csv` / `html` (POST with the session when it has rows, else GET), reads the count from `x-location-count`, and falls back to `lotzero_holds_<tlc>.<csv|html>` when `Content-Disposition` is missing.
- New `getHoldLists(tlc, session)` → `json('/api/export/holds?…format=json', HoldListsResponse)` or the POST form.

### `apps/web/components/seance/ExorcisePanel.tsx` (changed)

- `KINDS` keeps the four FDA/EPCIS cards. A new `HOLD_KINDS = ['holds-csv', 'holds-html']` and `HOLD_TITLE = 'Hold lists · per store (CSV + printable)'`.
- `exorcise()` runs `Promise.all` over the six kinds (Assumption 12). A failed hold request adds `${HOLD_TITLE} (CSV|printable): ${message}` to the existing failure list; "Try the export again" reruns all six (RA-R7.4). The clock freezes at the maximum reported `generationMs` of all six.
- In the `Export files` list, after the four cards, one `<li>` titled `HOLD_TITLE`, with `{n} locations · generated in {ms}` (count and time from the CSV response's headers; the slower of the two times is shown), and two links: `Download hold lists CSV` (`data-export="holds-csv"`) and `Download printable hold lists` (`data-export="holds-html"`), each with `download={fileName}` (RA-R7.1, RA-R7.3).
- Classes only from the existing card (`rounded-md border border-hairline bg-surface-2 p-3`, `btn btn-secondary`, `mono`, `text-muted`); no colour literal; the card text is plain, not themed (RA-R7.5). The busy line becomes "Generating the CSV, XLSX, FDA template, EPCIS and hold list files…". `<Disclaimer />` stays (RA-R7.6).

### `apps/web/components/seance/PullTable.tsx` (new)

```tsx
export function PullTable({ holds }: { holds: Load<HoldListsResponse> & { retry: () => void } }): JSX.Element;
```

- Loading: plain text "The pull list appears when the trace has loaded."
- Error: `role="alert"`, "The pull list could not be loaded: {message}" and a `Retry the pull list` button calling `holds.retry` (RA-R8.4).
- Empty `lists`: "No distribution centre or store received a traced lot."
- Otherwise: a wrapper `<div role="region" aria-labelledby="pull-caption" tabIndex={0} className="overflow-auto rounded-md border border-hairline md:max-h-[420px]">` containing `<table>` with `<caption id="pull-caption">Who pulls what</caption>` and `<th scope="col">` headers Location, Type, Lots, Pounds. One row per Hold List in API order (RA-R8.1). Type is `DC` or `Store`. Lots are the distinct TLCs of the list's lines in `mono` spans, or "none recorded" for an empty list. Pounds use `formatLb(totals.lb)` in `mono`, right-aligned, followed by the text label "pounds incomplete" when `!totals.lbComplete` (RA-R8.3, RA-R8.5). Text is selectable (no `user-select: none`). Tokens only (`bg-surface-2`, `text-muted`, `border-hairline`); the same markup in both themes (RA-R8.6).

### `apps/web/components/seance/Workspace.tsx` (changed)

- `const holds = useApi(traceKey, () => getHoldLists(tlc, getSession()))`, keyed like `trace` and `scope`, so a new TLC or session change refetches.
- `<section aria-label="Who pulls what"><PullTable holds={holds} /></section>` after the map/table block in both the wide and the tabbed layout, before `GhostCrewPanel`.

### `apps/web/app/kiro/page.tsx` and `README.md` (changed)

- `TOOLS` gains `['hold_lists', 'per-store hold lists for every affected DC and store, as CSV or a printable HTML pack']`; "the same seven tools" becomes "the same eight tools".
- README: `lotzero-mcp (7 tools)` → `(8 tools)`, "seven tools" → "eight tools", and `hold_lists` added to the tool list on line 65.

### Tests changed outside the new files

- `packages/mcp-server/src/server.test.ts`: test title "lists the seven tools" → "eight tools" (assertion already compares with `TOOL_NAMES`).
- `apps/web/e2e/flow-a.spec.ts`: 4 → 5 items; new hold lists download check.
- `apps/web/e2e/a11y.spec.ts`: a workspace case with the Pull_Table loaded and the Exorcise run finished.

## Data Models

Schemas in `packages/core/src/api.ts`; TypeScript types are inferred.

```ts
export const HoldLine = z.object({
  tlc: z.string(),
  product: z.string(),
  /** Σ line quantities in `uom` over the Counted Events */
  quantity: z.number().nonnegative(),
  uom: z.string(),
  /** roundLb(Σ quantityLb); null when any counted line has no quantityLb (RA-R2.4) */
  lb: z.number().nonnegative().nullable(),
  /** eventTime of the earliest Counted Event, as recorded */
  receivedAt: z.string(),
  /** distinct values in event-time order, joined by '; ' ('' when none) */
  shipFrom: z.string(),
  refDocType: z.string(),
  refDocNumber: z.string(),
  /** which event types the quantity came from (BFR-R1) */
  via: z.enum(['receive', 'ship', 'receive_and_ship']),
  eventIds: z.array(z.string()).min(1),
});

export const HoldTotals = z.object({
  /** distinct TLCs among the lines */
  lots: z.number().int().nonnegative(),
  quantityByUom: z.array(z.object({ uom: z.string(), quantity: z.number().nonnegative() })),
  /** roundLb(Σ lb of lines with known lb) */
  lb: z.number().nonnegative(),
  /** false when any line has lb === null */
  lbComplete: z.boolean(),
});

export const HoldList = z.object({
  locationId: z.string(),
  name: z.string(),
  type: z.enum(['dc', 'store']),
  gln: z.string().optional(),
  city: z.string().optional(),
  lines: z.array(HoldLine),
  totals: HoldTotals,
  /** NO_RECEIPT_NOTE when lines is empty (RA-R1.6) */
  note: z.string().optional(),
});

/** GET|POST /api/export/holds?format=json */
export const HoldListsResponse = z.object({
  rootTlc: z.string(),
  generatedAt: z.string(),
  lists: z.array(HoldList),
});
```

### Example, seed 412, `TLC-ROM-0412` (shape only; values come from the engine at runtime)

```json
{
  "locationId": "loc-northgate-dc", "name": "Northgate DC", "type": "dc",
  "lines": [{ "tlc": "TLC-CSK-…", "product": "…", "quantity": 40, "uom": "CA", "lb": 360,
              "receivedAt": "2026-11-24T…-08:00", "shipFrom": "…", "refDocType": "ASN", "refDocNumber": "…",
              "via": "receive", "eventIds": ["…"] }],
  "totals": { "lots": 1, "quantityByUom": [{ "uom": "CA", "quantity": 40 }], "lb": 360, "lbComplete": true }
}
```

### CSV row (one Hold Line)

| Column | Source |
|--------|--------|
| Location Type | `list.type` |
| Location Name | `list.name` |
| Location ID | `list.locationId` |
| Location GLN | `list.gln ?? ''` |
| Traceability Lot Code | `line.tlc` |
| Product Description | `line.product` |
| Quantity | `String(line.quantity)` |
| Unit of Measure | `line.uom` |
| Pounds | `line.lb === null ? '' : String(line.lb)` |
| Received Date/Time | `line.receivedAt` |
| Ship-From Location | `line.shipFrom` |
| Reference Document Type | `line.refDocType` |
| Reference Document Number | `line.refDocNumber` |
| Root TLC | `rootTlc` |

A Hold List with no lines gives one row with the four location columns and `Root TLC` filled, the nine lot columns `''`.

### Route responses

| Format | Status | Content-Type | Body | Headers |
|--------|--------|--------------|------|---------|
| `csv` | 200 | `text/csv; charset=utf-8` | `toHoldListsCsv` | `Content-Disposition: attachment; filename="lotzero_holds_<TLC>_<stamp>.csv"`, `X-Location-Count`, `X-Generation-Ms`, `Access-Control-Expose-Headers`, `Cache-Control: no-store` |
| `html` | 200 | `text/html; charset=utf-8` | `toHoldListsHtml` | as `csv`, `.html` |
| `json` | 200 | `application/json; charset=utf-8` | `HoldListsResponse` | `X-Location-Count`, `X-Generation-Ms`, `Access-Control-Expose-Headers`, `Cache-Control: no-store` |
| bad TLC / format | 400 | JSON `ApiError` | `BAD_REQUEST` | |
| TLC not in dataset | 404 | JSON `ApiError` | `NOT_FOUND` | |
| over limit | 429 | from `rateLimit` | | |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Reflection on redundancy. The acceptance criteria collapse into eight properties. Scope (1.1–1.4) is one set-equality-with-uniqueness property; the engine-only rule (1.2) is implied by comparing against the trace input. Listable-lot and pair coverage (1.5, 1.6, 2.3) merge into one pair-set property that also decides when a list is empty. Line content and conservation (2.1, 2.2, 2.4) merge into one model-based property against a naive reference `holdLists`. Order (1.7) is its own property. Totals and determinism (2.6, 2.7) merge into a recompute-and-repeat invariant. The CSV criteria (3.1, 3.3–3.7) merge into one round-trip property with formula prefixes in the generator; HOLD_COLUMNS content (3.2) is a constant example. The HTML section criteria (4.2, 4.4–4.6, 4.8, 4.13) merge into one per-section structural property; escaping and no-injection (4.9, 4.11, 4.12) merge into one escaping property. Document-wide fixed text (4.1, 4.3, 4.7, 4.10) and `escapeHtml`'s own round trip are example/edge tests. Everything in Requirements 5–10 is route, MCP, UI or review wiring with fixed behaviour per input class, so those are example, edge or smoke tests (see Testing Strategy).

"Generated case" means: a dataset from `arbHoldDataset` (defined in Testing Strategy: `fc.oneof(arbSupplyDag, arbSupplyGraphWithRework)` with DC retyping, dropped receives, re-unit and dropped-pounds mutations), a root TLC picked from its graph, and the trace `trace(buildGraph(ds), root, 'both')`. The naive reference `refHolds(trace, ds)` recomputes Hold Lists directly from Assumptions 1–7 with plain loops, independently of the implementation.

### Property 1: Hold List scope is exactly the affected DCs and stores, once each

*For all* generated cases, the multiset of `list.locationId` returned by `holdLists(trace, ds)` equals the set `{ t.locationId | t ∈ trace.locations, t.side ∈ {root, forward}, t.type ∈ {dc, store} }`, with no id repeated, and every returned `list.type` is `dc` or `store`; no list has a `locationId` absent from `trace.locations` or whose trace side is `back`.

**Validates: Requirements 1.1, 1.2, 1.3, 1.4**

### Property 2: Lines cover exactly the listable lots with a counted event

*For all* generated cases, every `line.tlc` of every list belongs to a lot of `trace.lots` whose side is `root` or `forward`; and the set of `(list.locationId, line.tlc)` pairs equals the set of `(Hold Location, listable lot)` pairs that have at least one Counted Event under Assumption 2. A list has `lines: []` and `note === NO_RECEIPT_NOTE` if and only if it contributes no such pair. Positive control: at least one generated case produces a Hold Line, and at least one produces an empty Hold List.

**Validates: Requirements 1.5, 1.6, 2.3**

### Property 3: Line content matches the naive model

*For all* generated cases, `holdLists(trace, ds)` equals `refHolds(trace, ds)` field for field on every Hold Line: `quantity` (sum of the counted lines' quantities in that unit), `uom`, `lb` (`roundLb` of the sum, or `null` when any counted line lacks `quantityLb`), `receivedAt` (earliest counted event time), `via`, and the `shipFrom` / `refDocType` / `refDocNumber` join of distinct values in event-time order. In particular the quantity conservation of RA-R2.2 and the unknown-pounds rule of RA-R2.4 hold, since the reference computes them from the receive-else-ship Counted Events.

**Validates: Requirements 2.1, 2.2, 2.4**

### Property 4: Deterministic ordering

*For all* generated cases, the Hold Lists are ordered by `(TYPE_RANK[type], name, locationId)` and, within each list, the Hold Lines by `(Date.parse(receivedAt), tlc, uom)`, all ties broken by code-unit comparison; and calling `holdLists` twice on the same inputs returns deeply equal results.

**Validates: Requirements 1.7, 2.7**

### Property 5: Totals are the fold of the list's own lines

*For all* generated cases and every Hold List, `totals.lots` equals the number of distinct `line.tlc`; `totals.quantityByUom` equals, per unit sorted by code-unit comparison, the sum of that unit's line quantities; `totals.lb` equals `roundLb` of the sum of `line.lb` over lines whose `lb` is not null; and `totals.lbComplete` is true exactly when no line has `lb === null`.

**Validates: Requirements 2.6**

### Property 6: CSV round-trips to the neutralised rows

*For all* generated cases whose location names, product names, `field_name`, `ref_doc_type` and ship-from names are prefixed with one of `=`, `+`, `-`, `@`, tab, carriage return or nothing, reading `toHoldListsCsv(lists, rootTlc)` with `parseCsv` returns the header row `HOLD_COLUMNS` followed by exactly `holdRows(lists, rootTlc)`, each record equal to the neutralised field values in `HOLD_COLUMNS` order; `holdRows` has one row per Hold Line plus one location-only row per empty Hold List; the Pounds cell is `''` exactly when `line.lb === null`; no field equals or contains `N/A`; and no parsed cell begins with `=`, `+`, `-`, `@`, tab or carriage return. Positive control: at least one case writes a cell that needed neutralising.

**Validates: Requirements 3.1, 3.3, 3.4, 3.5, 3.6, 3.7**

### Property 7: HTML has one well-formed section per Hold List

*For all* generated cases, the document returned by `toHoldListsHtml` contains exactly one `class="hold-heading"` element, one `class="disclaimer"` element and one `<section class="hold">` per Hold List, in Hold Lists order (section site names match the ordered list names); each section's table body has `max(1, lines.length)` rows; a section whose list is empty contains `NO_RECEIPT_NOTE` in place of lot rows; and a section whose `totals.lbComplete` is false contains the text "pounds incomplete". When `lists` is empty the document contains no `hold-heading`.

**Validates: Requirements 4.2, 4.4, 4.5, 4.6, 4.8, 4.13**

### Property 8: Every dataset value in the HTML is escaped, no markup injected

*For all* generated cases whose text values may contain `&`, `<`, `>`, `"`, `'` and substrings like `<script>`, `</section>`, `onclick=` and `src=`, every `<` in the document begins one of the fixed template tags (the allowlist of element names the renderer emits); the document contains no `<script`, no `<link`, no ` src=`, no `url(` and no `@import`; and each hostile value appears in the output only in its `escapeHtml` form.

**Validates: Requirements 4.9, 4.11, 4.12**

## Error Handling

| Situation | Where | Behaviour |
|-----------|-------|-----------|
| TLC not in dataset | route, MCP | `trace` returns `NOT_FOUND`; route 404 `NOT_FOUND`; MCP `fail(message, { code })` (RA-R5.7, RA-R6.4). |
| `format` not `csv`/`html`/`json`, malformed TLC | route | Zod `Params.safeParse` fails → 400 `BAD_REQUEST` naming `tlc` and `format` (RA-R5.8). MCP input schema rejects an invalid format before the handler (RA-R6.1). |
| Hold Location id not in `ds.locations` | `holdLists` | Cannot occur: Hold Locations come from `trace.locations`, which `locationsFor` already filtered to dataset ids. `name`/`type` from the trace location; `gln`/`city` omitted when absent. |
| Ship-from id not in dataset | `holdLists` | `shipFrom` shows the id as recorded (RA-R2.5). |
| Any counted line lacks `quantityLb` | `holdLists` | `line.lb = null`, totals `lbComplete = false`; no estimate written (RA-R2.4). CSV Pounds empty; HTML totals say "pounds incomplete". |
| Hostile text (formula prefix) in any CSV field | `toHoldListsCsv` | `neutralise` on every cell via `csvLine` (RA-R3.5). |
| Hostile text (HTML markup) in any value | `toHoldListsHtml` | `escapeHtml` on every dataset/trace value (RA-R4.11, RA-R4.12). |
| Over-limit traffic | route | `rateLimit(req, 'export', EXPORT_PER_MINUTE)` (60) before parsing, shared `export` bucket (RA-R5.9). |
| One of the six UI requests fails | `ExorcisePanel` | Existing failure list names the hold card and side; "Try the export again" reruns all six; plain copy (RA-R7.4). |
| `getHoldLists` fails | `PullTable` | `role="alert"` message and a retry button calling `holds.retry` (RA-R8.4). |
| Server output fails `HoldListsResponse.parse` | route | Programmer error, surfaces as Next 500; never shipped as a partial body. |

`holdLists`, `holdRows`, `toHoldListsCsv`, `toHoldListsHtml` and `escapeHtml` never throw on valid `Dataset` / `HoldList` input.

## Testing Strategy

Tests sit beside the code (`*.test.ts`, `*.pbt.test.ts`), use Vitest and fast-check 4.11.0, and cite requirement IDs in test names (`RA-R2.2: …`). Property tests run at least 100 iterations (fast-check default `numRuns: 100`, set explicitly) and carry a tag comment `// Feature: recall-action-pack, Property <n>: <title>`. Each property is one `it` with one `fc.assert`. All data is synthetic (RA-R10.4).

### The generator `arbHoldDataset`

`arbSupplyDag` / `arbSupplyGraphWithRework` make no DCs, all `LB` with `quantityLb`, and a receive for every ship. A test-only helper in `packages/export/src/holds.pbt.test.ts` (it does not change `@lotzero/trace/testing`) maps a generated `Dataset` plus a small spec to:

- retype a chosen subset of `processor` locations to `dc` (so DC Hold Lists appear);
- drop a chosen subset of `receive` events (so some lots reach a location only by `ship` → ship-counted lines, and some locations are affected with no counted event → empty lists);
- rewrite a chosen subset of lines to `uom: 'CA'` keeping `quantityLb` (so a location holds more than one unit);
- delete `quantityLb` on a chosen subset of lines (so `lb` goes null).

`refHolds` reimplements Assumptions 1–7 with plain loops for Property 3. Positive-control counters assert at least one Hold Line, at least one empty list, at least one `null`-pound line, at least one multi-unit list and at least one neutralised CSV cell across the run.

### Property tests

- `packages/export/src/holds.pbt.test.ts`: Properties 1–5 on `holdLists` over `arbHoldDataset`, with the positive controls above (RA-R9.1).
- `packages/export/src/holds-csv.pbt.test.ts`: Property 6, reading back with `parseCsv` (RA-R9.2).
- `packages/export/src/holds-html.pbt.test.ts`: Properties 7 and 8, with hostile-value generators (RA-R9.2).

### Example, unit and edge tests

- `packages/export/src/holds.test.ts` (RA-R9.3): on `sixCteDataset()` retyped so `plant` is a `dc` and with two added stores, hand-written Hold Lists; the ship-only path (RA-R2.5 unknown `fromLocationId`), a mixed-unit list, and an empty-list note. On seed 412 / `TLC-ROM-0412`: 27 Hold Lists; the 2 DC lists `Northgate DC`, `Southmere DC` before the 25 store lists; store lists sorted by name; store count === `scopeShrink(g, 'TLC-ROM-0412').lotLevel.stores` and summed store pounds === `.lbs`.
- `packages/export/src/holds-csv.test.ts` (RA-R9.4): `HOLD_COLUMNS` value (RA-R3.2); a field `=1+1` written `'=1+1`; an empty-list row has lot columns empty; CRLF line ends.
- `packages/export/src/holds-html.test.ts` (RA-R9.4): contains `HOLD_HEADING`, the Disclaimer, `break-after: page` / `page-break-after: always`, `display: table-header-group`, `lang="en"`, `charset`; and no `<script`, `<link` or ` src=`. `escapeHtml` round trip: for any string, `escapeHtml` emits none of `< > " '` and unescaping returns the input.
- `apps/web/app/api/export/holds/route.test.ts` (RA-R9.5): each format 200 with its content type and `X-Location-Count` / `X-Generation-Ms` exposed (RA-R5.1–5.4, 5.10); `format=json` `lists` equals `holdLists(trace(g, tlc, 'both'), ds)` (RA-R5.5); POST with a session receipt adds a store line (RA-R5.6); `format=pdf` and a control-character TLC → 400 (RA-R5.8); unknown TLC → 404 (RA-R5.7); the `export` bucket is shared (hit the limit on `/api/export/fda`, then `/api/export/holds` returns 429, RA-R5.9).
- `packages/mcp-server/src/export-tools.test.ts` (RA-R9.5): `hold_lists` with `format: 'csv'` and `'html'` parses with `HoldListsResult`; `locationCount` 27; `preview` length 5 with names in `holdLists` order; URL carries `format`; read-only annotations; unknown TLC → `isError` with `code: 'NOT_FOUND'`; an invalid format rejected by the input schema. `packages/mcp-server/src/server.test.ts`: the tool-list assertion already compares with `TOOL_NAMES`; its title updates to "eight tools" (RA-R6.6).
- `apps/web/e2e/flow-a.spec.ts` (RA-R9.6): 5 `Export files` items including the hold lists card; download `Download printable hold lists` and assert the file contains `HOLD_HEADING`; the existing CSV/XLSX/template/EPCIS checks unchanged (RA-R9.8).
- `apps/web/e2e/a11y.spec.ts` (RA-R9.7): a workspace case with the Pull_Table loaded and the Exorcise run finished reports no serious or critical axe violation in both themes.

### Why some criteria have no property

RA-R10.1 (dependencies), RA-R6.7 / RA-R10.2 (docs, golden), RA-R7.5 / RA-R8.6 (tokens) are review and existing-test items: the `package.json` diff adds no dependency, `golden.test.ts` keeps passing, and the component diffs add no colour literal. RA-R5 route wiring, RA-R6 MCP wiring and RA-R7/RA-R8 UI behaviour have fixed behaviour per input class, so example, edge and e2e tests cover them. The UI token and theme rules are verified by the a11y and theme e2e suites plus review.
