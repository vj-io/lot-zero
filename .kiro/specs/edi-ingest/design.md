# Design — EDI X12 Ingest

Package: `packages/x12`. No I/O. Follows `.kiro/steering/edi-x12.md`.

## Pipeline

```
bytes → detectDelimiters(ISA) → tokenize → segments[] → envelope (ISA/GS/ST)
      → transaction parser (856 | 850) → typed document
      → toCanonical(doc) → CanonicalEvent[] + warnings
```

## Modules

| File | Exports |
|------|---------|
| `delimiters.ts` | `detectDelimiters(input): Result<Delimiters, ParseError>` |
| `tokenize.ts` | `tokenize(input, d): Segment[]` — tolerates CR/LF after terminator |
| `envelope.ts` | `parseEnvelope(segments)` — validates ISA/IEA, GS/GE, ST/SE balance |
| `asn856.ts` | `parse856(tx): Result<Asn856, ParseError>`; HL tree builder |
| `po850.ts` | `parse850(tx)` |
| `serialize.ts` | `serialize856(doc, d): Result<string, SerializeError>` |
| `canonical.ts` | `asnToEvents(doc): { events, warnings }` |
| `index.ts` | `parseX12(input)` |

## Types

```ts
interface Asn856 {
  interchange: { senderId: string; receiverId: string; controlNumber: string; date: string; time: string };
  shipmentNumber: string; date: string; time: string;
  shipment: { carrier?: string; bol?: string; shipDate?: string; shipFrom: Party; shipTo: Party };
  orders: { poNumber?: string; items: AsnItem[] }[];
  unknownSegments: { index: number; raw: string }[];
}
interface AsnItem { lineId: string; productIds: Record<string,string>; quantity: number; uom: string; description?: string; lot?: string }
interface ParseError { code: ParseErrorCode; segmentIndex: number; segmentId?: string; message: string }
```

## Decisions

- Round-trip equality is defined on the typed `Asn856`, not on bytes (whitespace and optional segments may differ).
- The serializer always emits a 106-character ISA with padded fields and recomputes `SE01`, `CTT01`, GE/IEA counts.
- Numbers: parse with a strict decimal regex; reject exponent forms.

## Web adapter

`apps/web/app/api/ingest/x12/route.ts`: size check → `parseX12` → upsert locations/lots → insert events in one transaction → return summary. Idempotency key stored on `ingest_jobs.payload`.

## Testing

Unit: `samples/asn_856_synthetic.edi`, alternate delimiters, CRLF, missing lot, bad SE count, truncated ISA. Property: PBT 1, 2 using `arbAsn856`.
