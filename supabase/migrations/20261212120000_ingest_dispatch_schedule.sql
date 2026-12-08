-- Start the "Ingest jobs" GitHub workflow every 3 hours from Postgres.
-- GitHub's own cron is best-effort and skipped most runs; pg_cron + pg_net are free on Supabase.
-- The GitHub token lives only in Vault (set with set_ingest_dispatch_token), never in this file.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Store or replace the token (service role only).
CREATE OR REPLACE FUNCTION public.set_ingest_dispatch_token(token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  existing uuid;
BEGIN
  IF token IS NULL OR length(token) < 20 THEN
    RAISE EXCEPTION 'token looks wrong';
  END IF;
  SELECT id INTO existing FROM vault.secrets WHERE name = 'gh_dispatch_token';
  IF existing IS NULL THEN
    PERFORM vault.create_secret(token, 'gh_dispatch_token', 'GitHub fine-grained token: start ingest.yml');
  ELSE
    PERFORM vault.update_secret(existing, token);
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.set_ingest_dispatch_token(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_ingest_dispatch_token(text) TO service_role;

-- Ask GitHub to run ingest.yml on main. Returns the pg_net request id (null without a token).
CREATE OR REPLACE FUNCTION public.dispatch_ingest()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  tok text;
  request_id bigint;
BEGIN
  SELECT decrypted_secret INTO tok FROM vault.decrypted_secrets WHERE name = 'gh_dispatch_token';
  IF tok IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT net.http_post(
    url := 'https://api.github.com/repos/Tejaswath/swejobs/actions/workflows/ingest.yml/dispatches',
    body := jsonb_build_object('ref', 'main'),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || tok,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'swejobs-pg-cron'
    )
  ) INTO request_id;
  RETURN request_id;
END;
$$;
REVOKE ALL ON FUNCTION public.dispatch_ingest() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_ingest() TO service_role;

-- What happened lately: the schedule, recent cron runs and GitHub's answers (204 = started).
CREATE OR REPLACE FUNCTION public.ingest_dispatch_status()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'has_token', EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'gh_dispatch_token'),
    'schedule', (SELECT schedule FROM cron.job WHERE jobname = 'swejobs_dispatch_ingest'),
    'recent_runs', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('at', d.start_time, 'status', d.status, 'message', left(d.return_message, 120)) ORDER BY d.start_time DESC)
      FROM (
        SELECT r.start_time, r.status, r.return_message
        FROM cron.job_run_details r
        JOIN cron.job j ON j.jobid = r.jobid
        WHERE j.jobname = 'swejobs_dispatch_ingest'
        ORDER BY r.start_time DESC
        LIMIT 5
      ) d
    ), '[]'::jsonb),
    'github_responses', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', h.id, 'at', h.created, 'status', h.status_code, 'error', h.error_msg) ORDER BY h.id DESC)
      FROM (
        SELECT id, created, status_code, error_msg
        FROM net._http_response
        ORDER BY id DESC
        LIMIT 5
      ) h
    ), '[]'::jsonb)
  );
$$;
REVOKE ALL ON FUNCTION public.ingest_dispatch_status() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ingest_dispatch_status() TO service_role;

-- Every 3 hours at minute 5 (UTC).
DO $$
BEGIN
  BEGIN
    PERFORM cron.unschedule('swejobs_dispatch_ingest');
  EXCEPTION WHEN others THEN NULL;
  END;
  PERFORM cron.schedule('swejobs_dispatch_ingest', '5 */3 * * *', 'SELECT public.dispatch_ingest();');
END;
$$;
