DO $migration$
DECLARE v_def text;
BEGIN
  SELECT pg_get_functiondef('public.create_generation_with_charge(uuid,uuid,text,text,jsonb)'::regprocedure) INTO v_def;
  IF position('Free plan videos are limited to 120 seconds.' in v_def) = 0 THEN
    v_def := replace(
      v_def,
      'v_cost := case p_type',
      'if p_type = ''video'' and v_plan = ''free'' and (p_metadata->>''durationSeconds'')::integer > 120 then raise exception ''Free plan videos are limited to 120 seconds.'' using errcode = ''P0001''; end if; v_cost := case p_type'
    );
  END IF;
  IF position('Free plan videos are limited to 120 seconds.' in v_def) = 0 THEN
    RAISE EXCEPTION 'Could not safely add Free video duration ceiling.';
  END IF;
  EXECUTE v_def;
END;
$migration$;
