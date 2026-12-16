-- All current storage buckets are private. Anonymous clients must not
-- enumerate, read, create, update, or delete storage object metadata.
-- Authenticated per-user bucket policies remain unchanged.
REVOKE ALL PRIVILEGES ON TABLE storage.objects FROM anon;
