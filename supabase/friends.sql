-- Platea: friends. Each person picks a username; a friend request becomes a friendship once accepted,
-- and friends can read (never change) each other's diary to see their cinema map and statistics.
-- Run after setup.sql: Supabase → SQL Editor → New query → paste → Run. Safe to run again.

-- usernames: anyone signed in can look one up (that's how you add a friend), only you can set yours
create table if not exists public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "read profiles" on public.profiles;
drop policy if exists "create own profile" on public.profiles;
drop policy if exists "update own profile" on public.profiles;
create policy "read profiles" on public.profiles
  for select to authenticated using (true);
create policy "create own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update on public.profiles to authenticated;

-- requests and friendships: one row, "accepted" turns true when the other person says yes
create table if not exists public.friendships (
  requester uuid not null default auth.uid() references auth.users (id) on delete cascade,
  addressee uuid not null references auth.users (id) on delete cascade,
  accepted boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
alter table public.friendships enable row level security;
drop policy if exists "see own friendships" on public.friendships;
drop policy if exists "send request" on public.friendships;
drop policy if exists "accept request" on public.friendships;
drop policy if exists "remove friendship" on public.friendships;
create policy "see own friendships" on public.friendships
  for select to authenticated using ((select auth.uid()) in (requester, addressee));
create policy "send request" on public.friendships
  for insert to authenticated with check ((select auth.uid()) = requester and accepted = false);
create policy "accept request" on public.friendships
  for update to authenticated using ((select auth.uid()) = addressee) with check ((select auth.uid()) = addressee);
create policy "remove friendship" on public.friendships
  for delete to authenticated using ((select auth.uid()) in (requester, addressee));
grant select, insert, delete on public.friendships to authenticated;
-- accepting may only flip "accepted": nobody can rewrite who the friendship is between
revoke update on public.friendships from authenticated;
grant update (accepted) on public.friendships to authenticated;

-- friends can read each other's diary (writing stays owner-only, see setup.sql)
drop policy if exists "friends read diary" on public.diaries;
create policy "friends read diary" on public.diaries
  for select to authenticated using (
    exists (
      select 1 from public.friendships f
      where f.accepted
        and ((f.requester = (select auth.uid()) and f.addressee = diaries.user_id)
          or (f.addressee = (select auth.uid()) and f.requester = diaries.user_id))
    )
  );
