-- CREOVA Paddle one-time coin purchases.
-- The event ledger and wallet credit are committed in one transaction.
-- No client role can read or write this ledger or execute the credit RPC.

create table if not exists public.paddle_payment_events (
  event_id text primary key,
  paddle_transaction_id text not null unique,
  user_id uuid not null references auth.users(id) on delete restrict,
  coins bigint not null check (coins > 0),
  created_at timestamptz not null default now()
);

alter table public.paddle_payment_events enable row level security;
revoke all on table public.paddle_payment_events from public, anon, authenticated;
grant all on table public.paddle_payment_events to service_role;

create or replace function public.credit_paddle_coin_purchase(
  p_event_id text,
  p_paddle_transaction_id text,
  p_user_id uuid,
  p_coins bigint,
  p_metadata jsonb default '{}'::jsonb
)
returns table (
  duplicate boolean,
  transaction_id uuid,
  new_balance bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wallet_id uuid;
  v_balance bigint;
  v_coin_transaction_id uuid;
  v_inserted_event_id text;
begin
  if p_event_id is null or length(p_event_id) < 8 or length(p_event_id) > 128 then
    raise exception 'Invalid Paddle event ID.';
  end if;
  if p_paddle_transaction_id is null or length(p_paddle_transaction_id) < 8 or length(p_paddle_transaction_id) > 128 then
    raise exception 'Invalid Paddle transaction ID.';
  end if;
  if p_user_id is null or p_coins is null or p_coins < 1 or p_coins > 100000000 then
    raise exception 'Invalid coin purchase.';
  end if;

  insert into public.paddle_payment_events(event_id, paddle_transaction_id, user_id, coins)
  values (p_event_id, p_paddle_transaction_id, p_user_id, p_coins)
  on conflict do nothing
  returning event_id into v_inserted_event_id;

  if v_inserted_event_id is null then
    return query
      select true, null::uuid, w.balance
      from public.wallets w
      where w.user_id = p_user_id;
    if not found then
      return query select true, null::uuid, null::bigint;
    end if;
    return;
  end if;

  select w.id, w.balance
    into v_wallet_id, v_balance
  from public.wallets w
  where w.user_id = p_user_id
  for update;

  if v_wallet_id is null then
    raise exception 'Wallet not found for Paddle customer.';
  end if;

  update public.wallets
  set balance = balance + p_coins,
      updated_at = now()
  where id = v_wallet_id
  returning balance into v_balance;

  insert into public.coin_transactions(
    user_id, wallet_id, amount, transaction_type, reason,
    reference_id, description, metadata
  )
  values (
    p_user_id, v_wallet_id, p_coins, 'credit', 'purchase',
    null, 'Paddle coin purchase',
    coalesce(p_metadata, '{}'::jsonb)
      || jsonb_build_object(
        'provider', 'paddle',
        'paddle_event_id', p_event_id,
        'paddle_transaction_id', p_paddle_transaction_id
      )
  )
  returning id into v_coin_transaction_id;

  return query select false, v_coin_transaction_id, v_balance;
end;
$$;

revoke all on function public.credit_paddle_coin_purchase(text, text, uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.credit_paddle_coin_purchase(text, text, uuid, bigint, jsonb) to service_role;

comment on table public.paddle_payment_events is
  'Server-only idempotency ledger for verified Paddle coin-purchase webhooks.';
comment on function public.credit_paddle_coin_purchase(text, text, uuid, bigint, jsonb) is
  'Atomically records a verified Paddle event and credits the user wallet once per Paddle event and transaction.';
