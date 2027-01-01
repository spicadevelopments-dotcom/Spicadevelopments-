create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  slug text not null unique,
  description text not null default '',
  image_url text,
  price_ugx integer not null check (price_ugx >= 0),
  compare_at_price_ugx integer check (compare_at_price_ugx is null or compare_at_price_ugx >= price_ugx),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  is_active boolean not null default true,
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.discounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text not null default '',
  discount_type text not null check (discount_type in ('percentage','fixed')),
  discount_value integer not null check (discount_value > 0),
  minimum_order_ugx integer not null default 0 check (minimum_order_ugx >= 0),
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit integer check (usage_limit is null or usage_limit > 0),
  times_used integer not null default 0 check (times_used >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  fulfillment_method text not null check (fulfillment_method in ('delivery','pickup')),
  delivery_address text,
  payment_method text not null check (payment_method in ('cash_on_delivery','mtn_momo','airtel_money','pay_on_pickup')),
  payment_status text not null default 'unverified' check (payment_status in ('unverified','pending_verification','paid','failed','refunded')),
  order_status text not null default 'placed' check (order_status in ('placed','confirmed','preparing','ready_for_pickup','out_for_delivery','completed','cancelled')),
  subtotal_ugx integer not null check (subtotal_ugx >= 0),
  discount_ugx integer not null default 0 check (discount_ugx >= 0),
  total_ugx integer not null check (total_ugx >= 0),
  discount_code text,
  delivery_address_text text,
  customer_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((fulfillment_method = 'pickup') or (delivery_address is not null and length(trim(delivery_address)) > 0))
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit_price_ugx integer not null check (unit_price_ugx >= 0),
  quantity integer not null check (quantity > 0),
  line_total_ugx integer not null check (line_total_ugx >= 0),
  created_at timestamptz not null default now()
);

create index if not exists products_category_active_idx on public.products(category_id, is_active);
create index if not exists products_featured_idx on public.products(is_featured) where is_active;
create index if not exists orders_user_created_idx on public.orders(user_id, created_at desc);
create index if not exists orders_status_created_idx on public.orders(order_status, created_at desc);
create index if not exists order_items_order_idx on public.order_items(order_id);

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.discounts enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "Profiles can read own profile" on public.profiles;
create policy "Profiles can read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "Profiles can update own profile" on public.profiles;
create policy "Profiles can update own profile" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
drop policy if exists "Profiles can insert own profile" on public.profiles;
create policy "Profiles can insert own profile" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);

drop policy if exists "Public can read active categories" on public.categories;
create policy "Public can read active categories" on public.categories for select to anon, authenticated using (is_active or (select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin');
drop policy if exists "Admins manage categories" on public.categories;
create policy "Admins manage categories" on public.categories for all to authenticated using ((select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin') with check ((select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin');

drop policy if exists "Public can read active products" on public.products;
create policy "Public can read active products" on public.products for select to anon, authenticated using (is_active or (select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin');
drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products" on public.products for all to authenticated using ((select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin') with check ((select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin');

drop policy if exists "Public can read active discounts" on public.discounts;
create policy "Public can read active discounts" on public.discounts for select to anon, authenticated using (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
drop policy if exists "Admins manage discounts" on public.discounts;
create policy "Admins manage discounts" on public.discounts for all to authenticated using ((select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin') with check ((select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin');

drop policy if exists "Customers read own orders" on public.orders;
create policy "Customers read own orders" on public.orders for select to authenticated using (user_id = (select auth.uid()) or (select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin');
drop policy if exists "Admins update orders" on public.orders;
create policy "Admins update orders" on public.orders for update to authenticated using ((select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin') with check ((select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin');
drop policy if exists "Customers read own order items" on public.order_items;
create policy "Customers read own order items" on public.order_items for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and (o.user_id = (select auth.uid()) or (select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin'))
);
drop policy if exists "Admins manage order items" on public.order_items;
create policy "Admins manage order items" on public.order_items for all to authenticated using ((select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin') with check ((select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin');

create or replace function public.place_order(order_data jsonb)
returns table (order_id uuid, total_ugx integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid := gen_random_uuid();
  v_name text;
  v_phone text;
  v_email text;
  v_fulfillment text;
  v_address text;
  v_payment text;
  v_notes text;
  v_subtotal integer := 0;
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
  v_total integer;
begin
  v_name := nullif(trim(order_data->>'customer_name'), '');
  v_phone := nullif(trim(order_data->>'customer_phone'), '');
  v_email := nullif(trim(order_data->>'customer_email'), '');
  v_fulfillment := order_data->>'fulfillment_method';
  v_address := nullif(trim(order_data->>'delivery_address'), '');
  v_payment := order_data->>'payment_method';
  v_notes := coalesce(left(trim(order_data->>'customer_notes'), 1000), '');

  if v_name is null or v_phone is null then
    raise exception 'Customer name and phone are required';
  end if;
  if v_fulfillment not in ('delivery','pickup') then
    raise exception 'Invalid fulfillment method';
  end if;
  if v_fulfillment = 'delivery' and v_address is null then
    raise exception 'Delivery address is required';
  end if;
  if v_payment not in ('cash_on_delivery','mtn_momo','airtel_money','pay_on_pickup') then
    raise exception 'Invalid payment method';
  end if;
  if jsonb_typeof(order_data->'items') <> 'array' or jsonb_array_length(order_data->'items') = 0 then
    raise exception 'Order must contain at least one item';
  end if;

  for v_item in select value from jsonb_array_elements(order_data->'items')
  loop
    if (v_item->>'quantity') !~ '^[1-9][0-9]{0,2}$' then
      raise exception 'Invalid item quantity';
    end if;
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.products
      where id = (v_item->>'product_id')::uuid and is_active = true
      for update;
    if not found then
      raise exception 'A product is unavailable';
    end if;
    if v_product.stock_quantity < v_qty then
      raise exception 'Insufficient stock for %', v_product.name;
    end if;
    v_subtotal := v_subtotal + (v_product.price_ugx * v_qty);
  end loop;

  v_total := v_subtotal;
  insert into public.orders (
    id, user_id, customer_name, customer_phone, customer_email,
    fulfillment_method, delivery_address, payment_method,
    subtotal_ugx, discount_ugx, total_ugx, customer_notes
  ) values (
    v_order_id, auth.uid(), v_name, v_phone, v_email,
    v_fulfillment, v_address, v_payment,
    v_subtotal, 0, v_total, v_notes
  );

  for v_item in select value from jsonb_array_elements(order_data->'items')
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.products where id = (v_item->>'product_id')::uuid;
    insert into public.order_items (order_id, product_id, product_name, unit_price_ugx, quantity, line_total_ugx)
    values (v_order_id, v_product.id, v_product.name, v_product.price_ugx, v_qty, v_product.price_ugx * v_qty);
    update public.products set stock_quantity = stock_quantity - v_qty, updated_at = now() where id = v_product.id;
  end loop;

  return query select v_order_id, v_total;
end;
$$;

revoke all on function public.place_order(jsonb) from public;
grant execute on function public.place_order(jsonb) to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images" on storage.objects for select to anon, authenticated using (bucket_id = 'product-images');
drop policy if exists "Admins upload product images" on storage.objects;
create policy "Admins upload product images" on storage.objects for insert to authenticated with check (bucket_id = 'product-images' and (select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin');
drop policy if exists "Admins update product images" on storage.objects;
create policy "Admins update product images" on storage.objects for update to authenticated using (bucket_id = 'product-images' and (select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin') with check (bucket_id = 'product-images' and (select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin');
drop policy if exists "Admins delete product images" on storage.objects;
create policy "Admins delete product images" on storage.objects for delete to authenticated using (bucket_id = 'product-images' and (select coalesce(auth.jwt()->'app_metadata'->>'role','')) = 'admin');

