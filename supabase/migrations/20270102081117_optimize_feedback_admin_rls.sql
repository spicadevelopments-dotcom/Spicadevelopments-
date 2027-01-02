drop policy if exists "Store admins can read feedback" on public.feedback_submissions;

create policy "Store admins can read feedback"
on public.feedback_submissions for select
to authenticated
using (((select auth.jwt())->'app_metadata'->>'role') = 'admin');
