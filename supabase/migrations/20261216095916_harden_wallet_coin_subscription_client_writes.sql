-- Prevent client-side balance, ledger, and subscription tampering.
-- Application reads remain available through existing owner-scoped SELECT policies.
-- Trusted Edge Functions continue to use service_role and the restricted RPCs.
revoke insert, update, delete, truncate, references, trigger
  on table public.wallets, public.coin_transactions, public.subscriptions
  from anon, authenticated;

-- The Paddle event ledger is server-only; keep it explicitly closed to client roles.
revoke all on table public.paddle_payment_events from public, anon, authenticated;
