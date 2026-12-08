-- People / outreach log: who you contacted about which application, and when to follow up.
-- Additive only. SweJobs never sends anything: the user copies the draft or opens it in their own mail app.
-- Tiny, user-owned rows, so no retention policy.

CREATE TABLE IF NOT EXISTS public.outreach_touches (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recruiter_id   UUID NOT NULL REFERENCES public.recruiters(id) ON DELETE CASCADE,
  application_id UUID REFERENCES public.applications(id) ON DELETE SET NULL,
  channel        TEXT NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'linkedin', 'other')),
  message        TEXT NOT NULL DEFAULT '',
  sent_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  follow_up_on   DATE,
  replied_at     TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.outreach_touches ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'outreach_touches' AND policyname = 'Users can view own outreach touches') THEN
    CREATE POLICY "Users can view own outreach touches" ON public.outreach_touches
      FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'outreach_touches' AND policyname = 'Users can create own outreach touches') THEN
    CREATE POLICY "Users can create own outreach touches" ON public.outreach_touches
      FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'outreach_touches' AND policyname = 'Users can update own outreach touches') THEN
    CREATE POLICY "Users can update own outreach touches" ON public.outreach_touches
      FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'outreach_touches' AND policyname = 'Users can delete own outreach touches') THEN
    CREATE POLICY "Users can delete own outreach touches" ON public.outreach_touches
      FOR DELETE USING (auth.uid() = user_id);
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_outreach_touches_user_follow_up
  ON public.outreach_touches(user_id, follow_up_on);
CREATE INDEX IF NOT EXISTS idx_outreach_touches_recruiter
  ON public.outreach_touches(recruiter_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.outreach_touches TO authenticated;
