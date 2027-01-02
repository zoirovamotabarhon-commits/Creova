-- Restore the applied historical migration version.
-- This is idempotent and matches the repository's content_items_owner_default
-- migration: new content items default to the authenticated owner.
ALTER TABLE public.content_items ALTER COLUMN user_id SET DEFAULT auth.uid();
