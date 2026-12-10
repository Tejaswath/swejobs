-- "More like this": a like is a feedback signal, and every event keeps the job title so the taste
-- profile survives the purge of inactive jobs (job_id is ON DELETE SET NULL). Additive only.

ALTER TABLE public.job_feedback_events ADD COLUMN IF NOT EXISTS job_title TEXT;

-- Widen the allowed signals. The original CHECK was declared inline, so find it by its definition.
DO $$
DECLARE
  constraint_row record;
BEGIN
  FOR constraint_row IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.job_feedback_events'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%signal_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.job_feedback_events DROP CONSTRAINT %I', constraint_row.conname);
  END LOOP;
END $$;

ALTER TABLE public.job_feedback_events
  ADD CONSTRAINT job_feedback_events_signal_type_check
  CHECK (signal_type IN ('apply', 'save', 'follow_company', 'hide', 'skip', 'like'));

-- Unliking removes your own likes (and nothing else).
DROP POLICY IF EXISTS "Users can remove own likes" ON public.job_feedback_events;
CREATE POLICY "Users can remove own likes"
  ON public.job_feedback_events
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id AND signal_type = 'like');

CREATE INDEX IF NOT EXISTS idx_job_feedback_events_user_signal
  ON public.job_feedback_events(user_id, signal_type, created_at DESC);
