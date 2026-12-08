# Startup Outreach Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Score hiring YC startups, find founders and best-guess emails, create personalised drafts in the owner's Gmail through an Apps Script, and track Sent / Replied / opens on a calm status board.

**Architecture:** A daily GitHub Action fills a public `startups` table from the free yc-oss dataset. The browser scores startups, guesses emails (DNS-over-HTTPS MX check) and talks directly to the owner's Apps Script web app to create drafts and read their status. One Edge Function reads founders from a YC company page on demand; the existing `track-pixel` function gains a `kind=startup` branch.

**Tech Stack:** Vite + React 18 + TS + Tailwind/shadcn + TanStack Query + Supabase; Python 3.11 pipeline (unittest); Deno Edge Functions; Google Apps Script.

**Spec:** `docs/superpowers/specs/2026-12-08-startup-outreach-design.md`

## Global Constraints

- $0. No paid services, no cloud that needs a credit card, no LLM API keys. Supabase stays on the free tier.
- Never auto-send. The Apps Script never calls `GmailApp.sendEmail`, `draft.send()` or `MailApp`.
- No LinkedIn scraping; LinkedIn URLs only from the YC page's founders data.
- Never edit applied migrations; add new ones. Never run `supabase db push` or deploy functions without asking.
- The service-role key never goes in `src/`, `extension/` or Vercel client variables.
- Pipeline tests use `unittest` (CI runs `python -m unittest discover -s tests`), never pytest.
- Frontend gate: `npx vitest run`, `npm run lint` (0 errors), `npm run build`, `npm run build:extension`.
- Calm UI, little text: tabs with counts, icons, one-line results.
- Daily draft cap default 25. Low-confidence emails are not drafted until edited.
- Egress: select only listed columns, page size 30, staleTime 10 minutes.

## Review Focus

1. Founder with a one-word name or accents ("Zoë", "Ali") → email guess still valid ASCII, no "undefined". Test in Task 4.
2. Website with `www.`, a path or no scheme ("acme.ai/home") → domain `acme.ai`. Test in Task 4.
3. Apps Script returns per-item errors for some drafts → only successful rows become Drafted; the rest stay Queued with no crash. Test in Task 7.
4. The same founder email queued under two startups → drafted once. Test in Task 7.
5. Daily cap already reached → Generate drafts creates none and says so. Test in Task 7.

---

## Phase 1 — Data and daily sync (PR 1)

### Task 1: Migration

**Files:** Create `supabase/migrations/20261210120000_startup_outreach.sql`; Modify `src/integrations/supabase/types.ts` (add the three tables and the new column).

**Produces:** tables `startups`, `startup_outreach`, `outreach_settings`; column `user_profile.github_url`; RPC `record_startup_open(row_id uuid)`.

- [ ] Write the migration exactly per the spec's Data section: `startups` (`id text primary key`, the listed columns, `regions text[]`, `tags text[]`, `founders jsonb`, `jobs jsonb`, `batch_date date`), RLS select for `anon, authenticated`, no write policies. `startup_outreach` with `startup_id text references startups(id) on delete set null` (nullable, for manual entries), `company_name text`, `company_website text`, `status` CHECK over the six values, `email_confidence` CHECK (`high`,`medium`,`low`), `open_events timestamptz[] not null default '{}'`, unique index on `(user_id, startup_id, lower(email))`, index `(user_id, status)`, owner-only RLS for select/insert/update/delete, `updated_at` trigger via `public.update_updated_at_column()`. `outreach_settings` (`user_id` primary key, `apps_script_url text`, `apps_script_secret text`, `daily_draft_cap int not null default 25 check (daily_draft_cap between 1 and 100)`, `track_opens boolean not null default true`, `default_template_id uuid references email_templates(id) on delete set null`), owner-only RLS. `alter table user_profile add column if not exists github_url text default ''`. `record_startup_open(row_id uuid)`: `security definer`, appends `now()` to `open_events` only while `cardinality(open_events) < 20`; `grant execute ... to service_role` only.
- [ ] Add matching Row/Insert/Update types to `types.ts`.
- [ ] Verify: `npm run build` passes. (Migration is applied by the owner.)

### Task 2: `pipeline/yc_sync.py` + workflow

**Files:** Create `pipeline/yc_sync.py`, `tests/test_yc_sync.py`, `.github/workflows/yc-sync.yml`.

**Produces:** `map_company(raw: dict) -> dict | None`, `parse_batch_date(batch: str) -> str | None`, `domain_from_website(url: str) -> str`, `sync(client, companies: list[dict], *, now: datetime) -> dict` (returns `{"upserted": n, "unlisted": m}`), CLI `python -m pipeline.yc_sync`.

- [ ] Tests (unittest): `parse_batch_date("Winter 2026") == "2026-01-01"`, `"Summer 2025" -> "2025-06-01"`, `"Spring 2025" -> "2025-03-01"`, `"Fall 2024" -> "2024-09-01"`, `"X25" -> None`; `domain_from_website("https://www.acme.ai/home") == "acme.ai"`, `("acme.io") == "acme.io"`, `("") == ""`; `map_company` keeps `id` as string, copies slug/name/one_liner/batch/team_size/regions/tags/industry/website, sets `is_hiring` from `isHiring`, `locations` from `all_locations`, `logo_url` from `small_logo_thumb_url`, returns None without `id` or `name`, never includes `founders`/`jobs` (so upserts never wipe them); `sync` with a fake client records upsert batches of ≤ 200 rows with `on_conflict="id"` and then one update setting `is_hiring=false` for ids not in the feed.
- [ ] Run `python -m unittest tests.test_yc_sync` → fails (module missing).
- [ ] Implement. Download `https://yc-oss.github.io/api/companies/hiring.json` with `requests` (timeout 60). Client from `supabase.create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)`. Unlisting: select existing ids where `is_hiring` is true, update the difference in chunks of 200 with `.in_("id", chunk)`.
- [ ] Workflow `yc-sync.yml`: daily cron `"23 4 * * *"` + `workflow_dispatch`, Python 3.11, same secret check as `ingest.yml`, `pip install -r pipeline/requirements.txt`, `python -m pipeline.yc_sync`.
- [ ] Run full `python -m unittest discover -s tests` → OK. Commit; ship PR 1.

## Phase 2 — Discover and board (PR 2)

### Task 3: Score

**Files:** Create `src/lib/startups.ts`, `src/lib/startups.test.ts`.

**Produces:** `type Startup` (columns of `startups` used by the UI), `scoreStartup(s: Startup, skills: string[], today: Date): number` (integer 0–10), `locationFit(regions: string[], locations: string): 1 | 0 | -2`.

- [ ] Tests: W26 batch, team 1, tags `["AI","B2B","Developer Tools"]`, regions `["Remote"]`, skills `["typescript"]` scores ≥ 8; a 2012 batch, team 500, US-only on-site (`regions ["United States of America","America / Canada"]`) scores ≤ 2; score never < 0 or > 10; `locationFit(["Europe"], "")` = 1, `(["Fully Remote"], "")` = 1, `([], "Stockholm, Sweden")` = 1, `(["United States of America"], "SF")` = -2.
- [ ] Implement per spec weights: role fit ≤ 4 (engineering terms in tags/one_liner: developer tools, infrastructure, AI, B2B, SaaS, engineering, API, plus each matched skill, capped), recency ≤ 3 (≤ 18 months 3, ≤ 36 months 1), team ≤ 2 (≤ 15 → 2, ≤ 50 → 1), location −2..1; clamp 0–10.

### Task 4: Email guess + MX

**Files:** Create `src/lib/emailGuess.ts`, `src/lib/emailGuess.test.ts`.

**Produces:** `domainFromWebsite(url: string): string`, `emailCandidates(fullName: string, domain: string): string[]`, `guessEmail(input: { fullName: string; domain: string; teamSize: number | null; hasMx: boolean }): { email: string; confidence: "high" | "medium" | "low" }`, `hasMx(domain: string, fetchImpl?: typeof fetch): Promise<boolean>`.

- [ ] Tests: candidates for `"Michael Baron", "aurorincad.com"` are exactly `["michael@…","michael.baron@…","michaelbaron@…","m.baron@…","mbaron@…"]` in that order; `"Zoë Ölund"` → starts with `zoe@`; single name `"Ali"` → `["ali@…"]` only; `domainFromWebsite("acme.ai/home") === "acme.ai"`, `("https://www.Acme.ai") === "acme.ai"`; guess with MX + team 5 → high `michael@`; MX + team 40 → medium; no MX → low; `hasMx` with a fake fetch returning `{ Status: 0, Answer: [{ type: 15 }] }` → true, `{ Status: 3 }` → false, a throwing fetch → false.
- [ ] Implement. Strip accents with `normalize("NFD").replace(/[̀-ͯ]/g, "")`, drop non `[a-z]`. `hasMx` calls `https://dns.google/resolve?name=${domain}&type=MX`.

### Task 5: Founders Edge Function

**Files:** Create `supabase/functions/_shared/ycPage.ts`, `supabase/functions/startup-founders/index.ts`, `src/lib/ycPage.test.ts` (imports the shared parser).

**Produces:** `parseYcCompanyPage(html: string): { founders: Founder[]; jobs: YcJob[] }` where `Founder = { name: string; title: string; linkedin_url: string | null; twitter_url: string | null }`, `YcJob = { title: string; location: string; url: string }`. Endpoint `POST /functions/v1/startup-founders` body `{ startup_id: string }` → `{ founders, jobs }`.

- [ ] Tests on a small fixture string shaped like the real page (`data-page="{&quot;props&quot;:{&quot;company&quot;:{&quot;founders&quot;:[{&quot;full_name&quot;:&quot;Ada Byron&quot;,&quot;title&quot;:&quot;CEO&quot;,&quot;linkedin_url&quot;:&quot;https://linkedin.com/in/ada&quot;}]}}}"`): one founder with those fields; HTML entities decoded; page without `data-page` → `{ founders: [], jobs: [] }`; inactive founders (`is_active: false`) skipped.
- [ ] Implement parser: regex out `data-page="…"`, decode `&quot; &amp; &#x27; &lt; &gt;`, `JSON.parse`, find `props.company.founders` (fallback: first `founders` array anywhere) and `props.company.jobs` / `jobPostings` if present.
- [ ] Function: requires a signed-in user (verify JWT via `supabase.auth.getUser`), reads `slug` + `founders_fetched_at` with the service role, returns cached data if fetched < 30 days ago, else fetches `https://www.ycombinator.com/companies/${slug}` once (User-Agent `swejobs/1.0`), saves `founders`, `jobs`, `founders_fetched_at`. CORS headers like `send-email`.

### Task 6: Outreach page — Discover + board

**Files:** Replace `src/pages/Outreach.tsx`; Create `src/hooks/useStartups.ts`, `src/hooks/useStartupOutreach.ts`, `src/components/outreach/StartupCard.tsx`, `src/components/outreach/OutreachTabs.tsx`, `src/components/outreach/AddStartupDialog.tsx`; Create `src/pages/Outreach.test.tsx`.

**Consumes:** Tasks 3–5. **Produces:** `useStartups({ search, region, page })`, `useStartupOutreach()` (rows + `queue(startup)`, `setStatus(id, status)`, `updateEmail(id, email)`), tab ids `discover | queued | drafted | sent | replied | skipped | not_interested`.

- [ ] Test (RTL with mocked hooks): Discover lists cards sorted by score with the score shown; clicking Queue calls `queue`; the Queued tab shows a low-confidence row with an "Edit email" control and the count chip; no visible paragraph text longer than one line in the header.
- [ ] Implement per spec Screens sketch. Queue: call `startup-founders`, then for each founder `hasMx` + `guessEmail`, insert `startup_outreach` rows (`status 'queued'`). Discover hides startups the user already has rows for in `skipped`/`not_interested`. Manual add dialog (name, website, founder name, email) inserts a `startup_outreach` row with `startup_id` null and `company_name` / `company_website` set (users cannot write `startups`).
- [ ] Gate: vitest, lint, build. Commit; ship PR 2. Old SMTP UI is gone from this page from here on (the page is replaced); `email_config` and `send-email` remain untouched in the database.

## Phase 3 — Gmail drafts via Apps Script (PR 3)

### Task 7: Draft builder, Apps Script client, generate flow

**Files:** Create `src/lib/outreachDraft.ts` (+ test), `src/lib/appsScript.ts` (+ test), `src/lib/outreachGenerate.ts` (+ test), `extension/apps-script/Code.gs`, `src/components/outreach/ConnectGmailSheet.tsx`, `src/components/outreach/OutreachSettingsSheet.tsx`; Modify `src/pages/Outreach.tsx`, `src/pages/Profile.tsx` (GitHub field).

**Produces:**
- `buildDraft(input: { subject: string; body: string; vars: { first_name: string; company: string; one_liner: string; role: string }; profile: { full_name: string; headline: string; linkedin_url: string; github_url: string; portfolio_url: string }; pixelUrl: string | null }): { subject: string; html: string; text: string }`
- `createAppsScriptClient(url: string, secret: string, fetchImpl?: typeof fetch)` → `{ ping(): Promise<{ ok: boolean; email: string }>; createDrafts(drafts: DraftRequest[]): Promise<DraftResult[]>; status(items: StatusRequest[]): Promise<StatusResult[]> }` with `DraftRequest = { key: string; to: string; subject: string; html: string; text: string }`, `DraftResult = { key: string; draftId?: string; messageId?: string; threadId?: string; error?: string }`, `StatusRequest = { key: string; draftId: string; threadId: string }`, `StatusResult = { key: string; draftExists: boolean; sentAt: string | null; repliedAt: string | null }`
- `gmailDraftUrl(messageId: string): string`
- `pickRowsToDraft(rows: OutreachRow[], n: number, capRemaining: number): OutreachRow[]` and `capRemaining(rows: OutreachRow[], cap: number, today: Date): number`
- `statusPatch(row: OutreachRow, s: StatusResult): Partial<OutreachRow> | null`

- [ ] Tests: `buildDraft` fills all four vars; signature lists only filled links in order LinkedIn · GitHub · Portfolio; html escapes `<` in vars; with `pixelUrl` the html ends with a 1×1 `<img>` and text has no pixel; `pickRowsToDraft` skips low confidence, skips rows whose lowercased email is already drafted/sent on another row, returns at most `min(n, capRemaining)` ordered by score; `capRemaining` with 25 cap and 25 rows `drafted_at` today → 0; `createDrafts` posts `text/plain` JSON with `action: "createDrafts"` and the secret, and maps a mixed response (one ok, one `{ error }`); `statusPatch`: draft gone + `sentAt` → `{ status: "sent", sent_at, follow_up_on: +3 working days }`; `repliedAt` → `{ status: "replied", replied_at }`; draft still there → null.
- [ ] `Code.gs`: `doPost(e)` parses JSON, compares `secret` to `PropertiesService.getScriptProperties().getProperty("SWEJOBS_SECRET")`, routes `ping` (`Session.getActiveUser().getEmail()`), `createDrafts` (≤ 25, `GmailApp.createDraft(to, subject, text, { htmlBody: html })`, returns `draft.getId()`, `draft.getMessage().getId()`, `draft.getMessage().getThread().getId()`), `status` (`GmailApp.getDraft(id)` in try/catch → exists; thread via `GmailApp.getThreadById`; `sentAt` = first message from me not in drafts; `repliedAt` = first later message whose `getFrom()` is not me). Returns `ContentService.createTextOutput(JSON.stringify(...)).setMimeType(JSON)`. No send calls anywhere; a header comment says so.
- [ ] Connect sheet: steps, a "Copy script" button (imports `Code.gs?raw`), generates a random secret, URL field, "Test" → `ping` shows the connected Gmail address; saves to `outreach_settings`.
- [ ] Generate drafts: picks rows, builds drafts, calls script, writes ids + `drafted_at` + status `drafted` only for successes, upserts founder into `recruiters`, shows "N drafts in Gmail" (or "Daily limit reached"). Status sync on page open (≤ every 10 min) and refresh button: applies `statusPatch`; on `sent` inserts an `outreach_touches` row with `recruiter_id`, `follow_up_on`.
- [ ] Without settings: button reads "Connect Gmail"; cards offer `mailtoHref` instead.
- [ ] Gate; commit; ship PR 3.

## Phase 4 — Opens (PR 4)

### Task 8: Startup opens

**Files:** Modify `supabase/functions/track-pixel/index.ts`; Create `src/lib/opens.ts` (+ test); Modify `StartupCard.tsx`.

**Produces:** `visibleOpens(openEvents: string[], sentAt: string | null): number`; pixel URL `${SUPABASE_URL}/functions/v1/track-pixel?kind=startup&id=${row.id}`.

- [ ] Tests: opens before `sentAt + 2 min` ignored; null `sentAt` → 0; three later opens → 3.
- [ ] `track-pixel`: when `kind === "startup"` call `record_startup_open({ row_id: id })`, else existing behaviour unchanged.
- [ ] Card shows "≈ opened N×" (eye icon + count) only when > 0; drafts include the pixel only when `track_opens` is on.
- [ ] Gate; commit; ship PR 4. Report owner steps: apply migration, deploy `startup-founders`, redeploy `track-pixel`, install Apps Script.
