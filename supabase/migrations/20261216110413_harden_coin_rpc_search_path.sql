-- Harden SECURITY DEFINER coin and generation RPCs against mutable search_path.
-- All application objects in these functions are schema-qualified.
ALTER FUNCTION public.change_wallet_balance(uuid,bigint,text,text,uuid,text,jsonb) SET search_path = '';
ALTER FUNCTION public.apply_coin_transactions_batch(uuid,jsonb) SET search_path = '';
ALTER FUNCTION public.check_and_increment_rate_limit(uuid,text,integer,integer) SET search_path = '';
ALTER FUNCTION public.create_generation_with_charge(uuid,uuid,text,text,jsonb) SET search_path = '';
ALTER FUNCTION public.validate_coin_transaction_wallet() SET search_path = '';

REVOKE ALL ON FUNCTION public.change_wallet_balance(uuid,bigint,text,text,uuid,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_wallet_balance(uuid,bigint,text,text,uuid,text,jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.apply_coin_transactions_batch(uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_coin_transactions_batch(uuid,jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.check_and_increment_rate_limit(uuid,text,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_increment_rate_limit(uuid,text,integer,integer) TO service_role;

REVOKE ALL ON FUNCTION public.create_generation_with_charge(uuid,uuid,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_generation_with_charge(uuid,uuid,text,text,jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.validate_coin_transaction_wallet() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.change_wallet_balance(uuid,bigint,text,text,uuid,text,jsonb) IS
  'Server-only, wallet-locked, idempotent generation debit/refund ledger operation.';
COMMENT ON FUNCTION public.credit_paddle_coin_purchase(text,text,uuid,bigint,jsonb) IS
  'Server-only Paddle purchase credit; unique event and transaction IDs enforce idempotency.';
