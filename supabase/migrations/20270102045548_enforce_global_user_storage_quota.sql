-- Enforce one 5 GiB quota across all private user-file buckets.
-- Current user-owned buckets: chat-files, generation-assets, and videos.
-- The existing per-bucket object limits remain unchanged.
create or replace function public.enforce_user_storage_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_new_size bigint;
  v_old_size bigint;
  v_used bigint;
  v_limit constant bigint := 5368709120;
begin
  if new.bucket_id not in ('chat-files', 'generation-assets', 'videos') then
    return new;
  end if;
  if new.archived_at is not null or coalesce(new.is_delete_marker, false) then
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
    raise exception 'Storage object cannot be associated with an account; upload denied.';
  end if;

  v_new_size := coalesce(nullif(new.metadata->>'size', '')::bigint, 0);
  if v_new_size < 0 then
    raise exception 'Invalid storage object size.';
  end if;

  if tg_op = 'UPDATE' then
    v_old_size := coalesce(nullif(old.metadata->>'size', '')::bigint, 0);
  else
    v_old_size := 0;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  select coalesce(sum(coalesce(nullif(o.metadata->>'size', '')::bigint, 0)), 0)
    into v_used
  from storage.objects o
  where o.bucket_id in ('chat-files', 'generation-assets', 'videos')
    and o.archived_at is null
    and not coalesce(o.is_delete_marker, false)
    and coalesce(
      o.owner,
      case
        when coalesce(o.owner_id, '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then o.owner_id::uuid
        else null
      end,
      public.video_storage_object_user_id(o.name)
    ) = v_user_id
    and (tg_op <> 'UPDATE' or o.id <> new.id);

  if v_used + v_new_size > v_limit then
    -- Allow size-reducing updates for accounts already over quota.
    if tg_op = 'UPDATE' and v_new_size <= v_old_size then
      return new;
    end if;
    raise exception 'Storage quota exceeded: each account is limited to 5 GiB across chat files, generated assets, and videos.';
  end if;

  return new;
end;
$function$;

drop trigger if exists enforce_video_storage_user_quota on storage.objects;
drop trigger if exists enforce_user_storage_quota on storage.objects;
create trigger enforce_user_storage_quota
before insert or update of bucket_id, name, metadata, owner, owner_id, archived_at, is_delete_marker
on storage.objects
for each row execute function public.enforce_user_storage_quota();
