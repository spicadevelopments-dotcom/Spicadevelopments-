drop policy if exists "Public can read active categories" on public.categories;
create policy "Public can read active categories" on public.categories for select to anon, authenticated using (is_active or ((select auth.jwt())->'app_metadata'->>'role') = 'admin');

drop policy if exists "Public can read active products" on public.products;
create policy "Public can read active products" on public.products for select to anon, authenticated using (is_active or ((select auth.jwt())->'app_metadata'->>'role') = 'admin');

