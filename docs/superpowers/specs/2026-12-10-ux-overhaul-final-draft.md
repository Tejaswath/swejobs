# SweJobs UX overhaul: final draft

Dec 10, 2026 · written by the owner (pasted in chat on 2026-12-10 as the brief for the revamp; kept verbatim in substance).

Scope: a full pass over swejobs.vercel.app. Landing and Explore were checked live (desktop and mobile, signed out). Today, Explore detail, Outreach, Pipeline, People, Portals and Profile were reviewed from screenshots.

## The 10 changes that matter most

1. Make the filter keep its promise. The landing page says Swedish-only, citizenship and security-clearance roles are filtered out, but Explore shows Swedish, Finnish and defence roles. Fix this before any visual work.
2. Fix the broken and contradictory basics: the /explore 404, three different job counts, "now" timestamps, test data in People, and duplicated top picks.
3. One primary button per screen. Today, Explore and Outreach currently have 6–10 bright blue buttons each.
4. Turn Today into a to-do queue, not a stats dashboard.
5. Auto-open the first role in Explore instead of an empty "Pick a role" pane covering 60% of the screen.
6. Reconcile the fit signals. "Strong" match next to a 28% keyword match contradicts itself.
7. Merge Outreach into Explore (as a Startups lens) and move Portals in too. Five tabs become four.
8. Replace the default shadcn look with your own palette, type and real company logos.
9. Fix mobile: top picks and filter chips overflow sideways and the search placeholder is cut off.
10. Rewrite the copy in your own voice. Drop "without the noise", "calm pipeline" and "Good evening".

## 1. Bugs and trust breakers (do these first)

| Where | What I saw | Why it matters | Fix |
|---|---|---|---|
| Landing → Explore | Nav says Explore, but /explore returns a 404. The real route is /jobs. | Anyone who types or shares the obvious URL hits an error. | Redirect /explore → /jobs, or rename the route to /explore. |
| Explore, Landing | "Mjukvaruutvecklare inom AI" (AFRY), "Windowstekniker till IAM" (Saab), "DevOps engineer at försvarsindustrin", "Systemutvecklare – AI Infrastructure", "Kokenut Node.js-kehittäjä" (Finnish, and it means experienced). | Directly contradicts the landing page claim. | Detect language on title and description. Flag defence employers and keywords (Saab, FMV, FOI, försvar, säkerhetsprövning) as likely clearance. When unsure, keep the role but tag it "Check: may need Swedish" rather than silently showing it as eligible. Never feature a flagged role on the landing page. |
| Landing / Explore / Today | Landing: 483 open roles. Explore: 88 jobs. Today: 8 fresh · 28 closing this week. | Three numbers with no explanation looks like broken data. | Pick one definition: "88 roles you can apply to (from 483 scanned)". |
| Explore, Landing | Several roles show "now". Detail says "Posted today · early". | Reads as ingestion time, not posting time. | Use the source's posted date. If unknown, show "Seen 2h ago" and label it as such. |
| Explore | The same roles appear in Top picks and again in the list directly below. | Wastes the most valuable space. | Exclude top picks from the list, or drop the top picks row on Explore and keep it only on Today. |
| Outreach | "Commission-only Closer / Setter" and a role titled "luciaprotocol.com". | Junk makes the whole feed look unfiltered. | Reject non-engineering titles and "commission-only". Reject titles that are URLs. |
| People | A record called "Me / test". | Test data in production. | Delete it, and make sure seeds don't run against production. |
| Explore list | On hover, a ghost "Appl" overlaps the "now" timestamp. | Looks broken on the most-used screen. | Hide the timestamp while hover actions show, or give actions their own column. |
| Profile | Floating round "SJ" bubble bottom-right, overlapping the Save button area. | Unknown purpose; covers content. | Remove it, or make it a labelled help button that doesn't overlap. |
| Profile | "Save profile" is muted blue while the footer says "Saved as …". | Can't tell whether it's disabled, saved, or broken. | Disabled when nothing changed, footer "All changes saved". Full blue only with unsaved edits. |
| Profile | "Fill from CV" looks like plain text. | A useful feature nobody will find. | Make it a real secondary button next to the CV card. |
| User menu | Admin is visible. | The brief says Admin is dev-only. | Hide behind an admin role check. |
| Mobile | Top picks cards and region chips overflow; search placeholder truncated. | Half the people check jobs on their phone. | Stack top picks (or 1 plus "See 2 more"). Chips become a horizontally scrollable row with a fade edge. Placeholder "Search roles". |

## 2. The visual system

Every screen uses the default stack: near-black background, Tailwind blue-500 buttons, Inter, grey letter tiles, rounded-xl cards with 1px borders, and pill chips everywhere. People recognise the template before the product.

- **Colour.** Light mode by default, dark kept as an option. Background warm paper `#FAF8F4`, text ink `#1A1A1A`, secondary `#6B6B6B`, borders `#E6E2DA`. One accent only, for the single primary action and for "new": deep pine `#1F5C4A` or muted ink-blue `#2B4C7E`, not Tailwind blue. Quiet status colours: green only for "Sponsors visa", amber only for "Closes soon", red only for real problems.
- **Type.** Inter for UI is fine. Headings: a serif (Instrument Serif or Fraunces), page titles only. Data (dates, counts, "2h", deadlines, skill tags): JetBrains Mono or Geist Mono.
- **Logos.** Replace grey letter tiles with real company logos (logo.dev or the domain's favicon). Fall back to no tile at all, not a letter.
- **Buttons.** One filled primary button per screen. Everything else text or outline.
- **Chips.** Reduce to plain text tags separated by dots: Graduate · No experience · Sponsors visa. Colour on at most one.
- **Cards.** Plain rows with dividers on list screens, not cards inside bordered containers.
- **Logo.** A wordmark ("swejobs" in the serif with a single accent dot) instead of the stock trend-line icon.
- **Remove:** the hero glow, the macOS traffic-light dots on the landing card, the sparkle icon, the fire icon next to Top picks, and the green status dot pill.

## 3. Navigation and structure

Current: Today · Explore · Outreach · Pipeline · People, plus Portals, Saved searches, Export, Privacy and Admin in the avatar menu.

Proposed:
- **Today:** what to do now.
- **Explore:** every role. Lenses: For you · Graduate · Startups (the current Outreach list) · Elsewhere (the current Portals page). Saved searches become a dropdown next to Filters.
- **Pipeline:** applications.
- **People:** contacts and outreach status. "Reach out" drafts live here, attached to a person.
- **Avatar menu:** Profile & CVs, Export, Privacy, Sign out.

Keep Ctrl K and the keyboard hints in the signed-in app. Remove the Ctrl K search from the signed-out landing page.

## 4. Screen by screen

**Landing.** Headline "Software jobs in Sweden you can actually apply to." Subhead with the real number: "88 open roles today. None need Swedish, citizenship or clearance. Checked every 3 hours." (only after the filter fix). One call to action "Browse 88 roles"; "Sign in" as a text link; no "Get started" in the nav. A live list of 5 real eligible roles with logos, real post times and eligibility tags. Never show the "Did you apply?" toast to signed-out visitors. A two-line founder note in the owner's voice. Cut the feature section to the three-step strip with a real screenshot. Remove the "Free · English-friendly roles · No spam" row.

**Today.** Replace "Good evening" with "Thursday 10 Dec · 67 days to 15 Feb · 7 applied this week". Move the stat cards into that header line. Replace the top picks grid with one action queue ordered by urgency, one action per row: Closes this week · Ready to send · Decide (captured over 24 hours ago) · Follow up (applied 14 days ago, no reply) · New matches (max 10). Show the deadline, not the age ("Closes Fri"). Remove the "Find roles" button. Empty state: "Nothing waiting. 12 new roles in Explore →".

**Explore.** Auto-select the first role. Merge High Signal and For You (or describe each). One "Where: Sweden + 3" dropdown instead of four region chips. Separate topic chips from "My companies". One fit indicator with its reasons ("Good fit: title matches · 3 of your skills · visa sponsor. Missing: Playwright, CI."). One scrolling list grouped New today / This week / Older with "Show 20 more" instead of pagination. Detail actions: Apply is the only filled button; drop the star (Save does the same); "I applied" becomes a text button that turns into "Applied ✓ 10 Dec". Keep the keyboard hints, mono skill tags, the facts grid and "Reach a human". Put the eligibility reason on each row: English · Sponsors visa · 0–2 yrs.

**Outreach (becomes the Startups lens).** Show only status tabs with items, the rest under "More". Row actions become text actions on hover/focus (detail view on mobile). Hide "Generate drafts" until something is queued. Neutral grey mono timestamps. Merge "Europe & remote" into the Where filter.

**Pipeline.** Default to a list grouped by stage while under ~30 applications; board as a toggle. Hide response rate until there are 10+ applications older than 14 days ("Response rate appears after your first applications are 2 weeks old."). Show the next action on every applied card ("Follow up 24 Dec"). Keep the human empty-column copy.

**People.** Delete "Me / test". Hide filter chips until there are 5+ people. Teaching empty state with an input ("Add people from LinkedIn with the extension, or paste a profile URL"). Full-width rows.

**Portals (becomes the Elsewhere lens).** Keep the content. Make the "Search every company jobs board at once" box the page header. Make the whole row the link, arrow next to the description.

**Profile.** Keep the layout. CV copy "PDF, max 3 MB. You can keep up to 10 CVs." Fix "Fill from CV" and "Save profile".

## 5. Copy changes

| Current | Replace with |
|---|---|
| Your next tech role in Sweden, without the noise. | Software jobs in Sweden you can actually apply to. |
| …keeps every application in one calm pipeline. | …and tracks every application for you. |
| Free · English-friendly roles · No spam | (remove) |
| Good evening | Thu 10 Dec · 67 days to 15 Feb · 7 applied this week |
| Pick a role | (auto-select first role) |
| PDF, up to 3 MB. Up to 10. | PDF, max 3 MB. You can keep up to 10 CVs. |
| Response rate 0% · Goal 10% | Response rate appears once applications are 2 weeks old. |
| Footer: Tech roles in Sweden, without the noise. | Built by Tejas while job hunting in Stockholm. |

## 6. Inspiration, mapped to screens

| Screen | Look at | What to take |
|---|---|---|
| Explore list rows | hnhiring.com, HN "Who is hiring" | Density. Text-first rows, no cards, no buttons until needed. |
| Explore detail / fit | Welcome to the Jungle (formerly Otta) | Why a role fits, company context alongside the job. |
| Filters | Wellfound, levels.fyi | Visa/remote filters as plain dropdowns; plain numbers. |
| Today queue | Things 3 (Today view) | Calm from spacing and typography, not effects. One list, one action per row. |
| Pipeline | Linear (list view), Height | List-first with the board as an option; keyboard-driven. |
| Overall personality | Are.na, Teenage Engineering | Plain, opinionated, confident; mono for data. |
| Patterns | Mobbin, Refero | Real shipped screens to compare row designs against. |
| Principles | Refactoring UI, lawsofux.com, nngroup.com | Hierarchy, spacing, choice overload (Hick's law). |

## 7. Order of work

1. Trust: filter fixes (language, defence/clearance, junk titles), /explore redirect, one job count, real timestamps, dedupe top picks, delete test data, hide Admin, the hover overlap, the mobile overflow.
2. Visual system: tokens (palette, serif headings, mono data), real logos, one primary button per screen, chips → text tags, cards → rows, new wordmark, remove glow/traffic lights/sparkle/fire.
3. Screens: Today queue; Explore auto-select, single fit indicator, merged lenses (Startups, Elsewhere); Pipeline list view and response-rate rule; People empty state; landing page rewrite last.

Check after each step: open the app on a phone, and ask someone who doesn't know the project to find and save one role they could apply to.
