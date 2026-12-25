# SweJobs Chrome extension

Saves a role from any careers page into your SweJobs board, and fills in application forms from your profile.

## What it does
- Reads the job details from the open tab.
- Authenticates with Supabase using `supabase.auth.signInWithPassword`.
- Inserts applications directly into `public.applications` with RLS-protected user scope.
- Stores captured description in `applications.ats_job_description` (`max 4000` chars).
- Keeps `notes` for user-authored notes only.

## Build
From repo root:

```bash
npm run build:extension
```

This writes compiled scripts to:
- `extension/dist/popup.js`
- `extension/dist/background.js`
- `extension/dist/content.js`

## Load unpacked
1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Click **Load unpacked** and select the `extension/` folder inside your clone of this repo.

## Sign in
The Supabase URL and publishable key are built in from `.env`, so the popup opens straight on sign-in.
Use **Sign in with Google** or email and password.

The manifest carries a fixed public `key`, so the extension ID is the same on every computer:
`fljpcgbcgfiibdhnmfaackdjhlmhjica`. Google sign-in returns to
`https://fljpcgbcgfiibdhnmfaackdjhlmhjica.chromiumapp.org/supabase-auth`, which is on the Supabase Auth
redirect list. Don't change or remove the key, or Google sign-in breaks until the new address is added.

## Security notes
- Uses Supabase SDK auth methods (no custom raw password endpoint calls in extension code).
- Stores only session tokens in `chrome.storage.local`.
- Writes only to user-owned rows via existing RLS policies.
- Captured description excerpt is size-capped before insert.
