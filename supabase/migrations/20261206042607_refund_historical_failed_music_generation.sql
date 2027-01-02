-- Reconcile the one historical failed Music generation explicitly approved by the owner.
-- The wallet row is locked and the unique refund-reference index prevents double credit.
DO $$
DECLARE
  v_generation_id uuid := '42211327-1ea7-4a41-b556-54051a48b21b';
  v_user_id uuid;
  v_wallet_id uuid;
  v_debit_amount bigint;
  v_status text;
  v_existing_refund uuid;
BEGIN
  SELECT g.user_id, g.status
    INTO v_user_id, v_status
  FROM public.generation_history g
  WHERE g.id = v_generation_id
    AND g.type = 'music'
  FOR UPDATE;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Approved failed Music generation not found.';
  END IF;
  IF v_status <> 'failed' THEN
    RAISE EXCEPTION 'Generation is not failed; refusing historical refund.';
  END IF;

  SELECT abs(ct.amount)
    INTO v_debit_amount
  FROM public.coin_transactions ct
  WHERE ct.reference_id = v_generation_id
    AND ct.user_id = v_user_id
    AND ct.transaction_type = 'debit'
    AND ct.reason = 'generation'
  ORDER BY ct.created_at ASC
  LIMIT 1;

  IF v_debit_amount IS NULL OR v_debit_amount <> 10 THEN
    RAISE EXCEPTION 'Original debit is missing or does not equal the approved 10 coins.';
  END IF;

  SELECT ct.id
    INTO v_existing_refund
  FROM public.coin_transactions ct
  WHERE ct.reference_id = v_generation_id
    AND ct.user_id = v_user_id
    AND ct.transaction_type = 'credit'
    AND ct.reason = 'refund'
  LIMIT 1;

  IF v_existing_refund IS NOT NULL THEN
    RAISE NOTICE 'Refund already exists; no duplicate credit issued.';
    RETURN;
  END IF;

  SELECT w.id
    INTO v_wallet_id
  FROM public.wallets w
  WHERE w.user_id = v_user_id
  FOR UPDATE;

  IF v_wallet_id IS NULL THEN
    RAISE EXCEPTION 'Wallet not found; refusing refund.';
  END IF;

  UPDATE public.wallets
  SET balance = balance + v_debit_amount,
      updated_at = now()
  WHERE id = v_wallet_id;

  INSERT INTO public.coin_transactions (
    user_id, wallet_id, amount, transaction_type, reason,
    reference_id, description, metadata
  ) VALUES (
    v_user_id, v_wallet_id, v_debit_amount, 'credit', 'refund',
    v_generation_id, 'Automatic refund for previously failed music generation',
    jsonb_build_object(
      'generation_id', v_generation_id,
      'source', 'historical_reconciliation',
      'reason', 'failed_generation_no_output'
    )
  );
END;
$$;
