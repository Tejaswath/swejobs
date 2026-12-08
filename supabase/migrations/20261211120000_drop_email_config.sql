-- The old SMTP sender (send-email Edge Function + Gmail app password) is gone.
-- Outreach now makes Gmail drafts through the owner's own Apps Script and never sends.
drop table if exists public.email_config;
