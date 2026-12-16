-- These tables are written only by trusted server-side functions.
-- Clients retain their existing owner-scoped SELECT access.
revoke insert, update, delete, truncate, references, trigger
  on table public.generation_history, public.user_roles
  from anon, authenticated;
