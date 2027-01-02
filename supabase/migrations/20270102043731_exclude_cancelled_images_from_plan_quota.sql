-- Cancelled image generations must not consume the image plan quota.
-- Other generation types retain their existing failed-only accounting rule.
do $$
declare
  v_definition text;
  v_segment text;
  v_start integer;
  v_end integer;
  v_old text := 'and gh.status <> ''failed''';
  v_new text := 'and gh.status <> ''failed''' || E'\n' || 'and (p_type <> ''image'' or gh.status <> ''cancelled'')';
begin
  v_definition := pg_get_functiondef('public.create_generation_with_charge(uuid,uuid,text,text,jsonb)'::regprocedure);
  v_start := position('-- Only chat/image/music/video are subscription-limited.' in v_definition);
  v_end := position('-- DAILY FREE IMAGE ALLOWANCE' in v_definition);
  if v_start = 0 or v_end <= v_start then
    raise exception 'Subscription quota section was not found; aborting.';
  end if;
  v_segment := substring(v_definition from v_start for v_end - v_start);
  if position(v_new in v_segment) = 0 then
    if position(v_old in v_segment) = 0 then
      raise exception 'Expected subscription status predicate was not found; aborting.';
    end if;
    if length(v_segment) - length(replace(v_segment, v_old, '')) <> length(v_old) then
      raise exception 'Expected exactly one subscription status predicate; aborting.';
    end if;
    v_segment := replace(v_segment, v_old, v_new);
    v_definition := left(v_definition, v_start - 1) || v_segment || substring(v_definition from v_end);
  end if;
  execute v_definition;
end;
$$;
