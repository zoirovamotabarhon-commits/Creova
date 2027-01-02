-- All CREOVA Storage buckets are private. Anonymous Auth users have no
-- storage.objects policies, so remove their table-level privileges as well.
-- Authenticated users retain existing policies, including the Chat files policy.
REVOKE ALL ON TABLE storage.objects FROM anon;
