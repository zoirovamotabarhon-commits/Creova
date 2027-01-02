do $migration$
declare
  v_definition text;
  v_old text := 'when ''image''  then 5';
  v_new text := 'when ''image''  then case when v_plan = ''free'' then 0 else 5 end';
begin
  select pg_get_functiondef('public.create_generation_with_charge(uuid, uuid, text, text, jsonb)'::regprocedure)
    into v_definition;
  if position(v_old in v_definition) = 0 then
    raise exception 'Expected image pricing clause was not found; migration aborted.';
  end if;
  v_definition := replace(v_definition, v_old, v_new);
  execute v_definition;
end
$migration$;
