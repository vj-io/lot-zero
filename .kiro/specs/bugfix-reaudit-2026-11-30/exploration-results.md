# Exploration and verification results (2026-11-30)

## Task 1: bug condition tests on the unfixed code

Method: the fixed sources (`holds.ts`, `scope.ts`, `template.ts`, `chat/confirm.ts`, `fax.ts`) were swapped for `git show HEAD:` copies, the new tests run, then the fixed sources restored.

| Test | Observed on unfixed code | Root cause |
|------|--------------------------|------------|
| BFR-R1 / RA-R2.2 two shipments, one receipt (`holds.test.ts`) | Elm Store line 10 CA, 100 lb, `via: 'receive'`, events `[p3]`; expected 16 CA, 160 lb, `receive_and_ship`, `[p2, p3]` | per-(location, TLC) choice, `holds.ts:60-63` |
| BFR-R1 / FX-R6 scopeShrink (`holds.test.ts`) | `lotLevel.lbs` 100, expected 160 | `received.get(s) ?? shipped.get(s)`, `scope.ts` |
| BFR-R1 / RA-R2.4 and unit cases (`holds.test.ts`) | unmatched ship dropped | same |
| BFR-R1 conservation property (`holds.pbt.test.ts`) | fails: the `dup` mask's unreceived shipments are missing | same |
| RA-R2.1/R2.2/R2.4 naive-model property against the rewritten `refHolds` | fails | same |
| Birch Store (`holds.test.ts`, existing case) | e11 (Cedar → Birch, no ref) not counted | same, see note 1 |
| BFR-R2 chat `tlc_source` (`confirm.test.ts`, `confirm.pbt.test.ts`) | `'Hollow Creek Plant 1'` / `'Ashgrove Farm'`; expected GLN | `confirm.ts:138` stored `location.name` |
| BFR-R2 chat → export (`apps/web/lib/server/chat-export.test.ts`) | column 11 `Hollow Creek Plant 1`, expected `Hollow Creek Plant 1 (GLN 0999900000017)`; template `src.name`/`src.ref` wrong | same |
| BFR-R2 fax `tlc_source` (`fax.test.ts`) | `'Marrow Field'`, expected the Marrow Field GLN (seed) or id (test dataset) | `fax.ts:241` stored `source.name` |
| BFR-R3 blank date KDE (`template.test.ts`, 6 cases) | blank value written; expected `11/03/2026` | `dated()` used `??` |

The preservation property (no partial receipt ⇒ `holdLists` equals `refHoldsLegacy`) passed on the unfixed code, as required.

## Measurement

`receipts.test.ts` (seed 412): every ship line to a DC or store is matched by a receive, so `countedLines` returns no ship line. Hold Lists, `scopeShrink` (2,544 lb) and `fixtures/golden` are unchanged; `golden.test.ts` passes. No `golden-change.md` is needed.

## Task 3.9 / 3.10: confirmation gate

No path merges unconfirmed data. Route tests show `/api/ingest/chat/demo` returns no `events`, `lots`, `locations` or `delta`; posting that pending extraction as-is to `/api/ingest/confirm` is refused (400, no events); only the explicit confirmed fields and lots create the Transformation. Telegram and WhatsApp return only `{ accepted }`, the inbox only `{ entries }`. The Playwright test reads `lotzero.session.v1` before and after Confirm: the card's TLCs appear only after Confirm, and the session's event ids equal the confirm response. No `gate-findings.md` is needed.

## Notes and deviations

1. **Extra assertion changed beyond requirements 3.12.** `holds.test.ts` "RA-R2.2 / RA-R2.6: a mixed-unit list … the ship to it is not counted" asserted the old rule: e11 ships 1 CA of FIN-1 from Cedar Store to Birch Store with no reference number, and Birch's receives come from Mirefield Plant on ASN-2, so no receive matches e11. Under BFR-R1 it is a shipment with no receipt and is counted: Birch CA line 41 CA, 369 lb, `receive_and_ship`, events `[e9, e11]`; totals 374 lb. The assertion was changed to these values (not removed), with a comment.
2. **Generator `dup` copies keep the original event time** (id `${id}-dup`, ref `${ref}-B`) instead of one minute later; ordering is decided by event id on ties, so the copied ship is the later one. Partial receipts are still generated (positive control > 0).
3. **`chat-intake/design.md:302`** now reads `location.gln ?? location.id`; the code uses `location.gln || location.id` (an empty GLN falls back to the id, as this spec's design chose). Behaviour is the same for every seed and Zod-valid location with a GLN; only an empty-string GLN differs.
