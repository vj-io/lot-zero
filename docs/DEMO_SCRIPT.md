# Demo video — script and shot list

Target **2:50**. Hard limit 3:00; judges need not watch past it. Public on YouTube. Browser on a laptop (the device it was built for).

**Rules:** no copyrighted music — use self-made or properly licensed audio. No third-party logos or trademarks on screen (crop app icons; say "a chat message", show your own UI). Every number shown is the real number from the build.

| Time | Screen | Voice-over |
|------|--------|-----------|
| 0:00–0:12 | Black. A clock ticks. The Doom Clock fades in at 24:00:00. | "The FDA just called. You have twenty-four hours to name every store that received one lot of lettuce." |
| 0:12–0:18 | Title: **LOT ZERO — Find Patient Zero.** "Kiroween 2026 · Frankenstein" | "This is Lot Zero." |
| 0:18–0:38 | Three plain cards: a wall of X12 text, a skewed fax scan, a phone photo of a batch card. Then the CDC figures with source and year. | "This is how food data really moves: EDI from the nineteen-seventies, faxes, and photos in a chat group. I build software in a food plant, and when something goes wrong, people stitch these together by hand." |
| 0:38–1:05 | **Séance Intake.** Drop the 856 file → events appear. Drop the fax → fields extracted with confidence; correct one low-confidence field; confirm. New nodes animate onto the map. | "So we stitched them together for good. A real X12 parser. A vision model for faxes — nothing is saved until a human confirms it. Everything lands in one EPCIS 2.0 graph." |
| 1:05–1:40 | **The magic moment.** Click the romaine lot. Red spreads farm → plant → both DCs → stores. Sidebar counts up. Click **Exorcise**. Files download. Clock freezes showing the measured time. Open the XLSX briefly. | "Possess the lot. Lot Zero walks the chain forward to every shelf and back to the field. Exorcise — the FDA's sortable spreadsheet and an EPCIS file. Twenty-four hours, done in ⟨measured⟩ seconds." |
| 1:40–1:52 | Scope Shrink meter. Toggle **Lights On** for two seconds, then back. | "And because it traces lots, not product names, ⟨measured⟩ pounds of safe food stay on the shelf. Lights on, and it's a plain professional tool." |
| 1:52–2:15 | **Kiro Crew.** Recall Warden starts a drill, workers fan out per supplier, consolidated report. | "In Kiro Crew, a Recall Warden bot runs a mock recall every week, sends parallel workers to check each supplier, and reports the gaps." |
| 2:15–2:42 | **How Kiro built it** — four quick real captures: an EARS requirement beside its generated property; fast-check shrinking a real counterexample; the hook blocking a write to golden fixtures; the same MCP tool called from Kiro and from the app. | "Kiro built this spec-first. Requirements became property tests, and those found ⟨real finding⟩ that unit tests missed. Hooks guard our fixtures. One MCP server serves Kiro, the app and the crew." |
| 2:42–2:50 | URL, repo, "Open source · MIT". | "Open source. Try it — no login. Find Patient Zero." |

## Measured values from the seeded chain (30 Nov 2026) — re-check on the take you use

| Slot | Value from the build |
|---|---|
| Stores that received the lot | 25 of 40 (both DCs) |
| Affected lots / locations | 7 / 30 |
| FDA sheet rows · EPCIS events | 78 · 72 |
| Scope shrink | 2,544 lb at 25 stores vs 76,704 lb at 40 stores → 96.7% |
| Exorcise time | measured live by the Doom Clock (≈ 2 s in a local production build) — use the number on screen in your take |
| PBT finding to mention | EPCIS round-trip broke on an unpaired Unicode surrogate in a lot code; fixed (`docs/PBT_FINDINGS.md`) — or a finding from your Kiro session |

The Kiro segment (2:15–2:42) must be real Kiro captures from your sessions (`docs/KIRO_PLAYBOOK.md`).

## Capture checklist

- [ ] 1080p or better, browser zoom 110–125%, cursor highlighted
- [ ] Fresh demo reset before each take
- [ ] Fill the ⟨measured⟩ slots from the take actually used
- [ ] Captions burned in or uploaded
- [ ] Final length under 2:55
- [ ] YouTube visibility **Public** (not unlisted)
- [ ] First 20 seconds make both the Frankenstein fit and the product obvious (Stage One is pass/fail on this)
