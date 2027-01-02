create table if not exists public.beauty_articles (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 4 and 120),
  excerpt text not null check (char_length(excerpt) between 10 and 240),
  content text not null check (char_length(content) between 30 and 8000),
  category text not null default 'Beauty basics' check (char_length(category) between 1 and 40),
  cover_image_url text check (cover_image_url is null or char_length(cover_image_url) <= 2000),
  is_published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.beauty_articles enable row level security;
revoke all on public.beauty_articles from anon, authenticated;
grant select on public.beauty_articles to anon, authenticated;
grant insert, update, delete on public.beauty_articles to authenticated;
drop policy if exists "Public can read published beauty articles" on public.beauty_articles;
create policy "Public can read published beauty articles" on public.beauty_articles
  for select to anon, authenticated using (is_published = true or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
drop policy if exists "Admins manage beauty articles" on public.beauty_articles;
create policy "Admins manage beauty articles" on public.beauty_articles
  for all to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
create index if not exists beauty_articles_published_idx
  on public.beauty_articles (published_at desc) where is_published = true;
