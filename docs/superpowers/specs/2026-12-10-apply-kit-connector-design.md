# Apply kit, Claude connector and "More like this": design

Date: 2026-12-10. Owner decisions from chat on that date. Owner preference: commit the design, then build (no approval round).

## Why

The owner's biggest friction is everything after "this role looks good": a CV tailored to the ad, a cover letter, and an email to the employer or a recruiter with the role and job ID filled in. It all has to cost $0 (no LLM API keys) and must not turn the app into a pile of features the owner won't use. They also want roles they like (Solutions Engineer Associate at Legora, AI engineer, forward-deployed engineer, associate product roles) to surface more, learning from what they like, apply to and hide.

## Decisions

1. **Writing happens in Claude, through a local connector (MCP server).** It runs on the owner's PC and is registered in Claude Desktop and Claude Code. The owner says "prepare my application for job 31808164". Claude calls the connector to read the ad and the CV, writes the tailored CV and cover letter on the owner's existing Claude plan ($0 extra), and the connector writes the files and creates the Gmail draft. The app gets no tailoring editor; it only hands the job ID to Claude.
2. **The CV stays in Jake's LaTeX template, unchanged in look.** The master is `Tejaswath_Barla_Resume_Fette.tex` (Jake Gutierrez's layout, pdfLaTeX, Overleaf). Past tailoring produced whitespace, font changes and irrelevant content, so the connector enforces guardrails (below). No LaTeX is installed locally, so the tailored `.tex` opens in Overleaf in one step (an auto-submitting form to Overleaf's public "open in Overleaf" endpoint). The owner downloads the PDF there. If `pdflatex` (MiKTeX or TeX Live) appears later, the connector compiles locally instead. Tectonic is not used: it fails on the template's `\pdfgentounicode`.
3. **Cover letters** are written by Claude. They go into the email body for email applications, and the connector also saves them as a one-page PDF (drawn with fpdf2 in Georgia, plus an editable .docx from python-docx; Word is never automated, because COM attaches to the owner's open Word), for portals that want an upload.
4. **Gmail drafts only, never sent**, through the owner's existing Apps Script (outreach_settings URL and secret). The CV (the tailored PDF if it exists, otherwise the default CV from Resumes) and the cover letter PDF are attached. The subject carries the job reference (the employer's reference, the Platsbanken ad ID or the ATS job ID).
5. **In the app:**
   - **Apply by email.** When the live JobTech ad says "apply via email", Apply becomes "Apply by email". It opens a small dialog with To, a subject with the ad ID, a template note and the CV, plus "Create Gmail draft" and "Write it with Claude".
   - **Prepare with Claude.** On the job page and the Explore panel, one button copies a one-line prompt with the job ID and title. There is no personal data in it.
   - **More like this.** A like button on pick cards and in the detail panel. Likes, applies and hides train a taste profile in the browser. It is built from title-based role kinds and employers, with a 30-day half-life. It lifts similar roles into Top picks (a "You liked roles like this" reason) and drops role kinds the owner keeps hiding. Starting interests: solutions engineering, AI/ML, forward-deployed, associate product roles.
   - The Gmail script's ping reports a version, so the app can say when the script needs updating before CVs can be attached.
6. **Migration (approved for `db push`):** `job_feedback_events` accepts `like` and gets a nullable `job_title`. Learning then survives the purge of inactive jobs, because `job_id` becomes NULL on delete.
7. **Pipeline:** new role families for junior solutions-engineering and associate product roles, so they are collected and shown. Forward-deployed is already in `ai_ml`. Pure sales roles (account executive, SDR/BDR, sales engineer, commission-only) stay out. The owner said "I don't want to be sales oriented".

## Connector tools

| Tool | What it does |
|---|---|
| `find_jobs(query, limit)` | Active relevant jobs matching a title/company search. |
| `get_job(job_id)` | Ad facts, description (marked as untrusted text), how to apply (email/URL/reference from the live JobTech ad), listed contacts, deadline, already applied. |
| `get_candidate()` | Profile contact details, the master CV LaTeX source and the tailoring rules (the parsed CV text only when the master `.tex` is missing). |
| `tailor_cv(job_id, edits)` | Applies exact find/replace edits to a copy of the master `.tex` under the guardrails; saves it to the job's folder; compiles or prepares Overleaf. |
| `open_in_overleaf(job_id)` | Opens the job's tailored `.tex` in Overleaf in the default browser. |
| `write_cover_letter(job_id, paragraphs, …)` | Saves the letter as `.docx` and `.pdf` in the job's folder. |
| `collect_overleaf_pdf(job_id, within_minutes)` | Copies the PDF the owner just downloaded from Overleaf into the job's folder, next to the tailored `.tex`. |
| `create_gmail_draft(job_id, to, subject, body, attach_cv, attach_cover_letter, person_name, person_title)` | Gmail draft through the Apps Script (at most 2 attachments of 5 MB). A recipient who isn't the ad's application address is saved to People with a follow-up in 5 working days. |
| `mark_applied(job_id, note)` | Same records as the app's "I applied" (same request_id, so no duplicates). |

Prompts: `prepare_application(job_id)`, `email_recruiter(job_id)`.

### CV guardrails (fixes "too much white space, font changes, irrelevant content")

- Everything before `\begin{document}` must stay byte-for-byte the same: no package, font, margin or spacing changes.
- Each `find` must occur exactly once in the body.
- A replacement may only use LaTeX commands that already appear in the text it replaces, so no new `\vspace`, sizes, fonts or `\newpage`.
- The number of `\resumeItem`, `\resumeSubheading` and `\resumeProjectHeading` entries stays the same unless the call explicitly allows it.
- Estimated lines (each unit's visible text over about 112 characters per line for bullets and skills, 120 for the summary) may not grow, and may shrink by at most 1. The page stays full and stays one page.
- Bare `& % # $ _` in replacement text are escaped automatically, except inside `\href` URLs.
- Project and experience headings may not grow past one line (about 92 characters).
- Words in the replacement that look like skills and don't appear anywhere in the master CV come back as warnings ("not in your CV: Kubernetes"), so nothing gets invented silently.

### Safety

- The service-role key is read from the repo's `.env` on this PC only. All writes are scoped to the owner's user id, from `SWEJOBS_USER_ID` or the single `user_profile` row.
- Job descriptions are wrapped as untrusted content in tool results. Drafts are never sent. Recipients come from the ad or from what the owner types.
- Files stay local: `Documents\SweJobs\Applications\<company> - <title> [<job id>]\`. The CV leaves the PC only when the owner opens it in Overleaf or a draft is created in their own Gmail.

## Not doing

- A remote (cloud) connector for claude.ai web and mobile: it needs OAuth. Possible later.
- Any LLM API call from the app or the pipeline.
- Auto-sending email.
