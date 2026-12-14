-- Friends codes, blocks, and parties (up to 6).
-- Builds on atq_mp.friendships (20261211_friends_clan_invites.sql) and atq_mp.friend_rooms (20261211_friend_rooms.sql).
-- Does not copy those tables. Clients talk only through SECURITY DEFINER RPCs, same as friend_rooms.
-- NOT applied by the game. The integrator runs this file. Do not insert test rows from here.

-- friend_rooms already stores the room + mission. mode is the short label (town, prophunt, or a co-op mission id).
alter table atq_mp.friend_rooms add column if not exists mode text;
alter table atq_mp.friend_rooms drop constraint if exists friend_rooms_mode_fmt;
alter table atq_mp.friend_rooms add constraint friend_rooms_mode_fmt
  check (mode is null or mode ~ '^[a-z0-9_-]{1,24}$');

-- ---------- short friend code (one per signed-in player) ----------
create table if not exists atq_mp.friend_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null,
  created_at timestamptz not null default now(),
  constraint friend_codes_fmt check (code ~ '^[A-HJ-NP-Z2-9]{6}$')
);
create unique index if not exists friend_codes_code_ux on atq_mp.friend_codes (code);

-- ---------- block (either direction hides friends, requests, and party invites) ----------
create table if not exists atq_mp.blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);
create index if not exists blocks_blocked_idx on atq_mp.blocks (blocked_id);

-- ---------- party: one party per player, 6 members, leader picks the mode ----------
create table if not exists atq_mp.parties (
  id uuid primary key default gen_random_uuid(),
  leader_id uuid not null references auth.users(id) on delete cascade,
  mode text,
  room text,
  mission text,
  launched_at timestamptz,
  created_at timestamptz not null default now(),
  constraint parties_mode_fmt check (mode is null or mode ~ '^[a-z0-9_-]{1,24}$'),
  constraint parties_room_fmt check (room is null or room ~ '^(w-[a-z0-9]{1,16}|code-[0-9]{4})$'),
  constraint parties_mission_fmt check (mission is null or mission ~ '^[A-Za-z0-9_-]{1,32}$')
);
create index if not exists parties_leader_idx on atq_mp.parties (leader_id);

create table if not exists atq_mp.party_members (
  party_id uuid not null references atq_mp.parties(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (party_id, user_id)
);
create unique index if not exists party_members_user_ux on atq_mp.party_members (user_id);
create index if not exists party_members_party_idx on atq_mp.party_members (party_id);

create table if not exists atq_mp.party_invites (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references atq_mp.parties(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint party_invites_not_self check (sender_id <> recipient_id)
);
create index if not exists party_invites_to_idx on atq_mp.party_invites (recipient_id, status, created_at desc);
create index if not exists party_invites_party_idx on atq_mp.party_invites (party_id, status);
create unique index if not exists party_invites_pending_ux
  on atq_mp.party_invites (party_id, recipient_id) where status = 'pending';

alter table atq_mp.friend_codes enable row level security;
alter table atq_mp.blocks enable row level security;
alter table atq_mp.parties enable row level security;
alter table atq_mp.party_members enable row level security;
alter table atq_mp.party_invites enable row level security;
alter table atq_mp.friend_codes force row level security;
alter table atq_mp.blocks force row level security;
alter table atq_mp.parties force row level security;
alter table atq_mp.party_members force row level security;
alter table atq_mp.party_invites force row level security;
revoke all on atq_mp.friend_codes, atq_mp.blocks, atq_mp.parties, atq_mp.party_members, atq_mp.party_invites
  from anon, authenticated, public;

-- ---------- helpers (not exposed to the API) ----------
create or replace function atq_mp.social_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = atq_mp, pg_catalog as $$
  select exists (
    select 1 from blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  )
$$;

create or replace function atq_mp.party_member_leave(p_user uuid)
returns void language plpgsql security definer set search_path = atq_mp, pg_catalog as $$
declare pid uuid; ldr uuid; nxt uuid;
begin
  select party_id into pid from party_members where user_id = p_user;
  if pid is null then return; end if;
  select leader_id into ldr from parties where id = pid for update;
  delete from party_members where party_id = pid and user_id = p_user;
  if not exists (select 1 from party_members where party_id = pid) then
    delete from parties where id = pid;
    return;
  end if;
  if ldr = p_user then
    select user_id into nxt from party_members where party_id = pid order by joined_at limit 1;
    update parties set leader_id = nxt where id = pid;
  end if;
end $$;

-- Drop the friendship and pull the two players out of the same party.
create or replace function atq_mp.social_unlink(a uuid, b uuid)
returns void language plpgsql security definer set search_path = atq_mp, pg_catalog as $$
declare pa uuid; pb uuid; ldr uuid; nxt uuid;
begin
  if a is null or b is null or a = b then return; end if;
  delete from friendships
   where least(sender_id, receiver_id) = least(a, b)
     and greatest(sender_id, receiver_id) = greatest(a, b);
  update party_invites set status = 'declined', responded_at = now()
   where status = 'pending'
     and ((sender_id = a and recipient_id = b) or (sender_id = b and recipient_id = a));
  select party_id into pa from party_members where user_id = a;
  select party_id into pb from party_members where user_id = b;
  if pa is null or pa is distinct from pb then return; end if;
  select leader_id into ldr from parties where id = pa for update;
  delete from party_members where party_id = pa and user_id = b;
  if not exists (select 1 from party_members where party_id = pa) then
    delete from parties where id = pa;
    return;
  end if;
  if ldr = b then
    select user_id into nxt from party_members where party_id = pa order by joined_at limit 1;
    update parties set leader_id = nxt where id = pa;
  end if;
end $$;

create or replace function atq_mp.mint_friend_code(p_user uuid)
returns text language plpgsql security definer set search_path = atq_mp, pg_catalog as $$
declare alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
declare c text; i int; n int; have text;
begin
  select code into have from friend_codes where user_id = p_user;
  if have is not null then return have; end if;
  for n in 1..8 loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + (get_byte(extensions.gen_random_bytes(1), 0) % length(alphabet)), 1);
    end loop;
    begin
      insert into friend_codes (user_id, code) values (p_user, c);
      return c;
    exception when unique_violation then
      select code into have from friend_codes where user_id = p_user;
      if have is not null then return have; end if;
    end;
  end loop;
  raise exception 'rejected: code' using errcode = '22023';
end $$;

-- A blocked pair cannot become friends, even through the older send_friend_request RPC.
create or replace function atq_mp.friendships_reject_block()
returns trigger language plpgsql security definer set search_path = atq_mp, pg_catalog as $$
begin
  if atq_mp.social_blocked(new.sender_id, new.receiver_id) then
    raise exception 'rejected: blocked' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists friendships_reject_block on atq_mp.friendships;
create trigger friendships_reject_block before insert on atq_mp.friendships
  for each row execute function atq_mp.friendships_reject_block();

-- remove also pulls the two players out of a shared party (older body only deleted the friendship)
create or replace function public.remove_friend(other_uid uuid)
returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid;
begin
  uid := atq_mp.clan_need_auth();
  if other_uid is null or other_uid = uid then raise exception 'rejected: pick a player' using errcode = '22023'; end if;
  perform atq_mp.social_unlink(uid, other_uid);
  return json_build_object('ok', true, 'removed', 1);
end $$;

-- ---------- room heartbeat, now with a mode label (town / prophunt / mission id) ----------
create or replace function public.set_my_play(p_room text, p_mission text default null, p_mode text default null)
returns json language plpgsql volatile security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := auth.uid();
declare r text := nullif(btrim(coalesce(p_room, '')), '');
declare mi text := nullif(btrim(coalesce(p_mission, '')), '');
declare md text := nullif(lower(btrim(coalesce(p_mode, ''))), '');
begin
  if uid is null then return json_build_object('ok', false, 'error', 'sign in first'); end if;
  if r is null or r ~ '^w-test' or r !~ '^(w-[a-z0-9]{1,16}|code-[0-9]{4})$' then
    delete from friend_rooms where user_id = uid;
    return json_build_object('ok', true, 'room', null);
  end if;
  if mi is not null and mi !~ '^[A-Za-z0-9_-]{1,32}$' then mi := null; end if;
  if md is not null and md !~ '^[a-z0-9_-]{1,24}$' then md := null; end if;
  insert into friend_rooms (user_id, room, mission, mode, updated_at) values (uid, r, mi, md, now())
  on conflict (user_id) do update set room = excluded.room, mission = excluded.mission, mode = excluded.mode, updated_at = excluded.updated_at
  where friend_rooms.room is distinct from excluded.room or friend_rooms.mission is distinct from excluded.mission
     or friend_rooms.mode is distinct from excluded.mode or friend_rooms.updated_at < now() - interval '30 seconds';
  return json_build_object('ok', true, 'room', r, 'mode', md);
end $$;

-- same rows as before, plus mode, so older clients keep working
create or replace function public.friends_rooms()
returns json language sql stable security definer set search_path = atq_mp, public, pg_catalog as $$
  select coalesce(json_agg(json_build_object(
    'id', fr.user_id, 'room', fr.room, 'mission', fr.mission, 'mode', fr.mode, 'at', fr.updated_at)), '[]'::json)
  from friendships f
  join friend_rooms fr on fr.user_id = case when f.sender_id = auth.uid() then f.receiver_id else f.sender_id end
  where auth.uid() is not null and f.status = 'accepted' and (f.sender_id = auth.uid() or f.receiver_id = auth.uid())
    and fr.updated_at > now() - interval '3 minutes'
    and not atq_mp.social_blocked(auth.uid(), fr.user_id)
$$;

-- ---------- one screen payload ----------
create or replace function public.friends_home()
returns json language plpgsql volatile security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := auth.uid(); pid uuid; code text;
begin
  if uid is null then return json_build_object('signed_in', false); end if;
  code := atq_mp.mint_friend_code(uid);
  select party_id into pid from party_members where user_id = uid;
  return json_build_object(
    'signed_in', true,
    'me', uid,
    'code', code,
    'legacy', false,
    'friends', coalesce((
      select json_agg(q.j order by q.ingame desc, q.online desc, q.nm)
      from (
        select json_build_object(
          'id', other,
          'name', coalesce(p.display_name, 'Survivor'),
          'avatar', p.avatar_url,
          'online', coalesce(atq_mp.social_last_seen(other) > now() - interval '5 minutes', false)
                  or coalesce(fr.updated_at > now() - interval '3 minutes', false),
          'last_seen', atq_mp.social_last_seen(other),
          'room', case when fr.updated_at > now() - interval '3 minutes' then fr.room else null end,
          'mission', case when fr.updated_at > now() - interval '3 minutes' then fr.mission else null end,
          'mode', case when fr.updated_at > now() - interval '3 minutes' then fr.mode else null end
        ) as j,
        coalesce(fr.updated_at > now() - interval '3 minutes', false) as ingame,
        coalesce(atq_mp.social_last_seen(other) > now() - interval '5 minutes', false) as online,
        lower(coalesce(p.display_name, '')) as nm
        from friendships f
        cross join lateral (select case when f.sender_id = uid then f.receiver_id else f.sender_id end) o(other)
        left join profiles p on p.user_id = o.other
        left join friend_rooms fr on fr.user_id = o.other
        where f.status = 'accepted' and (f.sender_id = uid or f.receiver_id = uid)
          and not atq_mp.social_blocked(uid, o.other)
      ) q
    ), '[]'::json),
    'incoming', coalesce((
      select json_agg(json_build_object(
        'id', f.id, 'req_id', f.id, 'from_id', f.sender_id,
        'name', coalesce(p.display_name, 'Survivor'), 'avatar', p.avatar_url, 'created_at', f.created_at
      ) order by f.created_at desc)
      from friendships f left join profiles p on p.user_id = f.sender_id
      where f.receiver_id = uid and f.status = 'pending' and not atq_mp.social_blocked(uid, f.sender_id)
    ), '[]'::json),
    'party', case when pid is null then null else (
      select json_build_object(
        'id', p.id, 'leader_id', p.leader_id, 'mode', p.mode, 'room', p.room, 'mission', p.mission, 'launched_at', p.launched_at,
        'members', coalesce((
          select json_agg(json_build_object('id', m.user_id, 'name', coalesce(pr.display_name, 'Survivor'), 'avatar', pr.avatar_url) order by m.joined_at)
          from party_members m left join profiles pr on pr.user_id = m.user_id where m.party_id = p.id
        ), '[]'::json)
      ) from parties p where p.id = pid
    ) end,
    'party_invites', coalesce((
      select json_agg(json_build_object(
        'id', i.id, 'party_id', i.party_id, 'from_id', i.sender_id,
        'name', coalesce(pr.display_name, 'Survivor'), 'avatar', pr.avatar_url, 'created_at', i.created_at
      ) order by i.created_at desc)
      from party_invites i left join profiles pr on pr.user_id = i.sender_id
      where i.recipient_id = uid and i.status = 'pending' and i.created_at > now() - interval '20 minutes'
        and not atq_mp.social_blocked(uid, i.sender_id) and not atq_mp.is_banned(i.sender_id)
    ), '[]'::json),
    'blocks', coalesce((
      select json_agg(json_build_object('id', b.blocked_id, 'name', coalesce(pr.display_name, 'Survivor'), 'avatar', pr.avatar_url) order by b.created_at desc)
      from blocks b left join profiles pr on pr.user_id = b.blocked_id where b.blocker_id = uid
    ), '[]'::json)
  );
end $$;

create or replace function public.add_friend_code(p_code text)
returns json language plpgsql volatile security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; s text; target uuid;
begin
  uid := atq_mp.clan_need_auth();
  s := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if char_length(s) <> 6 then raise exception 'rejected: bad code' using errcode = '22023'; end if;
  select user_id into target from friend_codes where code = s;
  if target is null or target = uid or atq_mp.is_banned(target) then
    raise exception 'rejected: code not found' using errcode = 'P0002';
  end if;
  if atq_mp.social_blocked(uid, target) then raise exception 'rejected: blocked' using errcode = '42501'; end if;
  return public.send_friend_request(target);
end $$;

create or replace function public.block_player(target_uid uuid)
returns json language plpgsql volatile security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid;
begin
  uid := atq_mp.clan_need_auth();
  if target_uid is null or target_uid = uid then raise exception 'rejected: pick a player' using errcode = '22023'; end if;
  if not exists (select 1 from profiles where user_id = target_uid) then
    raise exception 'rejected: player not found' using errcode = 'P0002';
  end if;
  insert into blocks (blocker_id, blocked_id) values (uid, target_uid)
  on conflict (blocker_id, blocked_id) do nothing;
  perform atq_mp.social_unlink(uid, target_uid);
  return json_build_object('ok', true, 'blocked', target_uid);
end $$;

create or replace function public.unblock_player(target_uid uuid)
returns json language plpgsql volatile security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := atq_mp.clan_need_auth();
begin
  delete from blocks where blocker_id = uid and blocked_id = target_uid;
  return json_build_object('ok', true);
end $$;

create or replace function public.party_invite(target_uid uuid)
returns json language plpgsql volatile security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; pid uuid; n int; inv party_invites;
begin
  uid := atq_mp.clan_need_auth();
  if target_uid is null or target_uid = uid then raise exception 'rejected: pick a player' using errcode = '22023'; end if;
  if atq_mp.is_banned(target_uid) or not exists (select 1 from profiles where user_id = target_uid) then
    raise exception 'rejected: player not found' using errcode = 'P0002';
  end if;
  if atq_mp.social_blocked(uid, target_uid) then raise exception 'rejected: blocked' using errcode = '42501'; end if;
  if not exists (
    select 1 from friendships
    where status = 'accepted'
      and least(sender_id, receiver_id) = least(uid, target_uid)
      and greatest(sender_id, receiver_id) = greatest(uid, target_uid)
  ) then raise exception 'rejected: friends only' using errcode = '22023'; end if;
  if (select count(*) from party_invites where sender_id = uid and created_at > now() - interval '1 minute') >= 12 then
    raise exception 'rejected: too fast' using errcode = '22023';
  end if;
  select party_id into pid from party_members where user_id = uid;
  if pid is null then
    insert into parties (leader_id) values (uid) returning id into pid;
    insert into party_members (party_id, user_id) values (pid, uid);
  end if;
  perform 1 from parties where id = pid for update;
  if exists (select 1 from party_members where party_id = pid and user_id = target_uid) then
    raise exception 'rejected: already in your party' using errcode = '22023';
  end if;
  select count(*) into n from party_members where party_id = pid;
  if n >= 6 then raise exception 'rejected: party is full' using errcode = '22023'; end if;
  if exists (select 1 from party_invites where party_id = pid and recipient_id = target_uid and status = 'pending') then
    raise exception 'rejected: already invited' using errcode = '22023';
  end if;
  insert into party_invites (party_id, sender_id, recipient_id) values (pid, uid, target_uid) returning * into inv;
  return json_build_object('ok', true, 'id', inv.id, 'party_id', pid, 'status', 'pending');
end $$;

create or replace function public.party_respond(p_id uuid, p_accept boolean)
returns json language plpgsql volatile security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; inv party_invites; n int; old uuid;
begin
  uid := atq_mp.clan_need_auth();
  select * into inv from party_invites where id = p_id for update;
  if not found or inv.recipient_id <> uid or inv.status <> 'pending' or inv.created_at < now() - interval '20 minutes' then
    raise exception 'rejected: invite gone' using errcode = 'P0002';
  end if;
  if not coalesce(p_accept, false) then
    update party_invites set status = 'declined', responded_at = now() where id = inv.id;
    return json_build_object('ok', true, 'status', 'declined');
  end if;
  if atq_mp.social_blocked(uid, inv.sender_id) then raise exception 'rejected: blocked' using errcode = '42501'; end if;
  if not exists (select 1 from parties where id = inv.party_id) then
    raise exception 'rejected: party gone' using errcode = 'P0002';
  end if;
  perform 1 from parties where id = inv.party_id for update;
  if exists (select 1 from party_members where party_id = inv.party_id and user_id = uid) then
    update party_invites set status = 'accepted', responded_at = now() where id = inv.id;
    return json_build_object('ok', true, 'status', 'accepted', 'party_id', inv.party_id);
  end if;
  select count(*) into n from party_members where party_id = inv.party_id;
  if n >= 6 then raise exception 'rejected: party is full' using errcode = '22023'; end if;
  select party_id into old from party_members where user_id = uid;
  if old is not null and old <> inv.party_id then perform atq_mp.party_member_leave(uid); end if;
  insert into party_members (party_id, user_id) values (inv.party_id, uid);
  update party_invites set status = 'accepted', responded_at = now() where id = inv.id;
  update party_invites set status = 'declined', responded_at = now()
   where recipient_id = uid and status = 'pending' and id <> inv.id;
  return json_build_object('ok', true, 'status', 'accepted', 'party_id', inv.party_id);
end $$;

create or replace function public.party_leave()
returns json language plpgsql volatile security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := atq_mp.clan_need_auth();
begin
  perform atq_mp.party_member_leave(uid);
  return json_build_object('ok', true);
end $$;

create or replace function public.party_kick(target_uid uuid)
returns json language plpgsql volatile security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; pid uuid; ldr uuid;
begin
  uid := atq_mp.clan_need_auth();
  if target_uid is null or target_uid = uid then raise exception 'rejected: pick a player' using errcode = '22023'; end if;
  select m.party_id, p.leader_id into pid, ldr from party_members m join parties p on p.id = m.party_id where m.user_id = uid;
  if pid is null then raise exception 'rejected: no party' using errcode = 'P0002'; end if;
  if ldr <> uid then raise exception 'rejected: leader only' using errcode = '42501'; end if;
  delete from party_members where party_id = pid and user_id = target_uid;
  update party_invites set status = 'declined', responded_at = now()
   where party_id = pid and recipient_id = target_uid and status = 'pending';
  return json_build_object('ok', true);
end $$;

create or replace function public.party_launch(p_mode text, p_room text, p_mission text default null)
returns json language plpgsql volatile security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; pid uuid; ldr uuid; md text; rm text; mi text;
begin
  uid := atq_mp.clan_need_auth();
  select m.party_id, p.leader_id into pid, ldr from party_members m join parties p on p.id = m.party_id where m.user_id = uid for update of p;
  if pid is null then raise exception 'rejected: no party' using errcode = 'P0002'; end if;
  if ldr <> uid then raise exception 'rejected: leader only' using errcode = '42501'; end if;
  if (select count(*) from parties where leader_id = uid and launched_at > now() - interval '1 minute') >= 6 then
    raise exception 'rejected: too fast' using errcode = '22023';
  end if;
  md := lower(btrim(coalesce(p_mode, '')));
  rm := btrim(coalesce(p_room, ''));
  mi := nullif(btrim(coalesce(p_mission, '')), '');
  if md !~ '^[a-z0-9_-]{1,24}$' then raise exception 'rejected: mode' using errcode = '22023'; end if;
  if rm ~ '^w-test' or rm !~ '^(w-[a-z0-9]{1,16}|code-[0-9]{4})$' then raise exception 'rejected: room' using errcode = '22023'; end if;
  if mi is not null and mi !~ '^[A-Za-z0-9_-]{1,32}$' then mi := null; end if;
  update parties set mode = md, room = rm, mission = mi, launched_at = now() where id = pid;
  perform public.set_my_play(rm, mi, md);
  return json_build_object('ok', true, 'party_id', pid, 'room', rm, 'mode', md, 'mission', mi);
end $$;

revoke all on function
  atq_mp.social_blocked(uuid, uuid), atq_mp.party_member_leave(uuid), atq_mp.social_unlink(uuid, uuid),
  atq_mp.mint_friend_code(uuid), atq_mp.friendships_reject_block()
from public, anon, authenticated;

revoke all on function
  public.remove_friend(uuid), public.set_my_play(text, text, text), public.friends_rooms(),
  public.friends_home(), public.add_friend_code(text), public.block_player(uuid), public.unblock_player(uuid),
  public.party_invite(uuid), public.party_respond(uuid, boolean), public.party_leave(), public.party_kick(uuid),
  public.party_launch(text, text, text)
from public, anon;

grant execute on function public.set_my_play(text, text, text), public.friends_rooms(), public.friends_home(),
  public.add_friend_code(text), public.block_player(uuid), public.unblock_player(uuid),
  public.party_invite(uuid), public.party_respond(uuid, boolean), public.party_leave(), public.party_kick(uuid),
  public.party_launch(text, text, text), public.remove_friend(uuid)
to authenticated;
