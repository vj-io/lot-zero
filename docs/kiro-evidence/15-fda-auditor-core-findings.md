# Kiro session 15 — fda-auditor audit of the core (2026-11-30)

Read-only custom agent `fda-auditor` (`.kiro/agents/fda-auditor.json`: tools `read` and `@lotzero`, every write denied), kiro-cli 3.7.1, v3 engine, `--agent fda-auditor`, headless. MCP bundle built first (`pnpm --filter @lotzero/mcp-server build`). Raw transcript: `sessions/15-fda-auditor-core.jsonl.gz` (session `sess_3a2f6857-3cf2-48fb-a53d-0b9fb17d75e3`).

From the transcript:

- Credits (`meteringUsage`, `"type":"metadata"` line): **15.43**. Turn duration 582,104 ms. Run status `success`, stop reason `end_turn`.
- Hook fired: `fsma-vocab-inject` (UserPromptSubmit, `askAgent`, status `completed`).
- Tool calls: 31 file reads, 4 tool-schema loads, and 33 live `@lotzero` MCP calls: `ingest_edi` 21 (18 returned results, 3 returned the expected tool errors: whitespace input, LF segment terminator, missing HL parent), `trace_lot` 6 (1 expected error: unknown TLC), `scope_shrink` 3 (1 expected error: unknown TLC), `list_data_gaps` 3. The agent's own count in its report ("about 30", `ingest_edi` 22) is approximate; the numbers here are counted from the transcript.
- Files written by the agent: none (`git status` clean after the run).

## Prompt (verbatim)

```text
Audit the core of LOT ZERO, the part the earlier audits did not cover. Earlier audits (docs/kiro-evidence/01-fda-auditor-findings.md, docs/kiro-evidence/10-fda-auditor-reaudit.md) looked at the export path; do not repeat their findings. This audit covers:

1. The X12 856 (ASN) and 850 (PO) parser and its mapping to canonical events: packages/x12/src (delimiters.ts, envelope.ts, asn856.ts, po850.ts, canonical.ts, index.ts, serialize.ts, common.ts, types.ts). Requirements: .kiro/specs/edi-ingest/requirements.md (EDI-R1..EDI-R6), steering .kiro/steering/edi-x12.md.
2. The CSV mapper and the fax and chat ingest that turn uploads into events: packages/ingest/src (csv.ts, fax.ts, common.ts, chat/). Requirements: .kiro/specs/fax-ingest/requirements.md (FAX-R1..FAX-R5), .kiro/specs/chat-intake/requirements.md (CHAT-).
3. The trace engine's mass balance and data gaps: packages/trace/src (index.ts, gaps.ts). Requirements: .kiro/specs/trace-engine/requirements.md (TE-R1..TE-R8).
4. The MCP tool contracts: packages/mcp-server/src/index.ts (input and output schemas, caps, error paths, what each tool description promises). Requirements: the EDI-R6, TE- and FX- requirements the tools serve, and .kiro/specs/ghost-crew-agents/requirements.md (GC-) where it describes the tools.

Judge everything against FSMA 204 as defined in .kiro/steering/fsma204-glossary.md (TLC, CTE, KDE, TLC Source, Transformation) and against the EARS requirements above.

Run real calls through the @lotzero MCP tools, not only code reading:
- ingest_edi on the exact content of samples/asn_856_synthetic.edi (read the file and pass its text), and compare the events with the file: every LIN/SN1/REF*LT lot, quantity, unit, ship-from and ship-to GLN, BSN reference and date.
- ingest_edi on edge cases you build from that sample by hand: different delimiters declared in ISA (element, sub-element, segment terminator), CRLF or newline after each segment, SE01 or CTT wrong, a missing REF*LT, a lot repeated on two items, quantity 0, a decimal quantity, a unit other than CA or LB, an HL parent that does not exist, two ST sets in one interchange, an unknown segment, a ship-to GLN not in the dataset, and an 850 PO (build a small valid one per edi-x12.md).
- trace_lot, list_data_gaps and scope_shrink on the seed for TLC-ROM-0412 and for at least one other lot, and check the mass balance rows and data gaps against the events trace_lot returns (pounds in, pounds out, tolerance, unknown pounds).
- Every tool's error path: an unknown TLC, an empty or oversized input where the schema allows it, and whatever the description promises on failure.
There is no MCP tool for CSV or fax ingest; review those from the code and their tests, and say so.

Report findings as a numbered list. For each finding give:
- severity (high, medium, low),
- the requirement ID it breaks (e.g. EDI-R1.2, TE-R5, FAX-R3, CHAT-R9, FX-R1),
- evidence: the file path and line number with the quoted source line, and, where an MCP call shows it, the exact tool input and the relevant part of the output,
- CONFIRMED if an MCP call reproduced it, or CODE-ONLY if you found it by reading code,
- whether the input that triggers it is realistic (a real trading partner or user could send it) or contrived,
- the fix you would make.
Then list what you checked and found clean. If you find nothing in an area, say so plainly. Do not invent findings; a short list of real defects is better than a long list of speculative ones.

Constraints: you are read-only; do not try to write any file. fixtures/golden/ must never be changed. Do not use any kirocrew agent or tool; do the work yourself or with your own spec-task sub-agents. Your final message is the report; it will be saved verbatim to docs/kiro-evidence/15-fda-auditor-core-findings.md.
```

## Kiro's report (the agent's final message, unedited)

# Core audit: X12 ingest, CSV/fax/chat ingest, trace engine, MCP contracts

Scope: `packages/x12/src`, `packages/ingest/src`, `packages/trace/src` (`index.ts`, `gaps.ts`), and `packages/mcp-server/src/index.ts`, judged against the EDI-, FAX-, CHAT-, TE- and GC- requirements and the glossary.

**Method.** I made about 30 live `@lotzero` MCP calls: `ingest_edi` (22), `trace_lot` (6), `list_data_gaps` (3), `scope_shrink` (3). I read the code in the four areas above. I did not repeat the export-path findings from docs 01 and 10.

**Limits.**
- No MCP tool exists for CSV or fax ingest, so findings 8, 9, 14 and 15 are from code and tests only (CODE-ONLY).
- `_meta` is not visible through this client, so I could not read the `_meta.ack997` or `_meta.code` payloads.
- I did not send a 5 MiB payload.
- I did not read `apps/web` routes or the client append logic.
- Line numbers were counted from the file views and may be off by 1–2. MCP-server lines are marked "≈".

## Base inputs

**Sample comparison (no defects).** `ingest_edi` on the exact text of `samples/asn_856_synthetic.edi` gave three `ship` events:

| Lot | Quantity | Unit | Pounds |
|---|---|---|---|
| TLC-CSK-0931 | 120 | CA | 1080 |
| TLC-GDK-0644 | 80 | CA | 600 |
| TLC-SRM-0277 | 600 | LB | 600 |

All three events show:
- ship-from `loc-hollow-creek-plant-1` (GLN 0999900000017) and ship-to `loc-northgate-dc` (GLN 0999900000031); `newLocations` is empty, so both GLNs matched the dataset
- `ref_doc_number` ASN-HC-20261126-07, BOL, PO and carrier present
- event time `2026-11-26T07:15:00-08:00`
- HL-based ids 3, 4 and 5 and correct `rawRef` segment indexes
- no warnings and a draft 997 with status A

**Edge-case base "B".** For the edge cases I used a one-item variant of the sample:

```
ISA*00*          *00*          *ZZ*HOLLOWCREEK    *ZZ*NORTHGATEDC    *261126*0715*U*00401*000000412*0*T*>~
GS*SH*HOLLOWCREEK*NORTHGATEDC*20261126*0715*412*X*004010~
ST*856*0001~
BSN*00*ASN-T1*20261126*0715~
HL*1**S~
DTM*011*20261126*0715~
N1*SF*HOLLOW CREEK PLANT 1*UL*0999900000017~
N1*ST*NORTHGATE DC*UL*0999900000031~
HL*2*1*O~
PRF*PO-T1~
HL*3*2*I~
LIN*1*UP*099990004120~
SN1*1*120*CA~
REF*LT*TLC-CSK-0931~
CTT*3~
SE*14*0001~
GE*1*412~
IEA*1*000000412~
```

A newline follows every segment. "B−x" below means B with change x.

## Findings

### 1. High. TLC Source is always the ship-from GLN. Breaks the glossary TLC Source definition and EDI-R1.1. CONFIRMED. Realistic.
- **Evidence:** `packages/x12/src/canonical.ts:87`: `kdes.tlc_source = from.gln ?? from.id;`
- **Tool input:** B with `N1*SF*NORTHGATE DC*UL*0999900000031` and `N1*ST*UNKNOWN STORE*UL*0999900099999`, `SN1*1*40*CA`, lot `TLC-CSK-0931`.
- **Output:** `kdes.tlc_source:"0999900000031"` (Northgate DC).
- **Why it is wrong:** `trace_lot` reports TLC-CSK-0931 with `sourceLocationId: loc-hollow-creek-plant-1`. The TLC was assigned at the plant; the DC only re-shipped it. Any DC-to-store or distributor ASN, which is the usual recall path, records the wrong TLC Source.
- **Fix:** resolve `tlc_source` from the lot's `sourceLocationId` when the lot exists. Use ship-from only when the lot is new and the sender is plausibly the assigner. Otherwise leave it empty so `missing_kde` reports it. The fax path already does this (`fax.ts:240-242`).

### 2. High. Hardcoded `-08:00` offset for every X12, CSV, fax and chat time. Breaks product rule 4 and EDI-R1.1 (ship date from DTM*011). CONFIRMED. Realistic.
- **Evidence:** `canonical.ts:17`: `const OFFSET = '-08:00'; // the demo timeline is Pacific standard time`. Also `packages/ingest/src/common.ts:5`: `export const TZ_OFFSET = '-08:00';`, and `chat/time.ts` (`OFFSET_SECONDS = 8 * 3600`).
- **Tool input:** B with date 20260715 and `DTM*011*20260715*0715*ET`.
- **Output:** `eventTime:"2026-07-15T07:15:00-08:00"`. July is PDT (-07:00), and DTM04 `ET` is ignored. A partner in any other zone is mislabelled by 1–3 hours, enough to move the date near midnight.
- **Fix:** read DTM04 (time code). Take the offset from a per-tenant or per-partner setting. Emit date-only when no offset is known, rather than inventing one.

### 3. Medium. Event ids lack the sender (X12) and the destination (fax), so distinct shipments get the same id. Breaks EDI-R5.2 and TE-R2 scope completeness. CONFIRMED for id equality; effect depends on client dedupe, which I did not read. Realistic.
- **Evidence:** `canonical.ts:89`: `` id: `x12:${ic.controlNumber}:${asn.shipmentNumber}:${item.hlId}` ``. `fax.ts:250`: `` id: `evt-fax-${sha256Hex(`${tlc}|${cteType}|${eventTime}|${locationId}|${suffix}`)` ``.
- **Tool input:** a second sender, `ZZ*OTHERSUPPLIER`, with ISA13 `000000412`, BSN02 `ASN-HC-20261126-07`, lot `TLC-OTH-0001`.
- **Output:** id `x12:000000412:ASN-HC-20261126-07:3`, the same id as the sample's CSK-0931 event.
- **Why it matters:**
  - ISA13 and BSN02 restart per partner, so collisions between partners are common.
  - `mergeDataset` drops any session event whose id matches a seed id (`core/src/session.ts:47`). It does not dedupe session against session. Whether the second event survives depends on the client's id-based dedupe (EDI-R5.2).
  - The fax id omits `toLocationId`. A lot shipped the same day from one origin to two destinations gets one id, so one store can vanish.
- **Fix:** include sender and receiver ISA ids (and GS control) in the X12 id. Include `toLocationId` and quantity in the fax and chat ids.

### 4. Medium. ASN events carry no product description or GTIN. Breaks the ship KDE "product" (glossary) and EDI-R5.1. CONFIRMED on the event payload; the downstream effect is CODE-ONLY. Realistic.
- **Evidence:** `canonical.ts:82-83`: the `EventLot` has only tlc, role, quantity, uom and quantityLb. The kdes have no description or GTIN. `AsnItem.description` and `productIds` are parsed (`asn856.ts:175+`) and then dropped. `AsnEvents` returns no lots.
- **Tool input:** B with lot `TLC-XXX-0001`, GTIN `099990009999`.
- **Output:** an event with no product information anywhere; only an `UNKNOWN_PRODUCT` warning. `buildGraph` (`trace/index.ts:62-67`) will name the lot "Unknown (orphan)".
- **Impact:** every inbound supplier lot not already in the master has no product description in the FDA rows, although the ASN printed one.
- **Fix:** return a `newLots` entry (productName from PID, gtin, sku if matched) from `asnToEvents`, or add `product_description` and `gtin` KDEs.

### 5. Medium. Pounds silently become 0 when a unit or product weight is unknown, and nothing flags the affected locations. Breaks TE-R2.2. CONFIRMED (X12 side); the trace side is CODE-ONLY. Realistic.
- **Evidence:**
  - `trace/index.ts:169`: `const lbOf = (e, tlc) => e.lots.reduce((s, l) => (l.tlc === tlc ? s + (l.quantityLb ?? 0) : s), 0)`.
  - `csv.ts:131-133`: a failed `toPounds` silently omits `quantityLb`, with no row warning.
  - `fax.ts:230-232`: same.
  - `gaps.ts` reports unknown pounds only for transform events (the `mass_balance_unknown` kind). Ship and receive events lacking pounds produce no gap.
- **Tool inputs:** B−x with `SN1*5*10*CA` and GTIN `099990009999`, and `SN1*3*5*PL`.
- **Output:** events with no `quantityLb`; warnings `UNKNOWN_PRODUCT`, `UNIT_NOT_CONVERTIBLE` ("Unknown unit of measure "PL"") and `UNIT_NOT_CONVERTIBLE` ("No case weight for this product; cannot convert CA to LB").
- **Impact:** a receiving CSV with `CA` rows for products not in the master has a CSV `quantityLb` of nothing and a trace of 0 lb at every store. Location pounds then under-report, with no flag.
- **Fix:**
  - Add `unknownLbTlcs` to `TraceLocation` so the UI and tools can say "pounds unknown".
  - Add a `missing_quantity_lb` gap kind.
  - Return a CSV row warning for missing pounds.

### 6. Medium. Lot-bearing data is dropped with a generic warning. Breaks EDI-R1.1 and EDI-R3.4. CONFIRMED. Realistic (pallet-level lots and multi-lot lines occur).
- **Evidence:** `asn856.ts:167-168`: only the first `REF*LT` of an item is read and every later one goes to `skip(s)`. `asn856.ts:140`: segments under `P` (pack) and other levels are skipped.
- **Case (a):** B plus a second `REF*LT*TLC-CSK-0932~` in the item (`SE*16`).
  - **Output:** one event for CSK-0931; the second lot appears only as `UNKNOWN_SEGMENT "Unrecognised REF segment preserved, not mapped"`.
- **Case (b):** `HL*3*2*P`, `MAN*GM*…`, `REF*LT*TLC-CSK-0931`, then `HL*4*3*I` with `LIN`/`SN1` (`SE*16`, `CTT*4`).
  - **Output:** `events: []`; warnings are `UNKNOWN_SEGMENT` ×2 and `MISSING_LOT`; draft 997 status E.
- **Impact:** the whole shipment can vanish from scope. The message does not say a lot code was lost.
- **Fix:** emit one event per `REF*LT`, splitting the SN1 quantity only when it is stated per lot. Inherit a lot from the ancestor P loop. Use a dedicated warning code for a dropped lot, and set the 997 to R when no events result.

### 7. Medium. A second ST set or second shipment loop is not mapped. Breaks EDI-R1.1 (one event per item-level lot) and EDI-R3.4. CONFIRMED. Realistic (consolidated interchanges, one ST per PO).
- **Evidence:** `x12/src/index.ts:63,68`: `const [tx, ...extra] = transactions;` then an `EXTRA_TRANSACTION_SET` warning. `asn856.ts:80`: "only the first is mapped" for extra `HL*S`.
- **Tool input:** B with a second `ST*856*0002` containing lot `TLC-GDK-0644`, 80 CA, `SE*14*0002`, `GE*2*412`.
- **Output:** one event; warning `EXTRA_TRANSACTION_SET` ("ST*856 ignored"); draft 997 `AK5*R` for set 2 and `AK9*P*2*2*1`. The partner is told the set was rejected, but the lots are absent from the trace.
- **Fix:** map every 856 set and every S loop. Event ids need the ST control number (see finding 3).

### 8. Medium. Ship-to or ship-from that is not a 13-digit N104 drops the whole ASN, and DUNS+4 is read as a GLN. Breaks EDI-R1.1. CONFIRMED. Realistic.
- **Evidence:** `canonical.ts:39`: `` const glnOf = (p) => (p.id && /^\d{13}$/.test(p.id) ? p.id : undefined) `` ignores N103. `canonical.ts:54-56`: `NO_GLN` returns undefined; `canonical.ts:68`: no events.
- **Case (a):** B with `N1*ST*NORTHGATE DC*1*123456789` (DUNS).
  - **Output:** `events: []`, warning `NO_GLN`, 997 status E ("accepted with errors") although nothing was ingested.
- **Case (b):** B with `N1*ST*SOME PLANT*9*1234567890123` (qualifier 9 = DUNS+4).
  - **Output:** new location `loc-gln-1234567890123`, a made-up "GLN". It never matches a real location and a real location is never linked.
- **Fix:** check N103 (`UL` for a GLN). Fall back to a name or alias match for other qualifiers. Return 997 R when no events result.

### 9. Medium. CSV events never set `tlc_source`. Breaks the glossary receive and ship KDE table and gap consistency. CODE-ONLY. Realistic.
- **Evidence:** `csv.ts:136`: `` const kdes = docNumber ? { ref_doc_type: ..., ref_doc_number: docNumber } : {} ``. `REQUIRED_FIELDS` has no `refDocNumber`. `gaps.ts:16-17` requires `tlc_source` for ship and receive.
- **Impact:** every CSV receive or ship row yields a `missing_kde` gap, and the TLC Source column is empty. The lot's `sourceLocationId` is available (see `fax.ts:240-242`).
- **Fix:** set `tlc_source` from the existing lot's source location. State that CSV `refDocNumber` is optional in the UI.

### 10. Medium. Fax cooling records never produce the `harvest_location` KDE. Breaks the glossary cool KDEs. CODE-ONLY. Realistic.
- **Evidence:** `fax.ts:275`: `build('cool', 'cool', …, { ...kdes, ...(cooling_date) })`. `kdes` has `harvest_date`, `field_name` and `tlc_source` only (`fax.ts:238-242`). `gaps.ts:14`: `cool: ['cooling_date','harvest_location']`.
- **Impact:** every confirmed cooling record raises a `missing_kde` gap. The "Farm / Field Name" column for cool rows is empty.
- **Fix:** set `harvest_location` from `fieldName` or `fromLocation`.

### 11. Medium. `list_data_gaps` returns `count: 0` for an unknown `partnerId`. Breaks the tool contract and GC-R2.1 (agent output must come from tool results). CONFIRMED. Realistic.
- **Evidence:** `gaps.ts:154`: `if (!partner) return [];`. MCP handler ≈ line 332.
- **Tool input:** `{"partnerId":"tp-does-not-exist"}`.
- **Output:** `{"count":0,"gaps":[]}`, identical to a clean partner. A typo reads as "no gaps" in a food-safety claim.
- **Fix:** return `fail('NOT_FOUND', …)` for an unknown partner id.

### 12. Medium. `locationsFor` takes the maximum per lot per location, which under-counts multiple deliveries. Breaks TE-R2.2. CODE-ONLY. Realistic.
- **Evidence:** `trace/index.ts:194`: `a.lbByLot.set(t, Math.max(a.lbByLot.get(t) ?? 0, lbOf(e, t)));`. The doc comment (lines 171-180) justifies it only for harvest + ship at a farm.
- **Impact:** a lot received at a store in two deliveries (18 + 36 lb) shows 36. The seed has one delivery per lot per location, so the seed totals all reconcile and hide this.
- **Fix:** sum within a CTE type and take the maximum across types, or sum receives and sum ships, and show the larger.

### 13. Low. Zero quantity is accepted as a real shipment. Breaks EDI-R1.1. CONFIRMED. Realistic (cancelled lines).
- **Evidence:** `x12/src/common.ts` `parseQty` accepts `0`; `ingest/common.ts:83-84` accepts `n >= 0`.
- **Tool input:** B−x with `SN1*1*0*CA`.
- **Output:** event `quantity:0,"quantityLb":0`, status A, no warning. It would flag the destination as reached.
- **Fix:** warn and emit no event for quantity 0.

### 14. Low. Event time is partly invented, or lost, in several parsers. Breaks EDI-R1.1 (event time from DTM*011). CONFIRMED (X12), CODE-ONLY (CSV).
- **X12:**
  - `canonical.ts:66`: `x12DateTime(shipDate ?? asn.date, shipTime ?? asn.time)`.
  - The sample's DTM*011 has a date only. Its event time `07:15` comes from BSN04, the creation time.
  - With no DTM*011 at all, B−DTM gave `rawRef …#seg12`, event date from BSN, and no warning.
- **CSV:** `ingest/common.ts:72`: an unparseable time such as `07:15 PM` is silently replaced by 00:00.
- **Fix:** warn when the time or date is not from DTM*011. Reject unparseable times.

### 15. Low. CSV header heuristics take the first header that claims a field and ignore the CTE. Breaks FAX-R3.1. CODE-ONLY. Realistic, mitigated by the FAX-R3.2 preview.
- **Evidence:** `csv.ts:51` lists both `shipdate` and `daterecvd` under `eventDate`; `csv.ts:68`: `if (f && mapping[f] === undefined) mapping[f] = h;`. `csv.ts:41` collapses duplicate headers (the last column wins).
- **Impact:** a receiving log with "Date Shipped" before "Date Received" dates receives by ship date.
- **Fix:** prefer headers that match the CTE. Flag ambiguous or duplicate headers.

### 16. Low. ASN party types are guessed. Breaks the glossary and map tiers. CONFIRMED.
- **Evidence:** `canonical.ts:64-65`: ship-from is always `processor`, ship-to always `dc`.
- **Tool input:** `N1*ST*UNKNOWN STORE*UL*0999900099999`.
- **Output:** `newLocations:[{"id":"loc-gln-0999900099999","name":"UNKNOWN STORE","type":"dc"}]`. A farm, cooler or store is tiered as a processor or DC.
- **Fix:** use a neutral type (`unknown`) until confirmed.

### 17. Low. A fax batch card with no input lots creates a Transformation that cannot be traced back. Breaks the glossary Transformation definition and TE-R3.2. CODE-ONLY. Realistic.
- **Evidence:** `fax.ts:298-299`: `ctx.cteChoice === 'transform' ? [{ ...base, role: 'output' }] : [base]` with the warning "Transformation recorded with the output lot only". `trace/index.ts:244`: `flagged: outputLb > inputLb * (1 + tolerance)`.
- **Impact:** the event has no input to link genealogy, so the lot has no backward trace. With 0 input pounds it also trips `mass_balance` ("produced N lb from 0 lb of inputs"), which hides the missing data behind a mass-gain message. The chat path correctly refuses this (`chat/confirm.ts`, CHAT-R9.6).
- **Fix:** have the fax path refuse a transform without inputs. Give `massBalanceRow` an `unknown` status when there are no input lines.

### 18. Low. `ingest_edi` size limit and error-path wording. Breaks EDI-R6.2, CODE-ONLY.
- **Evidence:** MCP ≈ line 108: `const MAX_EDI_CHARS = 5 * 1024 * 1024;`, applied via `z.string().max()`. That is 5 M characters, not 5 MB; UTF-8 can reach 4× that.
- **Also:** the description promises "the rejecting draft 997 in `_meta.ack997`". Per the schema comment, no draft is produced when the interchange cannot be addressed (ISA too short, bad delimiters). I could not read `_meta` through this client.
- **Fix:** check byte length. Say in the description that `ack997` can be absent.

### 19. Low. An ISA whose segment terminator is a line feed is rejected. Breaks EDI-R1.2 and the steering note (terminator may be any character at index 105). CONFIRMED. Rare.
- **Evidence:** `delimiters.ts:26`: `/^[\x21-\x7e]$/` rejects `\n` as a delimiter.
- **Tool input:** B with no `~`, every segment ending in `\n`.
- **Output:** `BAD_DELIMITERS at segment 0: ISA delimiters must be single printable non-alphanumeric characters`.
- **Fix:** allow LF as terminator, or document the limitation.

### 20. Low. A location the dataset does not hold is dropped silently from the trace. Breaks TE-R2.2. CODE-ONLY. Contrived (needs an incomplete session).
- **Evidence:** `trace/index.ts:209`: `if (!l) continue; // an event points at a location the dataset does not have; nothing to draw`. No flag, and `dataGaps` falls back to "an unknown location" text.
- **Fix:** add an `unresolvedLocationIds` list to the trace result and a gap kind.

### 21. Low. Chat records are labelled `sourceFormat = 'whatsapp'` for Telegram and simulated messages. Breaks accuracy of the Record Source Format column. CODE-ONLY. Spec-sanctioned (CHAT-R9.7 and A2).
- **Evidence:** `chat/confirm.ts`: `sourceFormat: 'whatsapp'`.
- **Fix:** add `telegram` and `chat` to `SOURCE_FORMATS`.

## Checked and found clean

**X12 parser and canonical mapping**
- ISA fixed-width delimiter read and the position check.
- Custom delimiters: element `|`, component `^`, terminator `!` parsed correctly, and the 997 mirrors them.
- LF and CRLF after each segment.
- HL tree built from parent ids; a missing parent is rejected as `HL_PARENT_MISSING at segment 10: HL 3 names parent 9`, cycles and duplicate ids are rejected, and a lot repeated on two items gives two events.
- SE and CTT mismatches give `SE_COUNT_MISMATCH` and `CTT_COUNT_MISMATCH` warnings with status E.
- A missing `REF*LT` gives `MISSING_LOT` and no event (EDI-R3.2).
- An unknown segment is preserved as a warning (EDI-R3.4).
- Decimal `12.5 CA` gives 93.75 lb; `KG` converts to lb.
- An unknown unit (`PL`) warns without throwing.
- A `ship-to` GLN not in the dataset creates a location with the right id, and `newLocations` is empty when there are no events.

**850**
- A valid 850 gives `kind:850`, `events: []`, and the PO number, date and lines as a reference document (EDI-R4.1).
- Whitespace-only input gives `ISA_TOO_SHORT`.

**Trace engine and data gaps**
- A back, forward or both trace of TLC-ROM-0412 reconciles.
  - Mass-balance rows (ev-04266, 04274, 04458, 04475): output sums to 4824 lb, which equals the Hollow Creek `outputLb`.
  - ev-04266 (1640 in, 1734 out) is flagged, and the same event appears as `mass_balance` in `list_data_gaps`. The other rows are losses and are not flagged.
  - Location `inputLb` (4200) intentionally counts traced lots only (BFA-R5), against row inputs summing to 5240.
- Store pounds from `scope_shrink` for ROM-0412 (2544 lb, 25 stores) equal the sum of the 25 store rows from `trace_lot`. The GDK-3089 figure (810 lb, 7 stores) equals its seven store rows. The shrink percentage is correct.
- DC totals reconcile with store totals for CSK-4390 (405 + 585 = 990, which equals the sum of its 15 store rows).
- The carrot lot TLC-CAR-2991 forward trace shows a loss (4020 in, 3532.5 out) and is not flagged.
- Backward trace of GDK-3089 finds all inputs (CAR-2506, GRL-8268, ROM-0412).
- The orphan lot TLC-CSK-7731 returns `isOrphan:true` (TE-R4.1).
- An unknown TLC returns an error, not an empty success, from both `trace_lot` and `scope_shrink` (TE-R4.2).
- The `unknown` mass-balance status was not exercised by the seed (no seed row has missing pounds).
- BFS visits each lot once, with a depth cap of 64 (TE-R5).
- The `trace_runs` row in TE-R6.2 does not apply (no runtime database per tech.md).

**Chat ingest**
- The batch-card parser is total and never throws; CHAT-R3.4 confidence values are applied.
- `confirm.ts` refuses a Transformation with no inputs and an Initial pack with inputs, refuses an output TLC already assigned (CHAT-R9.9), and makes ids content-derived so repeat confirms are idempotent.
- Photo and webhook paths were not exercised.

**Agents and model scope**
- Model output is untrusted and validated by Zod. Fax and chat results are pending until a human confirms (FAX-R1.3). `SampleProvider` is labelled and keyed to a SHA-256 of one file.
- No MCP tool calls a model. Scope comes only from `trace` (GC-R2.1).
- The `ingest_edi` warning cap (100) with `warningCount` works.

I created and changed no files.

---

## What the orchestrator checked (Claude Code, not Kiro)

1. **Citations.** Every file:line the report quotes was re-resolved with `grep -n` / `cat -n` on the worktree at base `bd63952f`. All quoted lines are where the report says, including the ones it marked "may be off by 1–2" (`fax.ts:240`, `:250`, `:275`, `:298`; `mcp-server/src/index.ts:108`; `chat/confirm.ts:139`; `chat/time.ts:4`).
2. **Independent reproduction.** A scratch script (not committed) called the real package code directly on the seed dataset (`getSeedDataset()`), with no MCP in between. It reproduced every finding it exercised; the CODE-ONLY findings 9, 10, 12, 14 (CSV), 15 and 17 are therefore CONFIRMED as well. Output, verbatim:

```text
F1 tlc_source: 0999900000031
F1 lot source GLN: 0999900000017
F3 ids: ["x12:000000412:ASN-T1:3","x12:000000412:ASN-T1:3",true]
F6a events: ["TLC-CSK-0931"]
F6a warnings: ["UNKNOWN_SEGMENT"]
F6b events: 0
F6b warnings: ["UNKNOWN_SEGMENT","UNKNOWN_SEGMENT","MISSING_LOT"]
F8 newLocations: ["loc-gln-1234567890123"]
F13 events: [[0,0]]
F11 gaps for unknown partner: 0
CSV row: {"tlc":"TLC-CSK-4390","time":"2026-11-05T00:00:00-08:00","quantityLb":90,"tlc_source":"absent"}
CSV row: {"tlc":"TLC-NEW-0001","time":"2026-11-05T19:15:00-08:00","quantityLb":"absent","tlc_source":"absent"}
F15 duplicate header: first Lot column A-1, event tlc: B-2
F15 receive log eventDate header: Date Shipped
F10 cool kdes: {"harvest_date":"2026-11-02","field_name":"Block 7","tlc_source":"0999900000121","cooling_date":"2026-11-03"}
F10 gaps on fax cool event: ["cool event evt-fax-ad4bbc54a5b685e3 at Coldharbour Cooling is missing harvest_location"]
F3 fax ship ids (two destinations): ["evt-fax-c334c82197671609","evt-fax-c334c82197671609"]
F17 transform lots: ["output"]
F17 mass balance row: {"eventId":"evt-fax-600d8ad833ecde95","eventTime":"2026-11-04T00:00:00-08:00","locationId":"loc-hollow-creek-plant-1","inputLb":0,"outputLb":500,"flagged":true}
F12 store lb one delivery / two deliveries: [54,54,"receive lines lb",[54]]
```

   The CSV rows: the first row's time column was `07:15 PM` (stored as 00:00); the second row's product is not in the master (no pounds, no warning); neither row has `tlc_source`. F12 adds a second, identical 54 lb receipt of TLC-CSK-4390 at the same store; the store still shows 54 lb.
3. **Effect of an id collision (finding 3).** The report could not see the client. `apps/web/lib/ui/session.ts:83` (`appendDelta`) de-duplicates by event id, and `packages/core/src/session.ts:46` drops session events whose id matches a seed event. A colliding id therefore drops the second shipment silently, so finding 3 is a real loss of a shipment, not only an equal string.
4. **Finding 4 is narrower than reported.** The agent did not read `apps/web`. The upload route `apps/web/app/api/ingest/x12/route.ts:72-87` already creates an orphan lot for every new TLC with `productName: product?.name ?? item.description` and the matched GTIN, so the PID description reaches the record on the real ingest path. What remains is that the MCP `ingest_edi` preview returns no `lots`, and an unmatched ASN GTIN is not kept.
5. **No golden impact expected from ids.** `fixtures/golden/` holds no `x12:`, `evt-fax-` or `evt-csv-` ids (`grep -rl`), and no test hard-codes an `x12:` id.

## Disposition (after session 16)

The orchestrator sorted the 21 findings for the session 16 bugfix spec (`.kiro/specs/bugfix-core-audit-2026-11-30`, evidence `16-bugfix-core-audit.md`):

| Finding | Status | Where |
|---|---|---|
| 1 TLC Source from ship-from | fixed | BFC-R1 |
| 3 id collisions (X12 sender, fax destination) | fixed | BFC-R2 |
| 6 pack-loop lot lost, extra REF*LT | fixed | BFC-R3 |
| 8 N103 ignored, DUNS+4 read as GLN | fixed (also AK5 R for an unmappable set, NO_GLN and BAD_DATE) | BFC-R4 |
| 9 CSV `tlc_source` | fixed | BFC-R5 |
| 10 fax cool `harvest_location` | fixed | BFC-R6 |
| 11 unknown partner reads as "no gaps" | fixed for the MCP tool and `/api/gaps`; `dataGaps()` itself still returns `[]` (known limitation) | BFC-R7 |
| 12 location pounds take the max of one event | fixed in TypeScript; the SQL in `supabase/migrations` keeps the old rule (known limitation) | BFC-R8 |
| 13 zero quantity | fixed | BFC-R9 |
| 14 CSV time silently 00:00 | fixed (X12 part: known limitation) | BFC-R10 |
| 15 CSV mapping ignores CTE, duplicate headers | fixed | BFC-R11 |
| 17 transform without inputs flagged as a gain | fixed | BFC-R12 |
| 2, 4 (narrowed, see above), 5, 7, 16, 18, 19, 20, 21 | known limitations, no code change | spec "Known limitations" |
