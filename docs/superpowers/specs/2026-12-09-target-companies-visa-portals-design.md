# Target companies, Nordic scope, visa tags and portals — design

Date: 2026-12-09. Status: approved 2026-12-09, with the amendments below.

**Owner amendments (2026-12-09):** the weekly report, alerts and extension reminder (section 7, delivery step 8) are **on hold** until the owner asks. The owner will ask for a report of relevant roles at the end of the day. Lists must stay short and highly relevant, with the Nordics first: no 200-item lists. LinkedIn DM drafts come later. The Portals page also gets arc.dev, Built In, dev-specific remote boards, and one Google search per country across the ATS sites (Greenhouse, Lever, Ashby, Workable, Personio, Teamtailor), limited to the past week.

## Why

The owner has an MSc in computer science and is in Sweden on a residence permit to look for work after studies, which ends 15 Feb 2027. They want SweJobs to be one place to find **junior building roles**:

- software engineering (backend, full-stack, frontend, mobile)
- AI engineer / applied ML / LLM engineer
- forward-deployed engineer (FDE)

The roles should be at companies they would enjoy working for: AI, climate and energy, space and quantum, health and medtech, robotics ("physical AI"), sports and motorsport, and product companies. The owner collected about 50 companies and about 90 portals by hand and asked SweJobs to do the checking for them.

The country priority is Sweden, then Denmark, Norway and Finland. Outside the Nordics, include only roles the owner would most definitely qualify for.

On 2026-12-09 the owner decided:

- **Role scope:** building roles only. No technician, support or sales roles.
- **Student-only roles:** hide them. Show graduate and trainee programmes. Tag other internships "Check eligibility".
- **Visa tag tiers:** "definitely sponsors" ranks above "likely sponsors". "Doesn't sponsor" goes to the very bottom. The owner pays their own permit fees, so what matters is whether the employer will do its part of the permit process. The owner left the rule details to me.
- **Outside the Nordics:** include high-value roles abroad that would definitely qualify, instead of a one-time report. Add a weekly report with a reminder, and an alert whenever something high-value appears. The Nordics stay the priority.

## What the recon found (2026-12-09)

**Company job boards**

- 85 companies were probed: the owner's list plus about 45 Nordic companies in the same fields.
- 44 have a public ATS board that SweJobs can read for free. They have about 1,570 open roles, 417 of them in the Nordics: FI 183, SE 144, DK 65, NO 25.
- Only about 15 of those roles say junior, graduate or intern in the title.
- Already ingested: AFRY, Nexer, Legora, Alva Labs, Tibber and Spotify.
- About 40 companies had no board under any guessed slug. These need a careers-page check: Mistral, Einride, Koenigsegg, Scania, Monta, Yazen, Sectra, Aiven, Varjo, Kahoot, Otovo, Zaptec, and the big tech firms.

**National job feeds and portals**

- **Norway (NAV):** NAV's official job feed (pam-stilling-feed) works with the public token from `GET https://pam-stilling-feed.nav.no/api/publicToken`. Tested: HTTP 200 and a full feed page. NAV says the token can be revoked and replaced, so fetch a fresh one every run.
- **Finland (Työmarkkinatori):** the search API needs an activation form and a Finnish business ID, so it's not possible for us.
- **Denmark (Jobnet):** no public API.
- **LinkedIn, Glassdoor, Wellfound, The Hub, Otta / Welcome to the Jungle:** no free official API, and their terms forbid scraping. They are link-only, and most of their listings come from the same company boards anyway.
- **Arbeitnow:** a free JSON API with no key and a `visa_sponsorship=true` filter. It is mostly Germany. Its terms ask for a link back.

**Visa and work-permit rules**

- **Sweden:** Migrationsverket's employer certification ended in December 2023, and there is no public list of sponsoring employers.
  - Since 1 June 2026 a work permit needs a salary of at least 90% of the median (SEK 34,470 from 16 June 2026).
  - Former students applying from inside Sweden need only 75%, about SEK 28,700. Almost every developer salary clears that.
  - So in Sweden, "sponsorship" comes down to whether the employer will make the offer in Migrationsverket's e-service, offer collective-agreement terms, and arrange insurance.
- **Denmark:** SIRI publishes its list of companies certified for the Fast-track scheme.
- **Finland:** Migri publishes a list of certified employers, updated weekly.
- **Norway:** no list.
- **UK:** publishes its register of licensed sponsors.
- **Netherlands:** IND publishes its register of recognised sponsors.

**Jev:** TypeSafe's Jev is a paid API with a waitlist and no free tier. JevJob is a US-only app. Neither is used ($0 rule).

## Goals

1. **Portals page:** a curated list of the portals that are relevant to the owner, grouped by country in priority order. Where a site supports it, each link opens a ready-made junior developer search. Include Glassdoor.
2. **Target companies ingested:** every company on the list that has a public board is pulled in automatically. Each is tagged with fields (sectors) and a country. Explore gets a "My companies" filter and sector filters. Companies without a board appear in a "Check by hand" list with careers links.
3. **Nordic scope:** jobs in DK, NO and FI from company boards plus NAV Norway. Explore gets country chips. Sweden ranks first.
4. **Visa tag** on companies and jobs, in four tiers, each showing its source.
5. **Abroad high-value lane:** a strict set of roles outside the Nordics, kept out of the default view.
6. **Weekly report** every Friday, alerts for high-value roles as they appear, and a desktop reminder.

## Non-goals

- Scraping any portal, or using any paid or credit-card data service.
- Technician, support, sales, product-management or marketing roles.
- A general companies directory. The old Companies page stays removed. This feature is the owner's curated targets only.
- Sending email. Reminders are in-app and in the extension only.

## Anti-goals

These would be failures even if everything technically works:

- A "Sponsors" tag that isn't backed by a source the owner can click.
- Floods of senior or non-building roles from the new boards.
- Breaking the Supabase free-tier guards or the per-run HTTP budget.
- Abroad roles crowding out Sweden in the default view.

## Constraints

- $0. Supabase stays on the free tier. The existing guards stay: `MAX_ACTIVE_JOBS=2000` and `MAX_DB_SIZE_MB=350`.
- Official feeds only.
- Additive changes only. This design needs **no migration** (see the visa section).
- The service-role key never goes in `src/` or `extension/`.
- Never run `snapshot` or `poll` against JobTech.
- Ask before destructive operations.

**Budget estimate**

- Today: 905 active jobs and 43.7 MB.
- New boards add about 150–300 jobs, NAV English IT ads about 50–150, and the abroad lane about 30–80.
- That gives about 1,200–1,450 active jobs and about 65 MB.
- The tighter limit is the HTTP budget of 160 requests per run. The last run used 84.

## Approaches considered

| Approach | Verdict |
|---|---|
| **A. Company ATS boards + official national feeds (NAV) + Arbeitnow for the abroad lane** | **Chosen.** Free, official, full job text, already the project's pattern. |
| B. Scrape LinkedIn / The Hub / Wellfound / Glassdoor | Rejected: against their terms and the owner's official-feeds rule; brittle. |
| C. Paid aggregator APIs (Apify, TheirStack, Coresignal) | Rejected: costs money. |
| D. A one-off manual research report | Rejected as the main path because it goes stale within a week. Kept only for companies with no board. |

Sub-choices (my calls, with reasons):

- **Company data in a bundled file, not a DB table.** `src/lib/targetCompanies.ts` holds each company's key, name, sectors, HQ country, careers URL, whether it is tracked, and its visa tier, source and note. It works like `src/lib/consultancies.ts`: zero egress, no migration, and reviewable in PRs.
- **Job-level tags go in the existing `jobs.reason_codes` array, not new columns.** Codes: `country:SE|DK|NO|FI|XX`, `visa:sponsor`, `visa:relocation`, `visa:no`, `intern:check`. This needs no migration, and PostgREST `cs` filters work on arrays (at ≤2,000 rows no index is needed). Any UI that lists reason codes must hide these prefixed codes.
- **Reminders through in-app alerts plus a Chrome extension notification.**
  - In-app alerts use the existing `in_app_alerts` table and the `useInAppAlerts` hook.
  - The extension already has `alarms`; add the `notifications` permission.
  - Rejected: a weekly GitHub issue (the repo is public, so it would leak the owner's targets) and a self-email from Apps Script (crosses the never-send line).

## Design

### 1. Role scope and student-only filter (pipeline)

- Keep today's `role_families.include`.
- Add title patterns to `ai_ml`: `forward[- ]deployed`, `applied ai`, `ai engineer`, `llm engineer`, `agent(ic)? engineer`, `ai developer`. Check each against current patterns first, and add tests.
- Hide student-only roles: thesis (already excluded), `student assistant`, `studentmedarbetare`, `working student`, `werkstudent`, `student job`, `currently enrolled`, `must be (a )?student`.
- Graduate and trainee programmes stay visible.
- Other internships get `intern:check`, shown as a "Check eligibility" tag.

### 2. Nordic scope (pipeline and UI)

- New and existing feeds may carry DK, NO and FI cities and countries in `location_filters`. Keep the city lists in one shared place in the pipeline.
- The pipeline sets `country:<code>` in `reason_codes`, from the job's location (JobTech jobs are always SE).
- Explore gets country chips: Sweden · Denmark · Norway · Finland · Abroad. The default is all four Nordic countries, without Abroad.
- Ranking for Today and Explore, in order:
  1. `visa:no` last.
  2. Experience tier (`src/lib/experienceTier.ts`).
  3. Country: SE, DK, NO, FI, abroad.
  4. Visa tier: Sponsors, Likely, Unknown.
  5. Newest.
- **HTTP budget fairness:** when the enabled feeds need more requests than the run's budget, generalise the Workday round robin. Feeds that haven't been tried for longest go first, so no feed is starved. Workday keeps its 3-per-run cap.

### 3. Target companies

- Add the 44 boards found, minus the false matches. "Veo" on Teamtailor is a different, Finnish VEO. Polar on Ashby, Flare on SmartRecruiters and Endra are unconfirmed.
- For each missing company, scan its careers page for an ATS link with the existing marker-scan approach, then verify the board.
- Companies still without a board go in the "Check by hand" list.
- Ambiguous names are resolved to the best match and listed in the PR for the owner to check: Acteria, REAL (Denmark), Bricanta, Flare, Sport AI, Gosta Labs, Photocycle and Endra.
- Every target company gets sectors from this set: `ai`, `climate_energy`, `space_quantum`, `health`, `robotics`, `sports_motorsport`, `product`.
- Explore gets "My companies" and sector chips. The job card shows the sector as a small label.

### 4. Visa tag

**Company tier**

| Tier | Meaning | Allowed sources |
|---|---|---|
| **Sponsors** | Definitely does its part of the permit process | The DK SIRI certified list, the FI Migri certified list, the UK licensed-sponsor register or the NL IND register (each counts only for jobs in that country). Also the company's own careers page or job ad stating visa or work-permit support. |
| **Likely** | A labelled guess | English-language ads, no Swedish or citizenship requirement, and an international team or relocation mentions. |
| **Unknown** | Default | — |
| **No** | Says it won't | The ad says "no visa sponsorship", "unable to sponsor" or "must already have the right to work", or `citizenship_required` or `security_clearance_required` is set. |

**Job signals.** Regexes in `pipeline/classify.py` add `visa:sponsor`, `visa:relocation` or `visa:no` from the description. A job's `visa:sponsor` lifts that job to Sponsors, and `visa:no` sinks it to No, overriding the company tier.

**Sweden.** There is no register, and the owner's former-student floor is about SEK 28,700, so the salary floor is not a factor. A Swedish job reaches Sponsors only through the ad or the careers page. An English ad with no Swedish requirement counts as Likely.

**Registers.** `scripts/refresh_visa_registers.py` downloads the official lists, normalises legal names (strips A/S, ApS, Oy, Oyj, AB, Ltd, GmbH, B.V.) and writes **only the matches** for target and feed companies to `src/data/visaRegisters.json`, with source URL and fetch date. I run it in this project. The RUNBOOK says to rerun it monthly. Matches for the owner's target companies are checked by hand before they ship.

**UI.** A small badge on job cards and the job detail page: "Sponsors" or "Likely sponsors" (marked as a guess), or "No sponsorship". "Unknown" shows no badge. Every badge has a tooltip and a link to its source.

### 5. NAV Norway source (pipeline)

- New `pipeline/sources/nav.py`. Each run: fetch the public token, read feed pages from a saved cursor (`ingestion_state` key `nav:next_id`), and keep only active ads.
- Filter by title with the existing role-family classifier first. Fetch the full entry (`/api/v1/feedentry/{id}`) only for candidates.
- Keep English-language ads (the existing `lang` detection) that are building roles.
- It has its own cap of about 25 requests per run.
- If NAV fails, the run continues and the source's status shows the error. It never counts toward auto-disable.

### 6. Abroad high-value lane

- **Companies:**
  - F1 teams with UK bases: Mercedes-AMG, Red Bull Racing / Powertrains, McLaren, Williams, Aston Martin, Alpine, Haas UK.
  - Ferrari and Racing Bulls (Italy), Sauber/Audi (Switzerland), and Formula E teams that have boards.
  - European AI labs: ElevenLabs, Mistral, Black Forest Labs, Synthesia, Langdock, DeepL, Hugging Face, n8n.
  - Only those with a readable board count. The builder verifies each one.
- **Arbeitnow lane:** `visa_sponsorship=true`, building roles only, at most 20 kept, shown "via Arbeitnow" with a link back.
- **Strict filter:** experience tier 0 or 1 only, English, and visa tier Sponsors or Likely. `country:XX` keeps these jobs out of the default view. They appear under the Abroad chip and in the weekly report.

### 7. Weekly report and alerts

- **High-value role:** experience tier 0 or 1, a target company or the abroad lane, visa tier Sponsors or Likely, and no `visa:no`.
- When the pipeline ingests a high-value role, it writes an `in_app_alerts` row right away.
- **Every Friday** (first run after 09:00 Stockholm), it writes one "Weekly report" alert. The report lists the week's new high-value roles, Nordics first, plus companies that posted their first junior role.
- **New page `/weekly`:** shows the report, built client-side from jobs ingested in the last 7 days with the ranking above. Today links to it.
- **Extension:** a `chrome.alarms` Friday alarm plus a check every 3 hours for new high-value alerts (one tiny count query) raise a `chrome.notifications` popup that opens `/weekly`.

### 8. Portals page `/portals`

- Linked from the More menu and from Today.
- Groups in priority order:
  - **Sweden:** Platsbanken, The Hub, LinkedIn, Glassdoor, Graduateland, Offentliga jobb, Wellfound.
  - **Denmark:** Jobindex, The Hub, Jobnet, Work in Denmark, LinkedIn.
  - **Norway:** Finn.no, NAV Arbeidsplassen, Jobbnorge, Work in Norway, The Hub.
  - **Finland:** Duunitori, Työmarkkinatori, The Hub, Work in Finland.
  - **English-friendly Europe:** Arbeitnow, Relocate.me, Landing.jobs, Welcome to the Jungle (Otta), WeAreDevelopers, EURES, Euraxess, Berlin Startup Jobs, GermanTechJobs, SwissDevJobs, Devitjobs NL, IamExpat, jobs.lu, YC Work at a Startup.
  - **Recruiters with Nordic offices:** Michael Page, Robert Half, Hays, Adecco, Manpower/Experis, Randstad, Darwin Recruitment, Academic Work.
  - **Discover startups:** Breakout List, Ramp vendor reports, a16z portfolio jobs, Lenny's job board, Next Play, Cosign.
  - **Check by hand:** target companies without a board, with careers links.
- Where the site supports URL search, the link carries a junior developer query: role keywords, country and entry level only, never personal data.
- Dropped as not relevant now, because they need the local language or citizenship: the French, German, Czech, Belgian and Austrian public-sector portals, plus Kuntarekry and Valtiolle (Finnish public sector).
- The builder checks that every link loads, and drops dead ones such as Honeypot if it has closed.

## Delivery

Each step is a small PR, merged by the ship script once CI is green:

1. Portals page.
2. Role scope + student-only filter.
3. Nordic scope + country chips + ranking + HTTP-budget fairness.
4. Target companies + sectors + "My companies".
5. Visa tags (registers script, job signals, badges).
6. NAV Norway.
7. Abroad lane (teams, labs, Arbeitnow).
8. Weekly report, alerts and the extension reminder.

After steps 3, 4, 6 and 7, a manual `ingest.yml` run is checked for failures, `auto_disabled`, the HTTP count, the active-job count and the DB size.

## Left to the builder

- Exact slugs, careers-page scans, regex wording, and NAV's feed paging details.
- Chip and badge placement in the calm & crisp style.
- Which F1 teams or labs have readable boards.
- Ambiguous company matches, listed in the PR for the owner to check.
