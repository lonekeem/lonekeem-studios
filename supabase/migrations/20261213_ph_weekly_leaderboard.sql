-- After the Quiet: Paint & Prop Hunt weekly leaderboard (resets every Monday 00:00 UTC).
-- Top hunters by catches, top hiders by rounds survived. Same pattern as the Weekend Tournaments board:
-- clients cannot read or write atq_mp.ph_weekly directly (RLS on, no policies, no grants); only public.ph_submit / public.ph_top,
-- which pick the week on the SERVER clock, cap, rate-limit and sanitise. Starts empty: never invents players or scores.

create table if not exists atq_mp.ph_weekly (
  week date not null,              -- the Monday (UTC) that opened the week
  pid uuid not null,
  kind text not null check (kind in ('google','guest')),
  secret_hash text,
  name text not null,
  avatar text,
  catches int not null default 0,
  survivals int not null default 0,
  rounds int not null default 0,
  last_submit timestamptz,
  hour_start timestamptz,
  hour_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (week, pid)
);
create index if not exists ph_weekly_catches_idx on atq_mp.ph_weekly (week, catches desc, survivals desc);
create index if not exists ph_weekly_surv_idx on atq_mp.ph_weekly (week, survivals desc, catches desc);
create index if not exists ph_weekly_pid_idx on atq_mp.ph_weekly (pid);
alter table atq_mp.ph_weekly enable row level security;
revoke all on atq_mp.ph_weekly from anon, authenticated;

-- The Monday (UTC) of the week that contains p_ts.
create or replace function atq_mp.ph_week_at(p_ts timestamptz)
returns date language sql immutable set search_path = atq_mp, public as $$
  select date_trunc('week', p_ts at time zone 'UTC')::date
$$;

-- One finished round: p_catches (as a hunter, 0..8) and p_survived (as a hider, 0/1).
create or replace function public.ph_submit(p_guest uuid, p_secret text, p_name text, p_catches int, p_survived int)
returns json language plpgsql security definer set search_path = atq_mp, extensions, public as $$
declare uid uuid := auth.uid(); v_pid uuid; v_kind text; v_avatar text; v_name text; r atq_mp.ph_weekly; meta jsonb; v_week date; v_hash text; v_old text;
begin
  v_week := atq_mp.ph_week_at(now());
  p_catches := greatest(0, least(coalesce(p_catches, 0), 8));
  p_survived := greatest(0, least(coalesce(p_survived, 0), 1));
  if p_catches = 0 and p_survived = 0 then raise exception 'rejected: empty' using errcode = '22023'; end if;
  if uid is not null then
    v_pid := uid; v_kind := 'google';
    select raw_user_meta_data into meta from auth.users where id = uid;
    v_name := atq_mp.lb_clean_name(coalesce(nullif(p_name, ''), meta->>'full_name', meta->>'name'));
    v_avatar := coalesce(meta->>'avatar_url', meta->>'picture'); if v_avatar !~ '^https://' then v_avatar := null; end if;
  else
    if p_guest is null or p_secret is null or length(p_secret) < 16 or length(p_secret) > 128 then raise exception 'rejected: guest id' using errcode = '22023'; end if;
    v_pid := p_guest; v_kind := 'guest'; v_name := atq_mp.lb_clean_name(p_name); v_avatar := null;
    v_hash := encode(digest(p_secret, 'sha256'), 'hex');
    select secret_hash into v_old from (
      select secret_hash from atq_mp.ph_weekly where pid = v_pid and kind = 'guest'
      union all select secret_hash from atq_mp.tournament_scores where pid = v_pid and kind = 'guest'
      union all select secret_hash from atq_mp.lifetime_kills where pid = v_pid and kind = 'guest') s where secret_hash is not null limit 1;
    if v_old is not null and v_old <> v_hash then raise exception 'rejected: not yours' using errcode = '42501'; end if;
  end if;
  select * into r from ph_weekly where week = v_week and pid = v_pid for update;
  if found then
    if r.kind = 'guest' and (v_kind <> 'guest' or r.secret_hash <> v_hash) then raise exception 'rejected: not yours' using errcode = '42501'; end if;
    -- a round is at least ~70 s (60 s hiding + a hunt), so faster submits are not real rounds
    if r.last_submit > now() - interval '45 seconds' then raise exception 'rejected: too fast' using errcode = '22023'; end if;
    if r.hour_start > now() - interval '1 hour' and r.hour_count >= 30 then raise exception 'rejected: hourly limit' using errcode = '22023'; end if;
    update ph_weekly set name = v_name, avatar = v_avatar,
      catches = least(catches + p_catches, 2000000000), survivals = least(survivals + p_survived, 2000000000), rounds = least(rounds + 1, 2000000000),
      last_submit = now(),
      hour_start = case when hour_start > now() - interval '1 hour' then hour_start else now() end,
      hour_count = case when hour_start > now() - interval '1 hour' then hour_count + 1 else 1 end,
      updated_at = now()
      where week = v_week and pid = v_pid returning * into r;
  else
    if (select count(*) from ph_weekly where created_at > now() - interval '1 minute') > 60 then raise exception 'rejected: busy' using errcode = '22023'; end if;
    insert into ph_weekly (week, pid, kind, secret_hash, name, avatar, catches, survivals, rounds, last_submit, hour_start, hour_count)
      values (v_week, v_pid, v_kind, case when v_kind = 'guest' then v_hash end, v_name, v_avatar, p_catches, p_survived, 1, now(), now(), 1)
      returning * into r;
  end if;
  return json_build_object('week', r.week, 'name', r.name, 'catches', r.catches, 'survivals', r.survivals);
end $$;

-- Board for the current week. p_sort: 'catches' (top hunters) | 'survivals' (top hiders).
create or replace function public.ph_top(p_sort text default 'catches', p_limit int default 10, p_me uuid default null)
returns json language sql stable security definer set search_path = atq_mp, public as $$
  with wk as (select atq_mp.ph_week_at(now()) as w),
  ranked as (
    select pid, name, avatar, kind, catches, survivals,
      row_number() over (order by case p_sort when 'survivals' then survivals else catches end desc,
                                  case p_sort when 'survivals' then catches else survivals end desc, created_at) as rank
    from ph_weekly, wk where week = wk.w and (case p_sort when 'survivals' then survivals else catches end) > 0)
  select json_build_object(
    'week', (select w from wk),
    'resets', ((select w from wk) + 7)::timestamp at time zone 'UTC',
    'rows', coalesce((select json_agg(json_build_object('rank', rank, 'name', name, 'avatar', avatar, 'kind', kind, 'catches', catches, 'survivals', survivals, 'me', pid = coalesce(auth.uid(), p_me)) order by rank)
                      from ranked where rank <= least(greatest(coalesce(p_limit, 10), 1), 50)), '[]'::json),
    'me', (select json_build_object('rank', rank, 'name', name, 'catches', catches, 'survivals', survivals) from ranked where pid = coalesce(auth.uid(), p_me)),
    'players', (select count(*) from ranked))
$$;

revoke all on function public.ph_submit(uuid, text, text, int, int) from public;
revoke all on function public.ph_top(text, int, uuid) from public;
grant execute on function public.ph_submit(uuid, text, text, int, int) to anon, authenticated;
grant execute on function public.ph_top(text, int, uuid) to anon, authenticated;
