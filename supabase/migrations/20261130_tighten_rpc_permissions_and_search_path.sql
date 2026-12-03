-- Tighten privileged RPC execution and function search paths.
-- Edge Functions use service_role for these server-only operations.

REVOKE EXECUTE ON FUNCTION public.apply_coin_transactions_batch(uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_coin_transactions_batch(uuid,jsonb) TO service_role;

REVOKE EXECUTE ON FUNCTION public.change_wallet_balance(uuid,bigint,text,text,uuid,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_wallet_balance(uuid,bigint,text,text,uuid,text,jsonb) TO service_role;

REVOKE EXECUTE ON FUNCTION public.check_and_increment_rate_limit(uuid,text,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_increment_rate_limit(uuid,text,integer,integer) TO service_role;

REVOKE EXECUTE ON FUNCTION public.create_generation_with_charge(uuid,uuid,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_generation_with_charge(uuid,uuid,text,text,jsonb) TO service_role;

-- Trigger-only functions: callers cannot invoke these directly through RPC.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user_role() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user_subscription() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user_wallet() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_profiles_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.validate_coin_transaction_wallet() FROM PUBLIC, anon, authenticated;

-- is_admin is intended for authenticated app use; remove anonymous/public access.
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- Fix mutable search_path on simple timestamp trigger helpers.
ALTER FUNCTION public.update_updated_at() SET search_path = public;
ALTER FUNCTION public.set_updated_at() SET search_path = public;
ALTER FUNCTION public.set_ai_assistant_updated_at() SET search_path = public;
