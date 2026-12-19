
drop policy if exists "Users can read own content items" on public.content_items;
create policy "Users can read own content items"
  on public.content_items for select to authenticated
  using (auth.uid() = user_id and coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true');

drop policy if exists "Users can create own content items" on public.content_items;
create policy "Users can create own content items"
  on public.content_items for insert to authenticated
  with check (auth.uid() = user_id and coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true');

drop policy if exists "Users can update own content items" on public.content_items;
create policy "Users can update own content items"
  on public.content_items for update to authenticated
  using (auth.uid() = user_id and coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true')
  with check (auth.uid() = user_id and coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true');

drop policy if exists "Users can delete own content items" on public.content_items;
create policy "Users can delete own content items"
  on public.content_items for delete to authenticated
  using (auth.uid() = user_id and coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true');
