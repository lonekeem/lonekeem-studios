-- After the Quiet: Town Trade (two-sided, both-confirm, exactly-once) + weekly Crew board (zombie kills / cash earned). Keem t1271u.
-- Additive only: two new tables (RLS on, no direct access), new security-definer RPCs. Nothing dropped, no rows inserted.

-- ---------- Town Trade arbiter ----------
create table if not exists atq_mp.town_trades (
  id uuid primary key,
  a_user uuid not null references auth.users(id) on delete cascade,
  b_user uuid not null references auth.users(id) on delete cascade,
  a_terms text, b_terms text,
  a_cash int not null default 0, b_cash int not null default 0,
  status text not null default 'open' check (status in ('open','done','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists town_trades_a_idx on atq_mp.town_trades (a_user, created_at);
create index if not exists town_trades_b_idx on atq_mp.town_trades (b_user, created_at);
alter table atq_mp.town_trades enable row level security;
revoke all on atq_mp.town_trades from anon, authenticated;

-- Confirm my side with the exact agreed terms (both offers). Flips to 'done' exactly once, when both sides sent the SAME terms.
create or replace function public.town_trade_confirm(p_id uuid, p_partner uuid, p_hash text, p_cash int default 0)
returns text language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := auth.uid(); t atq_mp.town_trades; cash numeric; recent int;
begin
  if uid is null then raise exception 'rejected: sign in first' using errcode = '42501'; end if;
  if p_id is null or p_partner is null or p_partner = uid then raise exception 'rejected: bad trade' using errcode = '22023'; end if;
  if p_hash is null or length(p_hash) < 3 or length(p_hash) > 900 then raise exception 'rejected: bad terms' using errcode = '22023'; end if;
  if coalesce(p_cash, 0) < 0 or coalesce(p_cash, 0) > 10000000 then raise exception 'rejected: bad cash' using errcode = '22023'; end if;
  if coalesce(p_cash, 0) > 0 then
    begin select coalesce((data #>> '{save,cash}')::numeric, 0) into cash from atq_mp.profile_saves where user_id = uid;
    exception when others then cash := null; end;
    if cash is not null and cash < p_cash then raise exception 'rejected: not enough cash' using errcode = '22023'; end if;
  end if;
  select * into t from atq_mp.town_trades where id = p_id for update;
  if not found then
    select count(*) into recent from atq_mp.town_trades where a_user = uid and created_at > now() - interval '1 minute';
    if recent >= 12 then raise exception 'rejected: too fast' using errcode = '22023'; end if;
    delete from atq_mp.town_trades where created_at < now() - interval '2 days';
    insert into atq_mp.town_trades (id, a_user, b_user) values (p_id, uid, p_partner) on conflict (id) do nothing;
    select * into t from atq_mp.town_trades where id = p_id for update;
  end if;
  if not ((t.a_user = uid and t.b_user = p_partner) or (t.b_user = uid and t.a_user = p_partner)) then raise exception 'rejected: not your trade' using errcode = '42501'; end if;
  if t.status <> 'open' then return t.status; end if;
  if t.created_at < now() - interval '10 minutes' then update atq_mp.town_trades set status = 'cancelled', updated_at = now() where id = p_id; return 'cancelled'; end if;
  if t.a_user = uid then update atq_mp.town_trades set a_terms = p_hash, a_cash = coalesce(p_cash, 0), updated_at = now() where id = p_id returning * into t;
  else update atq_mp.town_trades set b_terms = p_hash, b_cash = coalesce(p_cash, 0), updated_at = now() where id = p_id returning * into t; end if;
  if t.a_terms is not null and t.a_terms = t.b_terms then
    update atq_mp.town_trades set status = 'done', done_at = now(), updated_at = now() where id = p_id and status = 'open' returning * into t;
  end if;
  return t.status;
end $$;

-- Either offer changed: clear both confirmations (only while still open). Returns the status.
create or replace function public.town_trade_reset(p_id uuid)
returns text language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := auth.uid(); t atq_mp.town_trades;
begin
  if uid is null then raise exception 'rejected: sign in first' using errcode = '42501'; end if;
  select * into t from atq_mp.town_trades where id = p_id for update;
  if not found then return 'open'; end if;
  if uid not in (t.a_user, t.b_user) then raise exception 'rejected: not your trade' using errcode = '42501'; end if;
  if t.status = 'open' then update atq_mp.town_trades set a_terms = null, b_terms = null, updated_at = now() where id = p_id; end if;
  return t.status;
end $$;

-- Cancel (button / timeout / walked away). A cancel that loses the race to 'done' returns 'done' so the client finishes instead.
create or replace function public.town_trade_cancel(p_id uuid)
returns text language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := auth.uid(); t atq_mp.town_trades;
begin
  if uid is null then raise exception 'rejected: sign in first' using errcode = '42501'; end if;
  select * into t from atq_mp.town_trades where id = p_id for update;
  if not found then return 'cancelled'; end if;
  if uid not in (t.a_user, t.b_user) then raise exception 'rejected: not your trade' using errcode = '42501'; end if;
  if t.status = 'open' then update atq_mp.town_trades set status = 'cancelled', updated_at = now() where id = p_id; return 'cancelled'; end if;
  return t.status;
end $$;

create or replace function public.town_trade_status(p_id uuid)
returns text language plpgsql stable security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := auth.uid(); t atq_mp.town_trades;
begin
  if uid is null then raise exception 'rejected: sign in first' using errcode = '42501'; end if;
  select * into t from atq_mp.town_trades where id = p_id;
  if not found then return 'none'; end if;
  if uid not in (t.a_user, t.b_user) then raise exception 'rejected: not your trade' using errcode = '42501'; end if;
  return t.status;
end $$;

revoke all on function public.town_trade_confirm(uuid, uuid, text, int) from public, anon;
revoke all on function public.town_trade_reset(uuid) from public, anon;
revoke all on function public.town_trade_cancel(uuid) from public, anon;
revoke all on function public.town_trade_status(uuid) from public, anon;
grant execute on function public.town_trade_confirm(uuid, uuid, text, int) to authenticated;
grant execute on function public.town_trade_reset(uuid) to authenticated;
grant execute on function public.town_trade_cancel(uuid) to authenticated;
grant execute on function public.town_trade_status(uuid) to authenticated;

-- ---------- Weekly crew board (crews = clans) ----------
create table if not exists atq_mp.crew_week (
  clan_id uuid not null references atq_mp.clans(id) on delete cascade,
  week_start date not null,
  kills int not null default 0,
  cash bigint not null default 0,
  primary key (clan_id, week_start)
);
alter table atq_mp.crew_week enable row level security;
revoke all on atq_mp.crew_week from anon, authenticated;

create table if not exists atq_mp.crew_week_rate (
  user_id uuid primary key references auth.users(id) on delete cascade,
  win_start timestamptz not null default now(),
  kills int not null default 0,
  cash bigint not null default 0
);
alter table atq_mp.crew_week_rate enable row level security;
revoke all on atq_mp.crew_week_rate from anon, authenticated;

-- Add my town zombie kills / cash earned to my crew's week. Clamped per call and per 10-minute window per player.
create or replace function public.crew_week_add(p_kills int default 0, p_cash int default 0)
returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := auth.uid(); cid uuid; r atq_mp.crew_week_rate; k int; c int;
begin
  if uid is null then raise exception 'rejected: sign in first' using errcode = '42501'; end if;
  select clan_id into cid from atq_mp.clan_members where user_id = uid limit 1;
  if cid is null then return json_build_object('ok', false, 'why', 'not in a crew'); end if;
  k := greatest(0, least(coalesce(p_kills, 0), 300)); c := greatest(0, least(coalesce(p_cash, 0), 100000));
  insert into atq_mp.crew_week_rate (user_id) values (uid) on conflict (user_id) do nothing;
  select * into r from atq_mp.crew_week_rate where user_id = uid for update;
  if r.win_start < now() - interval '10 minutes' then r.win_start := now(); r.kills := 0; r.cash := 0; end if;
  k := greatest(0, least(k, 600 - r.kills)); c := greatest(0, least(c, 150000 - r.cash)::int);
  update atq_mp.crew_week_rate set win_start = r.win_start, kills = r.kills + k, cash = r.cash + c where user_id = uid;
  if k > 0 or c > 0 then
    insert into atq_mp.crew_week (clan_id, week_start, kills, cash) values (cid, atq_mp.clan_week(), k, c)
    on conflict (clan_id, week_start) do update set kills = atq_mp.crew_week.kills + excluded.kills, cash = atq_mp.crew_week.cash + excluded.cash;
  end if;
  return json_build_object('ok', true, 'kills', k, 'cash', c);
end $$;

-- This week's crew board, sorted by 'kills' or 'cash'. Public (guests can look).
create or replace function public.crew_week_board(p_sort text default 'kills', p_limit int default 30)
returns json language sql stable security definer set search_path = atq_mp, public, pg_catalog as $$
  with w as (
    select c.id, c.name, c.tag, coalesce(cw.kills, 0) as kills, coalesce(cw.cash, 0) as cash
    from atq_mp.crew_week cw join atq_mp.clans c on c.id = cw.clan_id
    where cw.week_start = atq_mp.clan_week() and (cw.kills > 0 or cw.cash > 0)
  ), ranked as (
    select *, row_number() over (order by case when p_sort = 'cash' then cash else kills end desc, case when p_sort = 'cash' then kills else cash end desc, name) as rank from w
  ), mine as (select clan_id from atq_mp.clan_members where user_id = auth.uid() limit 1)
  select json_build_object(
    'rows', coalesce((select json_agg(json_build_object('rank', r.rank, 'id', r.id, 'name', r.name, 'tag', r.tag, 'kills', r.kills, 'cash', r.cash, 'me', r.id = (select clan_id from mine)) order by r.rank)
      from ranked r where r.rank <= least(greatest(coalesce(p_limit, 30), 1), 100)), '[]'::json),
    'week_start', atq_mp.clan_week())
$$;
revoke all on function public.crew_week_add(int, int) from public, anon;
grant execute on function public.crew_week_add(int, int) to authenticated;
grant execute on function public.crew_week_board(text, int) to anon, authenticated;
