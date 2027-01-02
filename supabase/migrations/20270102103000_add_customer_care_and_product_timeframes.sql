alter table public.feedback_submissions
  add column if not exists phone text,
  add column if not exists submission_type text not null default 'feedback',
  add column if not exists product_id uuid references public.products(id) on delete set null,
  add column if not exists status text not null default 'new',
  add column if not exists owner_reply text,
  add column if not exists owner_reply_saved_at timestamptz;

alter table public.feedback_submissions
  add constraint feedback_submissions_phone_length check (phone is null or char_length(phone) <= 40),
  add constraint feedback_submissions_submission_type_check check (submission_type in ('feedback', 'private_question', 'product_comment')),
  add constraint feedback_submissions_status_check check (status in ('new', 'in_review', 'answered', 'resolved')),
  add constraint feedback_submissions_owner_reply_length check (owner_reply is null or char_length(owner_reply) <= 2000);

alter table public.feedback_submissions alter column rating set default 5;

drop policy if exists "Visitors can submit feedback" on public.feedback_submissions;
create policy "Visitors can submit feedback"
on public.feedback_submissions for insert to anon, authenticated
with check (
  (name is null or char_length(name) <= 100)
  and (email is null or char_length(email) <= 254)
  and (phone is null or char_length(phone) <= 40)
  and char_length(trim(message)) between 10 and 2000
  and rating between 1 and 5
  and category in ('general', 'shopping', 'checkout', 'delivery', 'products', 'technical')
  and submission_type in ('feedback', 'private_question', 'product_comment')
  and status = 'new'
  and owner_reply is null
  and owner_reply_saved_at is null
  and (submission_type <> 'product_comment' or product_id is not null)
  and (submission_type <> 'private_question' or (email is not null or phone is not null))
);

revoke update on public.feedback_submissions from anon;
grant update on public.feedback_submissions to authenticated;
drop policy if exists "Store admins can update customer care" on public.feedback_submissions;
create policy "Store admins can update customer care"
on public.feedback_submissions for update to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

alter table public.products
  add column if not exists expected_timeframe text,
  add column if not exists timeframe_source text;

alter table public.products
  add constraint products_expected_timeframe_length check (expected_timeframe is null or char_length(expected_timeframe) <= 500),
  add constraint products_timeframe_source_length check (timeframe_source is null or char_length(timeframe_source) <= 500);
