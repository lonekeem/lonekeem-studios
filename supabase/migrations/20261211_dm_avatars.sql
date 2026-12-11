-- AQG-121: Private Messages (DMs) + custom profile photos.
-- Table atq_mp.direct_messages with strict row-level security (only the two people in a message can read it; only the sender can
-- write it; only the recipient can mark it read, and only the read_at column). The app talks to it through the public.dm_* RPCs
-- below; Realtime (postgres_changes on this table, RLS-filtered) pushes new DMs to the recipient live.
-- Profile photos: public-read Storage bucket atq-avatars (512 KB, jpeg/webp/png), each player may only write <their uid>/...;
-- public.profile_set_photo() points atq_mp.profiles.avatar_url at their own file (or clears it back to the default).
create table if not exists atq_mp.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint dm_not_self check (sender_id <> recipient_id),
  constraint dm_body_len check (char_length(body) between 1 and 500 and body = btrim(body))
);
create index if not exists dm_recipient_unread on atq_mp.direct_messages (recipient_id, sender_id) where read_at is null;
create index if not exists dm_pair_sent on atq_mp.direct_messages (sender_id, recipient_id, created_at desc);
create index if not exists dm_pair_recv on atq_mp.direct_messages (recipient_id, sender_id, created_at desc);
alter table atq_mp.direct_messages enable row level security;
alter table atq_mp.direct_messages replica identity default;
drop policy if exists "dm read own" on atq_mp.direct_messages;
create policy "dm read own" on atq_mp.direct_messages for select to authenticated using ((select auth.uid()) = sender_id or (select auth.uid()) = recipient_id);
drop policy if exists "dm send as self" on atq_mp.direct_messages;
create policy "dm send as self" on atq_mp.direct_messages for insert to authenticated
  with check ((select auth.uid()) = sender_id and sender_id <> recipient_id and not atq_mp.is_banned(sender_id) and not atq_mp.is_muted(sender_id));
drop policy if exists "dm recipient marks read" on atq_mp.direct_messages;
create policy "dm recipient marks read" on atq_mp.direct_messages for update to authenticated using ((select auth.uid()) = recipient_id) with check ((select auth.uid()) = recipient_id);
revoke all on atq_mp.direct_messages from anon, authenticated;
grant select on atq_mp.direct_messages to authenticated;
grant insert (sender_id, recipient_id, body) on atq_mp.direct_messages to authenticated;
grant update (read_at) on atq_mp.direct_messages to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'atq_mp' and tablename = 'direct_messages') then
    alter publication supabase_realtime add table atq_mp.direct_messages;
  end if;
end $$;

-- hate-speech stop list for DMs (the 18+ game allows ordinary swearing in private chat)
create or replace function atq_mp.dm_is_hate(t text) returns boolean language sql immutable set search_path = pg_catalog as $$
  select exists (select 1 from unnest(array['nigger','faggot','killyourself','swastika']) w
    where position(w in replace(replace(replace(lower(regexp_replace(coalesce(t, ''), '[^A-Za-z0-9]', '', 'g')), '0', 'o'), '1', 'i'), '3', 'e')) > 0)
$$;

-- Send a DM. Returns the stored message.
create or replace function public.dm_send(p_to uuid, p_body text) returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := atq_mp.need_user(); b text; m atq_mp.direct_messages;
begin
  if atq_mp.is_banned(uid) then raise exception 'rejected: banned' using errcode = '42501'; end if;
  if atq_mp.is_muted(uid) then raise exception 'rejected: muted' using errcode = '42501'; end if;
  if p_to is null or p_to = uid then raise exception 'rejected: recipient' using errcode = '22023'; end if;
  if not exists (select 1 from profiles where user_id = p_to) then raise exception 'rejected: no such player' using errcode = '22023'; end if;
  b := btrim(regexp_replace(coalesce(p_body, ''), '[\r\n\t]+', ' ', 'g'));
  if b = '' then raise exception 'rejected: empty' using errcode = '22023'; end if;
  if char_length(b) > 500 then raise exception 'rejected: too long' using errcode = '22023'; end if;
  if atq_mp.dm_is_hate(b) then raise exception 'rejected: language' using errcode = '22023'; end if;
  if (select count(*) from direct_messages where sender_id = uid and created_at > now() - interval '10 seconds') >= 6 then raise exception 'rejected: too fast' using errcode = '22023'; end if;
  if (select count(*) from direct_messages where sender_id = uid and created_at > now() - interval '1 day') >= 1000 then raise exception 'rejected: daily limit' using errcode = '22023'; end if;
  insert into direct_messages (sender_id, recipient_id, body) values (uid, p_to, b) returning * into m;
  return json_build_object('id', m.id, 'sender_id', m.sender_id, 'recipient_id', m.recipient_id, 'body', m.body, 'created_at', m.created_at, 'read_at', m.read_at);
end $$;

-- My conversations: one row per other player, newest first, with the latest message and my unread count.
create or replace function public.dm_inbox(p_limit int default 50) returns json language sql stable security definer set search_path = atq_mp, public, pg_catalog as $$
  with me as (select atq_mp.need_user() as uid),
  pairs as (
    select case when d.sender_id = me.uid then d.recipient_id else d.sender_id end as other, d.*
    from direct_messages d, me where d.sender_id = me.uid or d.recipient_id = me.uid
  ),
  last as (select distinct on (other) * from pairs order by other, created_at desc),
  unread as (select d.sender_id as other, count(*)::int n from direct_messages d, me where d.recipient_id = me.uid and d.read_at is null group by 1)
  select coalesce(json_agg(r order by r.at desc), '[]'::json) from (
    select l.other as user_id, coalesce(p.display_name, 'Survivor') as name, p.avatar_url as avatar, l.body as last_body,
      l.sender_id = (select uid from me) as last_mine, l.created_at as at, coalesce(u.n, 0) as unread
    from last l left join profiles p on p.user_id = l.other left join unread u on u.other = l.other
    order by l.created_at desc limit greatest(1, least(coalesce(p_limit, 50), 100))
  ) r
$$;

-- Messages with one player (newest p_limit, optionally before a timestamp), oldest first.
create or replace function public.dm_thread(p_with uuid, p_before timestamptz default null, p_limit int default 60) returns json language sql stable security definer set search_path = atq_mp, public, pg_catalog as $$
  with me as (select atq_mp.need_user() as uid)
  select json_build_object(
    'user', (select json_build_object('user_id', p_with, 'name', coalesce(p.display_name, 'Survivor'), 'avatar', p.avatar_url) from (select 1) x left join profiles p on p.user_id = p_with),
    'messages', coalesce((select json_agg(m order by m.created_at) from (
      select d.id, d.sender_id, d.recipient_id, d.body, d.created_at, d.read_at from direct_messages d, me
      where ((d.sender_id = me.uid and d.recipient_id = p_with) or (d.sender_id = p_with and d.recipient_id = me.uid))
        and (p_before is null or d.created_at < p_before)
      order by d.created_at desc limit greatest(1, least(coalesce(p_limit, 60), 200))) m), '[]'::json))
$$;

-- Mark everything a player sent me as read. Returns how many changed.
create or replace function public.dm_mark_read(p_with uuid) returns int language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := atq_mp.need_user(); n int;
begin
  update direct_messages set read_at = now() where recipient_id = uid and sender_id = p_with and read_at is null;
  get diagnostics n = row_count; return n;
end $$;

create or replace function public.dm_unread_count() returns int language sql stable security definer set search_path = atq_mp, public, pg_catalog as $$
  select count(*)::int from direct_messages where recipient_id = atq_mp.need_user() and read_at is null
$$;

-- Find players by name to start a DM (2+ characters, not me, not banned).
create or replace function public.dm_search_players(p_q text) returns json language plpgsql stable security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := atq_mp.need_user(); q text;
begin
  q := btrim(regexp_replace(coalesce(p_q, ''), '[%_\\]', '', 'g'));
  if char_length(q) < 2 then return '[]'::json; end if;
  q := left(q, 20);
  return coalesce((select json_agg(r) from (
    select p.user_id, p.display_name as name, p.avatar_url as avatar from profiles p
    where p.user_id <> uid and p.display_name ilike '%' || q || '%' and not atq_mp.is_banned(p.user_id)
    order by (lower(p.display_name) = lower(q)) desc, (p.display_name ilike q || '%') desc, char_length(p.display_name), p.display_name limit 20) r), '[]'::json);
end $$;

-- Profile photos ---------------------------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('atq-avatars', 'atq-avatars', true, 524288, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = 524288, allowed_mime_types = array['image/jpeg', 'image/webp', 'image/png'];
drop policy if exists "atq avatars owner read" on storage.objects;
create policy "atq avatars owner read" on storage.objects for select to authenticated using (bucket_id = 'atq-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "atq avatars owner insert" on storage.objects;
create policy "atq avatars owner insert" on storage.objects for insert to authenticated with check (bucket_id = 'atq-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "atq avatars owner update" on storage.objects;
create policy "atq avatars owner update" on storage.objects for update to authenticated using (bucket_id = 'atq-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'atq-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "atq avatars owner delete" on storage.objects;
create policy "atq avatars owner delete" on storage.objects for delete to authenticated using (bucket_id = 'atq-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Point my profile photo at my own uploaded file (or null = back to the default Google photo / initial badge).
create or replace function public.profile_set_photo(p_url text) returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := atq_mp.need_user(); u text := nullif(btrim(coalesce(p_url, '')), '');
begin
  if u is not null and u !~ ('^https://wwdwbnhswynjcxeerdgz\.supabase\.co/storage/v1/object/public/atq-avatars/' || uid::text || '/[A-Za-z0-9._-]{1,60}(\?v=[0-9]{1,16})?$') then
    raise exception 'rejected: photo url' using errcode = '22023';
  end if;
  insert into profiles (user_id, avatar_url) values (uid, u) on conflict (user_id) do update set avatar_url = excluded.avatar_url;
  return json_build_object('avatar', u);
end $$;

revoke all on function public.dm_send(uuid, text), public.dm_inbox(int), public.dm_thread(uuid, timestamptz, int), public.dm_mark_read(uuid),
  public.dm_unread_count(), public.dm_search_players(text), public.profile_set_photo(text) from public, anon;
grant execute on function public.dm_send(uuid, text), public.dm_inbox(int), public.dm_thread(uuid, timestamptz, int), public.dm_mark_read(uuid),
  public.dm_unread_count(), public.dm_search_players(text), public.profile_set_photo(text) to authenticated;
