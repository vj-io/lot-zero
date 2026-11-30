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
interface ParseError {
  code: ParseErrorCode; segmentIndex: number; segmentId?: string; message: string;
  /** the faulty data element, when known (set by parse856 / parse850; used for the 997's AK4) */
  element?: { position: number; reason: 'missing' | 'invalid' };
  /** a required segment that is absent, e.g. 'SN1' (used for the 997's AK3 with syntax code 3) */
  missingSegmentId?: string;
}
```

`element` and `missingSegmentId` are optional and additive (ACK-R4.5); the other fields keep their meaning.

## Decisions

- Round-trip equality is defined on the typed `Asn856`, not on bytes (whitespace and optional segments may differ).
- The serializer always emits a 106-character ISA with padded fields and recomputes `SE01`, `CTT01`, GE/IEA counts.
- Numbers: parse with a strict decimal regex; reject exponent forms.

## Web adapter

`apps/web/app/api/ingest/x12/route.ts`: size check → `parseX12` → upsert locations/lots → insert events in one transaction → return summary. Idempotency key stored on `ingest_jobs.payload`.

### 997 Functional Acknowledgment (spec `.kiro/specs/edi-997-ack/`)

`POST /api/ingest/x12` and the MCP tool `ingest_edi` also return an optional `ack997: { fileName, text, status }`, a draft
X12 997 built by `draftAck997` (packages/x12) from the received envelope, the `parseX12` result and the `asnToEvents`
warnings. `status` is `A` accepted, `E` accepted with errors, `R` rejected or `P` partially accepted. On a parse error the
route's 422 body carries it next to `error` (a rejection); the MCP tool puts it in `_meta.ack997`. It is absent when the
ISA is unreadable or there is no GS group, since there is nobody to address it to.

- Control numbers are derived only from the received interchange (`ack997ControlNumbers`): ISA13 = the received ISA13;
  GS06 = that number without leading zeros; ST02 = `0001`. A received ISA13 that is not nine digits gives
  `000000001` / `1` / `0001`. The same file always gets the same numbers.
- Date and time (ISA09/10, GS04/05) come from the handler's clock, in UTC. The package itself reads no clock.
- The 997 is a download (`ack_997_<ISA13>.edi`) on the X12 review in `/seance/intake`. Nothing is sent to the trading
  partner.

## Testing

Unit: `samples/asn_856_synthetic.edi`, alternate delimiters, CRLF, missing lot, bad SE count, truncated ISA. Property: PBT 1, 2 using `arbAsn856`.
