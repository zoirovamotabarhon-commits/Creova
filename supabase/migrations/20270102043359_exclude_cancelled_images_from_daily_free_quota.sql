-- Restore the five-image daily free allowance on clean installs and exclude
-- failed/cancelled attempts from its usage count. In-flight jobs remain reserved
-- to prevent concurrent requests from exceeding the allowance.
do $$
declare
  v_definition text;
  v_segment text;
  v_start integer;
  v_end integer;
  v_old text := 'and gh.status <> ''failed''';
  v_new text := 'and gh.status in (''queued'', ''processing'', ''completed'')';
  v_decl text := 'v_period_start timestamptz;';
  v_decl_new text := 'v_period_start timestamptz;' || E'\n            v_daily_image_count integer := 0;';
  v_quota_logic text := E'-- DAILY FREE IMAGE ALLOWANCE: first five images each day for every plan.\nif p_type = ''image'' then\n  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || '':image_daily_free_quota'', 0));\n  select count(*)::integer into v_daily_image_count\n  from public.generation_history gh\n  where gh.user_id = p_user_id\n    and gh.type = ''image''\n    and gh.status in (''queued'', ''processing'', ''completed'')\n    and gh.created_at >= date_trunc(''day'', now());\nend if;\n\n';
begin
  v_definition := pg_get_functiondef('public.create_generation_with_charge(uuid,uuid,text,text,jsonb)'::regprocedure);
  v_start := position('-- DAILY FREE IMAGE ALLOWANCE' in v_definition);
  v_end := position('-- SERVER-SIDE COIN COST' in v_definition);

  if v_start = 0 then
    -- Earlier repository migrations did not contain the daily allowance.
    -- Reconstruct the final production behavior without replacing unrelated logic.
    if position(v_decl in v_definition) = 0 then
      raise exception 'Generation function declaration anchor was not found; aborting.';
    end if;
    if position('when ''image''  then 5' in v_definition) = 0 then
      raise exception 'Image coin-cost anchor was not found; aborting.';
    end if;
    if v_end = 0 then
      raise exception 'Server-side coin-cost anchor was not found; aborting.';
    end if;
    v_definition := replace(v_definition, v_decl, v_decl_new);
    v_end := position('-- SERVER-SIDE COIN COST' in v_definition);
    v_definition := left(v_definition, v_end - 1) || v_quota_logic || substring(v_definition from v_end);
    v_definition := replace(v_definition, 'when ''image''  then 5', 'when ''image'' then case when v_daily_image_count < 5 then 0 else 5 end');
  else
    if v_end <= v_start then
      raise exception 'Daily image quota section is malformed; aborting.';
    end if;
    v_segment := substring(v_definition from v_start for v_end - v_start);
    if position(v_old in v_segment) > 0 then
      if length(v_segment) - length(replace(v_segment, v_old, '')) <> length(v_old) then
        raise exception 'Expected exactly one image status predicate in quota section; aborting.';
      end if;
      v_segment := replace(v_segment, v_old, v_new);
      v_definition := left(v_definition, v_start - 1) || v_segment || substring(v_definition from v_end);
    end if;
  end if;

  if position('-- DAILY FREE IMAGE ALLOWANCE' in v_definition) = 0
     or position(v_new in v_definition) = 0
     or position('when ''image'' then case when v_daily_image_count < 5 then 0 else 5 end' in v_definition) = 0 then
    raise exception 'Final daily free-image quota logic failed validation; aborting.';
  end if;

  execute v_definition;
end;
$$;
