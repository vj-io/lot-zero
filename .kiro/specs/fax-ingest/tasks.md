# Tasks — Fax, CSV and Chat Ingest

- [x] FAX-1 `FaxExtraction` schema, `ExtractionProvider` interface, stub provider. _(FAX-R1.2)_
- [x] FAX-2 Real provider: fixed prompt, JSON output, one retry, server-side key. _(FAX-R1.1, FAX-R1.2, FAX-R1.5)_
- [x] FAX-3 Upload route with content sniffing, size limit, rate limit; PDF first-page render; pending job. _(FAX-R1.3, FAX-R5)_
- [x] FAX-4 Review UI with source image, confidence chips, low-confidence flag, discard. _(FAX-R1.4, FAX-R2.2)_ (evidence: apps/web/components/intake/Intake.tsx)
- [x] FAX-5 `POST /api/ingest/confirm` → events with confidence rule. _(FAX-R2.1)_
- [ ] FAX-6 Render `samples/fax_coa_synthetic.txt` to a degraded PNG; record one real extraction as a fixture. _(FAX-R1.1)_
- [x] FAX-7 `proposeMapping` synonym table + `applyMapping`; unit tests on the sample CSV. _(FAX-R3)_
- [x] FAX-8 CSV mapping UI with preview and blocking on unmapped required fields. _(FAX-R3.2, FAX-R3.3)_ (evidence: apps/web/components/intake/Intake.tsx)
- [x] FAX-9 Playwright flow B (856 + fax + CSV → new nodes on the map). _(FAX-R2.1, FAX-R3)_
- [x] FAX-10 (P1) Chat webhook adapter with signature verification. _(FAX-R4)_ (evidence: packages/ingest/src/chat/signature.ts)
