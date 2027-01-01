revoke select on table public.discounts from anon;
grant select (
  code,
  description,
  discount_type,
  discount_value,
  minimum_order_ugx,
  starts_at,
  ends_at,
  is_active
) on table public.discounts to anon;

