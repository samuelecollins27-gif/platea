-- Platea: one diary per person, readable and writable only by its owner.
-- Paste into Supabase → SQL Editor → New query → Run.

create table if not exists public.diaries (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.diaries enable row level security;

drop policy if exists "read own diary" on public.diaries;
drop policy if exists "create own diary" on public.diaries;
drop policy if exists "update own diary" on public.diaries;
drop policy if exists "delete own diary" on public.diaries;

create policy "read own diary" on public.diaries
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "create own diary" on public.diaries
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own diary" on public.diaries
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "delete own diary" on public.diaries
  for delete to authenticated using ((select auth.uid()) = user_id);

-- New Supabase projects no longer expose new tables to the API by default: let signed-in users reach it.
grant select, insert, update, delete on public.diaries to authenticated;
