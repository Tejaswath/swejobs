# SweJobs connector for Claude

A small local connector that lets Claude (Desktop or Code) prepare job applications from SweJobs.
Claude does the writing on your own plan; the connector fetches the job, keeps your CV in your own
LaTeX template, files everything per job, and puts emails in Gmail as drafts. Nothing is sent and
nothing costs money.

## What it does

| Tool | What it's for |
| --- | --- |
| `find_jobs` | Find a job in your feed by title, company or id. |
| `get_job` | The full ad, deadline, how to apply (email or link), the reference to quote, listed contacts. |
| `get_candidate` | Your details, your master CV (`.tex`) and the tailoring rules. |
| `tailor_cv` | Saves a CV tailored to one job: exact wording edits only. Refuses edits that change fonts or spacing, add or remove bullets, overflow one page or leave white space. Opens it in Overleaf. |
| `open_in_overleaf` | Opens the tailored CV in Overleaf again. |
| `collect_overleaf_pdf` | After you click Download PDF in Overleaf, files that PDF with the job. |
| `write_cover_letter` | One-page cover letter as PDF and Word. |
| `create_gmail_draft` | A Gmail draft (never sent) with the CV and letter attached. A person who isn't the ad's application address is saved to People with a follow-up in 5 working days. |
| `mark_applied` | Same as "I applied" in the app. Claude asks you first. |

Prompts: **Prepare an application** and **Email a recruiter**.

Files go to `Documents\SweJobs\Applications\<company> - <title> [<job id>]`.

## Set up (once)

```powershell
py -3.12 -m venv .venv-connector
.venv-connector\Scripts\python -m pip install -r connector\requirements.txt
```

1. Put your Jake's-template CV at `Documents\SweJobs\CV master.tex` (or set `SWEJOBS_CV_TEX`).
2. The connector reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from the repo's `.env`. They stay on
   this PC.
3. Gmail drafts use the same Apps Script as SweJobs → Outreach → settings.

Register it with Claude Desktop (`%APPDATA%\Claude\claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "swejobs": {
      "command": "C:\\path\\to\\swejobs\\.venv-connector\\Scripts\\python.exe",
      "args": ["C:\\path\\to\\swejobs\\connector\\server.py"]
    }
  }
}
```

and with Claude Code:

```powershell
claude mcp add --scope user swejobs -- C:\path\to\swejobs\.venv-connector\Scripts\python.exe C:\path\to\swejobs\connector\server.py
```

Restart Claude Desktop after changing its config.

## Settings

| Variable | Default |
| --- | --- |
| `SWEJOBS_CV_TEX` | `Documents\SweJobs\CV master.tex` |
| `SWEJOBS_OUTPUT_DIR` | `Documents\SweJobs\Applications` |
| `SWEJOBS_DOWNLOADS` | `Downloads` (where Overleaf PDFs land) |
| `SWEJOBS_USER_ID` | required, in the repo's `.env`: your SweJobs user id. The connector never guesses it. |

## Tests

```powershell
.venv-connector\Scripts\python -m unittest tests.test_connector_cv tests.test_connector_jobs tests.test_connector_tools tests.test_connector_store tests.test_connector_io tests.test_connector_letter tests.test_connector_server
```

The pipeline's CI runs the ones that need no connector-only packages; the rest skip there.
