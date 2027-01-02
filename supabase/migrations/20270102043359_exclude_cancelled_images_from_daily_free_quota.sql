-- Exclude failed and cancelled image attempts from the daily free-image quota.
-- Keep queued/processing rows reserved so concurrent requests cannot exceed the cap.
do $$
declare
  v_definition text;
  v_segment text;
  v_start integer;
  v_end integer;
  v_old text := 'and gh.status <> ''failed''';
  v_new text := 'and gh.status in (''queued'', ''processing'', ''completed'')';
begin
  v_definition := pg_get_functiondef('public.create_generation_with_charge(uuid,uuid,text,text,jsonb)'::regprocedure);
  v_start := position('-- DAILY FREE IMAGE ALLOWANCE' in v_definition);
  v_end := position('-- SERVER-SIDE COIN COST' in v_definition);
  if v_start = 0 or v_end <= v_start then
    raise exception 'Daily image quota section was not found; aborting.';
  end if;
  v_segment := substring(v_definition from v_start for v_end - v_start);
  if position(v_old in v_segment) = 0 then
    raise exception 'Expected image status predicate was not found in quota section; aborting.';
  end if;
  if length(v_segment) - length(replace(v_segment, v_old, '')) <> length(v_old) then
    raise exception 'Expected exactly one image status predicate in quota section; aborting.';
  end if;
  v_segment := replace(v_segment, v_old, v_new);
  v_definition := left(v_definition, v_start - 1) || v_segment || substring(v_definition from v_end);
  execute v_definition;
end;
$$;
