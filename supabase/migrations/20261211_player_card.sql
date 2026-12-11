-- AQG-130 Tap-to-View Player Profile & Career Stats card.
-- One read-only RPC: public profile + career stats + the viewer's relation (friend status, clan invite rights) for a player.
-- Look up by auth user id (lobby / chat / clan roster / friends) or by leaderboard name (the boards never expose ids).
-- Only public-safe fields leave the server: name, photo, staff role (admin/moderator), clan tag, equipped title id, level,
-- and lifetime counters. Nothing about the private save (cash, items, email) is returned.
create or replace function public.player_card(p_user uuid default null, p_name text default null, p_board text default null)
returns json language plpgsql stable security definer set search_path = atq_mp, public, pg_catalog as $$
declare
  me uuid := auth.uid(); t uuid := p_user; n text := left(btrim(coalesce(p_name, '')), 24);
  lbpid uuid; lbkind text; pr profiles; lb leaderboard; lk lifetime_kills; sv jsonb; life jsonb; lvl int; ttl text;
  c_id uuid; c_tag text; c_name text; c_role text; r text; rel text := 'none'; req uuid; my_clan uuid; my_role text;
  can_inv boolean := false; invited boolean := false; sess int; full_clan boolean; lk_look jsonb;
begin
  if t is null and n <> '' then
    if p_board = 'all' then
      select pid, kind into lbpid, lbkind from lifetime_kills where name = n order by total_kills desc, total_hs desc limit 1;
      if lbpid is null then select pid, kind into lbpid, lbkind from leaderboard where name = n order by best_wave desc, total_kills desc limit 1; end if;
    else
      select pid, kind into lbpid, lbkind from leaderboard where name = n order by best_wave desc, total_kills desc limit 1;
      if lbpid is null then select pid, kind into lbpid, lbkind from lifetime_kills where name = n order by total_kills desc, total_hs desc limit 1; end if;
    end if;
    if lbkind = 'google' then t := lbpid; end if;
    if lbpid is null then select user_id into t from profiles where display_name = n order by created_at limit 1; end if;
  end if;
  if t is null and lbpid is null then return json_build_object('found', false); end if;

  -- guest leaderboard entry (no account): name + board stats only, no social actions
  if t is null then
    select * into lb from leaderboard where pid = lbpid; select * into lk from lifetime_kills where pid = lbpid;
    return json_build_object('found', true, 'kind', 'guest', 'id', null,
      'name', coalesce(lb.name, lk.name, 'Survivor'), 'avatar', null, 'role', null, 'clan', null, 'title', null, 'level', null,
      'stats', json_build_object('zombie_kills', greatest(coalesce(lk.total_kills, 0), coalesce(lb.total_kills, 0)),
        'headshots', greatest(coalesce(lk.total_hs, 0), coalesce(lb.total_hs, 0)), 'pvp_kills', null, 'nights', null,
        'best_wave', coalesce(lb.best_wave, 0), 'runs', coalesce(lb.runs, 0), 'sessions', null),
      'viewer', json_build_object('signed_in', me is not null, 'self', false, 'relation', 'none', 'can_invite', false, 'invited', false));
  end if;

  select * into pr from profiles where user_id = t;
  select * into lb from leaderboard where pid = t; select * into lk from lifetime_kills where pid = t;
  if pr.user_id is null and lb.pid is null and lk.pid is null then return json_build_object('found', false); end if;
  select data into sv from profile_saves where user_id = t;
  life := case when jsonb_typeof(sv -> 'weekly' -> 'pt' -> 'life') = 'object' then sv -> 'weekly' -> 'pt' -> 'life' else '{}'::jsonb end;
  ttl := sv -> 'weekly' -> 'pt' ->> 'equipped'; if ttl !~ '^[a-z_]{1,24}$' then ttl := null; end if;
  lvl := least(greatest(num(sv -> 'save', 'level'), 0), 999)::int; if lvl = 0 then lvl := null; end if;
  select m.clan_id, c.tag, c.name, m.role into c_id, c_tag, c_name, c_role from clan_members m join clans c on c.id = m.clan_id where m.user_id = t;
  select role into r from user_roles where user_id = t and role in ('admin', 'moderator');
  select coalesce(sum(sessions_count), 0)::int into sess from app_installs where user_id = t;
  -- chosen online character (active slot first, newest otherwise); the same look everyone already sees in Quiet Falls
  select ch.look into lk_look from characters ch where ch.user_id = t and jsonb_typeof(ch.look) = 'object'
    order by (ch.slot = pr.active_slot) desc nulls last, ch.updated_at desc nulls last limit 1;
  if lk_look is not null and length(lk_look::text) > 24000 then lk_look := null; end if;

  if me is not null and me <> t then
    select f.id, case when f.status = 'accepted' then 'friends' when f.sender_id = me then 'outgoing' else 'incoming' end into req, rel
      from friendships f where f.status in ('pending', 'accepted') and least(f.sender_id, f.receiver_id) = least(me, t) and greatest(f.sender_id, f.receiver_id) = greatest(me, t)
      order by (f.status = 'accepted') desc limit 1;
    rel := coalesce(rel, 'none');
    select clan_id, role into my_clan, my_role from clan_members where user_id = me;
    if my_clan is not null and my_role in ('leader', 'officer') and c_id is distinct from my_clan and pr.user_id is not null then
      select member_count >= 30 into full_clan from clans where id = my_clan;
      invited := exists (select 1 from clan_invites where clan_id = my_clan and invitee_id = t and status = 'pending');
      can_inv := not coalesce(full_clan, false);
    end if;
  end if;

  return json_build_object('found', true, 'kind', 'player', 'id', t,
    'name', coalesce(pr.display_name, lk.name, lb.name, 'Survivor'),
    'avatar', coalesce(pr.avatar_url, lk.avatar, lb.avatar),
    'role', r,
    'clan', case when c_id is null then null else json_build_object('id', c_id, 'tag', c_tag, 'name', c_name, 'role', c_role) end,
    'title', ttl, 'level', lvl, 'look', lk_look, 'char_name', left(lk_look ->> 'name', 18),
    'since', pr.created_at,
    'online', coalesce(social_last_seen(t) > now() - interval '5 minutes', false),
    'stats', json_build_object(
      'zombie_kills', greatest(coalesce(lk.total_kills, 0), coalesce(lb.total_kills, 0), num(life, 'kills')::int),
      'headshots', greatest(coalesce(lk.total_hs, 0), coalesce(lb.total_hs, 0), num(life, 'headshots')::int),
      'pvp_kills', num(life, 'pvpKills')::int,
      'nights', num(life, 'nights')::int,
      'best_wave', coalesce(lb.best_wave, 0), 'runs', coalesce(lb.runs, 0), 'sessions', sess),
    'viewer', json_build_object('signed_in', me is not null, 'self', coalesce(me = t, false), 'relation', rel, 'req_id', req,
      'can_invite', can_inv, 'invited', invited, 'has_account', pr.user_id is not null));
end $$;

revoke all on function public.player_card(uuid, text, text) from public;
grant execute on function public.player_card(uuid, text, text) to anon, authenticated;
