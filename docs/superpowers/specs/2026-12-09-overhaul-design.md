# SweJobs overhaul: calm UI, consultancies, coverage (design)

Date: 2026-12-09. Council session: `.claude/council/sessions/swejobs-overhaul-20261209-0319` (local). Six members took part: features scout, coverage scout, advocate (HCI), artisan (visual), architect and operator.

## Intent
The owner is a junior software engineer job-hunting in Sweden, and their permit ends 15 Feb 2027. Their brief:
- SweJobs works, but it looks amateur, says too much, and job descriptions are not worth reading. Profile and CV look weakest.
- They want to approach consultancies (AFRY and peers) and see more junior roles.
- Nothing may strain the Supabase free tier or GitHub Actions.

## Owner decisions
- Strict $0: no card-on-file services and no LLM keys.
- Official job feeds only, with no portal scraping. Jobbsafari mostly re-lists Platsbanken, which we already pull.
- Consultancies: a list ranked by fresh, eligible junior jobs, intro emails as Gmail drafts (never sent), and open-application links.
- Visual direction: "Calm & crisp" (in the spirit of Linear and Vercel).

## Goals
1. Free-tier safety first.
   - List queries never select descriptions; 10-minute polling is gone (#70).
   - Per-feed HTTP and row caps in the pipeline.
   - The healthcheck fires on a cancelled run.
2. More junior coverage from verified official feeds:
   - Tieto (SmartRecruiters `Tieto2`) and Sopra Steria (`SopraSteria1`)
   - Knightec Group and B3 (Teamtailor)
   - Combitech plus the coverage scout's Workday employers, using the existing Workday connector
   - company aliases so consultancy jobs converge on one canonical name
3. A calm visual system:
   - neutral hue-240 tokens and one blue accent
   - self-hosted Inter
   - neutral avatars
   - one filled button per view; row actions are ghost buttons
   - colour only where it means something: red for deadlines of 2 days or fewer, amber for real restrictions
4. Readable jobs. The detail panel order is header, action bar, key-facts grid, fit line, then the open description (65–68ch measure, sentence-case headings, boilerplate collapsed).
5. Profile and CV in a settings layout, CV first, with a confirm before deleting a CV.
6. A Consultancies tab inside Outreach (no 6th nav item):
   - a curated registry, `src/lib/consultancies.ts`
   - one lean jobs query
   - a lexicographic ranking: eligible first, then experience tier, then freshness
   - a firm panel with open roles, programme, open-application link, and "Create Gmail draft" through the existing outreach pipeline
7. Free offline translation of Swedish titles in the import: the Argos sv→en model run through CTranslate2, cached, capped, fail-open. Descriptions keep using Chrome's on-device Translator.

## Non-goals and anti-goals
- No auto-apply or auto-send.
- No streaks or gamification.
- No scraped salaries or reviews.
- No content hub.
- No new tables when an existing one fits.
- No list query that pulls full text.

## Tension resolutions (Steward)
- **Translation, separate job vs inline:** inline titles only, with a 90 s wall-clock budget, fail-open, at most 300 per run. The operator's description-backlog concern goes away because descriptions are not batch-translated.
- **Restyle scope (artisan's ~3h15m):** tokens, avatars, buttons and badges go first, as the biggest win. Pipeline, Outreach and People polish comes last.
- **Stack chips need description text:** they are derived only in the detail panel, where the description is fetched by id, so the list stays lean.
- **Permit runway (features scout #1):** deferred to a follow-up. It stores personal data, and the owner has not asked for it. Raise it in the report.

## Guardrails (numbers)
- Explore list: about 367 KB raw per load. Job detail: about 3 KB.
- Jobs list staleTime: 30 min. Global defaults: 60 s staleTime, no refetch on window focus.
- Consultancies query: one `.in()` call, list columns only, `limit(300)`, staleTime 30 min.
- Feeds: at most 3 HTTP requests per feed (6 for Workday) and 150 rows per feed. New Workday feeds are dry-run first.
- DB: warn above 150 MB; the hard guard stays at 350 MB.
