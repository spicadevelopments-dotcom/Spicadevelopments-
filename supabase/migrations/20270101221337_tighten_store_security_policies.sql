drop function if exists public.place_order(jsonb);

drop policy if exists "Admins manage categories" on public.categories;
create policy "Admins insert categories" on public.categories for insert to authenticated with check (((select auth.jwt())->'app_metadata'->>'role') = 'admin');
create policy "Admins update categories" on public.categories for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role') = 'admin') with check (((select auth.jwt())->'app_metadata'->>'role') = 'admin');
create policy "Admins delete categories" on public.categories for delete to authenticated using (((select auth.jwt())->'app_metadata'->>'role') = 'admin');

drop policy if exists "Admins manage products" on public.products;
create policy "Admins insert products" on public.products for insert to authenticated with check (((select auth.jwt())->'app_metadata'->>'role') = 'admin');
create policy "Admins update products" on public.products for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role') = 'admin') with check (((select auth.jwt())->'app_metadata'->>'role') = 'admin');
create policy "Admins delete products" on public.products for delete to authenticated using (((select auth.jwt())->'app_metadata'->>'role') = 'admin');

drop policy if exists "Admins manage discounts" on public.discounts;
create policy "Admins insert discounts" on public.discounts for insert to authenticated with check (((select auth.jwt())->'app_metadata'->>'role') = 'admin');
create policy "Admins update discounts" on public.discounts for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role') = 'admin') with check (((select auth.jwt())->'app_metadata'->>'role') = 'admin');
create policy "Admins delete discounts" on public.discounts for delete to authenticated using (((select auth.jwt())->'app_metadata'->>'role') = 'admin');

drop policy if exists "Admins manage order items" on public.order_items;
create policy "Admins insert order items" on public.order_items for insert to authenticated with check (((select auth.jwt())->'app_metadata'->>'role') = 'admin');
create policy "Admins update order items" on public.order_items for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role') = 'admin') with check (((select auth.jwt())->'app_metadata'->>'role') = 'admin');
create policy "Admins delete order items" on public.order_items for delete to authenticated using (((select auth.jwt())->'app_metadata'->>'role') = 'admin');

drop policy if exists "Customers read own orders" on public.orders;
create policy "Customers read own orders" on public.orders for select to authenticated using (user_id = (select auth.uid()) or ((select auth.jwt())->'app_metadata'->>'role') = 'admin');
drop policy if exists "Admins update orders" on public.orders;
create policy "Admins update orders" on public.orders for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role') = 'admin') with check (((select auth.jwt())->'app_metadata'->>'role') = 'admin');

drop policy if exists "Customers read own order items" on public.order_items;
create policy "Customers read own order items" on public.order_items for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and (o.user_id = (select auth.uid()) or ((select auth.jwt())->'app_metadata'->>'role') = 'admin'))
);

drop policy if exists "Admins upload product images" on storage.objects;
create policy "Admins upload product images" on storage.objects for insert to authenticated with check (bucket_id = 'product-images' and ((select auth.jwt())->'app_metadata'->>'role') = 'admin');
drop policy if exists "Admins update product images" on storage.objects;
create policy "Admins update product images" on storage.objects for update to authenticated using (bucket_id = 'product-images' and ((select auth.jwt())->'app_metadata'->>'role') = 'admin') with check (bucket_id = 'product-images' and ((select auth.jwt())->'app_metadata'->>'role') = 'admin');
drop policy if exists "Admins delete product images" on storage.objects;
create policy "Admins delete product images" on storage.objects for delete to authenticated using (bucket_id = 'product-images' and ((select auth.jwt())->'app_metadata'->>'role') = 'admin');

