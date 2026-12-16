-- One-time recovery for historical failed/cancelled music generations.
-- Refunds only a matching original debit and only when no refund already exists.
-- Wallet locking plus the unique refund-reference index prevents double credit.
do $$
declare
  v_generation record;
  v_wallet_id uuid;
  v_amount bigint;
begin
  for v_generation in
    select
      gh.id as generation_id,
      gh.user_id,
      abs(debit.amount)::bigint as amount
    from public.generation_history gh
    join lateral (
      select ct.amount
      from public.coin_transactions ct
      where ct.user_id = gh.user_id
        and ct.reference_id = gh.id
        and ct.transaction_type = 'debit'
        and ct.reason = 'generation'
      order by ct.created_at asc
      limit 1
    ) debit on true
    where gh.type = 'music'
      and gh.status in ('failed', 'cancelled')
      and not exists (
        select 1
        from public.coin_transactions refund
        where refund.user_id = gh.user_id
          and refund.reference_id = gh.id
          and refund.transaction_type = 'credit'
          and refund.reason = 'refund'
      )
    order by gh.created_at
  loop
    if v_generation.amount is null or v_generation.amount <= 0 then
      raise exception 'Invalid original music generation debit for %', v_generation.generation_id;
    end if;

    select w.id
      into v_wallet_id
    from public.wallets w
    where w.user_id = v_generation.user_id
    for update;

    if v_wallet_id is null then
      raise exception 'Wallet not found for failed music generation %', v_generation.generation_id;
    end if;

    -- Re-check after acquiring the wallet lock; this migration is safe to rerun.
    if exists (
      select 1
      from public.coin_transactions refund
      where refund.user_id = v_generation.user_id
        and refund.reference_id = v_generation.generation_id
        and refund.transaction_type = 'credit'
        and refund.reason = 'refund'
    ) then
      continue;
    end if;

    insert into public.coin_transactions (
      user_id, wallet_id, amount, transaction_type, reason,
      reference_id, description, metadata
    ) values (
      v_generation.user_id, v_wallet_id, v_generation.amount,
      'credit', 'refund', v_generation.generation_id,
      'Automatic refund for historical failed music generation',
      jsonb_build_object(
        'generation_id', v_generation.generation_id,
        'source', 'historical_music_refund_migration'
      )
    );

    update public.wallets
    set balance = balance + v_generation.amount,
        updated_at = now()
    where id = v_wallet_id;
  end loop;
end;
$$;
