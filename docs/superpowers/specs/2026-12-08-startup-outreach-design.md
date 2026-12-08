# Startup outreach (YC first) — design

Date: 2026-12-08. Status: draft for owner approval.

## Why

The owner wants to cold-email founders of startups that are hiring engineers, starting with YC companies,
the way the reference "YC Outreach" tool does it: a scored list of companies, founders with a best-guess
email, "Generate 20 drafts", then open each draft in Gmail and send it by hand. Every email must carry
the owner's two Gmail trackers (Mailsuite and Snov.io), so that if one fails the other still reports
opens. Each email should carry the owner's LinkedIn, GitHub and portfolio links.

Success: from SweJobs, the owner can queue 20 relevant founders, get 20 personalised drafts in Gmail in
one click, send them from Gmail with both trackers on, and see in SweJobs which ones were sent, which
got replies, and when to follow up.

## Key constraint that shapes everything

Mailsuite and Snov.io are Gmail browser extensions. They add their tracking image only when the owner
clicks **Send in Gmail on the web with the extensions on**. Mail sent any other way (our server over
SMTP, Gmail on a phone, an Apps Script `sendEmail`) is not tracked by them. So SweJobs must **create
drafts in the owner's Gmail and never send**. This also matches the standing rule: never auto-send.

## Goals

1. A startup list built from the free public YC dataset (yc-oss), refreshed daily, scored 0–10 for fit.
2. Founder names and links from each company's public YC page, fetched once when a company is queued.
3. A best-guess founder email with a confidence label (pattern + mail-server check).
4. "Generate N drafts" creates personalised Gmail drafts through a Google Apps Script the owner installs
   once. Each card gets an "Open draft" link.
5. Status board: Queued, Drafted, Sent, Replied, Skipped, Not interested (tabs with counts, search).
6. Sent and Replied are detected automatically from Gmail; a follow-up date lands on Today.
7. A signature block with the owner's LinkedIn, GitHub and portfolio, filled from Profile.
8. Opens: Mailsuite and Snov.io dashboards, plus an approximate open count inside SweJobs from our own
   tracking image (owner's call — see Decisions).

## Non-goals

- Sending email from SweJobs or from the script. Drafts only.
- LinkedIn scraping or automation. LinkedIn URLs come only from the founder's public YC profile.
- Paid enrichment (Snov.io API, Hunter, Apollo). The owner can confirm an address by hand with the
  Snov.io extension's free credits.
- Reading Mailsuite/Snov.io data into SweJobs (no free API).
- Attaching the resume automatically. Resume files stay private; the owner attaches in Gmail if wanted.
- Bulk-scraping YC pages. One page fetch per company the owner queues.

## Anti-goals (a failure even if it works)

- Anything that can send without the owner pressing Send in Gmail.
- A cluttered, text-heavy screen. Same calm style as the rest of the app: few words, icons, counts.
- Getting the owner's Gmail flagged: no more than a daily draft cap (default 25), no duplicate emails to
  the same founder, Not interested hides the company for good.
- New costs: $0, Supabase free tier, no credit card anywhere, no LLM keys.
- Storing any Google password or token in SweJobs.

## Approaches considered

- **A. Google Apps Script bridge (chosen by owner).** A script in the owner's Google account, deployed as
  a web app that runs as the owner. SweJobs posts drafts to it with a shared secret; it calls
  `GmailApp.createDraft` and returns draft, message and thread ids. A second action reports, for a list
  of threads, whether the draft was sent and whether someone replied. Free, no Google Cloud project, no
  stored Google credentials, nothing can be sent.
- B. Gmail API with Google sign-in. Free but needs a Cloud project, an "unverified app" consent screen
  and stored OAuth tokens. Rejected: more setup and secrets for one user.
- C. No Gmail connection, one `mailto:` compose window per card. Trackers still work, but no batch drafts
  and no automatic Sent/Replied. Kept as the fallback when the script is not set up.

## Design

### Data

New migrations (additive only; never edit applied ones):

- `startups` — public, non-personal company data. Columns: `id` (yc id), `slug`, `name`, `website`,
  `domain`, `one_liner`, `batch`, `batch_date` (for recency), `team_size`, `locations` (text),
  `regions` (text[]), `tags` (text[]), `industry`, `is_hiring`, `logo_url`, `founders` (jsonb, filled on
  demand: `[{name, title, linkedin_url, twitter_url}]`), `jobs` (jsonb, same fetch), `founders_fetched_at`,
  `updated_at`.
  RLS: select for `anon` and `authenticated`; writes only by the service role.
  About 1,500 rows, well under 1 MB.
- `startup_outreach` — one row per (user, startup, founder). Columns: `id`, `user_id`, `startup_id`,
  `recruiter_id` (the founder as a People row, so founders show up in People), `founder_name`,
  `email`, `email_confidence` (`high` | `medium` | `low`), `status`
  (`queued` | `drafted` | `sent` | `replied` | `skipped` | `not_interested`), `gmail_draft_id`,
  `gmail_message_id`, `gmail_thread_id`, `drafted_at`, `sent_at`, `replied_at`, `follow_up_on`,
  `open_events` (timestamptz[], capped at 20), `created_at`, `updated_at`.
  Unique (user_id, startup_id, lower(email)). RLS: owner only. Index (user_id, status).
- `outreach_settings` — per user: `apps_script_url`, `apps_script_secret`, `daily_draft_cap` (default 25),
  `track_opens` (bool), `default_template_id` (the existing `email_templates` table holds the template
  text, so no new template storage). RLS: owner only.
- `user_profile.github_url` — new column, next to the existing `linkedin_url` and `portfolio_url`.

When a draft is created, the founder is upserted into `recruiters` (existing unique index on user + email)
and linked by `recruiter_id`. Before drafting, any address already drafted or sent from another row is
skipped, so a founder of two companies gets one email. When a draft is sent, SweJobs also writes an
`outreach_touches` row (channel `email`, `follow_up_on`),
so Today and People keep working as they do now.

### Daily YC sync (GitHub Actions)

A new workflow `yc-sync.yml`, once a day, runs `python -m pipeline.yc_sync`:
download `https://yc-oss.github.io/api/companies/hiring.json` (about 2.6 MB, from GitHub Pages, not
Supabase), map to `startups` columns, upsert in batches, and mark companies that dropped off the list as
`is_hiring = false` (never delete). Uses the existing service-role GitHub secret. Not part of the 3-hourly
job ingest.

### Score (0–10, computed in the app, pure function with tests)

- Hiring now: required to show in the default view.
- Role fit (up to 4): YC tags and one-liner match engineering terms and the owner's skills
  (`user_skills`).
- Recency (up to 3): batch in the last 18 months scores highest.
- Team size (up to 2): 1–15 people scores highest (founders read their own email).
- Location (up to 1, or −2): Europe, Sweden or Remote/Fully Remote gets the point; US-only on-site
  gets −2 (visa). Owner's call — see Decisions.

### Founders and email guess (Edge Function `startup-founders`)

Called when the owner queues a company whose `founders` is empty or older than 30 days. It fetches
`https://www.ycombinator.com/companies/{slug}` once, reads the founders list from the page's
`data-page` JSON (full name, title, LinkedIn, Twitter) and, when present, the open jobs on that page
(`[{title, location, url}]`, saved as `startups.jobs` jsonb; this is where "hiring: Founding Engineer"
comes from, the daily dataset has no job titles). Saves both and returns them. It never follows links to
LinkedIn. Verified 2026-12-08: the page carries a `founders` array with `full_name` in `data-page`.

Email guess, in the browser (pure function with tests): candidates `first@domain`, `first.last@domain`,
`firstlast@domain`, `f.last@domain`, `flast@domain`. Then check the domain's mail server with a public
DNS-over-HTTPS lookup (`https://dns.google/resolve?name={domain}&type=MX`):

- MX found and team size ≤ 10 → `first@domain`, confidence `high`.
- MX found, bigger team → `first@domain`, confidence `medium`.
- No MX → `low`, and the card asks the owner to check the address before drafting.

The owner can edit the email on the card. Low-confidence rows are left out of "Generate drafts" until
edited or confirmed.

### Apps Script bridge

Shipped as `extension/apps-script/Code.gs` plus a short setup page inside SweJobs (Outreach → Connect
Gmail). Setup: open script.google.com → New project → paste → set the secret in Script Properties →
Deploy as web app (Execute as: Me, Who has access: Anyone) → paste the `/exec` URL into SweJobs.
"Anyone" only means the URL is callable; every call must carry the secret or it is refused.

The browser calls it with `fetch(url, { method: "POST", body: JSON.stringify(...) })` and
`Content-Type: text/plain` (a simple request, so no CORS preflight; Apps Script answers through a
redirect to googleusercontent.com that allows any origin, and `fetch` follows it). Actions:

- `ping` → `{ ok, email }` (shows which Gmail account is connected).
- `createDrafts` `{ secret, drafts: [{ key, to, subject, html, text }] }` → for each:
  `{ key, draftId, messageId, threadId }` or `{ key, error }`. Max 25 per call. Never calls any send
  method.
- `status` `{ secret, items: [{ key, draftId, threadId }] }` → for each: `draftExists`, `sentAt` (date
  of the owner's sent message in the thread, if any), `repliedAt` (first message in the thread from
  someone else after `sentAt`).

SweJobs runs `status` when the Outreach page opens (at most every 10 minutes) and on a refresh button.
No time-driven trigger in the script.

"Open draft" link: `https://mail.google.com/mail/#drafts?compose={messageId}`. If Gmail ignores it, the
fallback is `https://mail.google.com/mail/#search/rfc822msgid:...` or the Drafts folder. The builder
verifies which works.

### Draft content

Template with `{first_name}`, `{company}`, `{one_liner}`, `{role}` (from the YC hiring tag when known,
else "engineering"), and a default short template the owner can edit. A signature block is added
automatically: name, headline, then LinkedIn · GitHub · Portfolio links from Profile (only the ones that
are filled in). Sent as HTML with a plain-text alternative.

When `track_opens` is on, a 1×1 image pointing at the existing `track-pixel` Edge Function is added with
`?kind=startup&id={startup_outreach.id}` (an unguessable UUID). The function gains one branch for
`kind=startup` (the existing branch stays as is; redeploying it is an owner step). A new RPC
`record_startup_open(id)` appends a timestamp
to `open_events` (cap 20). The app shows opens only after `sent_at + 2 minutes`, which hides the owner
viewing their own draft and Sent copy. Shown as "≈ opened" because Gmail's image proxy caches and
clients block images.

### Screens

Outreach page (the existing route), rebuilt around a calm list:

```
Outreach                      [Search founders, companies]   [Generate 20 drafts]
All 315  Queued 21  Drafted 3  Sent 40  Replied 2  Skipped 9  Not interested 1

┌───────────────────────────────────────────────────────────────┐
│ [logo] Aurorin CAD  · W26 · 1 · San Francisco          10  │
│ Claude Code for mechanical engineers                         │
│ Michael Baron  michael@aurorincad.com ● high    in  YC  ↗  │
│ [Queue] [Skip]                        Sent · replied 2d ago │
└───────────────────────────────────────────────────────────────┘
```

- A "Discover" view (all hiring startups by score, filters: Europe/Remote, batch, team size) where
  Queue picks founders. The tabs then show only the owner's rows.
- Card actions change with status: Queue / Skip on discover; Edit email / Remove on queued; Open draft
  on drafted; Mark not interested everywhere.
- Explicit choices instead of required steps: tracking toggle, daily cap, and template live in a small
  settings sheet.
- "Generate N drafts" takes the top N queued rows by score that have a usable email, stays within the
  daily cap (rows with `drafted_at` today count against it), and shows a one-line result
  ("20 drafts in Gmail"). A row moves to Drafted only after the script returns its ids.
- Without the script connected, the button becomes "Connect Gmail" and cards offer "Open in Gmail"
  (mailto) instead.

### Retiring the old Outreach sending

The old page sends over SMTP with a Gmail app password saved in `email_config`. Those emails skip both
trackers and the stored password is a risk. The new page stops reading and writing `email_config` and
removes the send button and the app-password form. Recruiter management already lives in People;
template editing moves into the Outreach settings sheet (same `email_templates` table). The `send-email` Edge Function and the
`email_config` table stay until the owner agrees to delete them (deleting them is destructive; ask
first). The owner should revoke the app password in Google regardless.

## Decisions taken for the owner (please check)

1. **Targeting:** YC first. Other startups (Swedish/EU ones already in the company registry) can be added
   by hand on the same board (name, website, founder, email); there is no automatic founder data for them.
2. **Location:** US-remote is allowed; Europe, Sweden and remote rank higher; US-only on-site is pushed
   down (−2) rather than hidden.
3. **In-app opens:** on by default as a third tracker, with a toggle. Reason: the owner wants redundancy
   ("if one doesn't work the other does"). Turn off if three tracking images feel like too much.
4. **Daily cap 25**, adjustable.
5. Founders become People rows so follow-ups show on Today with everything else.

## Phases (each one PR, each shippable)

1. Data + sync: migrations (`startups`, `startup_outreach`, `outreach_settings`, `github_url`), the
   `yc_sync` script + workflow, unit tests. The owner applies the migration (we never run `db push`
   without asking).
2. Discover + board UI with score, search, tabs, queue/skip, manual add; founders Edge Function;
   email guess + MX check.
3. Apps Script bridge: `Code.gs`, Connect Gmail sheet, Generate drafts, Open draft, status sync,
   signature, People/Today hook.
4. Opens: pixel in drafts, `record_startup_open`, "≈ opened" on cards. Retire the old SMTP UI.

## Left to the builder

Exact component split, query keys, pagination size (keep egress low: select only listed columns, page
size about 30, cache 10 minutes), the email-pattern order, empty states, and the exact Gmail draft link
format after testing.

## Owner steps (cannot be done by Claude)

- Apply the new migrations in Supabase (SQL editor or `supabase db push` after saying yes).
- Deploy the `startup-founders` Edge Function and redeploy `track-pixel` (or approve Claude running the
  deploy commands).
- Install the Apps Script once and paste its URL and secret into SweJobs.
- Keep Mailsuite and Snov.io on in Chrome, and send from Gmail on the web.
