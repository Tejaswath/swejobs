-- Per-user limits, so one account cannot fill the shared free-tier database or resume storage.
--
-- * Every table a signed-in user can write gets a row-count limit (on insert) and a row-size
--   limit. Limits apply only to requests made as anon/authenticated: the pipeline, Edge
--   Functions using the service role and the SQL editor are not limited.
-- * Existing data is never locked: the count limit only stops new rows, and an update that does
--   not make a row bigger always goes through, even when the row is already over the size limit.
-- * Resume uploads are capped at 20 files per user (the app keeps at most 10 resumes; the slack
--   covers files waiting for the nightly orphan cleanup).
-- * relevance_labels is written only by the pipeline with the service role, so the policy that
--   let any signed-in user insert rows into it is removed.
-- Additive apart from that one policy; no table or column changes.

CREATE OR REPLACE FUNCTION public.enforce_user_row_limits()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  max_rows INTEGER := TG_ARGV[0]::INTEGER;
  max_bytes INTEGER := TG_ARGV[1]::INTEGER;
  new_bytes INTEGER;
  row_count INTEGER;
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  new_bytes := octet_length(row_to_json(NEW)::TEXT);
  IF new_bytes > max_bytes
     AND (TG_OP = 'INSERT' OR new_bytes > octet_length(row_to_json(OLD)::TEXT)) THEN
    RAISE EXCEPTION 'This entry is too large (% KB; the limit is % KB). Shorten it and try again.',
      new_bytes / 1024, max_bytes / 1024
      USING ERRCODE = 'P0001';
  END IF;

  IF TG_OP = 'INSERT' AND max_rows > 0 THEN
    -- Serialize concurrent inserts by the same user into the same table, so the count holds.
    PERFORM pg_advisory_xact_lock(hashtextextended(TG_TABLE_NAME || ':' || NEW.user_id::TEXT, 0));
    EXECUTE format('SELECT count(*) FROM %I.%I WHERE user_id = $1', TG_TABLE_SCHEMA, TG_TABLE_NAME)
      INTO row_count
      USING NEW.user_id;
    IF row_count >= max_rows THEN
      RAISE EXCEPTION 'Limit reached: at most % of these per account. Delete some to add more.', max_rows
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_user_row_limits() FROM PUBLIC, anon, authenticated;

-- Arguments: (max rows per user, 0 = no count limit; max row size in bytes as JSON).
DO $$
DECLARE
  spec RECORD;
BEGIN
  FOR spec IN
    SELECT * FROM (VALUES
      ('applications',         5000,  262144),
      ('autofill_events',     20000,   65536),
      ('email_config',            0,   65536),
      ('email_logs',          20000,  262144),
      ('email_templates',       200,   65536),
      ('job_feedback_events', 50000,   16384),
      ('outreach_settings',       0,   65536),
      ('outreach_touches',    20000,   65536),
      ('profile_facts',        2000,   65536),
      ('recruiters',           5000,   65536),
      ('resume_versions',         0, 1048576),
      ('saved_searches',        200,   16384),
      ('startup_outreach',     5000,   65536),
      ('tracked_jobs',        10000,   65536),
      ('user_profile',            0,  262144),
      ('user_ranking_state',      0, 1048576),
      ('user_skills',           500,   16384),
      ('watched_companies',    1000,   16384)
    ) AS t(table_name, max_rows, max_bytes)
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS enforce_user_row_limits ON public.%I', spec.table_name);
    EXECUTE format(
      'CREATE TRIGGER enforce_user_row_limits BEFORE INSERT OR UPDATE ON public.%I '
      'FOR EACH ROW EXECUTE FUNCTION public.enforce_user_row_limits(%s, %s)',
      spec.table_name, spec.max_rows, spec.max_bytes
    );
  END LOOP;
END $$;

-- relevance_labels: pipeline-only writes (service role bypasses RLS).
DROP POLICY IF EXISTS "Relevance labels authenticated write" ON public.relevance_labels;

-- Resume files: count the caller's own objects without going through RLS.
CREATE OR REPLACE FUNCTION public.my_resume_file_count()
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT count(*)::INTEGER
  FROM storage.objects
  WHERE bucket_id = 'resume-files'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
$$;

REVOKE ALL ON FUNCTION public.my_resume_file_count() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_resume_file_count() TO authenticated;

DROP POLICY IF EXISTS "Users can upload own resume files" ON storage.objects;
CREATE POLICY "Users can upload own resume files"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'resume-files'
    AND auth.uid()::TEXT = (storage.foldername(name))[1]
    AND public.my_resume_file_count() < 20
  );
