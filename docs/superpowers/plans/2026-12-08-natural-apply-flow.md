# Natural Apply Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make finding, applying to and following up on roles feel natural: fresh roles first, one-tap "Did you apply?",
seen roles out of the way, one Pipeline, outreach without sending, a two-click extension.

**Architecture:** Pure logic goes in small `src/lib/*.ts` modules with vitest tests; React files only wire them up.
Browser-only state (seen ids, prompt state, view prefs) lives in local/session storage, never in Supabase. There is one
additive migration (`outreach_touches`). Each task is one PR, merged after green CI and a dev-server check.

**Tech Stack:** Vite + React 18 + TS, Tailwind/shadcn, TanStack Query, Supabase JS, vitest + Testing Library, Chrome MV3.

**Spec:** `docs/superpowers/specs/2026-12-08-natural-apply-flow-design.md`

## Global Constraints

- $0. No new services or dependencies.
- No email sending, no tracking pixel, no auto-send, no LinkedIn scraping.
- Never delete old screens, code or tables. Retired screens move under "More".
- Migrations are additive only, applied with `psql "$SUPABASE_DB_URL" -f <file>`. Never edit an applied migration.
- Service-role key never in `src/` or `extension/`.
- Gate for every PR: `npm run lint` (0 errors), `npx vitest run`, `npm run build`, `npm run build:extension`. Then a
  check in the dev server (`.claude/launch.json` "web" at the Projects root), then merge.
- Copy rules: "Did you apply to {title} at {company}?", "Yes, I applied", "Not for me", "Later", "Hide seen",
  "Clear all", "Title matches your target roles", "Already in your pipeline".

## Review Focus

1. Corrupt or old JSON in local storage (seen ids, prefs, prompt state) must fall back to defaults, never crash Explore.
2. Saved prefs holding a value that no longer exists (old sort id, removed lens) must be ignored, not applied.
3. Jobs with no `published_at` get no age label and no age penalty, pass "Any", and are excluded by windowed
   "Posted" filters.
4. Opening a second posting before returning asks only about the latest one, and a job is never asked about twice.
5. A template whose variable has no value (contact with no first name) keeps the visible `{first_name}` placeholder.
   It must not silently produce "Hi ,".

---

### Task 1: Freshness (PR `feat/explore-freshness`)

**Files:**
- Modify: `src/lib/jobRanking.ts` (age penalty, reason copy)
- Modify: `src/lib/jobListDisplay.ts` (age label, NEW, posted window)
- Modify: `src/pages/Jobs.tsx` (card badges, Posted filter, tie-break order)
- Test: `src/lib/jobRanking.test.ts`, `src/lib/jobListDisplay.test.ts`

**Interfaces:**
- Produces:
  - `agePenalty(publishedAt: unknown, deadline: unknown, now: Date): number`
  - `postedAgeShort(publishedAt: string | null | undefined, now?: Date): string | null`
  - `isNewPosting(publishedAt, now?): boolean`
  - `type PostedWithin = "any" | "24h" | "3d" | "7d" | "30d"`
  - `POSTED_WITHIN_OPTIONS: Array<{ id: PostedWithin; label: string }>`
  - `passesPostedWithin(publishedAt, window: PostedWithin, now?): boolean`

- [ ] Write the failing tests:
  - `agePenalty`: 20 days → 0; 31 days → −6; 61 days → −12; 61 days with a deadline → 0; missing date → 0.
  - `suitabilityScore` for a 61-day-old direct job is 12 lower than for the same job at 2 days, minus the freshness
    gap.
  - The reason list contains "Title matches your target roles" and not "Strong title signal".
  - `postedAgeShort`:
    - 3 hours ago → "today"
    - 2 days → "2d"
    - 15 days → "2w"
    - 70 days → "2mo"
    - null → null
  - `isNewPosting`: true under 24h, false at 25h.
  - `passesPostedWithin`:
    - "3d" with a 2-day-old job → true; with a 4-day-old job → false.
    - "any" with null → true.
    - "7d" with null → false.
- [ ] Run `npx vitest run src/lib/jobRanking.test.ts src/lib/jobListDisplay.test.ts`. Expect FAIL.
- [ ] Implement. Apply `agePenalty` in `suitabilityScore` before the clamp. Bucket boundaries are strict `>`.
- [ ] Run the tests. Expect PASS.
- [ ] Wire up `Jobs.tsx`:
  - The list card shows `postedAgeShort` in muted text, plus a `NEW` badge (emerald) when `isNewPosting`.
  - A `postedWithin` state (default "any") gets a Select labelled "Posted" next to the sort, and filters
    `rankAndFilterJobs`.
  - In `recommendationTieBreak`, move the freshness comparison to run first.
- [ ] Run the gate, check in the dev server (the Spotify Lever role is no longer first), then commit, open the PR and
  merge.

### Task 2: "Did you apply?" prompt (PR `feat/apply-prompt`)

**Files:**
- Create: `src/lib/applyPrompt.ts`, `src/lib/applyPrompt.test.ts`, `src/components/jobs/ApplyPromptBar.tsx`
- Modify: `src/pages/Jobs.tsx`

**Interfaces:**
- Produces:
  - `type PendingApply = { jobId: number; title: string; company: string; url: string | null; at: number }`
  - `type KV = Pick<Storage, "getItem" | "setItem" | "removeItem">`
  - `recordPostingOpen(session: KV, job: PendingApply): void`. Key `swejobs.apply-prompt.pending`; overwrites any
    earlier entry.
  - `takeEligiblePrompt(session: KV, local: KV, now: number, minAwayMs = 15_000): PendingApply | null`. Returns null
    when there's nothing pending, when less than `minAwayMs` has passed, or when the job was already asked. Clears the
    pending entry when it returns a job.
  - `markAsked(local: KV, jobId: number): void`. Key `swejobs.apply-prompt.asked`, keeps the last 500 ids.
  - `ApplyPromptBar` props:
    `{ pending: PendingApply; onApplied(): void; onNotForMe(): void; onLater(): void; onDismiss(): void }`.

- [ ] Write the failing tests:
  - Eligible after 16s; null at 10s.
  - Null after `markAsked` for that id.
  - A second `recordPostingOpen` replaces the first (Review Focus 4).
  - Garbage JSON in either key → null, no throw (Review Focus 1).
  - The asked list is capped at 500.
- [ ] Run `npx vitest run src/lib/applyPrompt.test.ts`. Expect FAIL.
- [ ] Implement `applyPrompt.ts`, then run the tests. Expect PASS.
- [ ] Generalise `upsertTracking` so it takes
  `{ jobId, status, notes, company, title, url, employerName?, roleFamily? }` instead of reading
  `selectedId`/`detail`. Update the existing callers.
- [ ] In `Jobs.tsx`:
  - The "View posting" `onClick` calls `recordPostingOpen` when signed in.
  - Listen for `visibilitychange` and `focus`. On becoming visible, call `takeEligiblePrompt` and render
    `ApplyPromptBar` fixed at the bottom-centre.
  - Every answer calls `markAsked`:
    - Applied → status "applied".
    - Not for me → add to `hiddenJobIds`.
    - Later → status "saved".
  - Remove the hint sentence "Read the posting on the company site first…".
- [ ] Run the gate. In the dev server, click View posting, switch tabs for 15s or more, come back, and check the bar
  appears and "Yes" lands the job in Applications. Then PR and merge.

### Task 3: Hide seen, filter chips, remembered view (PR `feat/explore-view-state`)

**Files:**
- Create: `src/lib/exploreViewState.ts`, `src/lib/exploreViewState.test.ts`
- Modify: `src/pages/Jobs.tsx`

**Interfaces:**
- Produces:
  - `loadSeen(local: KV): Set<number>` and `addSeen(local: KV, id: number): Set<number>`. Key
    `swejobs.jobs.seen-ids`, capped at 3,000; the oldest are dropped first and ids are deduped.
  - `type ExploreViewPrefs` with fields:
    - `sortBy: JobSort`, `lens: Lens`, `lang: "all" | "en" | "sv" | "mixed"`, `remoteOnly`,
      `hideSwedishRequired`, `hideCitizenshipRestricted`, `hideThreePlusYears`, `hideConsultancies`,
      `confirmedGraduateOnly`, `postedWithin: PostedWithin`, `hideSeen` (the unnamed ones are `boolean`).
  - `loadViewPrefs(local: KV, allowed: { sorts: string[]; lenses: string[] }): Partial<ExploreViewPrefs>`. Drops
    unknown values.
  - `saveViewPrefs(local: KV, prefs: ExploreViewPrefs): void`. Key `swejobs.explore.view-prefs`.
  - `activeFilterChips(prefs: ExploreViewPrefs, search: string): Array<{ id: keyof ExploreViewPrefs | "search"; label: string }>`.
    One chip per filter that differs from its default.

- [ ] Write the failing tests:
  - The seen cap holds at 3,000 with the oldest dropped first, and adding an existing id doesn't duplicate it.
  - Corrupt JSON → empty set or `{}` (Review Focus 1).
  - `sortBy: "removed_sort"` is dropped (Review Focus 2).
  - Chips: with only `remoteOnly=true` and search "rust", the result is exactly 2 chips: "Remote only" and
    "“rust”".
- [ ] Run, expect FAIL. Implement, run, expect PASS.
- [ ] In `Jobs.tsx`:
  - Initial state is URL param, else saved pref, else the current default.
  - Save prefs on change.
  - Selecting a job calls `addSeen`. Seen cards get `opacity-60`.
  - A "Hide seen" switch sits in the filter row.
  - The chip row above the list: each chip resets its own filter to the default; "Clear all" resets everything.
- [ ] Run the gate and the dev-server check, then PR and merge.

### Task 4: Split Jobs.tsx (PR `refactor/split-jobs-page`)

**Files:**
- Create: `src/components/jobs/JobListCard.tsx`, `src/components/jobs/JobDetailPanel.tsx`,
  `src/components/jobs/ExploreFilterBar.tsx`
- Modify: `src/pages/Jobs.tsx` (moves `JobTimingStrip` and the detail/list/filter JSX out)
- Test: `src/pages/Jobs.integration.test.tsx` (unchanged, must stay green)

**Interfaces:**
- Produces: presentational components taking typed props. They hold no data fetching except what the detail panel
  already owns.

- [ ] Run `npx vitest run src/pages/Jobs.integration.test.tsx` and record the baseline (PASS).
- [ ] Move one component at a time. Run the integration test after each move. Expect PASS.
- [ ] Gate: the `tsc` error count must not rise above the baseline (363).
- [ ] Check in the dev server that list, detail, filters, apply, save and hide all still work. Then PR and merge.

### Task 5: Pipeline (PR `feat/pipeline`)

**Files:**
- Create: `src/lib/pipeline.ts`, `src/lib/pipeline.test.ts`
- Modify:
  - `src/pages/Applications.tsx` (stage tabs, stats, `n` shortcut, Saved tab)
  - `src/components/AppLayout.tsx` (nav)
  - `src/App.tsx` (`/tracked` redirect)
  - `src/components/AppLayout.integration.test.tsx`

**Interfaces:**
- Produces:
  - `type PipelineStage = "saved" | "applied" | "interviewing" | "offer" | "closed"`
  - `stageForStatus(status: string): Exclude<PipelineStage, "saved">`. `oa` and `interviewing` map to "interviewing";
    `rejected` and `withdrawn` map to "closed"; unknown values map to "applied".
  - `countByStage(apps: { status: string }[], savedCount: number): Record<PipelineStage, number>`
  - `quickStats(apps: { status: string; applied_at: string }[], now?: Date): { appliedToday: number; appliedThisWeek: number; interviews: number }`.
    The week starts Monday (local); interviews counts the "interviewing" stage.
  - `isTypingTarget(el: EventTarget | null): boolean`. True for input, textarea, select and contenteditable.

- [ ] Write the failing tests for each function, including a Monday boundary for `appliedThisWeek` and an unknown
  status.
- [ ] Run, expect FAIL. Implement, run, expect PASS.
- [ ] `Applications.tsx`:
  - Tabs driven by `?stage=` (default "applied"), each with a count.
  - A stats strip.
  - Pressing `n` (when `!isTypingTarget`) opens the create dialog.
  - The "saved" tab queries `tracked_jobs` with status "saved" joined to jobs (same select as `TrackedJobs.tsx`) and
    offers "Mark applied" (inserts an application and sets the tracked status to "applied") and "Remove".
- [ ] Nav: rename "Applications" to "Pipeline" and remove "Saved Jobs" from `NAV_ITEMS`. `/tracked` becomes
  `<Navigate to="/applications?stage=saved" replace />`. Update the AppLayout test to expect "Pipeline" and no
  "Saved Jobs".
- [ ] Run the gate and the dev-server check, then PR and merge.

### Task 6: People and outreach log (PR `feat/people`)

**Files:**
- Create:
  - `supabase/migrations/20261209120000_outreach_touches.sql`
  - `src/lib/outreach.ts`, `src/lib/outreach.test.ts`
  - `src/components/people/PeopleSheet.tsx`
  - `src/pages/People.tsx`
- Modify:
  - `src/integrations/supabase/types.ts` (add the table)
  - `src/pages/Applications.tsx` (row action "People")
  - `src/App.tsx`, `src/components/AppLayout.tsx` (nav "People"; "Outreach" stays in More)

**Interfaces:**
- Produces:
  - The table `outreach_touches(id uuid pk default gen_random_uuid(), user_id uuid not null → auth.users on delete cascade, recruiter_id uuid not null → recruiters on delete cascade, application_id uuid → applications on delete set null, channel text not null default 'email' check in ('email','linkedin','other'), message text not null default '', sent_at timestamptz not null default now(), follow_up_on date, replied_at timestamptz, created_at timestamptz not null default now())`.
    It has four owner-only RLS policies (same pattern as `recruiters`) and an index on `(user_id, follow_up_on)`.
  - `fillTemplate(text: string, vars: { first_name?: string; company?: string; role?: string }): string`. Placeholders
    with empty values stay as written (Review Focus 5).
  - `addWorkingDays(date: Date, days: number): Date`. Skips Saturday and Sunday.
  - `mailtoHref(email: string, subject: string, body: string): string`. Uses `encodeURIComponent`.
  - `firstName(fullName: string): string`

- [ ] Write the failing tests:
  - `fillTemplate`: "Hi {first_name} at {company}" with `{company: "Spotify"}` → "Hi {first_name} at Spotify".
  - `addWorkingDays`: Friday 2026-12-11 + 5 → Friday 2026-12-18; Wednesday + 3 → Monday.
  - `mailtoHref`: spaces and newlines are encoded.
  - `firstName`: "Anna Svensson" → "Anna"; "" → "".
- [ ] Run, expect FAIL. Implement, run, expect PASS.
- [ ] Write the migration. Apply it with `psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261209120000_outreach_touches.sql`.
  Verify with `\d public.outreach_touches` and a check that RLS is enabled. If `SUPABASE_DB_URL` is missing, ship the
  UI behind a check that hides People when the table is absent (PGRST205 / 42P01) and tell the owner which file to run.
- [ ] `PeopleSheet` (opened from an application row):
  - Lists the contacts at that company (`recruiters`, matched case-insensitively on `company`) and lets you add one.
  - Template picker (`email_templates`) and an editable draft.
  - Buttons: Copy, "Open in mail app" (`mailto:`), "Mark as sent" (inserts a touch with
    `follow_up_on = addWorkingDays(today, 5)`), and "Got a reply" (sets `replied_at`).
- [ ] The `People.tsx` page lists contacts with their last touch, next follow-up and linked application.
- [ ] Run the gate and the dev-server check, then PR and merge.

### Task 7: Today (PR `feat/today`)

**Files:**
- Create: `src/lib/today.ts`, `src/lib/today.test.ts`, `src/pages/Today.tsx`
- Modify: `src/pages/Index.tsx` (signed in renders `<Today />`; signed out keeps the current page),
  `src/components/AppLayout.tsx` (rename "Overview" to "Today")

**Interfaces:**
- Consumes: `quickStats` (Task 5) and the `outreach_touches` shape (Task 6). Also `jobTimingSummary` and
  `deadlineShowsInList` from `jobListDisplay`.
- Produces:
  - `type FollowUp = { kind: "application" | "outreach"; id: string; title: string; company: string; dueLabel: string }`
  - `followUpsDue(apps: { id: string; status: string; company: string; job_title: string; applied_at: string; updated_at: string }[], touches: { id: string; follow_up_on: string | null; replied_at: string | null; recruiter_name: string; company: string }[], now?: Date): FollowUp[]`.
    An application is due when its status is "applied" and `updated_at` is 7 or more days old. A touch is due when
    `follow_up_on` is on or before today and `replied_at` is null.
  - `closingThisWeek<T extends { id: number; application_deadline: string | null }>(jobs: T[], appliedJobIds: Set<number>, now?: Date): T[]`.
    Returns jobs with a deadline 0–7 days out that you haven't applied to, soonest first.

- [ ] Write the failing tests: 6 days old → not due, 7 → due; a replied touch → not due; a deadline 8 days out →
  excluded; an applied id → excluded.
- [ ] Run, expect FAIL. Implement, run, expect PASS.
- [ ] `Today.tsx` has four sections in this order: stats strip, Closing this week, Follow-ups due, New since your last
  visit (reuse `OVERVIEW_LAST_VISIT_KEY`, max 6). Each row links to `/jobs?job=<id>` or the Pipeline/People item. Empty
  states are one line each. If the touches query errors (table absent), skip outreach items.
- [ ] Run the gate and the dev-server check, then PR and merge.

### Task 8: Extension popup (PR `feat/extension-two-click`)

**Files:**
- Modify: `extension/popup.html`, `extension/src/popup.js`, `extension/popup.css`

**Interfaces:**
- Consumes: the popup's existing save routine (currently reads `#status`). It is refactored to
  `saveApplication(status: "saved" | "applied")`.

- [ ] Replace the `#status` select and `#save-application` with `#save-later` ("Save for later") and `#save-applied`
  ("I applied"), both calling `saveApplication`.
- [ ] Wrap the recruiter section, `#autofill` and `#fill-application` in a `<details id="more-tools"><summary>More</summary>`.
- [ ] When the page is already tracked, `#saved-state-banner` reads "Already in your pipeline · {Status} {d Mon}" and
  links to `https://swejobs.vercel.app/applications`.
- [ ] Run the gate (`build:extension` runs the bundle verifier). Load the unpacked `extension/dist` and check it on a
  Greenhouse or Lever page if possible. Otherwise check the popup HTML renders. Then PR and merge.
