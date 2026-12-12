# SweJobs

**Software jobs in Sweden you can actually apply to.**

[![Frontend CI](https://github.com/Tejaswath/swejobs/actions/workflows/frontend-ci.yml/badge.svg)](https://github.com/Tejaswath/swejobs/actions/workflows/frontend-ci.yml)
[![Pipeline CI](https://github.com/Tejaswath/swejobs/actions/workflows/pipeline-worker.yml/badge.svg)](https://github.com/Tejaswath/swejobs/actions/workflows/pipeline-worker.yml)
[![Ingest jobs](https://github.com/Tejaswath/swejobs/actions/workflows/ingest.yml/badge.svg)](https://github.com/Tejaswath/swejobs/actions/workflows/ingest.yml)

**Live:** [swejobs.vercel.app](https://swejobs.vercel.app)

Looking for your first software job in Sweden as an international graduate wastes a lot of evenings.
Half the listings quietly need fluent Swedish, some need citizenship or a security clearance, many want
"3+ years", and the good ones have closed by the time you find them. SweJobs reads the official job
feeds and company career pages every three hours, drops the roles you can't get, and then helps you
apply, keep track and follow up until you have an offer.

It is free, it has no ads, and it runs entirely on free tiers.

<p align="center">
  <a href="docs/media/swejobs-tour.mp4">
    <img src="docs/media/swejobs-tour.gif" width="820" alt="A 30-second tour of SweJobs: ads that rule you out, 150+ career boards feeding one list, safeguards filtering roles, an AI assistant preparing an application, and the application pipeline.">
  </a>
  <br>
  <sub><a href="docs/media/swejobs-tour.mp4">Watch the 30-second tour in full quality (MP4)</a></sub>
</p>

---

## Contents

- [The tour in 30 seconds](#the-tour-in-30-seconds)
- [What you can do with it](#what-you-can-do-with-it)
- [How a role gets into SweJobs](#how-a-role-gets-into-swejobs)
- [Architecture](#architecture)
- [Run it locally](#run-it-locally)
- [Project layout](#project-layout)
- [Tests and checks](#tests-and-checks)
- [Security and privacy](#security-and-privacy)
- [Further reading](#further-reading)

---

## The tour in 30 seconds

The video above walks through a search from start to finish:

1. **The problem.** Ads that quietly need fluent Swedish, 3+ years, citizenship or a clearance, or
   that closed yesterday.
2. **Where the roles come from.** JobTech, Arbeitnow and 150+ company career boards on Teamtailor,
   Greenhouse, Lever, Ashby, Workday and SmartRecruiters, read every three hours into one list.
3. **Explore.** The Graduate view with all four safeguards on: roles you can't get drop out, a role
   that *might* need Swedish keeps a "Check" note, and a deadline is corrected to the date in the ad.
4. **The AI connector.** One prompt to your own AI assistant runs the SweJobs tools in order
   (`get_job`, `get_candidate`, `tailor_cv`, `write_cover_letter`, `create_gmail_draft`) and leaves a
   finished application in your Gmail drafts. Nothing is sent.
5. **Pipeline.** Applications move from Saved to Applied to Interviewing to Offer, each with a
   follow-up date.

Job titles and companies in the video are sample data.

---

## What you can do with it

### Find roles

| Feature | What it does |
| --- | --- |
| **Explore** | Every open role in one list, with four views: **For you** (ranked by your CV, likes and history), **Graduate** (graduate programmes and roles with no experience needed), **Startups** and **Elsewhere** (roles abroad). Filter by country, city, remote, posting age and topic (AI, climate, robotics, health and more). |
| **Safeguards** | Four switches, all on by default: hide roles that need Swedish, citizenship or a clearance, roles that ask for 3+ years, and consultancy roles. Roles that *might* need Swedish stay visible with a "Check" note, so nothing is hidden on a guess. |
| **Facts read from the ad** | Deadlines, years of experience, visa sponsorship and Swedish requirements are read from the ad text itself, not only the board's fields. When the ad's deadline is earlier than the one the board lists, SweJobs uses the ad's date and tells you. |
| **Today** | Your daily page: roles closing this week, saved roles you still need to decide on, people to follow up with, and new matches since your last visit. Counts down to your own search deadline, such as the end of a job-seeker permit. |
| **Saved searches** | Save a search and get daily or weekly in-app alerts when new roles match it. |
| **Consultancies** | The large Swedish consultancies (AFRY, Knowit, Sopra Steria and more) with their open junior roles, graduate programmes and open applications in one place. |
| **Startups** | Fresh roles from Hacker News ("Who is hiring?" and YC "is hiring" posts) and a list of YC startups, with founder contacts and outreach you can draft in bulk. |
| **Other job boards** | A hand-picked list of boards across Sweden, Denmark, Norway, Finland and English-friendly Europe, for the roles SweJobs can't read. |

### Apply

| Feature | What it does |
| --- | --- |
| **Apply on the employer's site** | Every role links to the original posting. When you come back, SweJobs asks whether you applied and adds it to your pipeline. |
| **Apply by email** | For ads that take applications by email, SweJobs writes a short application with the ad's reference number in the subject and puts it in your Gmail drafts with your CV attached. It never sends anything for you. |
| **Fit check** | Upload up to 10 CVs (PDF). Each role shows which of its skills your CV covers and which are missing. |
| **Profile** | Your name, links and a short "about" paragraph, reused in applications, cover letters and intro emails. |
| **Chrome extension** | Save a role from any careers site into your pipeline in one click (it reads Greenhouse, Lever, Ashby, Workday, Teamtailor and LinkedIn pages, and most others), then fill the application form from your profile and attach your CV. See [extension/README.md](extension/README.md). |
| **AI connector (optional)** | A local [MCP](https://modelcontextprotocol.io) server for the AI assistant you already use. **Prepare with AI** copies a one-line prompt; the assistant then tailors your LaTeX CV, writes a cover letter and drafts the email. Runs on your own PC; your CV never leaves it. See [connector/README.md](connector/README.md). |

### Follow up

| Feature | What it does |
| --- | --- |
| **Pipeline** | Every application on a board or a list: saved, applied, interviewing, offer, closed. Each applied role gets a follow-up date two weeks later, and your response rate appears once you have enough history. |
| **People** | Recruiters and hiring managers you have contacted, with the role they belong to, when you wrote and when to nudge them. Mark a reply in one click. |
| **Startup outreach** | Founders move from Queued to Drafted, Sent and Replied. Drafts are written from your template and land in your own Gmail. |

### Your data

- **Export** your saved roles and applications as CSV at any time.
- Your applications, CVs and contacts are private to you, enforced by row-level security in the database.
- Read the full [privacy policy](https://swejobs.vercel.app/privacy).

---

## How a role gets into SweJobs

```
JobTech (Arbetsförmedlingen)  ┐
150+ company career boards    ├─►  fetch  ─►  read the ad  ─►  classify  ─►  store  ─►  Explore
Arbeitnow (visa sponsorship)  ┘
```

1. **Fetch.** Every three hours the worker reads Sweden's public employment service API (JobTech) and
   the public job boards of more than 150 companies on Teamtailor, Greenhouse, Ashby, SmartRecruiters,
   Workday, Lever and others. Only official, public feeds are used: no scraping of LinkedIn or
   sites that forbid it.
2. **Read the ad.** HTML is cleaned up, then the text is checked for deadlines, years of experience,
   language requirements, citizenship or clearance, and visa sponsorship, in English and Swedish.
3. **Classify.** Each role is sorted into a family (backend, data, embedded, ML and so on), a career
   stage and a country, and marked as a target role or noise. Duplicates across sources are merged.
4. **Store and expire.** Changed rows are written; unchanged ones are skipped to stay inside the free
   tier. Roles past their deadline are closed automatically.

The rules are documented in [docs/relevance_contract.md](docs/relevance_contract.md).

---

## Architecture

```mermaid
flowchart LR
  subgraph Sources
    JT[JobTech API]
    ATS[Company career boards]
    HN[Hacker News]
  end
  subgraph GitHub Actions
    W[Python worker<br/>every 3 hours]
    YC[YC startup sync<br/>daily]
  end
  subgraph Supabase
    DB[(Postgres + RLS)]
    AUTH[Auth]
    ST[Storage: CVs]
    EF[Edge Functions]
  end
  CRON[pg_cron] -->|starts| W
  JT --> W
  ATS --> W
  W --> DB
  YC --> DB
  APP[React app on Vercel] --> DB
  APP --> AUTH
  APP --> ST
  APP --> EF
  HN --> APP
  EXT[Chrome extension] --> DB
  MCP[Local MCP connector] --> DB
```

| Part | Built with |
| --- | --- |
| Web app | Vite, React 18, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query |
| Data | Supabase: Postgres with row-level security, Auth (email and Google), Storage, Edge Functions |
| Worker | Python 3.11, run by GitHub Actions and started by Supabase `pg_cron` |
| Extension | Chrome Manifest V3 |
| Connector | Python MCP server (stdio), runs locally |
| Hosting | Vercel (web), Supabase free tier (data), GitHub Actions (worker) |

---

## Run it locally

You need Node 20 and Python 3.11 or newer.

```bash
git clone https://github.com/Tejaswath/swejobs.git
cd swejobs
npm install
cp .env.example .env      # add your Supabase URL and publishable key
npm run dev               # http://localhost:8080
```

**Demo mode.** In development you can see every signed-in screen with sample data and no account:
open the browser console and run `localStorage.setItem("swejobs.demo", "1")`, then reload. Jobs still
come from the real database; your pipeline, people and profile are fake. Demo mode does not exist in
production builds.

**Chrome extension.**

```bash
npm run build:extension   # then load the extension/ folder in chrome://extensions
```

**Worker.**

```bash
python -m venv .venv
.venv/Scripts/activate     # Windows; use source .venv/bin/activate on macOS and Linux
pip install -r pipeline/requirements.txt

python -m pipeline.main state                  # what the worker last did
python -m pipeline.main launch-gate --no-fail  # data quality checks
python -m pipeline.main db-audit               # table sizes and health
```

Production runs with `WORKER_MODE=ats_only`. Don't run a full JobTech `snapshot` or continuous
polling against production. See [pipeline/README.md](pipeline/README.md) for every command.

---

## Project layout

```
src/            React app: pages, components, hooks, and lib/ for pure logic with unit tests
pipeline/       Python worker: sources/, classification, ingestion, retention
supabase/       SQL migrations and Edge Functions
extension/      Chrome extension (capture and form fill)
connector/      Local MCP server for preparing applications with an AI assistant
tests/          Python tests for the worker and connector
.github/        CI, the scheduled worker and the YC sync
docs/           Relevance rules, source verification and operating notes
```

---

## Tests and checks

```bash
npm run test          # about 690 Vitest tests
npm run lint
npm run build
python -m pytest -q tests   # about 420 Python tests
```

CI runs the web checks on pull requests that touch the app or extension, and the Python checks on
pull requests that touch the worker or connector. Changes reach `main` through pull requests.

---

## Security and privacy

- The service-role key is used only by the worker and the local connector. It is never in the web
  app, the extension or Vercel's client variables.
- Every table holding personal data has row-level security: you can only read and write your own rows.
  Public job data is read-only.
- Gmail drafts go through your own Google Apps Script; SweJobs never sees your Gmail password and
  never sends email for you.
- Secrets live in `.env` (not committed) and GitHub Actions secrets. Use `.env.example` as the template.
- The site sends strict security headers: it can't be framed by other sites, and browsers are told to use HTTPS only.

Found a security problem? Please [open an issue](https://github.com/Tejaswath/swejobs/issues/new)
without the details and ask for a private contact.

---

## Further reading

- [Pipeline commands and guardrails](pipeline/README.md)
- [Runbook: operating the live service](RUNBOOK.md)
- [Relevance contract: what counts as a target role](docs/relevance_contract.md)
- [Company source verification](docs/company_source_verification.md)
- [Operating rules](docs/operating_rules.md)
- [Chrome extension](extension/README.md)
- [AI connector](connector/README.md)
