create extension if not exists pgcrypto with schema extensions;

create schema sporty_pilot;
revoke all on schema sporty_pilot from public, anon, authenticated;

create table sporty_pilot.room (
  id boolean primary key default true check (id),
  title text not null check (char_length(title) between 1 and 120),
  venue text not null check (char_length(venue) between 1 and 120),
  starts_at timestamptz not null,
  host_hash bytea not null,
  expires_at timestamptz not null,
  guest_hash bytea,
  guest_invite_expires timestamptz,
  guest_joined_at timestamptz
);

create table sporty_pilot.message (
  id bigint generated always as identity primary key,
  sender text not null check (sender in ('host', 'guest')),
  client_id text not null check (client_id ~ '^[0-9a-f]{32}$'),
  body text not null check (char_length(body) between 1 and 300),
  sent_at timestamptz not null default clock_timestamp(),
  unique (sender, client_id)
);

alter table sporty_pilot.room enable row level security;
alter table sporty_pilot.message enable row level security;
revoke all on all tables in schema sporty_pilot from public, anon, authenticated;
revoke all on all sequences in schema sporty_pilot from public, anon, authenticated;

create function sporty_pilot.digest_token(value text)
returns bytea
language plpgsql
immutable
set search_path = ''
as $$
begin
  if value is null or value !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '42501', message = 'Sporty pilot access denied';
  end if;
  return extensions.digest(value, 'sha256');
end;
$$;

create function sporty_pilot.member_role(credential text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  hashed bytea := sporty_pilot.digest_token(credential);
  member text;
begin
  select case
    when room.host_hash = hashed then 'host'
    when room.guest_hash = hashed and room.guest_joined_at is not null then 'guest'
  end into member
  from sporty_pilot.room
  where room.id and room.expires_at > now();

  if member is null then
    raise exception using errcode = '42501', message = 'Sporty pilot access denied';
  end if;
  return member;
end;
$$;

create function public.sporty_pilot_snapshot(credential text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  member text := sporty_pilot.member_role(credential);
  snapshot jsonb;
begin
  select jsonb_build_object(
    'title', room.title,
    'venue', room.venue,
    'startsAt', room.starts_at,
    'role', member,
    'guestJoined', room.guest_joined_at is not null,
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', recent.id, 'sender', recent.sender, 'body', recent.body, 'sentAt', recent.sent_at
      ) order by recent.id)
      from (select id, sender, body, sent_at from sporty_pilot.message order by id desc limit 60) recent
    ), '[]'::jsonb)
  ) into snapshot
  from sporty_pilot.room
  where room.id;

  return snapshot;
end;
$$;

create function public.sporty_pilot_issue_guest(credential text, invite text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  hashed bytea := sporty_pilot.digest_token(invite);
begin
  if sporty_pilot.member_role(credential) <> 'host' then
    raise exception using errcode = '42501', message = 'Sporty pilot access denied';
  end if;
  update sporty_pilot.room set
    guest_hash = hashed,
    guest_invite_expires = least(now() + interval '24 hours', expires_at)
  where id and guest_joined_at is null and host_hash <> hashed and expires_at > now();

  if not found then
    raise exception using errcode = '42501', message = 'Sporty pilot invitation unavailable';
  end if;
end;
$$;

create function public.sporty_pilot_join_guest(credential text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  hashed bytea := sporty_pilot.digest_token(credential);
begin
  update sporty_pilot.room set guest_joined_at = coalesce(guest_joined_at, now())
  where id and guest_hash = hashed and expires_at > now()
    and (guest_joined_at is not null or guest_invite_expires > now());

  if not found then
    raise exception using errcode = '42501', message = 'Sporty pilot access denied';
  end if;
end;
$$;

create function public.sporty_pilot_send(credential text, message_id text, message_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  member text := sporty_pilot.member_role(credential);
  clean_body text := btrim(message_body, E' \t\n\r');
begin
  if clean_body is null or char_length(clean_body) not between 1 and 300
     or message_id is null or message_id !~ '^[0-9a-f]{32}$' then
    raise exception using errcode = '22023', message = 'Sporty pilot message is invalid';
  end if;

  perform 1 from sporty_pilot.room where id and guest_joined_at is not null for update;
  if not found then
    raise exception using errcode = '42501', message = 'Sporty pilot guest has not joined';
  end if;

  if exists (select 1 from sporty_pilot.message where sender = member and client_id = message_id) then
    return;
  end if;

  if (select count(*) from sporty_pilot.message) >= 200 then
    raise exception using errcode = '54000', message = 'Sporty pilot chat is full';
  end if;

  insert into sporty_pilot.message (sender, client_id, body) values (member, message_id, clean_body);
end;
$$;

revoke execute on all functions in schema sporty_pilot from public, anon, authenticated;
revoke execute on function public.sporty_pilot_snapshot(text) from public, anon, authenticated;
revoke execute on function public.sporty_pilot_issue_guest(text, text) from public, anon, authenticated;
revoke execute on function public.sporty_pilot_join_guest(text) from public, anon, authenticated;
revoke execute on function public.sporty_pilot_send(text, text, text) from public, anon, authenticated;
grant execute on function public.sporty_pilot_snapshot(text) to anon;
grant execute on function public.sporty_pilot_issue_guest(text, text) to anon;
grant execute on function public.sporty_pilot_join_guest(text) to anon;
grant execute on function public.sporty_pilot_send(text, text, text) to anon;

notify pgrst, 'reload schema';
