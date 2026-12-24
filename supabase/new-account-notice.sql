-- Platea: a phone notification for the owner every time someone creates an account.
-- Sent by the database through ntfy (ntfy.sh, free app, no account). Other users never see it.
-- 1. Install ntfy on the phone and subscribe to a long random topic name.
-- 2. Put that name below in place of TOPIC. Whoever knows it can read the notices, so never commit it.
-- 3. Supabase → SQL Editor → New query → paste → Run. A test notice arrives. Safe to run again.
-- The notice carries only the number of accounts: no email or name leaves the database.
-- To stop: drop trigger platea_new_account on auth.users;

create extension if not exists pg_net;
create schema if not exists private;

create or replace function private.notify_new_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://ntfy.sh/', timeout_milliseconds := 10000,
    body := jsonb_build_object(
      'topic', 'TOPIC',
      'title', 'Nuovo account su Platea',
      'message', 'Account in tutto: ' || (select count(*) from auth.users)
    )
  );
  return new;
exception when others then
  return new; -- a failed notice must never stop someone from signing up
end;
$$;
revoke all on function private.notify_new_account() from public;

drop trigger if exists platea_new_account on auth.users;
create trigger platea_new_account after insert on auth.users
  for each row execute function private.notify_new_account();

-- test notice, sent once now
select net.http_post(
  url := 'https://ntfy.sh/', timeout_milliseconds := 10000,
  body := jsonb_build_object(
    'topic', 'TOPIC',
    'title', 'Platea: avvisi attivi',
    'message', 'Riceverai una notifica a ogni nuovo account.'
  )
);
