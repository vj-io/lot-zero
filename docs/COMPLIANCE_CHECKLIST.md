# Submission compliance checklist

Re-read the Official Rules yourself before submitting; this list is a working aid.

## Eligibility

- [ ] Every team member is above the age of majority where they live
- [ ] Every member's **country of residence** is eligible (excluded list includes the UAE, Italy, Philippines, Brazil, Argentina, Quebec, Russia and sanctioned regions; Australia was added as eligible on 16 Nov, per `docs/build/DEVPOST_RULES.md` — check the current list). Residence, not current location, is what counts; Devpost profile country matches.
- [ ] Not entering through an entity domiciled in an excluded country
- [ ] Team of three or fewer
- [ ] Kiro credits requested for each member before Tue 1 Dec, 12:00 PM PT

## Project

- [ ] New project; all commits dated on or after 30 Oct 2026
- [ ] `docs/PRIOR_WORK_DISCLOSURE.md` accurate
- [ ] No employer code, data, names or screenshots
- [ ] Uses Kiro substantively (specs, hooks, steering visible in `.kiro/`)

## Repository

- [ ] Public, on **GitHub**
- [ ] MIT `LICENSE` at root and detected in the repo's About section
- [ ] `.kiro/` at repo root, committed
- [ ] `git check-ignore .kiro` prints nothing; no `.kiro` path in any `.gitignore`
- [ ] README has run instructions and everything needed to make it work
- [ ] No secrets in history

## App

- [ ] Public URL works in a private window, no login
- [ ] Free, unrestricted, live until at least 29 Jan 2027 (keep-alive set)
- [ ] Any credentials only in the private testing field

## Video

- [ ] Under 3:00
- [ ] Public on YouTube
- [ ] Shows the project working on its device
- [ ] No copyrighted music, no third-party trademarks or logos

## Devpost form

- [ ] Category: Frankenstein
- [ ] Bonus prizes selected
- [ ] Text description
- [ ] Kiro write-up covers: surfaces · custom agents · hooks · specs · steering · MCP · PBT · powers
- [ ] Crew app: public repo URL (same GitHub account) + features
- [ ] Social URL — post begins with `#KiroweenHackathon26`, posted in the period
- [ ] Blog URL — third-party platform, mentions Kiroween 2026, posted in the period
- [ ] Student details (only if **all** members are students)
- [ ] Startup details (only if genuinely applicable)
- [ ] Kiroween 2025 registration confirmed (only if true)
- [ ] All in English
- [ ] Submitted before **Fri 4 Dec 2026, 2:00 PM PT**

## Honesty

- [ ] Every number in the video and write-up was measured
- [ ] Synthetic data is labelled synthetic
- [ ] No claim of "first" or of regulatory compliance; disclaimer visible in the app

## Human-only (Claude Code cannot do these for you)

- [ ] One session in the Kiro IDE: import the LOT ZERO power as `/kiro` instructs, and run the IDE's Correctness
      (property-based testing) check on one spec, for example recall-action-pack
- [ ] One Kiro session you drive yourself, in your own words
- [ ] Rewrite the two "Draft — edit into your own words" sections of `docs/KIRO_WRITEUP.md`, and fill the ⟨…⟩ own-words
      lines in `docs/DEVPOST_SUBMISSION.md`
- [ ] Record the video, and write the social post and the blog yourself
