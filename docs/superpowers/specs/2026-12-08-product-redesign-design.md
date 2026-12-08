# Product redesign: calm, two-theme SweJobs

**Date:** 2026-12-08 · **Owner decision:** "treat this as a proper user operated application… a product for a startup"; no design-doc approval step (build after committing).

## Why
The functional overhaul (PRs #28–#37) made the flow right. The screens still read like a spreadsheet: dark-only, flat grey rows, many small chips, little hierarchy, and light mode is broken (amber-200 text on white, grey-filled buttons). A job seeker opens this daily; it should feel calm, obvious and quick to scan.

## Goals
- Light and dark themes that are both pleasant, with a toggle (Light / Dark / System), remembered, and no flash on load. Default: System.
- One design system: semantic tokens for surfaces, text, brand and status (success / warning / danger / info) that work in both themes. No hard-coded palette colours in pages.
- Less on screen at once: one primary action per area, secondary details behind disclosure, at most two chips per card, generous spacing, readable type (14px UI, 15px long-form, 1.65 line height, ≤70ch).
- Product feel: a real landing page for signed-out visitors, a clear app shell, a board view for the Pipeline (the standard for job trackers), cards with hierarchy instead of table rows.
- Every screen checked in a browser in both themes, desktop and mobile widths, including signed-in screens (via a dev-only demo mode with fixture data).

## Non-goals
- No new product features or data model changes. No paid fonts, services or libraries beyond what is installed (lucide, Radix/shadcn, Tailwind).
- Retired screens (Outreach, Saved searches, Export, Admin) get token fixes and spacing only, not a redesign.

## Approaches considered
1. **Token-first restyle, then screen-by-screen redesign** (chosen): fix the foundation once (tokens, type, shell), then rebuild the high-traffic screens (Landing, Explore, Today, Pipeline, People) on it. Each step ships and is usable.
2. Adopt a component kit/theme package: faster look, but fights the existing shadcn components and adds dependencies.
3. Only add a theme toggle and fix contrast: cheap, but does not address "too much content" or the spreadsheet feel.

## Design language
- **Brand:** SweJobs blue (`--primary`, hsl 221 78% 50% light / 217 90% 64% dark) with a sparing Swedish-yellow accent (`--sun`) for the logo mark and "new" signals.
- **Neutrals:** cool off-white canvas (light) and soft charcoal, not black (dark); cards one step lighter than the canvas with a hairline border and, in light mode, a soft shadow.
- **Shape:** 10px base radius, 12px cards, pill chips.
- **Status colours:** `success`, `warning`, `danger`, `info`, each with a `-soft` surface for chips and banners; deadline urgency maps urgent→danger, soon→warning.
- **Motion:** 150ms colour/opacity transitions only; respect reduced motion.

## Screens
- **Shell:** slim sticky header (logo, primary nav, search, theme toggle, account). Footer only on public pages.
- **Landing (signed out):** hero with one promise and one CTA, a live preview of real roles, three value points, short "how it works".
- **Explore:** search-first header; lenses as a segmented control; one filter row; cards show title, company, location, posted age and a deadline chip only when it matters; detail panel opens with key facts in a grid and one primary "Apply on company site" action.
- **Today:** greeting, three stat tiles, then actionable sections as cards.
- **Pipeline:** Board view (columns per stage, cards with company, role, date, next action) as default on desktop; List view kept as the alternative.
- **People:** contact cards with status and next follow-up.

## Left to the builder
Exact spacing per component, icon choices, copy polish, and which secondary details move behind disclosure.
