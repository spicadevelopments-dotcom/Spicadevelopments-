revoke all on function public.create_store_order(jsonb,jsonb,integer,text,uuid,text) from anon, authenticated, public;
grant execute on function public.create_store_order(jsonb,jsonb,integer,text,uuid,text) to service_role;

drop policy if exists "Visitors can read current promotion campaigns" on public.promotion_campaigns;
drop policy if exists "Store admins manage promotion campaigns" on public.promotion_campaigns;

create policy "Visitors and admins can read promotion campaigns"
on public.promotion_campaigns for select
to anon, authenticated
using (
  (is_active and starts_at <= now() and ends_at > now())
  or ((select auth.jwt())->'app_metadata'->>'role') = 'admin'
);

create policy "Store admins can create promotion campaigns"
on public.promotion_campaigns for insert
to authenticated
with check (((select auth.jwt())->'app_metadata'->>'role') = 'admin');

create policy "Store admins can update promotion campaigns"
on public.promotion_campaigns for update
to authenticated
using (((select auth.jwt())->'app_metadata'->>'role') = 'admin')
with check (((select auth.jwt())->'app_metadata'->>'role') = 'admin');

create policy "Store admins can delete promotion campaigns"
on public.promotion_campaigns for delete
to authenticated
using (((select auth.jwt())->'app_metadata'->>'role') = 'admin');
