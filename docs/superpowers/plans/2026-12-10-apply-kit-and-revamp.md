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
- PR 2 App apply kit: migration 20261214120000_feedback_likes.sql pushed (owner-approved; `job_title` column live, `like` allowed, delete-own-likes policy). Taste profile (`src/lib/taste.ts`, `src/hooks/useTaste.ts`) ranks Today and Explore and explains picks ("Your kind of role", "Similar to roles you liked"); heart on pick cards, the Explore panel and the job page. Apply by email dialog (`src/components/jobs/ApplyKit.tsx`) for ads that give an address: Gmail draft with the default CV, or Gmail compose when Gmail isn't connected; "I sent it" marks applied. Prepare with Claude copies one line for the connector. Reach-a-human subjects quote the ad reference. Code.gs reports its version so the app can warn when the script can't attach the CV. vitest 81 files / 488 tests, lint 0 errors, tsc at the 190-line baseline, build OK; checked in the browser (demo mode): SPAZA 31808164 shows Apply by email with application@spaza.se and "Platsbanken ad 31808164".
- Ruling: the application email quotes the ad's own title (Swedish for Platsbanken ads), not the app's English translation — the employer's inbox matches their own title and reference — cost if wrong: the subject is in Swedish; it's editable before the draft is made.
- Ruling: likes and unlikes run one at a time (TanStack mutation scope) and reload the taste after each — an unlike clicked while the like is still saving otherwise lost the undo, and a like during the first load dropped applications from the profile (both reproduced in useTaste tests) — cost if wrong: a second heart click waits ~200 ms.
- Ruling: copying falls back to a selected text area, and if that fails too the line is shown in the toast to copy by hand — the in-app browser blocks the Clipboard API — cost if wrong: none; the Clipboard API is still tried first.
- PR 3 Pipeline roles + trust filters: `ad_language` (stop-word counts; title words for title-only ads) hides Finnish, Norwegian, Danish and German ads (`lang:fi|no|da|de`) and tags Swedish ones `lang:sv`; Saab's "bestämmelser för säkerhetsskydd" / "säkerhetsklassinplacering", "säkerhetsklass N" and "registerkontroll" now count as clearance; defence employers, "försvar…" titles and defence-industry text get `check:clearance`; solutions/implementation/integration/deployment/customer engineer titles are `kind:solutions` (software_engineering) unless the ad talks quota/OTE/commission (`sales_oriented`); associate/junior/graduate product manager titles in tech are `kind:product`; titles that are web addresses (`junk_title`), commission-only ads, sales titles (presales, account executive, business development, closer) and "…tekniker" compounds are dropped. The HN lens in Outreach drops web-address, sales and non-building roles. Old vs new classifier on all 1,243 active rows: 488 → 486 eligible; lost = 6 Finnish Solita ads + 2 Saab-boilerplate ads; gained = 6 solutions roles (5 senior, hidden by the app); eligible tags: lang:sv 145, check:clearance 13, kind:solutions 12. Python 400 tests OK.
- Ruling: new role types ride as `kind:*` reason codes on the software_engineering family instead of new role_family values — the jobs_role_family_check constraint would need another `db push`, and writing an unknown family would fail ingestion — cost if wrong: role-family filters treat solutions/product roles as software engineering; the app reads the kind codes for labels.
- Ruling: ads written in Finnish, Norwegian, Danish or German are hidden, not tagged — an ad you can't read isn't one you can apply to, and the landing page promises no local-language roles — cost if wrong: a few Nordic roles that would accept English are missed; Swedish ads are only tagged.
