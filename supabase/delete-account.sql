-- Platea: cancellare davvero il proprio account ("Cancella l'account", nella scheda Dati).
-- Da eseguire una volta: Supabase → SQL Editor → New query → incolla → Run. Si può ripetere senza danni.
-- Each person can delete only themselves: the function takes no argument and reads who is asking from the session.
-- The diary, username and friendships go with the account (on delete cascade, see setup.sql and friends.sql).

create or replace function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- makes the app see the new function at once
notify pgrst, 'reload schema';

select 'Fatto: ora dall''app si può cancellare l''account.' as risultato;
