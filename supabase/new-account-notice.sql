-- Platea: avviso su Telegram a ogni nuovo account. Lo riceve solo chi possiede il bot.
-- Prima: 1. su Telegram, @BotFather → /newbot → copia il token. 2. apri il bot nuovo e premi Avvia.
-- Poi: incolla qui sotto il token al posto di INCOLLA_QUI_IL_TOKEN (nell'ultima riga) e premi Run.
-- The token stays in the database: never commit it. The notice carries only the number of accounts.
-- Safe to run again. Replaces the earlier ntfy notice (iOS pushes were not arriving).
-- To stop: drop trigger platea_new_account on auth.users;

create extension if not exists pg_net;
create extension if not exists http with schema extensions;
create schema if not exists private;

create table if not exists private.telegram (
  only_one boolean primary key default true check (only_one),
  token text not null,
  chat_id bigint not null
);
alter table private.telegram enable row level security;

create or replace function private.notify_new_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://api.telegram.org/bot' || t.token || '/sendMessage',
    timeout_milliseconds := 10000,
    body := jsonb_build_object(
      'chat_id', t.chat_id,
      'text', 'Nuovo account su Platea. In tutto: ' || (select count(*) from auth.users)
    )
  ) from private.telegram t;
  return new;
exception when others then
  return new; -- a failed notice must never stop someone from signing up
end;
$$;
revoke all on function private.notify_new_account() from public;

-- finds the chat of whoever pressed Start on the bot, saves it and sends a test message
create or replace function private.connect_telegram(raw_token text) returns text
language plpgsql set search_path = '' as $$
declare
  tok text := btrim(raw_token, E' \t\r\n');
  api text := 'https://api.telegram.org/bot' || tok;
  answer jsonb;
  chat jsonb;
begin
  if tok !~ '^[0-9]+:[A-Za-z0-9_-]+$' then
    return 'Manca il token: incollalo al posto di INCOLLA_QUI_IL_TOKEN e premi di nuovo Run.';
  end if;
  select content::jsonb into answer from extensions.http_get((api || '/getUpdates')::varchar);
  if not coalesce((answer ->> 'ok')::boolean, false) then
    return 'Telegram non accetta il token: ' || coalesce(answer ->> 'description', 'nessuna risposta');
  end if;
  select u -> 'message' -> 'chat' into chat
    from jsonb_array_elements(answer -> 'result') with ordinality as x(u, n)
    where u -> 'message' -> 'chat' ->> 'type' = 'private'
    order by n limit 1;
  if chat is null then
    return 'Apri il tuo bot su Telegram, premi Avvia, scrivigli "ciao" e premi di nuovo Run.';
  end if;
  insert into private.telegram (token, chat_id) values (tok, (chat ->> 'id')::bigint)
    on conflict (only_one) do update set token = excluded.token, chat_id = excluded.chat_id;
  select content::jsonb into answer from extensions.http_post(
    (api || '/sendMessage')::varchar,
    jsonb_build_object('chat_id', chat -> 'id', 'text', 'Platea: avvisi attivi. Ti scrivo a ogni nuovo account.')::text::varchar,
    'application/json'::varchar
  );
  if not coalesce((answer ->> 'ok')::boolean, false) then
    return 'Messaggio di prova non partito: ' || coalesce(answer ->> 'description', 'nessuna risposta');
  end if;
  return 'Fatto. Gli avvisi arrivano a: ' || coalesce(chat ->> 'first_name', chat ->> 'id');
end;
$$;
revoke all on function private.connect_telegram(text) from public;

drop trigger if exists platea_new_account on auth.users;
create trigger platea_new_account after insert on auth.users
  for each row execute function private.notify_new_account();

select private.connect_telegram('INCOLLA_QUI_IL_TOKEN') as risultato;
