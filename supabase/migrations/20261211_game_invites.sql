-- AQG-130 Game invites: "join my Quiet Falls game" from a Player Profile card. Stored server-side so the sender can't be faked
-- (the sender is always auth.uid()); the receiver polls my_game_invites() while online and gets a 1-tap Join card in World Chat.
create table if not exists atq_mp.game_invites (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  room text not null check (room ~ '^(code-[0-9]{4}|w-[A-Za-z0-9_-]{1,40})$'),
  title text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create index if not exists game_invites_to_idx on atq_mp.game_invites (recipient_id, status, created_at desc);
create index if not exists game_invites_from_idx on atq_mp.game_invites (sender_id, created_at desc);
alter table atq_mp.game_invites enable row level security;
revoke all on atq_mp.game_invites from anon, authenticated;

create or replace function public.send_game_invite(target_uid uuid, p_room text, p_title text default null)
returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := atq_mp.need_user(); rm text := btrim(coalesce(p_room, '')); inv game_invites;
begin
  if atq_mp.is_banned(uid) then raise exception 'rejected: banned' using errcode = '42501'; end if;
  if target_uid is null or target_uid = uid then raise exception 'rejected: pick a player' using errcode = '22023'; end if;
  if rm !~ '^(code-[0-9]{4}|w-[A-Za-z0-9_-]{1,40})$' then raise exception 'rejected: room' using errcode = '22023'; end if;
  if not exists (select 1 from profiles where user_id = target_uid) then raise exception 'rejected: player not found' using errcode = 'P0002'; end if;
  if (select count(*) from game_invites where sender_id = uid and created_at > now() - interval '1 minute') >= 8 then
    raise exception 'rejected: too fast' using errcode = '22023';
  end if;
  update game_invites set status = 'declined', responded_at = now() where sender_id = uid and recipient_id = target_uid and status = 'pending';
  insert into game_invites (sender_id, recipient_id, room, title)
    values (uid, target_uid, rm, left(regexp_replace(coalesce(p_title, ''), '[<>]', '', 'g'), 40)) returning * into inv;
  return json_build_object('ok', true, 'id', inv.id, 'room', inv.room);
end $$;

create or replace function public.my_game_invites()
returns json language plpgsql stable security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return '[]'::json; end if;
  return coalesce((
    select json_agg(json_build_object('id', g.id, 'room', g.room, 'title', g.title, 'created_at', g.created_at,
      'from', g.sender_id, 'name', coalesce(p.display_name, 'Survivor'), 'avatar', p.avatar_url, 'role', r.role, 'clan_tag', c.tag) order by g.created_at desc)
    from game_invites g
    left join profiles p on p.user_id = g.sender_id
    left join user_roles r on r.user_id = g.sender_id and r.role in ('admin', 'moderator')
    left join clan_members m on m.user_id = g.sender_id left join clans c on c.id = m.clan_id
    where g.recipient_id = uid and g.status = 'pending' and g.created_at > now() - interval '20 minutes' and not atq_mp.is_banned(g.sender_id)
  ), '[]'::json);
end $$;

create or replace function public.respond_game_invite(p_id uuid, p_accept boolean)
returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := atq_mp.need_user(); g game_invites;
begin
  update game_invites set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now()
    where id = p_id and recipient_id = uid and status = 'pending' returning * into g;
  if g.id is null then raise exception 'rejected: invite gone' using errcode = 'P0002'; end if;
  return json_build_object('ok', true, 'room', g.room, 'title', g.title, 'status', g.status);
end $$;

revoke all on function public.send_game_invite(uuid, text, text) from public;
revoke all on function public.my_game_invites() from public;
revoke all on function public.respond_game_invite(uuid, boolean) from public;
grant execute on function public.send_game_invite(uuid, text, text) to authenticated;
grant execute on function public.my_game_invites() to anon, authenticated;
grant execute on function public.respond_game_invite(uuid, boolean) to authenticated;
