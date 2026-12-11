-- AQG-127 After the Quiet: career rank level (Rookie..Legend) next to names on the boards.
-- Clients cannot read or write this table directly (RLS on, no policies, no grants).
-- Only public.lb_rank_submit (rate-limited, level capped 1..99, only ever goes up) and public.lb_ranks (name -> level for board players).
-- Identity = the same Google id / guest id + secret the boards use. Never invents players or levels.

create table if not exists atq_mp.career_ranks (
  pid uuid primary key,
  kind text not null check (kind in ('google','guest')),
  secret_hash text,
  lv smallint not null default 1 check (lv between 1 and 99),
  xp bigint not null default 0,
  last_submit timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table atq_mp.career_ranks enable row level security;
revoke all on atq_mp.career_ranks from anon, authenticated;

create or replace function public.lb_rank_submit(p_guest uuid, p_secret text, p_lv int, p_xp bigint)
returns json language plpgsql security definer set search_path = atq_mp, extensions, public as $$
declare uid uuid := auth.uid(); v_pid uuid; v_kind text; r atq_mp.career_ranks;
begin
  p_lv := greatest(1, least(coalesce(p_lv, 1), 99));
  p_xp := greatest(0, least(coalesce(p_xp, 0), 2000000000));
  if uid is not null then v_pid := uid; v_kind := 'google';
  else
    if p_guest is null or p_secret is null or length(p_secret) < 16 or length(p_secret) > 128 then raise exception 'rejected: guest id' using errcode = '22023'; end if;
    v_pid := p_guest; v_kind := 'guest';
  end if;
  select * into r from career_ranks where pid = v_pid for update;
  if found then
    if r.kind = 'guest' and (v_kind <> 'guest' or r.secret_hash <> encode(digest(p_secret, 'sha256'), 'hex')) then raise exception 'rejected: not yours' using errcode = '42501'; end if;
    if r.last_submit > now() - interval '15 seconds' then raise exception 'rejected: too fast' using errcode = '22023'; end if;
    update career_ranks set lv = greatest(lv, p_lv), xp = greatest(xp, p_xp), last_submit = now(), updated_at = now() where pid = v_pid returning * into r;
  else
    if (select count(*) from career_ranks where created_at > now() - interval '1 minute') > 60 then raise exception 'rejected: busy' using errcode = '22023'; end if;
    insert into career_ranks (pid, kind, secret_hash, lv, xp, last_submit)
      values (v_pid, v_kind, case when v_kind = 'guest' then encode(digest(p_secret, 'sha256'), 'hex') end, p_lv, p_xp, now())
      returning * into r;
  end if;
  return json_build_object('lv', r.lv);
end $$;

-- name -> level for everyone who is on either board (Survival or all-modes) and has posted a rank
create or replace function public.lb_ranks()
returns json language sql stable security definer set search_path = atq_mp, public as $$
  select coalesce(json_object_agg(name, lv), '{}'::json) from (
    select distinct on (b.name) b.name, c.lv
    from (select pid, name from leaderboard union all select pid, name from lifetime_kills) b
    join career_ranks c on c.pid = b.pid
    order by b.name, c.lv desc
    limit 1000) t
$$;

revoke all on function public.lb_rank_submit(uuid, text, int, bigint) from public;
revoke all on function public.lb_ranks() from public;
grant execute on function public.lb_rank_submit(uuid, text, int, bigint) to anon, authenticated;
grant execute on function public.lb_ranks() to anon, authenticated;
