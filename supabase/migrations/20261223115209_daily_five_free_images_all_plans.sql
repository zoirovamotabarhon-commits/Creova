do $$
declare
  v_def text;
  v_new text;
begin
  v_def := pg_get_functiondef('public.create_generation_with_charge(uuid,uuid,text,text,jsonb)'::regprocedure);
  if position('v_period_start timestamptz;' in v_def) = 0
     or position('-- SERVER-SIDE COIN COST' in v_def) = 0 then
    raise exception 'Unexpected function definition; migration aborted safely.';
  end if;

  v_new := replace(v_def, 'v_period_start timestamptz;',
                   'v_period_start timestamptz;
            v_daily_image_count integer := 0;');

  v_new := replace(v_new, '-- SERVER-SIDE COIN COST',
    '-- DAILY FREE IMAGE ALLOWANCE: first five images each day for every plan.
        if p_type = ''image'' then
          perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || '':image_daily_free_quota'', 0));
          select count(*)::integer into v_daily_image_count
            from public.generation_history gh
           where gh.user_id = p_user_id
             and gh.type = ''image''
             and gh.status <> ''failed''
             and gh.created_at >= date_trunc(''day'', now());
        end if;

        -- SERVER-SIDE COIN COST');

  v_new := regexp_replace(v_new,
    'when[[:space:]]+''image''[[:space:]]+then[[:space:]]+case[[:space:]]+when[[:space:]]+v_plan[[:space:]]*=[[:space:]]*''free''[[:space:]]+then[[:space:]]+0[[:space:]]+else[[:space:]]+5[[:space:]]+end',
    'when ''image'' then case when v_daily_image_count < 5 then 0 else 5 end');

  if v_new = v_def
     or position('v_daily_image_count integer := 0;' in v_new) = 0
     or position('v_daily_image_count < 5 then 0 else 5 end' in v_new) = 0
     or position('pg_advisory_xact_lock' in v_new) = 0 then
    raise exception 'Could not safely patch image quota logic; migration aborted.';
  end if;
  execute v_new;
end $$;
