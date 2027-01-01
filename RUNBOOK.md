# SweJobs Runbook

How to keep SweJobs healthy on free tiers. Last updated: 2026-12-08.

## How it runs

| Piece | Where | Cost |
|---|---|---|
| Ingestion worker | GitHub Actions `Ingest jobs` (`.github/workflows/ingest.yml`), every 3 h at :17 UTC | $0 (public repo) |
| Keep-alive | `.github/workflows/keepalive.yml`, 1st and 15th of each month | $0 |
| Database, auth, storage | Supabase free tier, project `jjbihsezlbllpugwlkgi` | $0 |
| Website | Vercel, deploys from `main` | $0 |

Each run calls `python -m pipeline.main run-cycle`, which does the following in order:

1. **Size guard:** if the database is above `MAX_DB_SIZE_MB` (350), it skips ingestion and fails with exit code 2.
2. Expires jobs whose deadline has passed.
3. Syncs company ATS feeds, writing only rows whose payload changed.
4. Runs a bounded JobTech top-up (at most 100 rows).
5. Runs `run_retention()`, which deletes old logs and inactive jobs according to `retention_policies`.
6. Writes a summary table on the Actions run page.

**Exit codes:**
- `0`: OK.
- `1`: a step crashed, or every feed failed.
- `2`: the size guard tripped.

One dead feed does **not** fail the run; it's listed under "Failed feeds".

## Check health (2 minutes)

1. **GitHub → Actions → Ingest jobs.** The latest run should be green. Open it and read the summary: DB size, failed feeds, rows written.
2. **Supabase → SQL editor:**

```sql
select pg_size_pretty(pg_database_size(current_database())) as db_size;
select count(*) filter (where is_active) active_jobs, max(published_at) newest_posting, max(ingested_at) last_ingest from jobs;
select count(*) as expired_but_active from jobs where is_active and nullif(application_deadline,'')::date < current_date;
select * from retention_policies order by table_name;
select relname, pg_size_pretty(pg_total_relation_size(relid)) from pg_statio_user_tables order by pg_total_relation_size(relid) desc limit 10;
```

Healthy means:
- `last_ingest` is within the last 3–4 hours;
- `expired_but_active` is 0;
- the database is well under 350 MB (about 30–60 MB is normal).

## Run ingestion by hand

- **From GitHub:** Actions → Ingest jobs → **Run workflow**.
- **From a laptop (any OS):** run these from the repo root after filling in `.env`:

```bash
python -m venv .venv            # once
.venv/bin/pip install -r pipeline/requirements.txt    # Windows: .venv\Scripts\pip
ENABLE_COMPANY_FEEDS=true JOBTECH_TOPUP_ENABLED=true JOBTECH_TOPUP_INTERVAL_CYCLES=1 \
  .venv/bin/python -m pipeline.main run-cycle
```

On Windows PowerShell, set the variables first, e.g. `$env:ENABLE_COMPANY_FEEDS="true"`, then run `.venv\Scripts\python -m pipeline.main run-cycle`.

Other commands, all bounded: `state`, `db-audit`, `expire-deadlines`, `sync-company-feeds --max-rows 300 --max-http 80`, `jobtech-topup --limit 50 --dry-run`.

**Never** run `snapshot` or `poll` against production.

## When something is red

| Symptom | Likely cause | Fix |
|---|---|---|
| "Add SUPABASE_URL…" error | Secrets missing | Add them, see "Rotate secrets" |
| Exit 2, "above the 350 MB guard" | Storage growth | Run the size SQL and check which table grew. Run `select * from run_retention(50000);`. Lower `keep_days` in `retention_policies` if needed. |
| A feed shows 404 | Company moved ATS | Set `enabled: false` in `pipeline/config/company_feeds.yaml` with a dated note, or point it at the new source |
| Workday feeds show `rate_limited` | Cloudflare in front of Workday throttles GitHub's IPs, often from the first request | Expected. Only 3 Workday feeds run per run (round robin by last attempt), calls are 3 s apart with retries, and a 429 never counts toward auto-disable, so each feed refreshes within a day or so. Don't add many more Workday feeds. |
| JobTech 401/403 | JobTech started requiring a key | Get a free key at jobtechdev.se, then add the `JOBTECH_API_KEY` secret |
| Schedule stopped running | 60-day inactivity disable | Actions → Ingest jobs → Enable workflow. The keep-alive should prevent this. |
| Supabase project paused | 7 days of low activity | Restore it in the Supabase dashboard. The 3-hourly worker normally counts as activity. |

## Rotate secrets

- **Supabase key:** Supabase → Project Settings → API Keys → **Secret keys**.
  1. Create a new one (`github-actions`).
  2. Run `gh secret set SUPABASE_SERVICE_ROLE_KEY -R Tejaswath/swejobs` and paste it.
  3. Delete the old key.
  4. Use a separate secret key for your laptop's `.env`.
- **Database password** (only used for `pg_dump`): Project Settings → Database → Reset database password. Nothing in the app uses it.
- **Never** put the secret key in `src/`, `extension/` or any `VITE_*` variable. Browsers only get the `sb_publishable_…` key.

## Back up and restore

**Back up** before risky changes. The free plan has no backups. Use the Session pooler URI from Supabase → Connect.

```powershell
pg_dump "postgresql://postgres.jjbihsezlbllpugwlkgi:PASSWORD@aws-1-eu-central-1.pooler.supabase.com:5432/postgres" --no-owner --no-privileges -Fc -f "$HOME\Documents\swejobs-backups\swejobs-YYYY-MM-DD.dump"
```

**Restore one table:**

```powershell
pg_restore --list swejobs-YYYY-MM-DD.dump | findstr "TABLE DATA public jobs"
pg_restore -d "SESSION_POOLER_URI" --data-only --table=jobs swejobs-YYYY-MM-DD.dump
```

A full restore into a fresh project: `pg_restore -d "URI" --no-owner --no-privileges swejobs-YYYY-MM-DD.dump`. Expect harmless errors for Supabase-managed schemas.

## Apply a database migration

Migrations live in `supabase/migrations/`. Never edit one that has already been applied; add a new file instead.

- **Option 1:** Supabase → SQL editor → paste the file's contents → Run.
- **Option 2:** `npx supabase link --project-ref jjbihsezlbllpugwlkgi`, then `npx supabase db push`.

## Refresh the visa registers (monthly)

The "Sponsors" badge uses official lists: Denmark's SIRI fast-track companies, Finland's Migri certified employers, the Dutch IND recognised sponsors and the UK licensed-sponsor register. Only matches for our companies are stored, in `src/data/visaRegisters.json`.

```powershell
.venv\Scripts\python scripts\refresh_visa_registers.py
```

Look over the diff before committing. A match is a different company with the same name more often than you'd think. Add any wrong ones to `HAND_REJECTED` in the script and run it again.

## Refresh the employers who hired juniors (monthly)

"Hired juniors" under Startups comes from `src/data/openDoors.json`: 12 months of Data/IT ads from JobTech's open historical API, read by our own rules. It takes about 10 minutes and saves employers only, no contact details.

```powershell
.venv\Scripts\python scripts\refresh_open_doors.py
```

Look over the diff. Staffing agencies that aren't recognised go into `AGENCY` in the script.

## Storage rules

These are what stop the free tier from filling up again:

- **Changed rows only.** The worker skips rows whose `payload_hash` is unchanged, so a quiet run writes about 0 rows.
- **No `raw_json`** is stored (`STORE_RAW_JSON=false`). Reclassification uses the normalized columns.
- **Lean reads.** Reconcile filters by company on the server and never selects `raw_json`. Tags are diffed instead of deleted and re-added.
- **One retention list,** the `retention_policies` table. It drives `run_retention()`, which runs every cycle and nightly via pg_cron when that's enabled. `db-audit` reads the same list.
- **Caps:** `MAX_ACTIVE_JOBS=3000` and `MAX_DB_SIZE_MB=350`. Measured on 27 December 2026: 2,001 open ads and a 45 MB database, about 10 KB per ad with its tags and events. At the ads limit a run still shows green but reads no job sources, so look for `skipped_active_job_budget` in its log.
