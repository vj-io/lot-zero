# Idea selection — scoring and adversarial review

Picked from the judge's perspective. Scores are projections, not facts.

## What the rules reward

- Stage One: pass/fail on theme fit and use of Kiro.
- Stage Two: five criteria at 20% each — Potential Impact, Technological Implementation (how thoroughly and skilfully Kiro is used), Design, Innovation, Presentation.
- Judges may judge from the video and text alone. Judging may include automated analysis, so the README and write-up need clear headings and concrete numbers.
- Prizes: Overall $30k / $20k / $10k · each category $5k · Best Startup $10k · Ghost of Kiroween Past $2k · Best Kiro Crew App $1k (chosen only among the top 50) · Best Student ×4 ($1,500 + Kiro Pro Max) · Best Demo $1k (top Presentation score within the top 10%) · Blog ×100 · Social ×5.
- One Overall **or** one Category prize, plus any number of bonuses.

**Implication:** bonuses only pay if the core project ranks high. Play for Overall; the category prize is the fallback.

## What won in 2025

| Prize | Project | Pattern |
|-------|---------|---------|
| 1st | InteractionKit — gesture-app template with hooks generating detection logic | makes Kiro itself more powerful |
| 2nd | UnitSet — canvas + AI + code + sandboxes | a real multi-technology stitch |
| 3rd | SpookBnB — rental site that becomes a horror game in dark mode | one unforgettable mechanic |
| Resurrection | Faxi — fax-to-AI for seniors | dead tech + real underserved user + working product |
| Frankenstein | rumorNet — multi-agent misinformation detection | multi-agent + social impact |

Winners shared: a credible real user, one mechanic explainable in a sentence, Kiro used for something it specifically enables, and a reachable working artefact. Spooky chatbots, tarot, haunted portfolios and retro terminals did not place.

## Saturation, 2026

| Space | Crowding |
|-------|----------|
| Retro terminals, BBS/IRC, Flash/Geocities revivals | very high |
| Séance/tarot/ghost chat apps | very high |
| Dead-repo and link-rot revival, dev tools | high |
| Fax/paper for seniors | medium-high |
| **Regulated industrial operations — food safety, recall, traceability** | **very low** |
| Healthcare formats (HL7 → FHIR) | low-medium, but demo data is risky |

## Slate (scores out of 10)

| # | Idea | Cat. | Impact | Kiro | Design | Innov. | Present. | Total |
|---|------|------|-------:|-----:|-------:|-------:|---------:|------:|
| 1 | **LOT ZERO** — legacy formats → EPCIS graph → crew-run recall | Frank. | 9 | 10 | 8 | 9 | 9 | **45** |
| 2 | Coven Kit — regulated-records agent template (recall + pharma cold chain) | Skel. | 8 | 10 | 7 | 8 | 7 | 40 |
| 3 | HL7 Exhumer — HL7 v2 and faxed referrals → FHIR | Res. | 9 | 8 | 7 | 7 | 8 | 39 |
| 4 | Ticker Tape Séance — teletext revived as a forensic red-flag feed | Res. | 6 | 7 | 9 | 8 | 8 | 38 |
| 5 | Spirit Board for Specs — Ouija UI producing EARS + PBTs | Cost. | 6 | 9 | 9 | 6 | 8 | 38 |
| 6 | Dead Letter EDI — plain-language agent that speaks X12 for small suppliers | Res. | 8 | 8 | 7 | 7 | 7 | 37 |
| 7 | HyperCrew — HyperCard stacks as Crew app UIs | Res. | 5 | 9 | 8 | 8 | 7 | 37 |
| 8 | Cold Chain Wraith — pharma temperature-excursion agent | Frank. | 8 | 8 | 7 | 7 | 7 | 37 |
| 9 | UPI Telegraph — USSD/Morse offline payments | Frank. | 8 | 7 | 6 | 8 | 7 | 36 |
| 10 | Pager of the Damned — pagers for plant QC alerts | Res. | 6 | 6 | 7 | 8 | 8 | 35 |
| 11 | Graveyard Shift — fatigue-aware night-shift QC | Cost. | 7 | 6 | 9 | 6 | 7 | 35 |
| 12 | Haunted Plant — AR QC inspection | Cost. | 6 | 6 | 9 | 6 | 8 | 35 |
| 13 | Ghost Kitchen Auditor — HACCP logs from voice notes | Frank. | 7 | 7 | 7 | 7 | 7 | 35 |
| 14 | Modem Whisper — acoustic data for offline clinics | Frank. | 7 | 6 | 6 | 6 | 8 | 33 |
| 15 | Green Screen MRP — 3270 front end for agentic MRP | Res. | 7 | 7 | 7 | 5 | 6 | 32 |
| 16 | Repo Lazarus — dead-code revival | Res. | 6 | 8 | 6 | 4 | 6 | 30 |

Ideas 6 and 13 are absorbed into LOT ZERO as ingestion paths.

## Adversarial review — top five

### 1. LOT ZERO — survives

| Reviewer | Attack | Answer |
|----------|--------|--------|
| Judge | "A dense graph UI could look like every dashboard." | Tiered layout, the possession animation, a dedicated design day. |
| Kiro product team | "Would we feature it?" | Yes: agents and Crew for a non-developer industry; PBT catching real traceability bugs is quotable. |
| Sceptical engineer | "Is it a façade over canned data?" | Real X12 parser with round-trip PBT, live openFDA calls, EPCIS export, an upload box so judges trace their own file. Synthetic data labelled. |
| End user (plant QA) | "I don't care about ghosts." | Lights On toggle; correct spreadsheet columns; photo intake. |
| Competitor | "Commercial FSMA 204 platforms exist." | True — never claim "first". Claim: open source, agent-native, legacy-in. No Kiroween entry found here. |
| Eligibility screener | "Pre-existing code? Employer IP?" | None. Disclosure file included. `.kiro` committed, licence in About, no-login demo. |

### 2. Coven Kit (Skeleton Crew) — fallback only
Templates won first place last year, but two apps in ten days splits the story and the demo. LOT ZERO's engine can be extracted into a skeleton later if needed.

### 3. HL7 Exhumer — killed
High impact, but realistic demo data is patient-adjacent and judges cannot safely test it.

### 4. Ticker Tape Séance — killed
Beautiful, but "would anyone use this?" caps Impact and invites investment-advice doubts.

### 5. Spirit Board for Specs — killed
Very Kiro-native, but collides with 2025 entries and Kiro's own roadmap; no audience outside developers.

## Final pick

**LOT ZERO, Frankenstein.** The only idea projected at 8+ on all five criteria. It combines last year's three winning patterns — dead tech for a real user (Faxi), multi-agent design (rumorNet), Kiro-native leverage (InteractionKit) — in a space nobody else is in, and the team's food-plant experience makes the story true.

## Bonus stack

| Bonus | Enter? | Condition |
|-------|--------|-----------|
| Best Kiro Crew App | Yes | separate public repo, same GitHub account |
| Best Demo | Automatic | — |
| Bonus Blog | Yes | third-party platform, mentions Kiroween 2026, published in the period |
| Social Blitz | Yes | post starts with `#KiroweenHackathon26`, written by a human |
| Best Student Project | Only if **every** member is a current student | student emails, year, degree |
| Best Startup Project | Only if a founder's startup genuinely owns this project and has a site | do not stretch a consulting firm to fit |
| Ghost of Kiroween Past | Only if someone registered for Kiroween 2025 | checked against records |

Student and Startup pull in opposite directions on team composition. Decide on Day 0.
