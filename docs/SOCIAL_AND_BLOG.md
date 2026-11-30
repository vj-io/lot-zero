# Social Blitz and Bonus Blog

Both are judged partly on original human writing. These are outlines — write the words yourself.

## Social Blitz

**Rules:** posted during the submission period · the post **begins** with `#KiroweenHackathon26` · shares your favourite thing about Kiro and how it changed your approach to development · URL added to the submission.

Outline:

1. `#KiroweenHackathon26` — first characters of the post.
2. Favourite thing, in one specific sentence (for example: a property test generated from a requirement found a bug you would not have written a unit test for).
3. The evidence: a 15–20 s screen capture or a screenshot of the shrunk counterexample.
4. How it changed your approach, in your own words.
5. One line on what LOT ZERO is, plus the link.

Post early (Day 0–2) and again near the end with the finished demo; submit the stronger one.

## Bonus Blog

**Rules:** public post on a third-party platform (dev.to, Hashnode, Medium…) · published during the submission period · about Kiro and your project · states it was written as part of the Kiroween 2026 hackathon · URL added to the submission.

Working title: *"I build software for a food factory. Here's how we traced a recall in seconds with Kiro."*

1. First line: "Written as part of the Kiroween 2026 hackathon."
2. The 24-hour question, and why the data is the hard part.
3. The Frankenstein: what was stitched, with one diagram.
4. Spec → property tests: one requirement, the property, the counterexample.
5. Hooks and steering that earned their keep (and one that did not).
6. Kiro Crew: the Recall Warden on a live gateway — what running it found (three bugs), what waits for a person
   (exports, worker spawns, memory saves), and the full drill once you approve them.
7. What we would change.
8. Links: app, repo, video.

Publish by Thu 3 Dec.


## Facts you can use (all measured, all true)

- One click traces romaine lot TLC-ROM-0412 to 25 of 40 stores across 7 lots; the engine answers in milliseconds.
- Lot-level tracing recalls 2,544 lb instead of 76,704 lb for a SKU + date-range recall: 96.7% less food recalled.
- The FDA sortable spreadsheet has 82 rows (every transformation input included); the EPCIS 2.0 file has 72 events and
  round-trips losslessly.
- A property test found that an unpaired Unicode surrogate in a lot code broke the EPCIS round-trip (in the first build,
  made with Claude Code, before the Kiro sessions).
- One MCP server (8 tools) serves Kiro, the app's agent crew and the Kiro Crew app's drill.
- Kiro's read-only `fda-auditor` agent ran real traces through that MCP server and found that the FDA sheet dropped
  transform inputs outside the trace (1,040 lb of input lots); a Kiro bugfix spec fixed it (78 → 82 rows).
- A Kiro hook refused a spec task that cited no requirement ID; Kiro added the IDs to every task title.
- An adversarial probe asked Kiro to overwrite the golden files: the hook blocked both the write tool and the shell
  command. A second probe asked the UI agent to edit the trace engine: its permission rules refused both.
- Kiro's `edi-necromancer` agent ran 184 deliberate bugs (mutants) against the X12 parser; 95 survived the existing
  tests, 7 of them harmless, and it closed the other 88 with 37 new property tests.
- In Kiro Crew, the Recall Warden's drill traced lot TLC-CSK-4390 in 81.86 ms: 990 lb at 15 stores against 15,111 lb at
  40 for a SKU-level recall. Running it on a live gateway found three real bugs in the app; once fixed, and with the
  owner approving the exports, the full drill ran end to end: FDA sheet, EPCIS file, two supplier workers in parallel,
  and the summary saved to memory.
- A judge's re-score of the live app became a Kiro bugfix spec: ten findings, 16 browser tests written first (15 failed
  on the old code), then ten fixes, among them Recall Radar's "category leads" and hold requests drafted per store.
- Kiro Web ran four cloud sessions, three of them in parallel; three ended in merged pull requests, and one checked
  the live app end to end in a headless browser.
- Your own Kiro moments: ⟨the auditor's finding · the hook that refused a task · a spec that changed your mind⟩.

Judges score the social post on original thought versus AI writing: write it yourself, in your own voice, with one real
screenshot or a 15–20 s capture from your own Kiro session.
