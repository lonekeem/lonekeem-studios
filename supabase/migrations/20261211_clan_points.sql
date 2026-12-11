-- After the Quiet: clan points (weekly + all-time) for the Clan Leaderboard (Keem t1064u).
-- Additive only: new columns default to 0, new rate table, new/updated functions. No rows inserted, nothing dropped.
-- Points: zombie kill 1 · supply drop claimed 10 · night survived 15 · boss (Armored Brute) kill 50.
-- Weekly points reset every Monday 00:00 UTC (lazily: the board shows 0 for a clan whose week_start is an old week).

alter table atq_mp.clans
  add column if not exists weekly_points int not null default 0,
  add column if not exists total_points bigint not null default 0,
  add column if not exists week_start date not null default (date_trunc('week', now() at time zone 'utc'))::date;

-- per-user anti-spam window (only the security-definer RPC touches it)
create table if not exists atq_mp.clan_point_rate (
  user_id uuid primary key references auth.users(id) on delete cascade,
  win_start timestamptz not null default now(),
  pts int not null default 0
);
alter table atq_mp.clan_point_rate enable row level security;
revoke all on atq_mp.clan_point_rate from anon, authenticated;

create or replace function atq_mp.clan_week() returns date language sql stable as $$
  select (date_trunc('week', now() at time zone 'utc'))::date
$$;

create or replace function atq_mp.clan_weekly(c atq_mp.clans) returns int language sql stable as $$
  select case when c.week_start = atq_mp.clan_week() then c.weekly_points else 0 end
$$;

-- Award points to the caller's clan. Signed-in (Google) players only; guests and clanless players get {awarded:0}.
-- Per call: kills <= 60, drops/nights/bosses <= 2 each. Per user: at most 600 points per rolling 10-minute window.
create or replace function public.clan_award_points(p_kills int default 0, p_drops int default 0, p_nights int default 0, p_bosses int default 0)
returns json language plpgsql volatile security definer set search_path = atq_mp, public, pg_catalog as $$
declare
  uid uuid := auth.uid();
  cid uuid;
  want int;
  r atq_mp.clan_point_rate%rowtype;
  room int;
  give int;
  wk date := atq_mp.clan_week();
  c atq_mp.clans%rowtype;
begin
  if uid is null then return json_build_object('awarded', 0, 'reason', 'guest'); end if;
  select m.clan_id into cid from clan_members m where m.user_id = uid limit 1;
  if cid is null then return json_build_object('awarded', 0, 'reason', 'no_clan'); end if;
  want := least(greatest(coalesce(p_kills, 0), 0), 60) * 1
        + least(greatest(coalesce(p_drops, 0), 0), 2) * 10
        + least(greatest(coalesce(p_nights, 0), 0), 2) * 15
        + least(greatest(coalesce(p_bosses, 0), 0), 2) * 50;
  if want <= 0 then return json_build_object('awarded', 0, 'reason', 'nothing'); end if;

  insert into clan_point_rate (user_id, win_start, pts) values (uid, now(), 0)
    on conflict (user_id) do nothing;
  select * into r from clan_point_rate where user_id = uid for update;
  if r.win_start < now() - interval '10 minutes' then r.win_start := now(); r.pts := 0; end if;
  room := greatest(600 - r.pts, 0);
  give := least(want, room);
  update clan_point_rate set win_start = r.win_start, pts = r.pts + give where user_id = uid;
  if give <= 0 then return json_build_object('awarded', 0, 'reason', 'rate_limited'); end if;

  update clans set
      weekly_points = case when week_start = wk then weekly_points + give else give end,
      week_start = wk,
      total_points = total_points + give
    where id = cid
    returning * into c;
  return json_build_object('awarded', give, 'clan_id', cid, 'weekly_points', c.weekly_points, 'total_points', c.total_points);
end $$;

revoke all on function public.clan_award_points(int,int,int,int) from public, anon;
grant execute on function public.clan_award_points(int,int,int,int) to authenticated;

-- Public clan row (clan_get / clan_mine / clan_search) now carries the points too.
create or replace function atq_mp.clan_public_row(c atq_mp.clans)
returns json language sql stable set search_path = atq_mp, public, pg_catalog as $$
  select json_build_object(
    'id', c.id, 'name', c.name, 'tag', c.tag, 'banner', atq_mp.clan_safe_banner(c), 'join_mode', c.join_mode,
    'leader_id', c.leader_id, 'members', c.member_count, 'created_at', c.created_at,
    'banner_hidden', c.banner_hidden,
    'weekly_points', atq_mp.clan_weekly(c), 'total_points', c.total_points,
    'score_kills', coalesce((
      select sum(coalesce(lb.total_kills, 0)) from clan_members m
      left join leaderboard lb on lb.pid = m.user_id
      where m.clan_id = c.id), 0),
    'score_wave', coalesce((
      select coalesce(max(lb.best_wave), 0) from clan_members m
      left join leaderboard lb on lb.pid = m.user_id
      where m.clan_id = c.id), 0),
    'score_hs', coalesce((
      select sum(coalesce(lb.total_hs, 0)) from clan_members m
      left join leaderboard lb on lb.pid = m.user_id
      where m.clan_id = c.id), 0)
  )
$$;

-- Clan board: new sorts 'weekly' (default in the app) and 'total'; old sorts kept for older app versions.
create or replace function public.clan_board(p_sort text default 'kills', p_limit int default 50, p_me uuid default null)
returns json language sql stable security definer set search_path = atq_mp, public, pg_catalog as $$
  with scored as (
    select c.id, c.name, c.tag, atq_mp.clan_safe_banner(c) as banner, c.member_count, c.banner_hidden, c.created_at,
      atq_mp.clan_weekly(c) as weekly_points, c.total_points,
      coalesce(sum(lb.total_kills), 0)::int as score_kills,
      coalesce(max(lb.best_wave), 0)::int as score_wave,
      coalesce(sum(lb.total_hs), 0)::int as score_hs
    from clans c
    left join clan_members m on m.clan_id = c.id
    left join leaderboard lb on lb.pid = m.user_id
    group by c.id
  ), ranked as (
    select *, row_number() over (
      order by case p_sort when 'weekly' then weekly_points when 'total' then total_points
                           when 'wave' then score_wave when 'hs' then score_hs else score_kills end desc,
               case p_sort when 'weekly' then total_points when 'total' then weekly_points
                           when 'kills' then score_wave else score_kills end desc,
               created_at, name
    ) as rank
    from scored
  ), mine as (
    select cm.clan_id from clan_members cm where cm.user_id = coalesce(auth.uid(), p_me) limit 1
  )
  select json_build_object(
    'rows', coalesce((
      select json_agg(json_build_object(
        'rank', r.rank, 'id', r.id, 'name', r.name, 'tag', r.tag, 'banner', r.banner, 'banner_hidden', r.banner_hidden,
        'members', r.member_count, 'weekly_points', r.weekly_points, 'total_points', r.total_points,
        'score_kills', r.score_kills, 'score_wave', r.score_wave, 'score_hs', r.score_hs,
        'me', r.id = (select clan_id from mine)
      ) order by r.rank)
      from ranked r where r.rank <= least(greatest(coalesce(p_limit, 50), 1), 100)
    ), '[]'::json),
    'me', (select json_build_object(
      'rank', r.rank, 'id', r.id, 'name', r.name, 'tag', r.tag, 'banner', r.banner, 'banner_hidden', r.banner_hidden,
      'members', r.member_count, 'weekly_points', r.weekly_points, 'total_points', r.total_points,
      'score_kills', r.score_kills, 'score_wave', r.score_wave, 'score_hs', r.score_hs
    ) from ranked r where r.id = (select clan_id from mine)),
    'clans', (select count(*) from ranked),
    'week_start', atq_mp.clan_week()
  )
$$;

-- Player leaderboards carry the player's clan tag ('ctag') so rows can show [TAG] Name.
create or replace function public.lb_top(p_sort text default 'wave', p_limit int default 50, p_me uuid default null)
returns json language sql stable security definer set search_path = atq_mp, public as $$
  with ranked as (
    select pid, name, avatar, kind, best_wave, best_kills, total_kills, total_hs, runs,
      row_number() over (order by case p_sort when 'kills' then total_kills when 'hs' then total_hs else best_wave end desc,
                                  case p_sort when 'wave' then total_kills else best_wave end desc, created_at) as rank
    from leaderboard where runs > 0)
  select json_build_object(
    'rows', coalesce((select json_agg(json_build_object('rank', rank, 'name', name, 'avatar', avatar, 'kind', kind, 'best_wave', best_wave, 'best_kills', best_kills, 'total_kills', total_kills, 'total_hs', total_hs, 'me', pid = coalesce(auth.uid(), p_me),
                        'staff', (select ur.role from user_roles ur where ur.user_id = ranked.pid and ur.role in ('admin','moderator')),
                        'ctag', (select c.tag from clan_members cm join clans c on c.id = cm.clan_id where cm.user_id = ranked.pid limit 1)) order by rank)
                      from ranked where rank <= least(greatest(coalesce(p_limit, 50), 1), 100)), '[]'::json),
    'me', (select json_build_object('rank', rank, 'name', name, 'avatar', avatar, 'best_wave', best_wave, 'best_kills', best_kills, 'total_kills', total_kills, 'total_hs', total_hs, 'runs', runs) from ranked where pid = coalesce(auth.uid(), p_me)),
    'players', (select count(*) from ranked))
$$;

create or replace function public.lb_life_top(p_sort text default 'kills', p_limit int default 100, p_me uuid default null)
returns json language sql stable security definer set search_path = atq_mp, public as $$
  with ranked as (
    select pid, name, avatar, kind, total_kills, total_hs,
      row_number() over (order by case p_sort when 'hs' then total_hs else total_kills end desc,
                                  case p_sort when 'hs' then total_kills else total_hs end desc, created_at) as rank
    from lifetime_kills where total_kills > 0)
  select json_build_object(
    'rows', coalesce((select json_agg(json_build_object('rank', rank, 'name', name, 'avatar', avatar, 'kind', kind, 'total_kills', total_kills, 'total_hs', total_hs, 'me', pid = coalesce(auth.uid(), p_me),
                        'staff', (select ur.role from user_roles ur where ur.user_id = ranked.pid and ur.role in ('admin','moderator')),
                        'ctag', (select c.tag from clan_members cm join clans c on c.id = cm.clan_id where cm.user_id = ranked.pid limit 1)) order by rank)
                      from ranked where rank <= least(greatest(coalesce(p_limit, 100), 1), 100)), '[]'::json),
    'me', (select json_build_object('rank', rank, 'name', name, 'avatar', avatar, 'total_kills', total_kills, 'total_hs', total_hs) from ranked where pid = coalesce(auth.uid(), p_me)),
    'players', (select count(*) from ranked))
$$;
