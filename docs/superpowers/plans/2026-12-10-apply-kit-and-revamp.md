# Apply kit + connector + UX revamp: plan and ledger

Specs: `docs/superpowers/specs/2026-12-10-apply-kit-connector-design.md`, `docs/superpowers/specs/2026-12-10-ux-overhaul-final-draft.md`.

Owner answers (2026-12-10): register the connector in Claude Desktop and Claude Code; push the additive migration; master CV = Jake's template `.tex` (Fette), PDF in SweJobs = `Tejaswath_Barla_Resume.pdf`, Overleaf hand-off is fine; role types = solutions (building, not sales), AI engineer, FDE, associate product roles ("as long as it falls under the domain"); full UX revamp per the owner's draft.

Global rules: $0; never on main; additive migrations only; service-role key never in src/ or extension/; ask before destructive ops; drafts only; résumé files stay local except where the owner chose Overleaf/Gmail; merge when CI is green and checked in the app.

## PRs (in order)

1. **Connector** (`connector/`, Python, `.venv-connector`): tools, guardrails, Overleaf, cover letter PDF (fpdf2) + .docx, Gmail drafts, mark applied; tests in `tests/test_connector_*.py` (skip when `mcp`/`docx` are missing in CI); README; register in Claude Desktop + Claude Code.
2. **App apply kit**: migration (`like` + `job_title`), taste profile + More like this, Apply by email dialog, Prepare with Claude, refs in Reach-a-human subjects, Code.gs version ping.
3. **Pipeline roles + trust filters**: solutions/product families, defence/clearance and language flags, junk titles; reclassify.
4. **App trust fixes**: /explore redirect, one job count, real posted dates, dedupe picks, hide Admin, hover overlap, mobile overflow, People test record, Profile fixes.
5. **Visual system**: tokens, fonts, wordmark, logos, rows, tags, one primary button.
6. **Today queue + Explore restructure.**
7. **Pipeline / People / Portals / Profile / Landing.**
8. **Final review + full test pass.**

## Ledger

(one line per finished step; rulings as `Ruling: … — why — cost if wrong`)

- PR 1 Connector: built and tested (connector venv 104+ tests; pipeline venv 366 with connector-only tests skipped). Registered in Claude Desktop (`%APPDATA%\Claude\claude_desktop_config.json`, backup in the session scratchpad) and Claude Code (user scope). Master CV copied to `Documents\SweJobs\CV master.tex`. Live read-only check: SPAZA 31808164 → email application@spaza.se, "Platsbanken ad 31808164".
- Ruling: cover-letter PDFs with fpdf2 (Georgia), not Word COM — COM attached to the owner's open Word session — cost if wrong: the PDF looks slightly less like a Word letter; the .docx is still there to edit.
- Ruling: Downloads/Documents resolved from the Windows shell-folder registry — the owner's Downloads is D:\Downloads — cost if wrong: falls back to the home folder, override with SWEJOBS_DOWNLOADS.
- Ruling: Overleaf hand-off uses `encoded_snip` (documented at overleaf.com/devs); `comment` isn't a documented field, so it's not sent — cost if wrong: Overleaf adds its short welcome comment at the top of the .tex, which doesn't change the PDF.
