create table if not exists public.feedback_submissions (
  id uuid primary key default gen_random_uuid(),
  name text,
  email text,
  rating smallint not null check (rating between 1 and 5),
  category text not null check (category in ('general','shopping','checkout','delivery','products','technical')),
  message text not null check (char_length(trim(message)) between 10 and 2000),
  created_at timestamptz not null default now()
);
alter table public.feedback_submissions enable row level security;
revoke all on table public.feedback_submissions from anon, authenticated;
grant insert on table public.feedback_submissions to anon, authenticated;
grant select on table public.feedback_submissions to authenticated;
create policy "Visitors can submit feedback"
on public.feedback_submissions for insert
to anon, authenticated
with check (
  (name is null or char_length(name) <= 100)
  and (email is null or char_length(email) <= 254)
  and char_length(trim(message)) between 10 and 2000
  and rating between 1 and 5
  and category in ('general','shopping','checkout','delivery','products','technical')
);
create policy "Store admins can read feedback"
on public.feedback_submissions for select
to authenticated
using ((select auth.jwt()->'app_metadata'->>'role') = 'admin');
create index if not exists feedback_submissions_created_at_idx
on public.feedback_submissions (created_at desc);
