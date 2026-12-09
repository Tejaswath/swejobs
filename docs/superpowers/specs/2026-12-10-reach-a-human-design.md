# Reach a human — design (2026-12-10)

## Why
Put the owner's CV in front of a person, not just the ATS, at the moment they apply. It has to be
free, smooth and never send anything by itself.

## Constraints (unchanged)
- $0: no paid enrichment (Hunter, Apollo, RocketReach, Proxycurl), no LLM keys.
- Official sources only. No LinkedIn scraping or automation, because LinkedIn bans it and blocks accounts.
- Gmail drafts only, never auto-send. Drafts go through the owner's own Apps Script.
- No personal data in URL params. Contact people from NAV are never stored, and the pipeline doesn't store JobTech contacts either.
- iMessage isn't possible: it needs a Mac and the person's phone number, and ads almost never list
  a mobile. Phone numbers that ads do list show as tap-to-call links.

## Where people come from (all free)
1. **Contacts listed in the ad (JobTech, about 1 in 3 Swedish ads).** The ad names the recruiter or
   hiring manager with an email and phone. The browser fetches it live from
   `jobsearch.api.jobtechdev.se/ad/{id}` (CORS open) when the job page opens. Nothing goes in the
   shared jobs table. It reaches the owner's private People list only when they press Save.
2. **Emails in the ad text** (any source): addresses written in the description, such as
   "frågor: anna@company.se", are pulled out on the page.
3. **LinkedIn people search, opened by the owner.** One click opens LinkedIn's own search for
   recruiters / talent acquisition at the company, engineering managers there, and engineers there.
   The owner picks a person and pastes their name, plus a profile link if they like. LinkedIn doesn't
   allow anything more automatic.

## What the owner gets on every job page ("Reach a human" card)
- The listed contacts with **Email with CV** (a Gmail draft with the chosen CV attached),
  **Save to People** and **Call**.
- Three LinkedIn search buttons.
- **Add a person**: name, plus an optional email or LinkedIn link.
- **Ready-to-send messages**, filled in with the role, company, the person's first name and the
  owner's pitch from their profile:
  - LinkedIn connection note (at most 300 characters, LinkedIn's limit), with a Copy button.
  - LinkedIn message.
  - Email with CV, created as a Gmail draft.
- Each draft or copy is logged as a touch on the application, with a follow-up date 5 working days
  later. People → "Follow up now" already uses this.
- Clicking **Apply** opens the employer's site and turns the card into a nudge: "Applied? Reach a
  human now".

## CV attachment
The browser downloads the chosen CV from the private `resumes` bucket and sends it base64-encoded
in the POST body to the owner's Apps Script, which attaches it to the draft. It never goes in a URL.
Limit: 5 MB. An older script ignores the file and returns no `attached` flag; the page then says
"Update your Gmail script to attach your CV" and the draft is still created.

## Later (not in this build)
- Extension side panel showing the same card on the ATS page.
- Guessing emails from a domain pattern (unverified guesses bounce; free verification doesn't exist).
