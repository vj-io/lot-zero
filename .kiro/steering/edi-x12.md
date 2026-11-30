---
inclusion: fileMatch
fileMatchPattern: "**/x12/**"
---

# X12 notes for the parser

Scope: **856** (Advance Ship Notice) and **850** (Purchase Order). Subset only; unknown segments are preserved as raw and reported as warnings, never dropped silently.

## Envelope

```
ISA … IEA      interchange   (ISA is fixed-width: 106 characters including terminator)
  GS … GE      functional group
    ST … SE    transaction set
```

## Delimiters — read them, never assume

- Element separator: character at ISA position 4 (index 3).
- Component separator: ISA16 (index 104).
- Segment terminator: character at index 105. May be followed by CR/LF, which must be tolerated.
- Repetition separator: ISA11 in newer versions.

Data must not contain the active delimiters. The serializer rejects (returns an error for) values that do, rather than emitting a corrupt file. This is what property 1 (round-trip) probes.

## 856 structure

`BSN` (shipment number, date) then a hierarchy of `HL` loops:

| HL level code | Meaning | Segments we read |
|---------------|---------|------------------|
| `S` | shipment | `TD5` carrier, `REF` (BM = bill of lading), `DTM*011` ship date, `N1*SF` ship-from, `N1*ST` ship-to (with `N3`/`N4`) |
| `O` | order | `PRF` PO number |
| `P` | pack (optional) | `MAN` marks |
| `I` | item | `LIN` (UP/UK/VN product IDs), `SN1` quantity + UOM, `PID` description, `REF*LT` **lot number → TLC**, `DTM` dates |

`HL01` = id, `HL02` = parent id, `HL03` = level code. Build the tree from parent ids; do not rely on segment order alone.

`CTT` and `SE` carry counts — verify `SE01` equals the actual segment count and warn on mismatch.

## 856 → canonical

One `ship` event per item-level lot: `subject` TLC from `REF*LT`, quantity from `SN1`, `from`/`to` from `N1*SF`/`N1*ST`, `event_time` from `DTM*011`, `ref_doc_type = ASN`, `ref_doc_number = BSN02`. If an item has no `REF*LT`, emit a warning and no event for that item.

## 850 → canonical

No CTE. Stored as reference documents (`PO1` lines) so later shipments can be linked by PO number.

## Errors

`ParseError { code, segmentIndex, segmentId?, message }`. Codes: `ISA_TOO_SHORT`, `BAD_DELIMITERS`, `UNBALANCED_ENVELOPE`, `UNKNOWN_TRANSACTION_SET`, `HL_PARENT_MISSING`, `MISSING_REQUIRED_SEGMENT`, `TOO_LARGE` (more than 2,000 item HLs or 50,000 segments — a demo-session bound, also the defence against hostile files).

## Units

`SN103` / `PO103` UOM codes: `LB` pounds, `CA` case, `EA` each, `KG` kilograms. Convert via `core/units.ts`; case weights come from the product master.
