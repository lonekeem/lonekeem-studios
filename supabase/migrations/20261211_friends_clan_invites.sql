-- AQG-123: Call of Duty-style Friends list + Clan Invites.
-- Additive only: new tables/functions. The existing atq_mp.clan_invites table, its RLS and the old clan_* RPCs are kept as-is;
-- the new RPCs below reuse that table (no duplicate invite table).

-- ---------- friendships: one row per pair. pending -> accepted. Decline / cancel / unfriend = row deleted ----------
create table if not exists atq_mp.friendships (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint friendships_not_self check (sender_id <> receiver_id)
);
create unique index if not exists friendships_pair_ux on atq_mp.friendships (least(sender_id, receiver_id), greatest(sender_id, receiver_id));
create index if not exists friendships_receiver_idx on atq_mp.friendships (receiver_id, status);
create index if not exists friendships_sender_idx on atq_mp.friendships (sender_id, status);

-- presence for the green "online" dot (one tiny row per signed-in player, touched every couple of minutes while the app is open)
create table if not exists atq_mp.presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_seen_at timestamptz not null default now()
);

alter table atq_mp.friendships enable row level security;
alter table atq_mp.presence enable row level security;
revoke all on atq_mp.friendships, atq_mp.presence from anon, authenticated, public;

drop policy if exists "friendships own read" on atq_mp.friendships;
drop policy if exists "friendships send as self" on atq_mp.friendships;
drop policy if exists "friendships accept incoming" on atq_mp.friendships;
drop policy if exists "friendships delete own" on atq_mp.friendships;
create policy "friendships own read" on atq_mp.friendships for select to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());
create policy "friendships send as self" on atq_mp.friendships for insert to authenticated
  with check (sender_id = auth.uid() and receiver_id <> auth.uid() and status = 'pending');
create policy "friendships accept incoming" on atq_mp.friendships for update to authenticated
  using (receiver_id = auth.uid() and status = 'pending')
  with check (receiver_id = auth.uid() and status = 'accepted');
create policy "friendships delete own" on atq_mp.friendships for delete to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());
grant select, insert, delete on atq_mp.friendships to authenticated;
grant update (status, responded_at) on atq_mp.friendships to authenticated;

drop policy if exists "presence own" on atq_mp.presence;
create policy "presence own" on atq_mp.presence for select to authenticated using (user_id = auth.uid());

-- ---------- helpers ----------
create or replace function atq_mp.social_last_seen(p_user uuid) returns timestamptz
language sql stable security definer set search_path = atq_mp, pg_catalog as $$
  select greatest(
    (select last_seen_at from presence where user_id = p_user),
    (select max(last_seen_at) from app_installs where user_id = p_user))
$$;

create or replace function atq_mp.social_player(p_user uuid, p_me uuid) returns json
language sql stable security definer set search_path = atq_mp, pg_catalog as $$
  select json_build_object(
    'id', p_user,
    'name', coalesce(p.display_name, 'Survivor'),
    'avatar', p.avatar_url,
    'clan_id', m.clan_id, 'clan_tag', c.tag, 'clan_name', c.name,
    'same_clan', (m.clan_id is not null and m.clan_id = (select clan_id from clan_members where user_id = p_me)),
    'last_seen', atq_mp.social_last_seen(p_user),
    'online', coalesce(atq_mp.social_last_seen(p_user) > now() - interval '5 minutes', false)
  )
  from (select p_user as uid) x
  left join profiles p on p.user_id = x.uid
  left join clan_members m on m.user_id = x.uid
  left join clans c on c.id = m.clan_id
$$;

-- ---------- presence ----------
create or replace function public.social_ping()
returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return json_build_object('ok', false); end if;
  insert into presence (user_id, last_seen_at) values (uid, now())
  on conflict (user_id) do update set last_seen_at = excluded.last_seen_at
  where presence.last_seen_at < now() - interval '45 seconds';
  -- the Friends badge rides along, so the app needs only this one call every couple of minutes
  return json_build_object('ok', true,
    'friend_requests', (select count(*) from friendships where receiver_id = uid and status = 'pending'),
    'clan_invites', (select count(*) from clan_invites where invitee_id = uid and status = 'pending'));
end $$;

-- ---------- friends ----------
create or replace function public.send_friend_request(target_uid uuid)
returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; f friendships;
begin
  uid := atq_mp.clan_need_auth();
  if target_uid is null or target_uid = uid then raise exception 'rejected: pick a player' using errcode = '22023'; end if;
  if not exists (select 1 from profiles where user_id = target_uid) then raise exception 'rejected: player not found' using errcode = 'P0002'; end if;
  select * into f from friendships
   where least(sender_id, receiver_id) = least(uid, target_uid) and greatest(sender_id, receiver_id) = greatest(uid, target_uid) for update;
  if found then
    if f.status = 'accepted' then raise exception 'rejected: already friends' using errcode = '22023'; end if;
    if f.sender_id = uid then raise exception 'rejected: already requested' using errcode = '22023'; end if;
    -- they already asked us: sending back counts as accepting (like CoD)
    update friendships set status = 'accepted', responded_at = now() where id = f.id;
    return json_build_object('ok', true, 'id', f.id, 'status', 'accepted');
  end if;
  if (select count(*) from friendships where sender_id = uid and created_at > now() - interval '1 minute') >= 15 then
    raise exception 'rejected: too fast' using errcode = '22023';
  end if;
  if (select count(*) from friendships where (sender_id = uid or receiver_id = uid)) >= 300 then
    raise exception 'rejected: friend list full' using errcode = '22023';
  end if;
  insert into friendships (sender_id, receiver_id) values (uid, target_uid) returning * into f;
  return json_build_object('ok', true, 'id', f.id, 'status', 'pending');
end $$;

create or replace function public.respond_friend_request(req_id uuid, accept boolean)
returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; f friendships;
begin
  uid := atq_mp.clan_need_auth();
  select * into f from friendships where id = req_id for update;
  if not found or f.receiver_id <> uid then raise exception 'rejected: not your request' using errcode = '42501'; end if;
  if f.status <> 'pending' then raise exception 'rejected: already resolved' using errcode = '22023'; end if;
  if coalesce(accept, false) then
    update friendships set status = 'accepted', responded_at = now() where id = f.id;
    return json_build_object('ok', true, 'status', 'accepted', 'friend', atq_mp.social_player(f.sender_id, uid));
  end if;
  delete from friendships where id = f.id;
  return json_build_object('ok', true, 'status', 'declined');
end $$;

-- unfriend, cancel my outgoing request, or decline an incoming one
create or replace function public.remove_friend(other_uid uuid)
returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; n int;
begin
  uid := atq_mp.clan_need_auth();
  delete from friendships
   where least(sender_id, receiver_id) = least(uid, other_uid) and greatest(sender_id, receiver_id) = greatest(uid, other_uid);
  get diagnostics n = row_count;
  return json_build_object('ok', true, 'removed', n);
end $$;

create or replace function public.list_social_friends()
returns json language plpgsql stable security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := auth.uid(); mc uuid; mr text;
begin
  if uid is null then return json_build_object('signed_in', false, 'friends', '[]'::json, 'incoming', '[]'::json, 'outgoing', '[]'::json, 'clan_invites_in', 0); end if;
  select clan_id, role into mc, mr from clan_members where user_id = uid;
  return json_build_object(
    'signed_in', true,
    'me', uid,
    'my_clan', case when mc is null then null else (select json_build_object('id', c.id, 'name', c.name, 'tag', c.tag, 'role', mr, 'members', c.member_count, 'can_invite', mr in ('leader','officer')) from clans c where c.id = mc) end,
    'friends', coalesce((
      select json_agg(x.j order by (x.j->>'online')::boolean desc, x.j->>'last_seen' desc nulls last, lower(x.j->>'name'))
      from (select atq_mp.social_player(case when f.sender_id = uid then f.receiver_id else f.sender_id end, uid)::jsonb
                   || jsonb_build_object('since', f.responded_at) as j
            from friendships f where f.status = 'accepted' and (f.sender_id = uid or f.receiver_id = uid)) x
    ), '[]'::json),
    'incoming', coalesce((
      select json_agg(atq_mp.social_player(f.sender_id, uid)::jsonb || jsonb_build_object('req_id', f.id, 'created_at', f.created_at) order by f.created_at desc)
      from friendships f where f.status = 'pending' and f.receiver_id = uid
    ), '[]'::json),
    'outgoing', coalesce((
      select json_agg(atq_mp.social_player(f.receiver_id, uid)::jsonb || jsonb_build_object('req_id', f.id, 'created_at', f.created_at) order by f.created_at desc)
      from friendships f where f.status = 'pending' and f.sender_id = uid
    ), '[]'::json),
    'clan_invites_in', (select count(*) from clan_invites i where i.invitee_id = uid and i.status = 'pending')
  );
end $$;

create or replace function public.search_players(q text)
returns json language plpgsql stable security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; s text; mc uuid;
begin
  uid := atq_mp.clan_need_auth();
  s := btrim(coalesce(q, ''));
  if char_length(s) < 2 then return '[]'::json; end if;
  s := left(replace(replace(replace(s, '\', '\\'), '%', '\%'), '_', '\_'), 24);
  select clan_id into mc from clan_members where user_id = uid;
  return coalesce((
    select json_agg(r.j order by r.exact desc, r.pre desc, lower(r.j->>'name'))
    from (
      select atq_mp.social_player(p.user_id, uid)::jsonb || jsonb_build_object(
               'relation', case when f.id is null then 'none' when f.status = 'accepted' then 'friends' when f.sender_id = uid then 'outgoing' else 'incoming' end,
               'req_id', f.id,
               'invited', exists (select 1 from clan_invites i where i.clan_id = mc and i.invitee_id = p.user_id and i.status = 'pending')) as j,
             lower(p.display_name) = lower(btrim(q)) as exact,
             p.display_name ilike s || '%' as pre
      from profiles p
      left join friendships f on least(f.sender_id, f.receiver_id) = least(uid, p.user_id) and greatest(f.sender_id, f.receiver_id) = greatest(uid, p.user_id)
      where p.user_id <> uid and p.display_name ilike '%' || s || '%' and not atq_mp.is_banned(p.user_id)
      order by (lower(p.display_name) = lower(btrim(q))) desc, (p.display_name ilike s || '%') desc, lower(p.display_name)
      limit 20
    ) r
  ), '[]'::json);
end $$;

-- ---------- clan invites (reuse atq_mp.clan_invites) ----------
-- Same rules as the Clans screen: only the leader and officers can invite, 30 member cap, no duplicate pending invite.
-- Players who are in ANOTHER clan can be invited; when they accept they are asked to switch.
create or replace function public.send_clan_invite(target_uid uuid)
returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; mc uuid; r text; c clans; inv clan_invites;
begin
  uid := atq_mp.clan_need_auth();
  select clan_id, role into mc, r from clan_members where user_id = uid;
  if mc is null then raise exception 'rejected: join a clan first' using errcode = '22023'; end if;
  if r not in ('leader','officer') then raise exception 'rejected: officers only' using errcode = '42501'; end if;
  if target_uid is null or target_uid = uid then raise exception 'rejected: pick a player' using errcode = '22023'; end if;
  if not exists (select 1 from profiles where user_id = target_uid) then raise exception 'rejected: player not found' using errcode = 'P0002'; end if;
  select * into c from clans where id = mc for update;
  if exists (select 1 from clan_members where clan_id = mc and user_id = target_uid) then raise exception 'rejected: already in your clan' using errcode = '22023'; end if;
  if c.member_count >= 30 then raise exception 'rejected: clan full' using errcode = '22023'; end if;
  if exists (select 1 from clan_invites where clan_id = mc and invitee_id = target_uid and status = 'pending') then
    raise exception 'rejected: already invited' using errcode = '22023';
  end if;
  if (select count(*) from clan_invites where clan_id = mc and inviter_id = uid and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'rejected: too fast' using errcode = '22023';
  end if;
  insert into clan_invites (clan_id, inviter_id, invitee_id) values (mc, uid, target_uid) returning * into inv;
  return json_build_object('ok', true, 'id', inv.id, 'clan_id', mc, 'tag', c.tag, 'invitee_id', target_uid, 'status', 'pending');
end $$;

-- accept / decline. p_switch = true lets a member/officer leave their current clan to join this one (leaders must transfer/disband first).
create or replace function public.respond_clan_invite(invite_id uuid, accept boolean, p_switch boolean default false)
returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; inv clan_invites; c clans; oc uuid; orole text; otag text;
begin
  uid := atq_mp.clan_need_auth();
  select * into inv from clan_invites where id = invite_id for update;
  if not found or inv.invitee_id <> uid then raise exception 'rejected: not your invite' using errcode = '42501'; end if;
  if inv.status <> 'pending' then raise exception 'rejected: already resolved' using errcode = '22023'; end if;
  if not coalesce(accept, false) then
    update clan_invites set status = 'declined', resolved_at = now() where id = inv.id;
    return json_build_object('ok', true, 'status', 'declined');
  end if;
  select * into c from clans where id = inv.clan_id for update;
  if not found then raise exception 'rejected: no clan' using errcode = 'P0002'; end if;
  select m.clan_id, m.role, cl.tag into oc, orole, otag from clan_members m join clans cl on cl.id = m.clan_id where m.user_id = uid;
  if oc = c.id then
    update clan_invites set status = 'accepted', resolved_at = now() where id = inv.id;
    return json_build_object('ok', true, 'status', 'accepted', 'already', true);
  end if;
  if oc is not null then
    if orole = 'leader' then raise exception 'rejected: you lead [%] - transfer or disband it first', otag using errcode = '22023'; end if;
    if not coalesce(p_switch, false) then raise exception 'rejected: switch clans from [%]', otag using errcode = '22023', hint = otag; end if;
  end if;
  if c.member_count >= 30 then raise exception 'rejected: clan full' using errcode = '22023'; end if;
  if oc is not null then delete from clan_members where clan_id = oc and user_id = uid; end if;
  insert into clan_members (clan_id, user_id, role) values (c.id, uid, 'member');
  update clan_invites set status = 'accepted', resolved_at = now() where id = inv.id;
  update clan_requests set status = 'cancelled', resolved_at = now() where user_id = uid and status = 'pending';
  update clan_invites set status = 'cancelled', resolved_at = now() where invitee_id = uid and status = 'pending' and id <> inv.id;
  select * into c from clans where id = c.id;
  return json_build_object('ok', true, 'status', 'accepted', 'switched_from', otag, 'clan', atq_mp.clan_public_row(c), 'role', 'member');
end $$;

create or replace function public.list_clan_invites()
returns json language plpgsql stable security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := auth.uid(); mc uuid; r text;
begin
  if uid is null then return json_build_object('signed_in', false, 'incoming', '[]'::json, 'outgoing', '[]'::json); end if;
  select clan_id, role into mc, r from clan_members where user_id = uid;
  return json_build_object(
    'signed_in', true,
    'my_clan', case when mc is null then null else (select json_build_object('id', c.id, 'name', c.name, 'tag', c.tag, 'role', r, 'members', c.member_count, 'can_invite', r in ('leader','officer')) from clans c where c.id = mc) end,
    'incoming', coalesce((
      select json_agg(json_build_object(
        'id', i.id, 'clan_id', i.clan_id, 'clan_name', cl.name, 'clan_tag', cl.tag, 'banner', atq_mp.clan_safe_banner(cl),
        'members', cl.member_count, 'inviter_id', i.inviter_id, 'inviter', coalesce(p.display_name, 'Survivor'), 'inviter_avatar', p.avatar_url,
        'created_at', i.created_at) order by i.created_at desc)
      from clan_invites i join clans cl on cl.id = i.clan_id left join profiles p on p.user_id = i.inviter_id
      where i.invitee_id = uid and i.status = 'pending'
    ), '[]'::json),
    'outgoing', case when mc is null then '[]'::json else coalesce((
      select json_agg(json_build_object(
        'id', i.id, 'invitee_id', i.invitee_id, 'name', coalesce(p.display_name, 'Survivor'), 'avatar', p.avatar_url,
        'inviter', coalesce(p2.display_name, 'Survivor'), 'created_at', i.created_at) order by i.created_at desc)
      from clan_invites i left join profiles p on p.user_id = i.invitee_id left join profiles p2 on p2.user_id = i.inviter_id
      where i.clan_id = mc and i.status = 'pending' and (r in ('leader','officer') or i.inviter_id = uid)
    ), '[]'::json) end
  );
end $$;

-- ---------- grants: signed-in players only ----------
revoke all on function
  atq_mp.social_last_seen(uuid), atq_mp.social_player(uuid, uuid),
  public.social_ping(), public.send_friend_request(uuid), public.respond_friend_request(uuid, boolean), public.remove_friend(uuid),
  public.list_social_friends(), public.search_players(text),
  public.send_clan_invite(uuid), public.respond_clan_invite(uuid, boolean, boolean), public.list_clan_invites()
from public, anon;
grant execute on function
  public.social_ping(), public.send_friend_request(uuid), public.respond_friend_request(uuid, boolean), public.remove_friend(uuid),
  public.list_social_friends(), public.search_players(text),
  public.send_clan_invite(uuid), public.respond_clan_invite(uuid, boolean, boolean), public.list_clan_invites()
to authenticated;
