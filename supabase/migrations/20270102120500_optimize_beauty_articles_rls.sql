drop policy if exists "Admins manage beauty articles" on public.beauty_articles;
drop policy if exists "Admins create beauty articles" on public.beauty_articles;
drop policy if exists "Admins update beauty articles" on public.beauty_articles;
drop policy if exists "Admins delete beauty articles" on public.beauty_articles;
drop policy if exists "Public can read published beauty articles" on public.beauty_articles;
create policy "Public can read published beauty articles" on public.beauty_articles
  for select to anon, authenticated
  using (is_published = true or (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
create policy "Admins create beauty articles" on public.beauty_articles
  for insert to authenticated
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
create policy "Admins update beauty articles" on public.beauty_articles
  for update to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
create policy "Admins delete beauty articles" on public.beauty_articles
  for delete to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');