-- Enforce a rolling per-user 5 GiB quota for the private videos bucket.
-- Existing Supabase Free bucket/object-size restrictions remain unchanged.
create or replace function public.video_storage_object_user_id(p_name text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_first_segment text;
  v_generation_id uuid;
  v_user_id uuid;
begin
  v_first_segment := split_part(coalesce(p_name, ''), '/', 1);
  if v_first_segment ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return v_first_segment::uuid;
  end if;

  v_first_segment := regexp_replace(split_part(coalesce(p_name, ''), '/', 1), '\\.(mp4|webm)$', '', 'i');
  if v_first_segment ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_generation_id := v_first_segment::uuid;
    select gh.user_id into v_user_id
    from public.generation_history gh
    where gh.id = v_generation_id and gh.type = 'video'
    limit 1;
    return v_user_id;
  end if;
  return null;
end;
$$;

revoke all on function public.video_storage_object_user_id(text) from public, anon, authenticated;

create or replace function public.enforce_video_storage_user_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_new_size bigint;
  v_used bigint;
  v_limit constant bigint := 5368709120;
begin
  if new.bucket_id <> 'videos' then
    return new;
  end if;
  if coalesce(new.archived_at is not null, false) or coalesce(new.is_delete_marker, false) then
    return new;
  end if;

  v_user_id := coalesce(
    new.owner,
    case
      when coalesce(new.owner_id, '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then new.owner_id::uuid
      else null
    end,
    public.video_storage_object_user_id(new.name)
  );

  if v_user_id is null then
    raise exception 'Video storage object cannot be associated with an account; upload denied.';
  end if;

  v_new_size := coalesce(nullif(new.metadata->>'size', '')::bigint, 0);
  if v_new_size < 0 then
    raise exception 'Invalid video object size.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  select coalesce(sum(case when coalesce(o.metadata->>'size', '') ~ '^[0-9]+, 0)
    into v_used
  from storage.objects o
  where o.bucket_id = 'videos'
    and o.archived_at is null
    and not coalesce(o.is_delete_marker, false)
    and public.video_storage_object_user_id(o.name) = v_user_id
    and (tg_op <> 'UPDATE' or o.id <> new.id);

  if v_used + v_new_size > v_limit then
    raise exception 'Video storage quota exceeded: each account is limited to 5 GiB.';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_video_storage_user_quota on storage.objects;
create trigger enforce_video_storage_user_quota
before insert or update of bucket_id, name, metadata, owner, owner_id, archived_at, is_delete_marker
on storage.objects
for each row execute function public.enforce_video_storage_user_quota();

revoke all on function public.enforce_video_storage_user_quota() from public, anon, authenticated;
 then (o.metadata->>'size')::bigint else 0 end), 0)
    into v_used
  from storage.objects o
  where o.bucket_id = 'videos'
    and o.archived_at is null
    and not coalesce(o.is_delete_marker, false)
    and public.video_storage_object_user_id(o.name) = v_user_id
    and (tg_op <> 'UPDATE' or o.id <> new.id);

  if v_used + v_new_size > v_limit then
    raise exception 'Video storage quota exceeded: each account is limited to 5 GiB.';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_video_storage_user_quota on storage.objects;
create trigger enforce_video_storage_user_quota
before insert or update of bucket_id, name, metadata, owner, owner_id, archived_at, is_delete_marker
on storage.objects
for each row execute function public.enforce_video_storage_user_quota();

revoke all on function public.enforce_video_storage_user_quota() from public, anon, authenticated;
