-- RANKED seasons for After the Quiet (online multiplayer).
-- DO NOT apply this file to production from a client or agent. The integrator applies it.
--
-- Table atq_mp.ranked_players: one row per signed-in user. RLS on, no client policies,
-- grants revoked. Clients cannot read or write the table. Owner writes go through
-- public.ranked_report (SECURITY DEFINER), which recomputes the only legal point delta
-- from the match (mode, win, kills, deaths, mvp) and the row's current points.
-- public.ranked_top reads the top 100 for the current UTC month. public.ranked_me
-- reads (and, on a new month, soft-resets) the caller's own row.
--
-- Point math matches src/mp/ranked.js pointDelta(). Cash, career XP, and season
-- cosmetics (badge, frame, Diamond+ weapon finish) stay on the device.

create table if not exists atq_mp.ranked_players (
  user_id uuid primary key,
  season text not null check (season ~ '^[0-9]{4}-[0-9]{2}$'),
  points int not null default 0 check (points between 0 and 20000),
  peak int not null default 0 check (peak between 0 and 20000),
  wins int not null default 0 check (wins >= 0),
  losses int not null default 0 check (losses >= 0),
  kills int not null default 0 check (kills >= 0),
  mvp int not null default 0 check (mvp >= 0),
  name text not null default 'Survivor',
  last_match uuid,
  last_submit timestamptz,
  hour_start timestamptz,
  hour_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ranked_players_board_idx
  on atq_mp.ranked_players (season, points desc, peak desc);

alter table atq_mp.ranked_players enable row level security;
alter table atq_mp.ranked_players force row level security;
revoke all on atq_mp.ranked_players from anon, authenticated;

create or replace function atq_mp.ranked_season(p_ts timestamptz)
returns text
language sql
stable
set search_path = pg_catalog
as $$
  select to_char(p_ts at time zone 'UTC', 'YYYY-MM')
$$;

-- Same numbers as src/mp/ranked.js: win +28, loss at least -4, kill/MVP/death bonus, Bronze/Silver shields.
create or replace function atq_mp.ranked_delta(p_points int, p_won boolean, p_kills int, p_deaths int, p_mvp boolean)
returns int
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare
  pts int := greatest(0, least(coalesce(p_points, 0), 20000));
  perf int;
  raw int;
  idx int;
begin
  perf := greatest(0,
    least(greatest(coalesce(p_kills, 0), 0), 8) * 2
    + case when coalesce(p_mvp, false) then 10 else 0 end
    - least(greatest(coalesce(p_deaths, 0), 0), 6));
  if coalesce(p_won, false) then
    raw := 28 + perf;
  else
    raw := -greatest(4, 12 - (perf / 2));
  end if;
  idx := pts / 100;
  if not coalesce(p_won, false) then
    if idx < 3 then
      raw := 0;
    elsif idx < 6 then
      raw := -ceil(abs(raw) / 2.0)::int;
      if pts + raw < 300 then raw := 300 - pts; end if;
      if raw > 0 then raw := 0; end if;
    end if;
  end if;
  return greatest(0, least(20000, pts + raw)) - pts;
end $$;

revoke all on function atq_mp.ranked_season(timestamptz) from public, anon, authenticated;
revoke all on function atq_mp.ranked_delta(int, boolean, int, int, boolean) from public, anon, authenticated;

create or replace function public.ranked_report(
  p_mode text,
  p_won boolean,
  p_kills int,
  p_deaths int,
  p_mvp boolean,
  p_name text,
  p_match uuid
)
returns json
language plpgsql
security definer
set search_path = atq_mp, public, pg_catalog
as $$
declare
  uid uuid := auth.uid();
  r atq_mp.ranked_players;
  v_season text := atq_mp.ranked_season(now());
  v_name text;
  v_delta int;
  v_reset boolean := false;
  v_old_peak int := 0;
  v_old_season text := null;
  v_old_played boolean := false;
begin
  if uid is null then
    raise exception 'rejected: sign in' using errcode = '42501';
  end if;
  if p_match is null then
    raise exception 'rejected: match' using errcode = '22023';
  end if;
  if p_mode is null or p_mode not in ('prophunt', 'infection', 'tdm', 'gungame', 'ffa') then
    raise exception 'rejected: mode' using errcode = '22023';
  end if;
  p_kills := greatest(0, least(coalesce(p_kills, 0), 40));
  p_deaths := greatest(0, least(coalesce(p_deaths, 0), 40));
  p_won := coalesce(p_won, false);
  p_mvp := coalesce(p_mvp, false);
  v_name := atq_mp.lb_clean_name(p_name);

  select * into r from atq_mp.ranked_players where user_id = uid for update;
  if found then
    if r.last_match = p_match then
      return json_build_object(
        'dup', true, 'season', r.season, 'points', r.points, 'peak', r.peak,
        'wins', r.wins, 'losses', r.losses, 'kills', r.kills, 'mvp', r.mvp, 'delta', 0, 'reset', false);
    end if;
    if r.last_submit > now() - interval '8 seconds' then
      raise exception 'rejected: too fast' using errcode = '22023';
    end if;
    if r.hour_start > now() - interval '1 hour' and r.hour_count >= 45 then
      raise exception 'rejected: hourly limit' using errcode = '22023';
    end if;
    if r.season <> v_season then
      v_reset := true;
      v_old_peak := r.peak;
      v_old_season := r.season;
      v_old_played := (r.wins + r.losses) > 0 or r.peak > 0;
      r.points := greatest(0, r.points - 300);
      r.peak := r.points;
      r.wins := 0; r.losses := 0; r.kills := 0; r.mvp := 0;
      r.season := v_season;
    end if;
    v_delta := atq_mp.ranked_delta(r.points, p_won, p_kills, p_deaths, p_mvp);
    update atq_mp.ranked_players set
      season = v_season,
      points = greatest(0, least(20000, r.points + v_delta)),
      peak = greatest(r.peak, greatest(0, least(20000, r.points + v_delta))),
      wins = r.wins + case when p_won then 1 else 0 end,
      losses = r.losses + case when p_won then 0 else 1 end,
      kills = least(r.kills + p_kills, 10000000),
      mvp = r.mvp + case when p_mvp then 1 else 0 end,
      name = v_name,
      last_match = p_match,
      last_submit = now(),
      hour_start = case when hour_start > now() - interval '1 hour' then hour_start else now() end,
      hour_count = case when hour_start > now() - interval '1 hour' then hour_count + 1 else 1 end,
      updated_at = now()
      where user_id = uid
      returning * into r;
  else
    if (select count(*) from atq_mp.ranked_players where created_at > now() - interval '1 minute') > 60 then
      raise exception 'rejected: busy' using errcode = '22023';
    end if;
    v_delta := atq_mp.ranked_delta(0, p_won, p_kills, p_deaths, p_mvp);
    insert into atq_mp.ranked_players (
      user_id, season, points, peak, wins, losses, kills, mvp, name, last_match, last_submit, hour_start, hour_count
    ) values (
      uid, v_season, greatest(0, v_delta), greatest(0, v_delta),
      case when p_won then 1 else 0 end, case when p_won then 0 else 1 end,
      p_kills, case when p_mvp then 1 else 0 end, v_name, p_match, now(), now(), 1
    ) returning * into r;
  end if;

  return json_build_object(
    'dup', false, 'season', r.season, 'points', r.points, 'peak', r.peak,
    'wins', r.wins, 'losses', r.losses, 'kills', r.kills, 'mvp', r.mvp,
    'delta', v_delta, 'reset', v_reset, 'old_peak', v_old_peak, 'old_season', v_old_season, 'old_played', v_old_played);
end $$;

create or replace function public.ranked_me()
returns json
language plpgsql
security definer
set search_path = atq_mp, public, pg_catalog
as $$
declare
  uid uuid := auth.uid();
  r atq_mp.ranked_players;
  v_season text := atq_mp.ranked_season(now());
  v_reset boolean := false;
  v_old_peak int := 0;
  v_old_season text := null;
  v_old_played boolean := false;
begin
  if uid is null then
    raise exception 'rejected: sign in' using errcode = '42501';
  end if;
  select * into r from atq_mp.ranked_players where user_id = uid for update;
  if not found then
    return null;
  end if;
  if r.season <> v_season then
    v_reset := true;
    v_old_peak := r.peak;
    v_old_season := r.season;
    v_old_played := (r.wins + r.losses) > 0 or r.peak > 0;
    update atq_mp.ranked_players set
      season = v_season,
      points = greatest(0, points - 300),
      peak = greatest(0, points - 300),
      wins = 0, losses = 0, kills = 0, mvp = 0,
      updated_at = now()
      where user_id = uid
      returning * into r;
  end if;
  return json_build_object(
    'season', r.season, 'points', r.points, 'peak', r.peak,
    'wins', r.wins, 'losses', r.losses, 'kills', r.kills, 'mvp', r.mvp,
    'reset', v_reset, 'old_peak', v_old_peak, 'old_season', v_old_season, 'old_played', v_old_played);
end $$;

create or replace function public.ranked_top()
returns json
language sql
stable
security definer
set search_path = atq_mp, public, pg_catalog
as $$
  with sea as (select atq_mp.ranked_season(now()) as s),
  ranked as (
    select name, points, peak,
      row_number() over (order by points desc, peak desc, updated_at) as rank,
      user_id
    from atq_mp.ranked_players, sea
    where season = sea.s and points > 0
  )
  select json_build_object(
    'season', (select s from sea),
    'rows', coalesce((
      select json_agg(json_build_object(
        'rank', rank, 'name', name, 'points', points,
        'me', user_id = auth.uid()
      ) order by rank)
      from ranked where rank <= 100
    ), '[]'::json)
  )
$$;

revoke all on function public.ranked_report(text, boolean, int, int, boolean, text, uuid) from public;
revoke all on function public.ranked_me() from public;
revoke all on function public.ranked_top() from public;
grant execute on function public.ranked_report(text, boolean, int, int, boolean, text, uuid) to authenticated;
grant execute on function public.ranked_me() to authenticated;
grant execute on function public.ranked_top() to anon, authenticated;
