# Samples — all synthetic

| File | Use |
|------|-----|
| `asn_856_synthetic.edi` | X12 856 from the fictional plant to Northgate DC, three item lots. Parser unit test, Intake demo. `SE01` is deliberately checked by the parser — recount it if you edit the file. |
| `ack_997_synthetic.edi` | X12 997 acknowledging `asn_856_synthetic.edi` (accepted), addressed back from Northgate DC. Generated, not hand-written: `node --import tsx packages/x12/scripts/make-ack-sample.ts`; a unit test checks it byte for byte. |
| `receiving_log_synthetic.csv` | Messy store receiving log: odd headers, a quoted comma, and one lot (`TLC-GDK-0999`) that exists nowhere else, to demonstrate orphan handling. CSV-mapper test. |
| `fax_coa_synthetic.txt` | Text of a certificate of analysis. Render it to an image (monospace font, slight rotation, noise) to make `fax_coa_synthetic.png` for the fax-extraction demo and tests. |

Lot codes here must exist in (or deliberately be absent from) the seed — keep `docs/SEED_DATA_SPEC.md` and these files in step. Company names, GLNs and UPCs are invented (`09999…` prefix) and must stay that way.
