-- Secure guest and signed-in checkout.
-- All pricing, discount, and stock decisions are made inside one database transaction.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table if not exists private.guest_order_access (
  order_id uuid primary key references public.orders(id) on delete cascade,
  token_hash text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
revoke all on private.guest_order_access from public, anon, authenticated, service_role;

create or replace function public.create_store_order(
  p_customer jsonb,
  p_items jsonb,
  p_discount_code text default null,
  p_user_id uuid default null,
  p_guest_token_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_product public.products%rowtype;
  v_discount public.discounts%rowtype;
  v_order_id uuid;
  v_product_id uuid;
  v_quantity integer;
  v_subtotal bigint := 0;
  v_discount_amount bigint := 0;
  v_total bigint := 0;
  v_line_total bigint;
  v_item_count integer;
  v_fulfillment text;
  v_payment text;
  v_customer_name text;
  v_customer_phone text;
  v_customer_email text;
  v_address text;
  v_notes text;
begin
  if jsonb_typeof(p_customer) <> 'object' or jsonb_typeof(p_items) <> 'array' then
    raise exception using errcode = '22023', message = 'Invalid order details.';
  end if;
  v_item_count := jsonb_array_length(p_items);
  if v_item_count < 1 or v_item_count > 30 then
    raise exception using errcode = '22023', message = 'An order must contain between 1 and 30 products.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) as items(value)
    group by value->>'product_id' having count(*) > 1
  ) then
    raise exception using errcode = '22023', message = 'Duplicate product lines are not allowed.';
  end if;

  v_customer_name := nullif(trim(p_customer->>'name'), '');
  v_customer_phone := nullif(trim(p_customer->>'phone'), '');
  v_customer_email := nullif(trim(p_customer->>'email'), '');
  v_fulfillment := p_customer->>'fulfillment_method';
  v_payment := p_customer->>'payment_method';
  v_address := nullif(trim(p_customer->>'delivery_address'), '');
  v_notes := coalesce(nullif(trim(p_customer->>'notes'), ''), '');

  if v_customer_name is null or length(v_customer_name) > 120
    or v_customer_phone is null or length(v_customer_phone) > 30
    or (v_customer_email is not null and length(v_customer_email) > 254)
    or length(v_notes) > 1000 then
    raise exception using errcode = '22023', message = 'Please check your contact details.';
  end if;
  if v_fulfillment not in ('delivery', 'pickup')
    or v_payment not in ('cash_on_delivery', 'mtn_momo', 'airtel_money', 'pay_on_pickup') then
    raise exception using errcode = '22023', message = 'Choose a valid fulfilment and payment method.';
  end if;
  if v_fulfillment = 'delivery' and (v_address is null or length(v_address) > 500) then
    raise exception using errcode = '22023', message = 'A valid delivery address is required.';
  end if;
  if v_payment = 'pay_on_pickup' and v_fulfillment <> 'pickup' then
    raise exception using errcode = '22023', message = 'Pay on pickup is available only for shop pickup.';
  end if;
  if v_payment = 'cash_on_delivery' and v_fulfillment <> 'delivery' then
    raise exception using errcode = '22023', message = 'Cash on delivery is available only for delivery orders.';
  end if;
  if p_user_id is null and (p_guest_token_hash is null or length(p_guest_token_hash) <> 64) then
    raise exception using errcode = '22023', message = 'Guest order access could not be created.';
  end if;

  -- Lock products in deterministic order to avoid cross-cart deadlocks.
  for v_item in
    select value from jsonb_array_elements(p_items)
    order by value->>'product_id'
  loop
    begin
      v_product_id := (v_item->>'product_id')::uuid;
      v_quantity := (v_item->>'quantity')::integer;
    exception when others then
      raise exception using errcode = '22023', message = 'A product or quantity is invalid.';
    end;
    if v_quantity < 1 or v_quantity > 20 then
      raise exception using errcode = '22023', message = 'Product quantities must be between 1 and 20.';
    end if;

    select * into v_product
    from public.products p
    where p.id = v_product_id
    for update;

    if not found or not v_product.is_active then
      raise exception using errcode = 'P0001', message = 'A selected product is no longer available.';
    end if;
    if v_product.stock_quantity < v_quantity then
      raise exception using errcode = 'P0001', message = 'There is not enough stock for ' || v_product.name || '.';
    end if;

    v_line_total := v_product.price_ugx::bigint * v_quantity;
    v_subtotal := v_subtotal + v_line_total;
    if v_subtotal > 2000000000 then
      raise exception using errcode = '22003', message = 'Order total exceeds the supported limit.';
    end if;
  end loop;

  if nullif(trim(coalesce(p_discount_code, '')), '') is not null then
    select * into v_discount
    from public.discounts d
    where upper(d.code) = upper(trim(p_discount_code))
    for update;
    if not found or not v_discount.is_active
      or (v_discount.starts_at is not null and v_discount.starts_at > now())
      or (v_discount.ends_at is not null and v_discount.ends_at <= now())
      or (v_discount.usage_limit is not null and v_discount.times_used >= v_discount.usage_limit)
      or v_subtotal < v_discount.minimum_order_ugx then
      raise exception using errcode = 'P0001', message = 'This discount code is invalid or no longer available.';
    end if;
    if v_discount.discount_type = 'percentage' then
      if v_discount.discount_value > 100 then
        raise exception using errcode = 'P0001', message = 'This discount is not configured correctly.';
      end if;
      v_discount_amount := floor(v_subtotal * v_discount.discount_value / 100.0);
    else
      v_discount_amount := v_discount.discount_value;
    end if;
    v_discount_amount := least(v_subtotal, v_discount_amount);
    update public.discounts set times_used = times_used + 1 where id = v_discount.id;
  end if;

  v_total := greatest(0, v_subtotal - v_discount_amount);
  insert into public.orders (
    user_id, customer_name, customer_phone, customer_email,
    fulfillment_method, delivery_address, delivery_address_text,
    payment_method, subtotal_ugx, discount_ugx, total_ugx,
    discount_code, customer_notes
  ) values (
    p_user_id, v_customer_name, v_customer_phone, v_customer_email,
    v_fulfillment, v_address, v_address,
    v_payment, v_subtotal::integer, v_discount_amount::integer, v_total::integer,
    case when p_discount_code is null then null else upper(trim(p_discount_code)) end,
    v_notes
  ) returning id into v_order_id;

  for v_item in
    select value from jsonb_array_elements(p_items)
    order by value->>'product_id'
  loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_quantity := (v_item->>'quantity')::integer;
    select * into v_product from public.products where id = v_product_id;
    v_line_total := v_product.price_ugx::bigint * v_quantity;
    insert into public.order_items (
      order_id, product_id, product_name, unit_price_ugx, quantity, line_total_ugx
    ) values (
      v_order_id, v_product.id, v_product.name, v_product.price_ugx, v_quantity, v_line_total::integer
    );
    update public.products
      set stock_quantity = stock_quantity - v_quantity,
          updated_at = now()
      where id = v_product_id;
  end loop;

  if p_discount_code is not null and nullif(trim(p_discount_code), '') is not null then
    update public.orders
      set discount_code = upper(trim(p_discount_code))
      where id = v_order_id;
  end if;

  if p_user_id is null then
    insert into private.guest_order_access(order_id, token_hash, expires_at)
    values (v_order_id, p_guest_token_hash, now() + interval '30 days');
  end if;

  return jsonb_build_object(
    'order_id', v_order_id,
    'subtotal_ugx', v_subtotal,
    'discount_ugx', v_discount_amount,
    'total_ugx', v_total,
    'currency', 'UGX'
  );
end;
$$;

create or replace function public.get_guest_order(p_order_id uuid, p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_result jsonb;
begin
  if not exists (
    select 1 from private.guest_order_access a
    where a.order_id = p_order_id
      and a.token_hash = p_token_hash
      and a.expires_at > now()
  ) then
    raise exception using errcode = '42501', message = 'Order reference or access code is invalid.';
  end if;
  select * into v_order from public.orders where id = p_order_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Order not found.';
  end if;
  select jsonb_build_object(
    'order_id', v_order.id,
    'order_status', v_order.order_status,
    'payment_status', v_order.payment_status,
    'fulfillment_method', v_order.fulfillment_method,
    'total_ugx', v_order.total_ugx,
    'created_at', v_order.created_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_name', oi.product_name,
        'quantity', oi.quantity,
        'unit_price_ugx', oi.unit_price_ugx,
        'line_total_ugx', oi.line_total_ugx
      ) order by oi.created_at)
      from public.order_items oi where oi.order_id = v_order.id
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

revoke all on function public.create_store_order(jsonb, jsonb, text, uuid, text) from public, anon, authenticated;
revoke all on function public.get_guest_order(uuid, text) from public, anon, authenticated;
grant execute on function public.create_store_order(jsonb, jsonb, text, uuid, text) to service_role;
grant execute on function public.get_guest_order(uuid, text) to service_role;

-- A per-phone rolling limit makes unauthenticated order spam more expensive.
create table if not exists private.checkout_rate_limits (
  key_hash text primary key,
  window_started_at timestamptz not null,
  attempts integer not null check (attempts >= 0)
);
revoke all on private.checkout_rate_limits from public, anon, authenticated, service_role;

create or replace function public.consume_checkout_rate_limit(p_key_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempts integer;
begin
  if p_key_hash is null or length(p_key_hash) <> 64 then
    raise exception using errcode = '22023', message = 'Invalid checkout rate limit key.';
  end if;
  insert into private.checkout_rate_limits(key_hash, window_started_at, attempts)
  values (p_key_hash, now(), 1)
  on conflict (key_hash) do update
    set attempts = case
      when private.checkout_rate_limits.window_started_at <= now() - interval '15 minutes' then 1
      else private.checkout_rate_limits.attempts + 1
    end,
    window_started_at = case
      when private.checkout_rate_limits.window_started_at <= now() - interval '15 minutes' then now()
      else private.checkout_rate_limits.window_started_at
    end
  returning attempts into v_attempts;
  return v_attempts <= 8;
end;
$$;

revoke all on function public.consume_checkout_rate_limit(text) from public, anon, authenticated;
grant execute on function public.consume_checkout_rate_limit(text) to service_role;
