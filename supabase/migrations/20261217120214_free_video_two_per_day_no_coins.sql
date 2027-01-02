DO $migration$
DECLARE v_def text;
BEGIN
  SELECT pg_get_functiondef('public.create_generation_with_charge(uuid,uuid,text,text,jsonb)'::regprocedure) INTO v_def;

  v_def := regexp_replace(
    v_def,
    'v_limit := 1;([[:space:]]*)v_period_start :=[[:space:]]*date_trunc\([[:space:]]*''month'',[[:space:]]*now\(\)[[:space:]]*\);',
    'v_limit := 2;\1v_period_start := date_trunc(''day'', now());',
    'g'
  );

  v_def := replace(
    v_def,
    'when ''video'' then ceil((p_metadata->>''durationSeconds'')::numeric * 650 / 60)::bigint',
    'when ''video'' then case when v_plan = ''free'' then 0 else ceil((p_metadata->>''durationSeconds'')::numeric * 650 / 60)::bigint end'
  );

  v_def := regexp_replace(
    v_def,
    'perform public\.change_wallet_balance\([[:space:]]*p_user_id,[[:space:]]*v_cost,[[:space:]]*''debit'',[[:space:]]*''generation'',[[:space:]]*p_generation_id,[[:space:]]*format\([[:space:]]*''Charge for %s generation'',[[:space:]]*p_type[[:space:]]*\),[[:space:]]*jsonb_build_object\([[:space:]]*''generation_id'',[[:space:]]*p_generation_id,[[:space:]]*''plan'',[[:space:]]*v_plan[[:space:]]*\)[[:space:]]*\);',
    'if v_cost > 0 then perform public.change_wallet_balance(p_user_id, v_cost, ''debit'', ''generation'', p_generation_id, format(''Charge for %s generation'', p_type), jsonb_build_object(''generation_id'', p_generation_id, ''plan'', v_plan)); end if;',
    'g'
  );

  IF position('v_limit := 2;' in v_def) = 0 OR position('date_trunc(''day'', now())' in v_def) = 0 THEN
    RAISE EXCEPTION 'Could not safely apply Free daily video quota.';
  END IF;
  IF position('when ''video'' then case when v_plan = ''free'' then 0' in v_def) = 0 THEN
    RAISE EXCEPTION 'Could not safely apply Free no-coin video rule.';
  END IF;
  IF position('if v_cost > 0 then perform public.change_wallet_balance' in regexp_replace(v_def, '[[:space:]]+', ' ', 'g')) = 0 THEN
    RAISE EXCEPTION 'Could not safely guard zero-value wallet debits.';
  END IF;

  EXECUTE v_def;
END;
$migration$;
