# Tasks — EDI X12 Ingest

- [x] EDI-1 `detectDelimiters` + `tokenize`; unit tests for default, alternate and CRLF inputs; `ISA_TOO_SHORT`, `BAD_DELIMITERS`. _(EDI-R1.2, EDI-R3.1)_
- [x] EDI-2 `parseEnvelope` with balance and count checks. _(EDI-R3.1, EDI-R3.3)_
- [x] EDI-3 `parse856` with HL tree from parent ids; unknown segments preserved. _(EDI-R1, EDI-R3.4)_
- [x] EDI-4 `serialize856` with delimiter-collision rejection and recomputed counts. _(EDI-R2)_
- [x] EDI-5 `arbAsn856` generator; property tests 1 (round-trip) and 2 (totality). Log findings. _(EDI-R2, EDI-R3.1)_
- [x] EDI-6 `asnToEvents`; warning when an item has no lot. Unit test on the sample file. _(EDI-R1.1, EDI-R3.2)_
- [x] EDI-7 `parse850` → reference documents. _(EDI-R4)_
- [x] EDI-8 Route `POST /api/ingest/x12`: size limit, transaction, idempotency, 422 mapping. _(EDI-R5, EDI-R6)_
- [ ] EDI-9 MCP tool `ingest_edi`. _(EDI-R6)_
