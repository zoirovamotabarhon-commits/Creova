-- These tables are server-internal. Edge Functions access them with service_role.
-- RLS without policies blocks row access, but revoke direct table grants as defense in depth.
revoke all privileges on table public.rate_limit_counters from public, anon, authenticated;
revoke all privileges on table public.vision_analysis_usage from public, anon, authenticated;
