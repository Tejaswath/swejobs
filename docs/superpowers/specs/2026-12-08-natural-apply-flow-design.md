# Natural apply flow: design

Date: 2026-12-08 · Status: approved by owner in chat ("quick wins first, then the rebuild"; "just build it")

## Intent

SweJobs works, but using it doesn't feel seamless. The owner wants finding a role, applying, and following up to
feel natural: open the app, see what needs doing, act, and have the app remember what happened without bookkeeping.
Time spent fighting the UI is time not spent applying before the permit deadline.

Ideas are borrowed from Applyr (a friend's Next.js tracker) where they fit SweJobs' rules.

## Goals

- The first screen answers "what should I do now?" (Today).
- Explore surfaces fresh roles first and makes old ones obvious.
- Applying is logged by answering one prompt, not by remembering to click "I applied".
- Seen roles get out of the way.
- One place for everything in flight (Pipeline), including saved roles.
- Outreach is a natural part of an application: who to contact, a drafted message to copy, a reminder to follow up.
- The extension saves a role in two clicks.

## Non-goals

- No email sending from SweJobs, no open-tracking pixel, no auto-send of anything. The user sends from their own client.
- No LLM drafting yet (the local-AI/MCP stage comes later per the revival brief §8).
- No LinkedIn scraping or overlays.
- No deleting old screens, code or tables. Retired screens move under "More".

## Anti-goals (failure even if it "works")

- Anything that costs money or grows Supabase storage/egress noticeably (seen-state lives in the browser).
- A prompt that nags: the "Did you apply?" bar must be easy to dismiss and never repeat for the same job.
- Breaking existing applications/tracked-jobs data.

## Constraints

- $0, Supabase free tier, Vercel hobby. Service-role key never in `src/` or `extension/`.
- Never edit applied migrations; additive ones only (owner OK'd applying them via psql with `SUPABASE_DB_URL`).
- Owner OK'd merging each PR once checks pass and it has been checked in the running app.
- `src/pages/Jobs.tsx` is 2,680 lines with no type-check safety net (363 pre-existing tsc errors; CI doesn't run tsc),
  so changes ship as small PRs, each verified in the dev server.

## Approaches considered

1. **Quick wins first, then the rebuild (picked).** Phase 1 improves Explore in place; Phase 2 splits Jobs.tsx and
   builds Today, Pipeline, People and the extension changes. Improvements land within days and every step moves toward
   the end state.
2. **Full rebuild now.** Cleaner end result, but nothing improves for ~2 weeks and a big-bang rewrite of an untested,
   untyped page risks silent regressions.
3. Polish only (copy, spacing). Rejected: doesn't fix the flow, which is the actual complaint.

## What already exists (build on it)

- Applications page: a table with inline status `Select`, status history, a "consider following up" hint at 14 days.
- Explore: `hiddenJobIds` in localStorage, `upsertTracking` mutation that writes `tracked_jobs` and, for "applied",
  an `applications` row; sort options Recommended / Resume match / Deadline / Newest.
- `suitabilityScore()` in `src/lib/jobRanking.ts`: freshness only adds up to +10 and never penalises age.
- Extension popup: sign-in, editable company/title/URL/status/notes, recruiter detection, "Save application".
- Tables `recruiters`, `email_templates` (user-owned, RLS). `email_logs` belongs to the SMTP feature and has 30-day
  retention, so it is not reused.

## Phase 1: Explore flow (in place)

**1. Freshness.**
- `suitabilityScore`: age penalty when there's no deadline (over 30 days: −6, over 60 days: −12) so long-open ATS
  postings stop topping Recommended. Freshness becomes the first tie-breaker.
- Cards show posting age ("2d", "3w") and a NEW badge for under 24 hours.
- A "Posted" filter: Any / 24 hours / 3 days / 7 days / 30 days.
- Clearer reason copy: "Strong title signal" becomes "Title matches your target roles".

**2. "Did you apply?" prompt (from Applyr).**
- Clicking "View posting" records `{jobId, title, company, at}` in sessionStorage.
- When the tab becomes visible again at least 15 seconds later, a bottom bar asks
  "Did you apply to {title} at {company}?" with three answers:
  - **Yes, I applied** uses the existing applied path, so the job lands in Applications.
  - **Not for me** hides the job.
  - **Later** saves it.
  - **×** dismisses the bar.
- Each job is asked about once. The bar shows only when signed in.
- The "Use I applied only after you submit" hint is removed; the manual button stays.

**3. Hide seen (from Applyr).** Opening a job marks it seen (localStorage, capped at 3,000 ids). Seen cards are dimmed,
and a "Hide seen" toggle removes them.

**4. Filter chips + remembered view (from Applyr).**
- Active filters show as removable chips above the list, with "Clear all".
- Sort, lens and toggles persist in localStorage. URL params still win.

## Phase 2: end-state screens

**5. Split Jobs.tsx (no behaviour change).** Extract the list card, filter bar, detail panel and data hooks into
`src/components/jobs/` and `src/hooks/`. The existing `Jobs.integration.test.tsx` must keep passing.

**6. Today (replaces Overview at `/` when signed in).** Four blocks:
- **Closing this week:** matched roles you haven't applied to, deadline within 7 days, plus saved roles with deadlines.
- **New since your last visit:** top new matches.
- **Follow-ups due:** applications with no status change for 7 days or more, and outreach follow-ups that are due.
- **Quick stats (from Applyr):** applied today, this week, interviews.

Signed-out visitors keep the current hero. Nav item "Overview" is renamed "Today".

**7. Pipeline (Applications + Saved Jobs in one place).**
- Stage tabs: Saved (from `tracked_jobs`), Applied, Interviewing (`oa` + `interviewing`), Offer, Closed (`rejected`
  + `withdrawn`), each with a count.
- Quick stats at the top. Pressing `n` opens "Add application" (from Applyr).
- "Saved Jobs" leaves the main nav, and `/tracked` redirects to `/applications?stage=saved`.

**8. People (outreach without sending).**
- New additive migration: table `outreach_touches` with columns `id`, `user_id`, `recruiter_id` (FK recruiters, ON
  DELETE CASCADE), `application_id` (FK applications, ON DELETE SET NULL), `channel` (email | linkedin | other),
  `message`, `sent_at`, `follow_up_on` (date), `replied_at`, `created_at`. RLS is owner-only and there is no retention
  policy (tiny, user-owned).
- On an application: a "People" section to add a contact (existing `recruiters`) and "Draft message" from a template.
  Templates fill in `{first_name}`, `{company}` and `{role}`. You can Copy it, or Open it in your mail app via
  `mailto:`. "Mark as sent" logs a touch with a follow-up 5 working days later, and "Got a reply" sets `replied_at`.
- New `/people` page in the main nav: contacts with last touch and next follow-up. The old SMTP Outreach page stays
  reachable under More.

**9. Extension popup.**
- Two primary buttons, "Save for later" and "I applied", replace the status select + "Save application".
- When the role is already tracked, it shows "Already in your pipeline · Applied 3 Dec" with an "Open in SweJobs" link.
- Recruiter and fill tools collapse under "More".

## Nav after both phases

Today · Explore · Pipeline · People, plus More with Resume library, Saved searches, Outreach (old), Export, Privacy,
Admin.

## Verification

- vitest unit tests for each pure helper:
  - age penalty and freshness labels
  - the seen store (cap and dedupe)
  - prompt eligibility (time away, once per job)
  - template filling
  - follow-up date (working days)
  - pipeline stage grouping
- Existing integration tests stay green. Lint, `build`, and `build:extension` must pass.
- Each PR is checked in the local dev server against live data before merging.

## Left to the builder

Exact spacing, colours and copy within the existing Tailwind/shadcn style; component boundaries in the split; the
order of PRs within a phase.
