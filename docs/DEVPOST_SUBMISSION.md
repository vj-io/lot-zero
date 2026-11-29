# Devpost submission — draft

Replace every ⟨…⟩ with real values. Do not submit placeholders.

**Name:** LOT ZERO
**Tagline:** Find Patient Zero. Exorcise the recall.
**Category:** Frankenstein
**Bonus prizes:** Best Kiro Crew App · Bonus Blog · Social Blitz · ⟨Best Student Project *or* Best Startup Project, if eligible⟩ · ⟨Ghost of Kiroween Past, if registered in 2025⟩

---

## Inspiration

One of us builds production software inside a food plant. When a lot goes bad, the question is simple — where did it come from, and where did it go? — and the answer is buried in EDI files from the 1970s, faxed certificates and photos of batch cards in a chat group. US rules (FSMA 204) will require that answer as a sortable spreadsheet within 24 hours. CDC estimates foodborne illness sickens 48 million people in the US each year. We wanted to see how fast that answer could be.

## What it does

LOT ZERO is a Frankenstein. It stitches the supply chain's undead formats — EDI X12, fax, CSV, chat messages — into one GS1 EPCIS 2.0 traceability graph. Pick a contaminated lot and it traces backward to the field and forward to every store, then produces the FDA-style sortable spreadsheet and an EPCIS JSON-LD file. A crew of agents investigates, drafts the notice and audits the result. A Recall Radar watches live openFDA enforcement reports. A Kiro Crew app runs weekly mock-recall drills.

**Try it:** ⟨URL⟩ → *Start the Séance*. No login.

## How we built it

- Next.js + TypeScript on ⟨host⟩, Supabase Postgres with recursive trace functions.
- A hand-written X12 856/850 parser; a vision-model fax extractor with human confirmation.
- One MCP server, `lotzero-mcp`, used by Kiro during development, by the app's agents and by the Crew app.
- Built spec-first in Kiro: ⟨n⟩ specs, ⟨n⟩ EARS requirements, ⟨n⟩ property-based tests, ⟨n⟩ hooks, ⟨n⟩ steering files, ⟨n⟩ custom agents.

## How Kiro was used

⟨Paste from `docs/KIRO_WRITEUP.md`, built from the template.⟩

## Challenges

⟨Real ones. Likely: X12 delimiter edge cases; keeping a 47-node graph readable; trusting model extraction.⟩

## Accomplishments

⟨Measured: trace time, rows exported, properties passing, counterexamples found.⟩

## What we learned

⟨Honest. e.g. writing invariants before code changed how we design.⟩

## What's next

Receiving-side CTEs for distributors · more X12 sets · a real fax line · pilots with small co-packers.

## Built with

kiro · typescript · next.js · supabase · postgresql · fast-check · mcp · epcis · openfda · ⟨others actually used⟩

---

## Other form fields

| Field | Value |
|-------|-------|
| GitHub repo | ⟨public URL, MIT in About, `.kiro/` at root⟩ |
| App URL | ⟨URL⟩ |
| Testing instructions (private) | "No login. Click Start the Séance. Sample files to upload are in `/samples`." |
| Video | ⟨public YouTube URL, under 3:00⟩ |
| Crew app repo | ⟨public URL, same GitHub account⟩ + feature description from `docs/CREW_APP.md` |
| Social post URL | ⟨URL⟩ |
| Blog post URL | ⟨URL⟩ |
| Student details | ⟨per member: LinkedIn, student email, year, degree, institution⟩ |
| Disclaimer | Demonstration software with synthetic data; not legal or regulatory advice. |
