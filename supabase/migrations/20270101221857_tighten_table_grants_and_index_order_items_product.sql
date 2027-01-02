revoke all privileges on table public.profiles, public.categories, public.products, public.discounts, public.orders, public.order_items from anon;
revoke all privileges on table public.profiles, public.categories, public.products, public.discounts, public.orders, public.order_items from authenticated;

grant select on table public.categories, public.products, public.discounts to anon;
grant select on table public.profiles, public.categories, public.products, public.discounts, public.orders, public.order_items to authenticated;
grant insert, update on table public.profiles to authenticated;
grant insert, update, delete on table public.categories, public.products, public.discounts to authenticated;
grant update on table public.orders to authenticated;
grant insert, update, delete on table public.order_items to authenticated;

revoke all privileges on table storage.objects from anon;
revoke all privileges on table storage.objects from authenticated;
grant select on table storage.objects to anon, authenticated;
grant insert, update, delete on table storage.objects to authenticated;

create index if not exists order_items_product_id_idx on public.order_items(product_id);

