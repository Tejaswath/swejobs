-- Startup outreach (YC first). Additive only.
-- startups: public company data from the free yc-oss dataset, written only by the daily sync (service role)
-- and the startup-founders Edge Function. About 1,500 small rows.
-- startup_outreach / outreach_settings: private, per user.
-- SweJobs never sends email: drafts are created in the user's own Gmail by their own Apps Script.

CREATE TABLE IF NOT EXISTS public.startups (
  id                  TEXT PRIMARY KEY,
  slug                TEXT NOT NULL,
  name                TEXT NOT NULL,
  website             TEXT NOT NULL DEFAULT '',
  domain              TEXT NOT NULL DEFAULT '',
  one_liner           TEXT NOT NULL DEFAULT '',
  batch               TEXT NOT NULL DEFAULT '',
  batch_date          DATE,
  team_size           INTEGER,
  locations           TEXT NOT NULL DEFAULT '',
  regions             TEXT[] NOT NULL DEFAULT '{}',
  tags                TEXT[] NOT NULL DEFAULT '{}',
  industry            TEXT NOT NULL DEFAULT '',
  is_hiring           BOOLEAN NOT NULL DEFAULT TRUE,
  logo_url            TEXT,
  founders            JSONB,
  jobs                JSONB,
  founders_fetched_at TIMESTAMPTZ,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.startups ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'startups' AND policyname = 'Anyone can read startups') THEN
    CREATE POLICY "Anyone can read startups" ON public.startups FOR SELECT TO anon, authenticated USING (true);
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_startups_hiring_batch ON public.startups(is_hiring, batch_date DESC);
GRANT SELECT ON public.startups TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.startup_outreach (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  startup_id       TEXT REFERENCES public.startups(id) ON DELETE SET NULL,
  company_name     TEXT NOT NULL DEFAULT '',
  company_website  TEXT NOT NULL DEFAULT '',
  recruiter_id     UUID REFERENCES public.recruiters(id) ON DELETE SET NULL,
  founder_name     TEXT NOT NULL DEFAULT '',
  founder_title    TEXT NOT NULL DEFAULT '',
  linkedin_url     TEXT,
  email            TEXT NOT NULL DEFAULT '',
  email_confidence TEXT NOT NULL DEFAULT 'low' CHECK (email_confidence IN ('high', 'medium', 'low')),
  score            INTEGER NOT NULL DEFAULT 0,
  status           TEXT NOT NULL DEFAULT 'queued'
                   CHECK (status IN ('queued', 'drafted', 'sent', 'replied', 'skipped', 'not_interested')),
  gmail_draft_id   TEXT,
  gmail_message_id TEXT,
  gmail_thread_id  TEXT,
  drafted_at       TIMESTAMPTZ,
  sent_at          TIMESTAMPTZ,
  replied_at       TIMESTAMPTZ,
  follow_up_on     DATE,
  open_events      TIMESTAMPTZ[] NOT NULL DEFAULT '{}',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.startup_outreach ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'startup_outreach' AND policyname = 'Users can view own startup outreach') THEN
    CREATE POLICY "Users can view own startup outreach" ON public.startup_outreach FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'startup_outreach' AND policyname = 'Users can create own startup outreach') THEN
    CREATE POLICY "Users can create own startup outreach" ON public.startup_outreach FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'startup_outreach' AND policyname = 'Users can update own startup outreach') THEN
    CREATE POLICY "Users can update own startup outreach" ON public.startup_outreach FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'startup_outreach' AND policyname = 'Users can delete own startup outreach') THEN
    CREATE POLICY "Users can delete own startup outreach" ON public.startup_outreach FOR DELETE USING (auth.uid() = user_id);
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_startup_outreach_unique_contact
  ON public.startup_outreach(user_id, COALESCE(startup_id, company_name), lower(email));
CREATE INDEX IF NOT EXISTS idx_startup_outreach_user_status ON public.startup_outreach(user_id, status);

DROP TRIGGER IF EXISTS update_startup_outreach_updated_at ON public.startup_outreach;
CREATE TRIGGER update_startup_outreach_updated_at
  BEFORE UPDATE ON public.startup_outreach
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.startup_outreach TO authenticated;

CREATE TABLE IF NOT EXISTS public.outreach_settings (
  user_id             UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  apps_script_url     TEXT,
  apps_script_secret  TEXT,
  daily_draft_cap     INTEGER NOT NULL DEFAULT 25 CHECK (daily_draft_cap BETWEEN 1 AND 100),
  track_opens         BOOLEAN NOT NULL DEFAULT TRUE,
  default_template_id UUID REFERENCES public.email_templates(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.outreach_settings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'outreach_settings' AND policyname = 'Users can view own outreach settings') THEN
    CREATE POLICY "Users can view own outreach settings" ON public.outreach_settings FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'outreach_settings' AND policyname = 'Users can create own outreach settings') THEN
    CREATE POLICY "Users can create own outreach settings" ON public.outreach_settings FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'outreach_settings' AND policyname = 'Users can update own outreach settings') THEN
    CREATE POLICY "Users can update own outreach settings" ON public.outreach_settings FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS update_outreach_settings_updated_at ON public.outreach_settings;
CREATE TRIGGER update_outreach_settings_updated_at
  BEFORE UPDATE ON public.outreach_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

GRANT SELECT, INSERT, UPDATE ON public.outreach_settings TO authenticated;

ALTER TABLE public.user_profile ADD COLUMN IF NOT EXISTS github_url TEXT DEFAULT '';

-- Called only by the track-pixel Edge Function (service role). Keeps at most 20 open timestamps per row.
CREATE OR REPLACE FUNCTION public.record_startup_open(row_id UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.startup_outreach
  SET open_events = array_append(open_events, NOW())
  WHERE id = row_id AND cardinality(open_events) < 20;
$$;

REVOKE ALL ON FUNCTION public.record_startup_open(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_startup_open(UUID) TO service_role;
