# SweJobs

A job board for software roles in Sweden. It reads every ad, leaves out the ones that need fluent
Swedish, citizenship or a security clearance, and puts junior roles first.

**[Open SweJobs](https://swejobs.vercel.app)** · [What it does](#what-it-does) · [How it works](#how-it-works) · [Run it](#run-it)

[![Web tests](https://github.com/Tejaswath/swejobs/actions/workflows/frontend-ci.yml/badge.svg)](https://github.com/Tejaswath/swejobs/actions/workflows/frontend-ci.yml)
[![Worker tests](https://github.com/Tejaswath/swejobs/actions/workflows/pipeline-worker.yml/badge.svg)](https://github.com/Tejaswath/swejobs/actions/workflows/pipeline-worker.yml)
[![New ads](https://github.com/Tejaswath/swejobs/actions/workflows/ingest.yml/badge.svg)](https://github.com/Tejaswath/swejobs/actions/workflows/ingest.yml)

<p align="center">
  <a href="docs/media/swejobs-tour.mp4">
    <img src="docs/media/swejobs-tour.gif" width="820" alt="A 30-second tour of SweJobs: ads from many career pages feed one list, safeguards filter out roles, an AI assistant prepares an application, and applications move along a board.">
  </a>
  <br>
  <sub>A 30-second tour with sample data. <a href="docs/media/swejobs-tour.mp4">Watch it in full quality</a>.</sub>
</p>

## What it does

- **One list.** Every three hours it reads Sweden's public job API and more than 300 company career pages.
- **Hides what you can't get.** It checks the text of each ad, in English and Swedish, for language, citizenship, clearance and years of experience. A role that only *might* need Swedish stays visible with a note.
- **Puts junior roles first.** Graduate programmes and roles with no experience needed have their own view.
- **Compares roles with your CV.** Each role shows which of its skills your CV covers and which are missing.
- **Helps you apply.** It can write a short application and leave it in your Gmail drafts. It never sends anything.
- **Keeps track.** A board for your applications, with a follow-up date for each one.
- **Works on other sites.** A Chrome extension saves a role from any careers page and fills in the form.

The full list is in [docs/features.md](docs/features.md).

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Tejaswath/swejobs/main/docs/how-it-works-dark.webp">
  <img src="https://raw.githubusercontent.com/Tejaswath/swejobs/main/docs/how-it-works-light.webp" width="820" alt="How the data moves: a Python worker reads Sweden’s public job API and more than 300 company career pages every three hours and stores them in PostgreSQL on Supabase. The web app, the Chrome extension and the AI connector use that database.">
</picture>

1. **Fetch.** The worker reads official public feeds only. It doesn't scrape LinkedIn or sites that forbid it.
2. **Read.** It looks for the deadline, years of experience, language, citizenship or clearance, and visa sponsorship.
3. **Sort.** Each role gets a type (backend, data, embedded, ML and so on), a career stage and a country. Duplicates are merged.
4. **Store.** Only changed rows are written, and roles close on their deadline.

The rules are written down in [docs/relevance_contract.md](docs/relevance_contract.md).

## Built with

| Part | Tools |
| --- | --- |
| Web app | React, TypeScript, Vite, Tailwind CSS, shadcn/ui, TanStack Query |
| Data | Supabase: PostgreSQL with row-level security, sign-in, file storage, Edge Functions |
| Worker | Python, run by GitHub Actions |
| Extension | Chrome Manifest V3 |
| AI connector | Python [MCP](https://modelcontextprotocol.io) server that runs on your own computer |

## Run it

You need Node 20 and Python 3.11 or newer.

```bash
git clone https://github.com/Tejaswath/swejobs.git
cd swejobs
npm install
cp .env.example .env      # add your Supabase URL and publishable key
npm run dev               # http://localhost:8080
```

To see every signed-in screen without an account, run `localStorage.setItem("swejobs.demo", "1")` in
the browser console and reload. This works in development only.

<details>
<summary>The worker and the extension</summary>

```bash
# Worker
python -m venv .venv
.venv/Scripts/activate    # Windows. On macOS and Linux: source .venv/bin/activate
pip install -r pipeline/requirements.txt
python -m pipeline.main state      # what the worker did last

# Extension: build it, then load the extension/ folder in chrome://extensions
npm run build:extension
```

Every worker command is in [pipeline/README.md](pipeline/README.md).

</details>

## Tests

```bash
npm run test                # 720 tests for the web app and extension
python -m pytest -q tests   # 490 tests for the worker and connector
```

## Privacy

Your applications, CVs and contacts are private to your account, enforced by the database itself.
You can export your data as CSV at any time. Read the [privacy policy](https://swejobs.vercel.app/privacy).

Found a security problem? [Open an issue](https://github.com/Tejaswath/swejobs/issues/new) without the
details and ask for a private contact.

## More

[Features](docs/features.md) · [Worker](pipeline/README.md) · [Chrome extension](extension/README.md) · [AI connector](connector/README.md) · [Relevance rules](docs/relevance_contract.md) · [Running the live service](RUNBOOK.md)
