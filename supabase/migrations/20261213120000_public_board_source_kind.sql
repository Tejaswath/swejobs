-- Public job boards that are not JobTech (first: NAV's Norway feed) get their own source kind.
-- Additive only: every existing row keeps its value.
ALTER TABLE public.jobs DROP CONSTRAINT IF EXISTS jobs_source_kind_check;
ALTER TABLE public.jobs
  ADD CONSTRAINT jobs_source_kind_check CHECK (
    source_kind IS NULL OR source_kind IN ('jobtech', 'direct_company_ats', 'html_fallback', 'public_board')
  );
