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
6. Kiro Crew: the Recall Warden (say what actually ran: the drill from Node against the hosted MCP server, and whether
   the app is enabled in Crew by then).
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
- Your own Kiro moments: ⟨the auditor's finding · the hook that refused a task · a spec that changed your mind⟩.

Judges score the social post on original thought versus AI writing: write it yourself, in your own voice, with one real
screenshot or a 15–20 s capture from your own Kiro session.
