/**
 * Column lists for jobs queries. Supabase's free tier allows 5 GB egress a month, and full
 * descriptions are ~78% of a list response, so list views never select them: the description
 * is fetched by id when a job is opened. Keep each list a single string literal so
 * supabase-js can still infer row types.
 */
export const JOBS_LIST_COLUMNS =
  "id, is_active, headline, headline_en, employer_name, company_canonical, company_tier, municipality, region, lang, remote_flag, published_at, application_deadline, employment_type, working_hours, occupation_label, source_url, relevance_score, role_family, role_family_confidence, career_stage, career_stage_confidence, is_grad_program, years_required_min, swedish_required, consultancy_flag, citizenship_required, security_clearance_required, reason_codes, source_provider, source_kind, source_feed_key, is_direct_company_source, is_target_role, is_noise";

export const JOBS_DETAIL_COLUMNS =
  "id, headline, headline_en, description, description_en, employer_name, company_canonical, company_tier, municipality, region, lang, remote_flag, published_at, application_deadline, employment_type, working_hours, occupation_label, source_url, relevance_score, role_family, career_stage, career_stage_confidence, is_grad_program, years_required_min, swedish_required, consultancy_flag, citizenship_required, security_clearance_required, reason_codes, source_provider, source_kind, source_name, is_direct_company_source, is_target_role";

/** Jobs change every 3 hours; nothing needs refetching on every focus or mount. */
export const QUERY_CLIENT_DEFAULTS = {
  queries: {
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  },
} as const;

export const JOBS_LIST_STALE_MS = 30 * 60_000;
