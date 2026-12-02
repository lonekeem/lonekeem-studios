-- After the Quiet: all-modes lifetime kills board. Survival boards stay on atq_mp.leaderboard.
-- Clients cannot read or write this table directly (RLS on, no policies, no grants).
-- Only public.lb_life_submit / public.lb_life_top, which cap, rate-limit and sanitise.
-- Backfill copies existing real Survival totals only. Never invents players or scores.

create table if not exists atq_mp.lifetime_kills (
  pid uuid primary key,
  kind text not null check (kind in ('google','guest')),
  secret_hash text,
  name text not null,
  avatar text,
  total_kills int not null default 0,
  total_hs int not null default 0,
  last_submit timestamptz,
  hour_start timestamptz,
  hour_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lifetime_kills_kills_idx on atq_mp.lifetime_kills (total_kills desc, total_hs desc);
create index if not exists lifetime_kills_hs_idx on atq_mp.lifetime_kills (total_hs desc);
alter table atq_mp.lifetime_kills enable row level security;
revoke all on atq_mp.lifetime_kills from anon, authenticated;

-- Real Survival totals already on the board. Do not invent rows.
insert into atq_mp.lifetime_kills (pid, kind, secret_hash, name, avatar, total_kills, total_hs, last_submit, created_at, updated_at)
select l.pid, l.kind, l.secret_hash, l.name, l.avatar, l.total_kills, l.total_hs, l.last_submit, l.created_at, now()
from atq_mp.leaderboard l
where l.total_kills > 0
on conflict (pid) do nothing;

create or replace function public.lb_life_submit(p_guest uuid, p_secret text, p_name text, p_kills int, p_hs int, p_secs int)
returns json language plpgsql security definer set search_path = atq_mp, extensions, public as $$
declare uid uuid := auth.uid(); v_pid uuid; v_kind text; v_avatar text; v_name text; r atq_mp.lifetime_kills; meta jsonb;
begin
  p_kills := greatest(0, least(coalesce(p_kills, 0), 80));
  p_hs := greatest(0, least(coalesce(p_hs, 0), p_kills));
  p_secs := greatest(0, coalesce(p_secs, 0));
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
  end if;
  select * into r from lifetime_kills where pid = v_pid for update;
  if found then
    if r.kind = 'guest' and (v_kind <> 'guest' or r.secret_hash <> encode(digest(p_secret, 'sha256'), 'hex')) then raise exception 'rejected: not yours' using errcode = '42501'; end if;
    if r.last_submit > now() - interval '8 seconds' then raise exception 'rejected: too fast' using errcode = '22023'; end if;
    if r.hour_start > now() - interval '1 hour' and r.hour_count >= 40 then raise exception 'rejected: hourly limit' using errcode = '22023'; end if;
    update lifetime_kills set name = v_name, avatar = v_avatar,
      total_kills = least(total_kills + p_kills, 2000000000), total_hs = least(total_hs + p_hs, 2000000000),
      last_submit = now(),
      hour_start = case when hour_start > now() - interval '1 hour' then hour_start else now() end,
      hour_count = case when hour_start > now() - interval '1 hour' then hour_count + 1 else 1 end,
      updated_at = now()
      where pid = v_pid returning * into r;
  else
    if (select count(*) from lifetime_kills where created_at > now() - interval '1 minute') > 60 then raise exception 'rejected: busy' using errcode = '22023'; end if;
    insert into lifetime_kills (pid, kind, secret_hash, name, avatar, total_kills, total_hs, last_submit, hour_start, hour_count)
      values (v_pid, v_kind, case when v_kind = 'guest' then encode(digest(p_secret, 'sha256'), 'hex') end, v_name, v_avatar, p_kills, p_hs, now(), now(), 1)
      returning * into r;
  end if;
  return json_build_object('name', r.name, 'avatar', r.avatar, 'total_kills', r.total_kills, 'total_hs', r.total_hs,
    'rank', (select count(*) + 1 from lifetime_kills o where o.total_kills > r.total_kills or (o.total_kills = r.total_kills and o.total_hs > r.total_hs)));
end $$;

create or replace function public.lb_life_top(p_sort text default 'kills', p_limit int default 100, p_me uuid default null)
returns json language sql stable security definer set search_path = atq_mp, public as $$
  with ranked as (
    select pid, name, avatar, kind, total_kills, total_hs,
      row_number() over (order by case p_sort when 'hs' then total_hs else total_kills end desc,
                                  case p_sort when 'hs' then total_kills else total_hs end desc, created_at) as rank
    from lifetime_kills where total_kills > 0)
  select json_build_object(
    'rows', coalesce((select json_agg(json_build_object('rank', rank, 'name', name, 'avatar', avatar, 'kind', kind, 'total_kills', total_kills, 'total_hs', total_hs, 'me', pid = coalesce(auth.uid(), p_me)) order by rank)
                      from ranked where rank <= least(greatest(coalesce(p_limit, 100), 1), 100)), '[]'::json),
    'me', (select json_build_object('rank', rank, 'name', name, 'avatar', avatar, 'total_kills', total_kills, 'total_hs', total_hs) from ranked where pid = coalesce(auth.uid(), p_me)),
    'players', (select count(*) from ranked))
$$;

revoke all on function public.lb_life_submit(uuid, text, text, int, int, int) from public;
revoke all on function public.lb_life_top(text, int, uuid) from public;
grant execute on function public.lb_life_submit(uuid, text, text, int, int, int) to anon, authenticated;
grant execute on function public.lb_life_top(text, int, uuid) to anon, authenticated;
