-- Reconstruct the final Free-plan Video Studio quota on clean installs.
-- Free users receive two videos per UTC day, each up to 120 seconds, without
-- coin charges. Premium/Pro pricing and quotas remain unchanged.
do $$
declare
  v_definition text;
  v_video_segment text;
  v_video_start integer;
  v_video_end integer;
  v_free_start integer;
  v_premium_start integer;
  v_free_segment text;
  v_duration_guard text := 'if p_type = ''video'' and v_plan = ''free'' and (p_metadata->>''durationSeconds'')::integer > 120 then raise exception ''Free plan videos are limited to 120 seconds.'' using errcode = ''P0001''; end if;';
  v_free_price text := 'when ''video'' then case when v_plan = ''free'' then 0 else ceil((p_metadata->>''durationSeconds'')::numeric * 650 / 60)::bigint end';
  v_paid_price text := 'when ''video'' then ceil((p_metadata->>''durationSeconds'')::numeric * 650 / 60)::bigint';
begin
  v_definition := pg_get_functiondef('public.create_generation_with_charge(uuid,uuid,text,text,jsonb)'::regprocedure);
  v_video_start := position('-- VIDEO' in v_definition);
  v_video_end := position('-- Only chat/image/music/video are subscription-limited.' in v_definition);
  if v_video_start = 0 or v_video_end <= v_video_start then
    raise exception 'Video plan section was not found; aborting.';
  end if;

  v_video_segment := substring(v_definition from v_video_start for v_video_end - v_video_start);
  v_free_start := position('if v_plan = ''free'' then' in v_video_segment);
  v_premium_start := position('elsif v_plan = ''premium'' then' in v_video_segment);
  if v_free_start = 0 or v_premium_start <= v_free_start then
    raise exception 'Free video plan branch was not found; aborting.';
  end if;

  v_free_segment := substring(v_video_segment from v_free_start for v_premium_start - v_free_start);
  if position('v_limit := 2;' in v_free_segment) = 0 or position('''day''' in v_free_segment) = 0 then
    if position('v_limit := 1;' in v_free_segment) = 0 or position('''month''' in v_free_segment) = 0 then
      raise exception 'Expected base free video quota was not found; aborting.';
    end if;
    v_free_segment := replace(v_free_segment, 'v_limit := 1;', 'v_limit := 2;');
    v_free_segment := replace(v_free_segment, '''month''', '''day''');
    v_video_segment := left(v_video_segment, v_free_start - 1) || v_free_segment || substring(v_video_segment from v_premium_start);
    v_definition := left(v_definition, v_video_start - 1) || v_video_segment || substring(v_definition from v_video_end);
  end if;

  if position(v_duration_guard in v_definition) = 0 then
    if position('v_cost := case p_type' in v_definition) = 0 then
      raise exception 'Video pricing marker was not found; aborting.';
    end if;
    v_definition := replace(v_definition, 'v_cost := case p_type', v_duration_guard || E'\n' || 'v_cost := case p_type');
  end if;

  if position(v_free_price in v_definition) = 0 then
    if position(v_paid_price in v_definition) = 0 then
      raise exception 'Base video pricing expression was not found; aborting.';
    end if;
    v_definition := replace(v_definition, v_paid_price, v_free_price);
  end if;

  if position('v_limit := 2;' in substring(v_definition from position('-- VIDEO' in v_definition) for position('-- Only chat/image/music/video are subscription-limited.' in v_definition) - position('-- VIDEO' in v_definition))) = 0
     or position(v_duration_guard in v_definition) = 0
     or position(v_free_price in v_definition) = 0 then
    raise exception 'Final free-video plan logic failed validation; aborting.';
  end if;

  execute v_definition;
end;
$$;
