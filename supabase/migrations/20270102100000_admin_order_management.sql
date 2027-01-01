-- Owner order visibility and safe inventory restoration on cancellation.
create policy "Admins read all orders"
  on public.orders for select to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

create policy "Admins read all order items"
  on public.order_items for select to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

create or replace function private.prevent_cancelled_order_reopen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.order_status = 'cancelled' and new.order_status <> 'cancelled' then
    raise exception using errcode = '22023', message = 'A cancelled order cannot be reopened.';
  end if;
  if old.order_status = 'completed' and new.order_status = 'cancelled' then
    raise exception using errcode = '22023', message = 'A completed order cannot be cancelled.';
  end if;
  return new;
end;
$$;

create or replace function private.restore_stock_after_order_cancel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.products p
    set stock_quantity = p.stock_quantity + cancelled_items.quantity,
        updated_at = now()
  from (
    select oi.product_id, sum(oi.quantity)::integer as quantity
    from public.order_items oi
    where oi.order_id = new.id and oi.product_id is not null
    group by oi.product_id
  ) cancelled_items
  where p.id = cancelled_items.product_id;
  return new;
end;
$$;

drop trigger if exists orders_prevent_cancelled_reopen on public.orders;
create trigger orders_prevent_cancelled_reopen
  before update of order_status on public.orders
  for each row execute function private.prevent_cancelled_order_reopen();

drop trigger if exists orders_restore_stock_after_cancel on public.orders;
create trigger orders_restore_stock_after_cancel
  after update of order_status on public.orders
  for each row
  when (old.order_status is distinct from new.order_status and new.order_status = 'cancelled')
  execute function private.restore_stock_after_order_cancel();

revoke all on function private.prevent_cancelled_order_reopen() from public, anon, authenticated, service_role;
revoke all on function private.restore_stock_after_order_cancel() from public, anon, authenticated, service_role;
