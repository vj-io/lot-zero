# Demo video — script and shot list

Target **2:50**. Hard limit 3:00; judges need not watch past it. Public on YouTube. Browser on a laptop (the device it was built for).

**Rules:** no copyrighted music — use self-made or properly licensed audio. No third-party logos or trademarks on screen (crop app icons; say "a chat message", show your own UI). Every number shown is the real number from the build.

| Time | Screen | Voice-over |
|------|--------|-----------|
| 0:00–0:12 | Black. A clock ticks. The Doom Clock fades in at 24:00:00. | "The FDA just called. You have twenty-four hours to name every store that received one lot of lettuce." |
| 0:12–0:18 | Title: **LOT ZERO — Find Patient Zero.** "Kiroween 2026 · Frankenstein" | "This is Lot Zero." |
| 0:18–0:38 | Three plain cards: a wall of X12 text, a skewed fax scan, a phone photo of a batch card. Then the CDC figures with source and year. | "This is how food data really moves: EDI from the nineteen-seventies, faxes, and photos in a chat group. I build software in a food plant, and when something goes wrong, people stitch these together by hand." |
| 0:38–1:05 | **Upload records** (Séance Intake). Drop the 856 file → events appear. Drop the fax → fields extracted with confidence; correct one low-confidence field; confirm. New nodes animate onto the map. | "So we stitched them together for good. A real X12 parser. Faxes read field by field, each with a confidence — nothing is saved until a human confirms it. Everything lands in one EPCIS 2.0 graph." |
| 1:05–1:40 | **The magic moment.** Click the romaine lot. One sentence states what it reached; the sutures stitch farm → plant → both DCs → stores. Click **Generate FDA export** (Exorcise). Files download. Clock freezes showing the measured time. Open the XLSX briefly. | "Possess the lot. Lot Zero walks the chain forward to every shelf and back to the field. Exorcise — the FDA's sortable spreadsheet and an EPCIS file. Twenty-four hours, done in ⟨measured⟩ seconds." |
| 1:40–1:52 | Scope Shrink meter. Flip the **Lights On** switch for two seconds, then back (the stitch marks stay). | "And because it traces lots, not product names, ⟨measured⟩ pounds of safe food stay on the shelf. Lights on, and it's a plain professional tool." |
| 1:52–2:15 | **Recall Warden in Kiro Crew.** The drill result in the Crew dashboard (`docs/kiro-evidence/22-crew-drill-run.png`: lot TLC-CSK-4390, 81.86 ms, 990 lb at 15 stores vs 15,111 lb at 40) and the approval bell for the exports. | "In Kiro Crew, the Recall Warden runs the mock recall as a weekly job: the trace steps run unattended, and anything that leaves the building waits for a person." |
| 2:15–2:42 | **How Kiro built it** — four quick real captures from the transcripts: the `fda-auditor` agent calling `@lotzero/trace_lot` and finding the missing transform inputs; an EARS requirement beside its property test; the requirement-ID hook refusing a task until it cited a requirement (session 02b), or the golden guard blocking the probe's write (14a); the same MCP tool called from Kiro and from the app. | "We built the first version with Claude Code, then brought in Kiro. Its auditor agent traced lots through our own MCP server and found a gap in the FDA sheet; a Kiro bugfix spec closed it. Hooks re-ran property tests on every save and refused tasks with no requirement. One MCP server serves Kiro, the app and the crew." |
| 2:42–2:50 | URL, repo, "Open source · MIT". | "Open source. Try it — no login. Find Patient Zero." |

## Measured values from the seeded chain (30 Nov 2026) — re-check on the take you use

| Slot | Value from the build |
|---|---|
| Stores that received the lot | 25 of 40 (both DCs) |
| Affected lots / locations | 7 / 30 |
| FDA sheet rows · EPCIS events | 82 · 72 |
| Scope shrink | 2,544 lb at 25 stores vs 76,704 lb at 40 stores → 96.7% |
| Exorcise time | the panel's headline "Six files generated in …" is the server's time for the slowest file (152 ms in a local production build, `25-bugfix-rescore.md`); its second line gives the time since the FDA request and from your click — use the numbers on screen in your take |
| PBT finding to mention | EPCIS round-trip broke on an unpaired Unicode surrogate in a lot code; fixed (`docs/PBT_FINDINGS.md`; found in the first build, before Kiro) — or the 997 property gaps the `edi-necromancer` agent's mutation sweep found in a Kiro session |

The Kiro segment (2:15–2:42) must be real Kiro captures from your sessions (`docs/kiro-evidence/`, `docs/KIRO_PLAYBOOK.md`).
For the golden guard, show the adversarial probe (session 14a, `docs/kiro-evidence/14-guard-probe.md`), where the hook
blocked both a write and a shell command; in normal sessions it never had to block.

## Capture checklist

- [ ] 1080p or better, browser zoom 110–125%, cursor highlighted
- [ ] Fresh demo reset before each take
- [ ] Fill the ⟨measured⟩ slots from the take actually used
- [ ] Captions burned in or uploaded
- [ ] Final length under 2:55
- [ ] YouTube visibility **Public** (not unlisted)
- [ ] First 20 seconds make both the Frankenstein fit and the product obvious (Stage One is pass/fail on this)
