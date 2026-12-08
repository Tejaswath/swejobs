-- Storage diet: one retention list, one retention function, one size probe.
-- Additive only: creates a table and functions, seeds policies, schedules a cron job.
-- The worker calls run_retention() every cycle; pg_cron (if enabled) also runs it nightly.

-- 1) Single source of truth for retention. db-audit and run_retention() both read this.
CREATE TABLE IF NOT EXISTS public.retention_policies (
  table_name   TEXT PRIMARY KEY,
  time_column  TEXT NOT NULL,
  keep_days    INTEGER NOT NULL CHECK (keep_days >= 0),
  extra_filter TEXT,          -- optional SQL predicate ANDed into the delete
  note         TEXT,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.retention_policies ENABLE ROW LEVEL SECURITY;
-- No policies: only service_role (which bypasses RLS) and SECURITY DEFINER functions read it.

INSERT INTO public.retention_policies (table_name, time_column, keep_days, extra_filter, note) VALUES
  ('job_events',             'event_time',   14,  NULL, 'Change log; only recent history is useful'),
  ('source_feed_probe_runs', 'run_at',       7,   NULL, 'One row per feed per run; was 44k rows with no retention'),
  ('autofill_events',        'created_at',   90,  NULL, 'Extension fill telemetry'),
  ('edge_function_quota',    'window_start', 2,   NULL, 'Rate-limit windows'),
  ('job_feedback_events',    'created_at',   180, NULL, 'Ranking feedback'),
  ('weekly_digests',         'generated_at', 0,   NULL, 'Dead feature'),
  ('email_logs',             'sent_at',      30,  NULL, 'Outreach is being removed'),
  ('in_app_alerts',          'created_at',   30,  NULL, 'Alerts feature is being removed'),
  ('alert_delivery_events',  'created_at',   30,  NULL, 'Alerts feature is being removed'),
  ('jobs',                   'removed_at',   2,
     'is_active = false AND NOT EXISTS (SELECT 1 FROM public.tracked_jobs t WHERE t.job_id = jobs.id)',
     'Inactive jobs; owner wants only active jobs kept. applications.job_id is ON DELETE SET NULL')
ON CONFLICT (table_name) DO NOTHING;

-- 2) Retention runner. Bounded per table per call so one run can never lock the DB for long.
CREATE OR REPLACE FUNCTION public.run_retention(p_max_rows_per_table INTEGER DEFAULT 20000)
RETURNS TABLE (table_name TEXT, deleted BIGINT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  policy  RECORD;
  removed BIGINT;
BEGIN
  FOR policy IN
    SELECT rp.table_name, rp.time_column, rp.keep_days, rp.extra_filter
    FROM public.retention_policies rp
    ORDER BY rp.table_name
  LOOP
    IF to_regclass('public.' || quote_ident(policy.table_name)) IS NULL THEN
      CONTINUE;  -- table dropped later (e.g. the Outreach cut); skip quietly
    END IF;

    EXECUTE format(
      'WITH doomed AS (
         SELECT ctid FROM public.%1$I
         WHERE %2$I < NOW() - make_interval(days => %3$s) %4$s
         LIMIT %5$s
       )
       DELETE FROM public.%1$I WHERE ctid IN (SELECT ctid FROM doomed)',
      policy.table_name,
      policy.time_column,
      policy.keep_days,
      CASE WHEN policy.extra_filter IS NULL THEN '' ELSE 'AND (' || policy.extra_filter || ')' END,
      GREATEST(1, p_max_rows_per_table)
    );
    GET DIAGNOSTICS removed = ROW_COUNT;

    table_name := policy.table_name;
    deleted := removed;
    RETURN NEXT;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.run_retention(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_retention(INTEGER) TO service_role;

-- 3) Size probe for the worker's guard and the Actions job summary.
CREATE OR REPLACE FUNCTION public.db_size_report()
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    'tables', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('table', relname, 'bytes', total_bytes) ORDER BY total_bytes DESC)
      FROM (
        SELECT c.relname, pg_total_relation_size(c.oid) AS total_bytes
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
        ORDER BY pg_total_relation_size(c.oid) DESC
        LIMIT 10
      ) t
    ), '[]'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public.db_size_report() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.db_size_report() TO service_role;

-- 4) Nightly schedule when pg_cron is available (the worker also calls it every cycle).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    BEGIN
      PERFORM cron.unschedule('swejobs_run_retention_nightly');
    EXCEPTION WHEN others THEN NULL;
    END;
    PERFORM cron.schedule(
      'swejobs_run_retention_nightly',
      '30 2 * * *',
      'SELECT * FROM public.run_retention(20000);'
    );
  END IF;
END;
$$;
