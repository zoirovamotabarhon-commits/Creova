-- Keep Content Studio owner isolation while evaluating auth helpers once per statement.
-- Chat tables and policies are intentionally out of scope.
drop policy if exists "Users can create own content items" on public.content_items;
drop policy if exists "Users can delete own content items" on public.content_items;
drop policy if exists "Users can read own content items" on public.content_items;
drop policy if exists "Users can update own content items" on public.content_items;

create policy "Users can create own content items"
on public.content_items for insert to authenticated
with check ((select auth.uid()) = user_id and coalesce((select auth.jwt())->>'is_anonymous','false') <> 'true');

create policy "Users can delete own content items"
on public.content_items for delete to authenticated
using ((select auth.uid()) = user_id and coalesce((select auth.jwt())->>'is_anonymous','false') <> 'true');

create policy "Users can read own content items"
on public.content_items for select to authenticated
using ((select auth.uid()) = user_id and coalesce((select auth.jwt())->>'is_anonymous','false') <> 'true');

create policy "Users can update own content items"
on public.content_items for update to authenticated
using ((select auth.uid()) = user_id and coalesce((select auth.jwt())->>'is_anonymous','false') <> 'true')
with check ((select auth.uid()) = user_id and coalesce((select auth.jwt())->>'is_anonymous','false') <> 'true');
