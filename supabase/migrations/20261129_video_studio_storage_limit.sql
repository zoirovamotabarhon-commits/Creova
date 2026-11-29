-- Long-form exports can be much larger than short generated clips.
-- Supabase project-level upload limits must also permit the chosen size.
update storage.buckets
set
  file_size_limit = 5368709120,
  allowed_mime_types = array['video/mp4']
where id = 'videos';

comment on table storage.buckets is
  'CREOVA video bucket supports long-form MP4 exports up to the Supabase Storage 5 GB object limit; project-level limits may be lower.';
