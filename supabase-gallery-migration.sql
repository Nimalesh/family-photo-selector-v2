-- Run this once in Supabase Dashboard > SQL Editor for an existing installation.
-- Adds explicit Select / Reject decisions while preserving existing selected photos.

alter table public.selections
  add column if not exists decision text not null default 'selected';

alter table public.selections
  drop constraint if exists selections_decision_check;
alter table public.selections
  add constraint selections_decision_check
  check (decision in ('selected', 'rejected'));

-- The browser uses upsert to save either decision for the current session/photo.
grant insert, update, delete on public.selections to anon, authenticated;

drop policy if exists "Allow selection updates" on public.selections;
create policy "Allow selection updates"
on public.selections
for update
to anon, authenticated
using (true)
with check (true);

-- Return only the decisions belonging to the supplied browser session.
drop function if exists public.get_my_selections(text);
create function public.get_my_selections(p_session_id text)
returns table(photo_id bigint, decision text)
language sql
stable
security definer
set search_path = public
as $$
  select s.photo_id, s.decision
  from public.selections s
  where s.session_id = p_session_id;
$$;

revoke all on function public.get_my_selections(text) from public;
grant execute on function public.get_my_selections(text) to anon, authenticated;
