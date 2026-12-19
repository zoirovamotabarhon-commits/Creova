
alter table public.content_items
  drop constraint if exists content_items_status_check;
alter table public.content_items
  add constraint content_items_status_check
  check (status in ('idea','researching','script_ready','awaiting_review','ready_to_publish','uploading','upload_unknown','uploaded','rejected','failed'));
