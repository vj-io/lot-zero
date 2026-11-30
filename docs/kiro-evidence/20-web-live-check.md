# 20 · Live web check of https://lot-zero.onrender.com

- Run: 2026-11-30, 08:39 to 08:47 UTC (Kiro Web session, headless Chrome through Playwright MCP, viewport 1280×800, no login).
- Role: a first-time judge following the demo path. Each step was done once. No call to `/api/demo/reset`. No HTTP 429 was seen, so no retry was needed.
- Golden file: `fixtures/golden/scenario-0412.json` (unchanged).
- Cold start: **not observed.** Before opening the browser I ran one `curl` against `/` (HTTP 200 in 0.18 s), which would have woken an idle instance. The first browser load of `/` then took **719 ms** (HTTP 200, load event). The 120 s allowance was never needed.
- Screenshots: `docs/kiro-evidence/20-web-live-check/` (14 PNGs, viewport only). 02 to 04 are dark theme; 05 onward are light theme. `01-landing.png` was taken at the end of the run (after the theme switch, so it is the light theme), because the first attempt failed on a file-path error.

## Steps

| # | Step | URL | What I did | What I saw | Numbers | Result |
|---|------|-----|-----------|------------|---------|--------|
| 1 | Landing | `/` | Opened the page | Title "LOT ZERO". Headline "The FDA just called. You have 24 hours." Button "Start the Séance". Sample X12 856, fax and chat cards. Footer disclaimer "Demonstration software with synthetic data" | Load 719 ms, HTTP 200 | Pass (1 console error: `/favicon.ico` 404) |
| 2 | Start the Séance | `/seance` | Clicked "Start the Séance" | Workspace opened with TLC-ROM-0412 already traced. Doom Clock 24:00:00 then counting down. "Exorcise" disabled until the trace loaded | Navigation to `/seance` | Pass |
| 3 | Trace TLC-ROM-0412 | `/seance` | Waited for "Traced in …" | "TLC-ROM-0412 · Romaine, whole head". Marrow Field 4,200 lb, Coldharbour Cooling 4,200 lb, Hollow Creek Plant 1 "4,200 lb in · 4,824 lb out", Northgate DC 1,149 lb, Southmere DC 1,395 lb, 13 of 24 and 12 of 16 stores affected. Data gaps "In this trace (3)": missing shipment record (Coldharbour Cooling → Hollow Creek), missing cool record at Coldharbour, mass balance ev-04266 (1,734 lb out of 1,640 lb in). Source tags X12/CSV/FAX/CHAT per location | Traced in 189 ms on the server. 7 lots, 30 locations, 25 stores, 2,544 lb. 297 lots in the picker | Pass (matches golden, see below) |
| 4 | Exorcise | `/seance` | Clicked "Exorcise · Generate FDA export" | The click fired six downloads at once and the panel listed each file. Banner "Exorcised · Exported in 25.36 s" and "Server generation: 3.67 s for the slowest file". The Doom Clock froze at 23:59:35 | CSV 82 rows 19.8 KB; XLSX 82 rows 14.1 KB; template 82 rows 27.3 KB; EPCIS 72 events 62.1 KB; hold lists 27 locations | Pass (see downloads table; 25.36 s is slow for the headline feature) |
| 5 | Scope Shrink | `/seance` | Scrolled to the panel | "97% less food recalled". SKU and date-range recall 76,704 lb · 40 stores. Lot-level recall 2,544 lb · 25 stores | 76,704 lb / 40 stores vs 2,544 lb / 25 stores | Pass |
| 6 | Lights On | `/seance` | Clicked "Lights On" | Theme changed from dark (`data-theme=haunted`, body rgb(11,10,16)) to light (`lights`, body rgb(255,255,255)). `aria-pressed` went from false to true. The button label stays "Lights On" | Colours as given | Pass (label does not change, see problems) |
| 7 | Intake: X12 sample | `/seance/intake` | Clicked "X12 856 advance ship notice", then "Add 3 events to the trace" | Preview "856 advance ship notice · 3 events · 0 new lots · 0 new locations": ship events for TLC-CSK-0931 120 CA, TLC-GDK-0644 80 CA, TLC-SRM-0277 600 LB, ref ASN-HC-20261126-07. "997 acknowledgement: accepted", "draft, not sent". After confirm: "Added to this browser's session: 3 events, 0 new lots, 0 new locations" | `POST /api/ingest/x12` 200 | Pass |
| 8 | Intake: fax sample | `/seance/intake` | Clicked "Faxed cooling record", then "Confirm fields and add" | "Read by: Bundled sample extraction — no vision model configured". Document type Cooling record. One field below 0.8: Reference number 0.62. Other confidences 0.90 to 0.98. After confirm: 2 events, 0 new lots, 0 new locations (running total 5 events) | `POST /api/ingest/fax` 200, `POST /api/ingest/confirm` 200 | Pass |
| 9 | Intake: CSV sample | `/seance/intake` | Clicked "CSV store receiving log", then "Confirm mapping and add 6 rows" | Column mapping preselected for 9 columns, 6 data rows, preview shown. After confirm: 6 events, 1 new lot, 0 new locations. Running total: 11 events, 1 lot, 0 locations | `POST /api/ingest/csv` twice, both 200 | Pass |
| 10 | Trace again after intake | `/seance` | "See it on the map" | The numbers **changed** (browser-local data merged over the seed): see golden table. Data gaps "In this trace (9)": mass balance 1, missing key data element 6 (1 cool event, 5 receive events at Lantern Market #07, #07, #12, #19, #23), low-confidence record you added 2 (FAX 0.62) | 7 lots, 33 locations, 28 stores, 2,968 lb, scope 96%, 77,128 lb / 40 stores vs 2,968 lb / 28 stores | Pass (change is expected, see note) |
| 11 | Recall Radar | `/seance/radar` | Opened the page | "Live · openFDA", fetched 30 Nov 2026 08:43 UTC, reports since 31 Oct 2026, "Possible matches (0)". A separate "Sample data" card (Marrow Field Produce Co., F-SAMPLE-0001-2026, Class I, match score 1.00, "57 lots … open on the map") and "Other reports (38)" | 0 live matches, 1 sample match, 38 other reports | Pass |
| 12 | Ghost Crew | `/seance` | Clicked "Run the investigation" | Tracer, Scribe, Herald all "✓ Done" and "✓ Auditor agrees. Its own trace found the same 7 lots and 33 locations as the Tracer." Narrative "written by: template (no model key configured)". The crew used the browser's merged data, so the numbers match step 10, not the golden file | trace_lot 107 ms (engine 101.41 ms); list_data_gaps 60 gaps; CSV 92 rows; XLSX 92 rows; EPCIS 82 events; hold notice for 6 lots; scope 96.2% | Pass |
| 13 | Use with Kiro | `/kiro` | Opened the page | Install steps for the power, remote MCP URL `https://lot-zero.onrender.com/api/mcp`, the eight tools, Recall Warden section, "How Kiro built LOT ZERO" counts | 13 sessions, 57 spec-task sub-agents, 386 hook fires, 15 MCP tool calls, 5 specs, 190 ledger rows | Pass |
| 14 | About | `/about` | Opened the page | "How LOT ZERO works", four-step explanation, "Why 24 hours matters", "What is synthetic", "Built with Kiro" | – | Pass |
| 15 | MCP initialize | `POST /api/mcp` | curl with `Content-Type: application/json` and `Accept: application/json, text/event-stream` | `serverInfo` lotzero-mcp 0.1.0, protocolVersion 2025-03-26, tools capability | HTTP 200, 0.12 s | Pass |
| 16 | MCP tools/list | `POST /api/mcp` | `{"jsonrpc":"2.0","id":2,"method":"tools/list"}` | 8 tools: trace_lot, export_fda_sheet, export_epcis, openfda_search, ingest_edi, scope_shrink, list_data_gaps, hold_lists | HTTP 200, 0.30 s | Pass |
| 17 | MCP trace_lot | `POST /api/mcp` | `{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"trace_lot","arguments":{"tlc":"TLC-ROM-0412","direction":"both"}}}` (stateless server, no session id, plain JSON response; arguments from `packages/mcp-server/src/index.ts`: `tlc`, `direction` default `both`) | `isError` not set. `structuredContent`: rootTlc, direction both, 7 lots, 30 locations, 4 massBalance rows, truncated false | HTTP 200, 0.21 s, durationMs 69.29. This ran **after** the intake steps and still returned 30 locations, so the intake did not change server data | Pass |

## Golden comparison

"Live UI" is step 3 (before intake). "After intake" is step 10 in the same browser. Values marked "derived" are not a single field in the golden file.

| Field | Golden | Live UI (before intake) | Live UI (after intake) | Live MCP `trace_lot` |
|-------|--------|-------------------------|------------------------|----------------------|
| Patient zero TLC / product | TLC-ROM-0412 · Romaine, whole head | same | same | same |
| Patient zero source | loc-marrow-field | Marrow Field | Marrow Field | loc-marrow-field |
| Harvested lb / date | 4,200 lb / 2026-11-23 | 4,200 lb at Marrow Field; CSV harvest row 2026-11-23, 4200 LB | 4,200 lb | 4,200 lb at Marrow Field (locations[0].quantityLb) |
| Affected lots | 7 (CSK-0931, CSK-4390, GDK-0644, GDK-3089, ROM-0412, SRM-0277, SRM-5268) | 7, same codes | 7, same codes | 7, same codes |
| Affected DCs | Northgate DC, Southmere DC | same 2 | same 2 | same 2 (ids match) |
| Affected stores | 25 | 25 | **28** | 25 (ids match golden list) |
| Affected locations (derived: 1 farm + 1 cooler + 1 plant + 2 DC + 25 stores) | 30 | 30 | **33** | 30 |
| Pounds at affected stores (`receivedAtAffectedStores`) | 2,544 | 2,544 ("Pounds in lot-level scope") | **2,968** | 2,544 (sum of store `quantityLb`) |
| Finished lb produced (`affectedFinishedProduced`) | 4,824 | 4,824 (plant "out") | 4,824 | 4,824 (sum of `outputLb` of the 4 mass-balance rows) |
| Mass balance flagged | ev-04266, 1,640 in, 1,734 out | ev-04266, 1,640 in, 1,734 out | same | ev-04266, 1,640 in, 1,734 out, `flagged: true`; the other 3 rows not flagged |
| Orphan lot TLC-CSK-7731 | listed | not checked: not in the "In this trace" gaps; the "Elsewhere in the records (51)" list was not opened | not checked | not in `trace_lot` output; `list_data_gaps` not called |
| Event count 5,269 | 5,269 | not shown in the UI | not shown | not in `trace_lot` output |
| Scope shrink (not in golden) | – | 97%; 76,704 lb / 40 stores vs 2,544 lb / 25 stores | 96%; 77,128 lb / 40 stores vs 2,968 lb / 28 stores | not called |

**Did the numbers change after the intake?** Yes in the UI: stores 25 → 28, locations 30 → 33, lb 2,544 → 2,968, and the SKU-window recall 76,704 → 77,128 lb. The page text says confirmed records stay "in this browser for 24 hours" and are "merged over the seed records on every trace". The MCP call made after the intake still returned the golden numbers (30 locations, 25 stores, 2,544 lb), so the live tenant itself was not changed. The CSV sample added lot TLC-GDK-0999, which is outside this trace. The extra 3 stores are Lantern Market #07, #19 and #23.

## Downloads

Method: the browser fired all six downloads on one click (network requests 42 to 47 returned 200), but the headless browser did not hand the files to the sandbox. I therefore fetched the same six URLs with `curl` a few seconds later and read those copies. They are newer than the browser's copies (file-name timestamps differ by seconds), and none was committed. UI sizes come from the browser panel; "curl size" from the curl copy.

| Download | Button URL | File name (curl copy) | UI size | curl size | Content | Data rows | Result |
|----------|-----------|-----------------------|---------|-----------|---------|-----------|--------|
| FDA CSV | `/api/export/fda?tlc=TLC-ROM-0412&format=csv` | `lotzero_fda_TLC-ROM-0412_20261130T084049Z.csv` | 19.8 KB | 20,237 B | Header: `CTE,Traceability Lot Code,Lot Role,Product Description,Quantity,Unit of Measure,Event Date/Time,Event Location Description,Ship-From Location Description,Ship-To Location Description,TLC Source Location Description / Reference,Reference Document Type,Reference Document Number,Harvest / Cooling / Packing Date,Farm / Field Name,Record Source Format,Extraction Confidence`. By CTE: harvest 1, ship 33, receive 34, transform 14. By source: x12 43, csv 26, whatsapp 10, fax 3 | 82 (UI: 82) | Pass |
| FDA XLSX | `…&format=xlsx` | `lotzero_fda_TLC-ROM-0412_20261130T084049Z.xlsx` | 14.1 KB | 14,429 B | Sheets: "FDA Sortable Spreadsheet" (83 rows incl. header), "README" (8 rows) | 82 (UI: 82) | Pass |
| FDA template XLSX | `…&format=fda-template` | `lotzero_fda-template_TLC-ROM-0412_20261130T084049Z.xlsx` | 27.3 KB | 27,999 B | Sheets and row counts incl. header: Introduction 14, Harvesting 2, Cooling 1, Initial Packing 1, Shipping 34, Receiving 35, Transformation 15 | 1 + 0 + 0 + 33 + 34 + 14 = 82 (UI: 82). Cooling and Initial Packing tabs hold only a header row | Pass (empty tabs match the "no cool record" data gap) |
| EPCIS JSON-LD | `/api/export/epcis?tlc=TLC-ROM-0412` | `lotzero_epcis_TLC-ROM-0412_20261130T084050Z.jsonld` | 62.1 KB | 63,624 B | Keys: @context, type, schemaVersion, creationDate, epcisBody | 72 events (68 ObjectEvent, 4 TransformationEvent) (UI: 72) | Pass |
| Hold lists CSV | `/api/export/holds?tlc=TLC-ROM-0412&format=csv` | `lotzero_holds_TLC-ROM-0412_20261130T084051Z.csv` | not shown | 5,732 B | Header: `Location Type,Location Name,Location ID,Location GLN,Traceability Lot Code,Product Description,Quantity,Unit of Measure,Pounds,Received Date/Time,Ship-From Location,Reference Document Type,Reference Document Number,Root TLC` | 32 rows over 27 locations (UI: 27 locations) | Pass |
| Hold lists printable | `…holds?…&format=html` | `lotzero_holds_TLC-ROM-0412_20261130T084051Z.html` | not shown | 39,605 B | HTML document, `<title>Hold lists …`; 59 `<tr` tags (not examined further) | not counted separately | Pass |

All six returned HTTP 200 with a `Content-Disposition: attachment` header and the expected content type. curl times: 0.21 to 0.63 s each, against a browser-measured 25.36 s for the one click that requested all six. The browser panel reported server generation times of 100 ms (CSV), 1.70 s (XLSX), 3.67 s (template), 298 ms (EPCIS) and 187 ms (holds).

## Console errors and failed requests per page

App errors (this origin):

| Page | Console errors / warnings | Failed or HTTP 4xx/5xx requests |
|------|---------------------------|----------------------------------|
| `/` | 1 error: `Failed to load resource: 404 … /favicon.ico` | `GET /favicon.ico` → 404 |
| `/seance` (first visit, trace, exports, theme) | none new | none; all `/api/*` calls 200 |
| `/seance/intake` | none | none; the three samples and the four POSTs returned 200 |
| `/seance/radar` | none | none |
| `/seance` (Ghost Crew) | none | none seen in the console; I did not list the crew's own requests |
| `/kiro` | none | none |
| `/about` | none | none |
| `POST /api/mcp` ×3 | – | none |

Third-party hosts: every non-static request in the network lists went to lot-zero.onrender.com, and no failed third-party request showed up in the console. I did not list static requests, so a silent third-party font or asset request is not ruled out. The console log was read with `all: true` after the intake step and again on the last pages; the only entry in the whole session is the favicon 404.

## Problems a judge would notice (most serious first)

1. **Export takes 25.36 s in the browser** for one click (banner "Exported in 25.36 s"), against 2 to 4 s of server generation for the slowest file. The Doom Clock is meant to show how fast the export is. The six files run in parallel, and the slowest template took 3.67 s, so the extra time is likely queueing or slow cold paths on the free tier. The same six URLs took 0.2 to 0.6 s each by curl about 12 s later. Cause not confirmed.
2. **Post-intake numbers differ from the golden file in the UI and the Ghost Crew** (28 stores, 33 locations, 2,968 lb, crew CSV 92 rows, EPCIS 82 events). This is by design (browser-local data, 24 h, and a "Reset demo" button), but a judge who runs intake and then the Ghost Crew gets 92 rows, not 82. Nothing on the Exorcise panel says that the file includes uploaded records.
3. **Map is clipped in the default 1280×800 view**: the left farm nodes and the right store column touch or run past the card edges at the initial zoom (seen in `05-lights-on.png`, taken at the initial zoom). The viewport shows no fit-to-view.
4. **"Lights On" button keeps its label** after the switch (only `aria-pressed` changes), so a judge sees "Lights On" on a page that is already light.
5. **`/favicon.ico` returns 404** on every page. This is the only console error in the session.
6. **Fax sample low confidence (0.62 on Reference number) is easy to confirm without editing**, and the trace then lists two "Low-confidence record you added" gaps. This works as designed but the confirm button text does not mention the flagged field.
7. **Radar shows 0 live matches**; the only match is the bundled sample card. A judge may think the feed is broken, although the card is labelled "Sample data". Its "57 lots … open on the map" link goes to TLC-ROM-3284 first (the prefetched URL starts `?tlc=TLC-ROM-3284&lots=…`), not TLC-ROM-0412.
8. **Roman numerals run into headings in the text of `/kiro` and `/about`** ("IInstall the LOT ZERO power", "IIConnect any MCP client"); a screen reader may read them together. Visually they are separate.
9. **Wording**: `/about` says "seven feature specs" while `/kiro` lists 5 specs run by the spec workflow, one at 42 / 47 tasks (recall-action-pack). The two numbers count different things but a judge may ask.
10. Harvest block: the fax text says "Marrow Field, Block 7", while the FDA CSV harvest row says "Block 12" for the same lot. Seed data inconsistency, minor.
11. **Not tested**: the Chat intake panel, the hold-list HTML content, `list_data_gaps` and orphan lot TLC-CSK-7731, the event count 5,269, mobile viewports, and the Doom Clock behaviour after 24 h.
