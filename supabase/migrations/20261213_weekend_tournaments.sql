-- After the Quiet: Weekend Survival Tournaments (Fri 6 PM - Sun 11:59 PM America/New_York).
-- Categories: most zombie kills + longest no-death kill streak, Online Multiplayer (Quiet Falls) and Survival.
-- Clients cannot read or write atq_mp.tournament_scores directly (RLS on, no policies, no grants).
-- Only public.tn_submit / public.tn_top, which pick the weekend on the SERVER clock, cap, rate-limit and sanitise.
-- Starts empty: never invents players or scores.

create table if not exists atq_mp.tournament_scores (
  week date not null,              -- the Friday (America/New_York) that opened the weekend
  pid uuid not null,
  kind text not null check (kind in ('google','guest')),
  secret_hash text,
  name text not null,
  avatar text,
  kills int not null default 0,
  best_streak int not null default 0,
  surv_kills int not null default 0,
  town_kills int not null default 0,
  last_submit timestamptz,
  hour_start timestamptz,
  hour_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (week, pid)
);
create index if not exists tournament_scores_kills_idx on atq_mp.tournament_scores (week, kills desc, best_streak desc);
create index if not exists tournament_scores_streak_idx on atq_mp.tournament_scores (week, best_streak desc, kills desc);
create index if not exists tournament_scores_pid_idx on atq_mp.tournament_scores (pid);
alter table atq_mp.tournament_scores enable row level security;
revoke all on atq_mp.tournament_scores from anon, authenticated;

-- The live weekend (or, with p_grace, one that ended < 15 min ago so a last batch still lands). null = no weekend.
create or replace function atq_mp.tn_week_at(p_ts timestamptz, p_grace boolean default false)
returns date language sql stable set search_path = atq_mp, public as $$
  select case
    when extract(dow from l) = 5 and l::time >= time '18:00' then l::date
    when extract(dow from l) = 6 then l::date - 1
    when extract(dow from l) = 0 then l::date - 2
    when p_grace and extract(dow from l) = 1 and l::time < time '00:15' then l::date - 3
    else null end
  from (select (p_ts at time zone 'America/New_York') as l) s
$$;
-- The current weekend, or the most recent finished one.
create or replace function atq_mp.tn_last_week(p_ts timestamptz)
returns date language sql stable set search_path = atq_mp, public as $$
  select coalesce(atq_mp.tn_week_at(p_ts),
    (l::date - ((extract(dow from l)::int - 5 + 7) % 7))
      - case when extract(dow from l) = 5 then 7 else 0 end)
  from (select (p_ts at time zone 'America/New_York') as l) s
$$;

create or replace function public.tn_submit(p_guest uuid, p_secret text, p_name text, p_kills int, p_streak int, p_secs int, p_mode text default 'town')
returns json language plpgsql security definer set search_path = atq_mp, extensions, public as $$
declare uid uuid := auth.uid(); v_pid uuid; v_kind text; v_avatar text; v_name text; r atq_mp.tournament_scores; meta jsonb; v_week date; v_hash text; v_old text;
begin
  v_week := atq_mp.tn_week_at(now(), true);
  if v_week is null then raise exception 'rejected: no weekend tournament live' using errcode = '22023'; end if;
  p_kills := greatest(0, least(coalesce(p_kills, 0), 80));
  p_secs := greatest(0, coalesce(p_secs, 0));
  p_streak := greatest(0, least(coalesce(p_streak, 0), 100000));
  if p_kills <= 0 then raise exception 'rejected: empty' using errcode = '22023'; end if;
  if p_kills > 12 + p_secs * 6 then raise exception 'rejected: pace' using errcode = '22023'; end if;
  if uid is not null then
    v_pid := uid; v_kind := 'google';
    select raw_user_meta_data into meta from auth.users where id = uid;
    v_name := atq_mp.lb_clean_name(coalesce(nullif(p_name, ''), meta->>'full_name', meta->>'name'));
    v_avatar := coalesce(meta->>'avatar_url', meta->>'picture'); if v_avatar !~ '^https://' then v_avatar := null; end if;
  else
    if p_guest is null or p_secret is null or length(p_secret) < 16 or length(p_secret) > 128 then raise exception 'rejected: guest id' using errcode = '22023'; end if;
    v_pid := p_guest; v_kind := 'guest'; v_name := atq_mp.lb_clean_name(p_name); v_avatar := null;
    v_hash := encode(digest(p_secret, 'sha256'), 'hex');
    -- the same guest id on another board / an earlier weekend must carry the same secret
    select secret_hash into v_old from (
      select secret_hash from atq_mp.tournament_scores where pid = v_pid and kind = 'guest'
      union all select secret_hash from atq_mp.lifetime_kills where pid = v_pid and kind = 'guest') s where secret_hash is not null limit 1;
    if v_old is not null and v_old <> v_hash then raise exception 'rejected: not yours' using errcode = '42501'; end if;
  end if;
  select * into r from tournament_scores where week = v_week and pid = v_pid for update;
  if found then
    if r.kind = 'guest' and (v_kind <> 'guest' or r.secret_hash <> v_hash) then raise exception 'rejected: not yours' using errcode = '42501'; end if;
    if r.last_submit > now() - interval '8 seconds' then raise exception 'rejected: too fast' using errcode = '22023'; end if;
    if r.hour_start > now() - interval '1 hour' and r.hour_count >= 40 then raise exception 'rejected: hourly limit' using errcode = '22023'; end if;
    update tournament_scores set name = v_name, avatar = v_avatar,
      kills = least(kills + p_kills, 2000000000),
      surv_kills = least(surv_kills + case when p_mode = 'surv' then p_kills else 0 end, 2000000000),
      town_kills = least(town_kills + case when p_mode = 'surv' then 0 else p_kills end, 2000000000),
      best_streak = greatest(best_streak, least(p_streak, kills + p_kills)),
      last_submit = now(),
      hour_start = case when hour_start > now() - interval '1 hour' then hour_start else now() end,
      hour_count = case when hour_start > now() - interval '1 hour' then hour_count + 1 else 1 end,
      updated_at = now()
      where week = v_week and pid = v_pid returning * into r;
  else
    if (select count(*) from tournament_scores where created_at > now() - interval '1 minute') > 60 then raise exception 'rejected: busy' using errcode = '22023'; end if;
    insert into tournament_scores (week, pid, kind, secret_hash, name, avatar, kills, best_streak, surv_kills, town_kills, last_submit, hour_start, hour_count)
      values (v_week, v_pid, v_kind, case when v_kind = 'guest' then v_hash end, v_name, v_avatar, p_kills, least(p_streak, p_kills),
              case when p_mode = 'surv' then p_kills else 0 end, case when p_mode = 'surv' then 0 else p_kills end, now(), now(), 1)
      returning * into r;
  end if;
  return json_build_object('week', r.week, 'name', r.name, 'kills', r.kills, 'best_streak', r.best_streak,
    'rank', (select count(*) + 1 from tournament_scores o where o.week = r.week and (o.kills > r.kills or (o.kills = r.kills and o.best_streak > r.best_streak))));
end $$;

create or replace function public.tn_top(p_sort text default 'kills', p_limit int default 10, p_me uuid default null, p_week date default null)
returns json language sql stable security definer set search_path = atq_mp, public as $$
  with wk as (select case when p_week is not null and p_week <= atq_mp.tn_last_week(now()) then p_week else atq_mp.tn_last_week(now()) end as w),
  ranked as (
    select pid, name, avatar, kind, kills, best_streak,
      row_number() over (order by case p_sort when 'streak' then best_streak else kills end desc,
                                  case p_sort when 'streak' then kills else best_streak end desc, created_at) as rank
    from tournament_scores, wk where week = wk.w and kills > 0)
  select json_build_object(
    'week', (select w from wk),
    'live', atq_mp.tn_week_at(now()) is not null and atq_mp.tn_week_at(now()) = (select w from wk),
    'rows', coalesce((select json_agg(json_build_object('rank', rank, 'name', name, 'avatar', avatar, 'kind', kind, 'kills', kills, 'best_streak', best_streak, 'me', pid = coalesce(auth.uid(), p_me)) order by rank)
                      from ranked where rank <= least(greatest(coalesce(p_limit, 10), 1), 50)), '[]'::json),
    'me', (select json_build_object('rank', rank, 'name', name, 'avatar', avatar, 'kills', kills, 'best_streak', best_streak) from ranked where pid = coalesce(auth.uid(), p_me)),
    'players', (select count(*) from ranked))
$$;

revoke all on function public.tn_submit(uuid, text, text, int, int, int, text) from public;
revoke all on function public.tn_top(text, int, uuid, date) from public;
grant execute on function public.tn_submit(uuid, text, text, int, int, int, text) to anon, authenticated;
grant execute on function public.tn_top(text, int, uuid, date) to anon, authenticated;
