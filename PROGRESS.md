# SweJobs — Progress Tracker

Living snapshot of where the work stands. **Read this first every session.**

_Last updated: 2026-12-08 (Stage 1 revival)_

## Current branch
`chore/revival-actions-worker` — revival: GitHub Actions worker, storage/egress diet, cross-platform dev, security fixes.

## Last activity (most recent first)
- **Revival (2026-12-08)** — Azure worker replaced by `.github/workflows/ingest.yml` (every 3 h) + `run-cycle` one-shot command with size guard and job summary; keep-alive workflow.
  - Storage diet: changed-only writes (unchanged rows skipped), `raw_json` no longer stored, tag diffing, server-side reconcile filter with no `raw_json` download, `MAX_ACTIVE_JOBS` 15000 → 2000.
  - Migration `20261208120000_retention_and_size_guard.sql`: `retention_policies` table, `run_retention()`, `db_size_report()`, nightly pg_cron job. **Applied to production: pending owner.**
  - JobTech top-up cursor bug fixed (stale cursor walked September windows after the outage → everything rejected as stale).
  - supabase-py 2.6.0 → 2.34.1 (accepts `sb_secret_` keys; legacy JWT keys retire early 2027).
  - Cross-platform: `.env` auto-load, `tzdata`, Node extension build script, `.gitattributes`, UTF-8 curl decoding.
  - Security: extension toast XSS fixed (`textContent`), no floating button and no recruiter scraping on LinkedIn.
  - Production: hard cleanup done (owner-approved; backup `swejobs-2026-12-08.dump`): inactive jobs, old applications and dead log tables removed. 18 dead feeds (404/DNS) disabled.
  - `RUNBOOK.md` added.
- **UX journey revamp** — merged as PR #26 (2026-06-25).

## Gates (last run on chore/revival-actions-worker, 2026-12-08)
99 Python tests · 96 Vitest · lint 0 errors (9 warnings) · build OK · extension bundles OK · security_check OK.

## Shipped surfaces
- **Chrome extension 1.1.0** — capture, autofill, telemetry (`autofill_events` migration).
- **Apply Assist (SPA)** — Profile autofill, cover letter generator, fill telemetry.
- **Alerts** — worker generates in-app alerts; Overview bell + Saved Searches UI.
- **Personal ranking** — Explore sort uses profile + feedback deltas.
- **UX clarity + contrast** — calm Overview, fit hierarchy, dark contrast polish.
- **Overview top matches** — relevance-ranked picks; deep-link into Explore detail panel.

## In flight / to verify
- [ ] Owner: apply migration `20261208120000_retention_and_size_guard.sql` (SQL editor or `npx supabase db push`).
- [ ] Two green **scheduled** `Ingest jobs` runs, then (ask first) remove `azure-worker-deploy.yml`, `pipeline/Dockerfile`, the health server and the poll loop.
- [ ] Owner: confirm Vercel `VITE_SUPABASE_PUBLISHABLE_KEY` starts with `sb_publishable_`; disable Outreach SMTP secret in Supabase Edge Function env and revoke the Gmail app password.
- [ ] Re-point dead feeds (Ericsson, Klarna, Volvo Cars, … moved to Workday/other ATS) or leave to JobTech coverage.

## Next steps
1. Finish Stage 1 checklist above.
2. Stage 2 (apply copilot): capture rebuild, side panel, Today queue — see the revival brief.

## Out of scope (this cycle)
First-run walkthrough wizard · email alerts · full JobTech poll.

## Guardrails (never)
Never push to `main` directly · `ats_only` on prod · never raise `MAX_ACTIVE_JOBS` without
capacity review · never edit applied migrations · service-role key never in `src/` or `extension/`.
