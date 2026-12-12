-- Six SECURITY DEFINER functions were locked down with `revoke ... from public` only. Supabase also
-- grants EXECUTE on new public functions to anon and authenticated directly, so those grants survived.
-- Signed-out visitors (anon) never need any of them; service-role-only ones also lose authenticated.
-- Callers that keep working: Edge Functions and the worker (service_role), the extract-job-title quota
-- check and the Admin page (authenticated).

do $$
declare
  fn text;
begin
  -- Keep authenticated, drop anon.
  foreach fn in array array[
    'public.consume_edge_quota(uuid, text, integer, integer)',
    'public.system_resource_alerts(bigint, bigint, bigint, bigint)'
  ] loop
    if to_regprocedure(fn) is not null then
      execute format('revoke all on function %s from anon', fn);
    end if;
  end loop;

  -- Service role only.
  foreach fn in array array[
    'public.cleanup_orphan_resume_storage(integer)',
    'public.increment_email_open(uuid)',
    'public.generate_saved_search_alerts(text)',
    'public.job_passes_default_eligibility(public.jobs, text)'
  ] loop
    if to_regprocedure(fn) is not null then
      execute format('revoke all on function %s from anon, authenticated', fn);
      execute format('grant execute on function %s to service_role', fn);
    end if;
  end loop;
end
$$;
