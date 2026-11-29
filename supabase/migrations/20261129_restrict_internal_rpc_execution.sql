-- ============================================================
-- CREOVA
-- Migration: 20261129_restrict_internal_rpc_execution
--
-- Internal SECURITY DEFINER RPCs must not be callable by
-- anonymous or authenticated clients. Edge Functions invoke
-- these with the service-role key.
-- ============================================================

revoke all
on function public.check_and_increment_rate_limit(
  uuid,
  text,
  integer,
  integer
)
from public, anon, authenticated;

grant execute
on function public.check_and_increment_rate_limit(
  uuid,
  text,
  integer,
  integer
)
to service_role;


revoke all
on function public.apply_coin_transactions_batch(
  uuid,
  jsonb
)
from public, anon, authenticated;

grant execute
on function public.apply_coin_transactions_batch(
  uuid,
  jsonb
)
to service_role;
