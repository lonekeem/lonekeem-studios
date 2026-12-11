-- AQG-119: Admin "Players & Testers" roster.
-- Every copy of After the Quiet sends ONE small check-in per app launch (and when the Google account on it changes).
-- No email, no IP, no location: a random install id (the same id the guest leaderboard already uses), the in-game name,
-- platform (android / ios / web), app version and build channel. Only Keem's admin account can read the list or flip Tester.
create table if not exists atq_mp.app_installs (
  device_id uuid primary key,                         -- random per install ('atq.guest' id in localStorage)
  secret_hash text not null,                          -- sha256 of the install's random secret, so nobody can overwrite another install
  user_id uuid references auth.users on delete set null,  -- the Google account last used on this install (null = guest)
  name text,
  platform text not null default 'web' check (platform in ('android','ios','web')),
  app_version text,
  build_channel text not null default 'web' check (build_channel in ('debug','release','web','dev')),
  auto_tester boolean not null default false,         -- debug (test) APK, ?tester=1 link, or local dev build
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  sessions_count integer not null default 1
);
create index if not exists app_installs_user on atq_mp.app_installs(user_id);
create index if not exists app_installs_seen on atq_mp.app_installs(last_seen_at desc);

-- Tester flag Keem sets by hand. Keyed by the roster row id: the Google user id for signed-in players, the install id for guests.
create table if not exists atq_mp.tester_flags (
  subject_id uuid primary key,
  is_tester boolean not null,
  set_by uuid references auth.users on delete set null,
  set_at timestamptz not null default now()
);

alter table atq_mp.app_installs enable row level security;
alter table atq_mp.tester_flags enable row level security;
-- No policies on purpose: the tables are only reachable through the SECURITY DEFINER functions below.
revoke all on atq_mp.app_installs from anon, authenticated;
revoke all on atq_mp.tester_flags from anon, authenticated;

-- Check-in from the app. Anyone may call it (guests too), but it only ever touches the caller's own install row.
create or replace function public.atq_app_ping(p_device uuid, p_secret text, p_platform text, p_version text, p_channel text, p_tester boolean, p_name text)
returns json language plpgsql security definer set search_path = atq_mp, extensions, public, pg_catalog as $$
declare uid uuid := auth.uid(); r atq_mp.app_installs; h text; plat text; chan text; ver text; nm text;
begin
  if p_device is null or p_secret is null or length(p_secret) < 16 or length(p_secret) > 128 then raise exception 'rejected: install id' using errcode = '22023'; end if;
  h := encode(digest(p_secret, 'sha256'), 'hex');
  plat := lower(coalesce(p_platform, 'web')); if plat not in ('android','ios','web') then plat := 'web'; end if;
  chan := lower(coalesce(p_channel, 'web')); if chan not in ('debug','release','web','dev') then chan := 'web'; end if;
  ver := nullif(left(regexp_replace(coalesce(p_version, ''), '[^0-9A-Za-z.\-]', '', 'g'), 24), '');
  nm := case when nullif(btrim(coalesce(p_name, '')), '') is null then null else atq_mp.lb_clean_name(p_name) end;
  select * into r from atq_mp.app_installs where device_id = p_device for update;
  if found then
    if r.secret_hash <> h then raise exception 'rejected: not yours' using errcode = '42501'; end if;
    -- quiet: a relaunch within 2 minutes on the same account changes nothing (no spammy writes)
    if r.last_seen_at > now() - interval '2 minutes' and r.user_id is not distinct from coalesce(uid, r.user_id) and r.app_version is not distinct from ver then
      return json_build_object('ok', true, 'quiet', true);
    end if;
    update atq_mp.app_installs set
      user_id = coalesce(uid, user_id), name = coalesce(nm, name), platform = plat, app_version = coalesce(ver, app_version), build_channel = chan,
      auto_tester = coalesce(p_tester, false),
      sessions_count = least(sessions_count + case when last_seen_at < now() - interval '30 minutes' then 1 else 0 end, 1000000000),
      last_seen_at = now()
      where device_id = p_device;
  else
    if (select count(*) from atq_mp.app_installs where first_seen_at > now() - interval '1 minute') > 120 then raise exception 'rejected: busy' using errcode = '22023'; end if;
    insert into atq_mp.app_installs (device_id, secret_hash, user_id, name, platform, app_version, build_channel, auto_tester)
      values (p_device, h, uid, nm, plat, ver, chan, coalesce(p_tester, false));
  end if;
  return json_build_object('ok', true);
end $$;
revoke all on function public.atq_app_ping(uuid, text, text, text, text, boolean, text) from public;
grant execute on function public.atq_app_ping(uuid, text, text, text, text, boolean, text) to anon, authenticated;

-- One row per person: signed-in players are grouped by Google account (all their devices), guests by install.
-- Players from before the check-in existed (Google accounts, guest leaderboard entries) are listed too.
create or replace function atq_mp.roster_rows() returns table (
  id uuid, user_id uuid, name text, role text, kind text, platform text, platforms text[], app_version text, build_channel text,
  auto_tester boolean, tester_flag boolean, is_tester boolean, first_seen timestamptz, last_seen timestamptz, sessions bigint, devices bigint)
language sql stable security definer set search_path = atq_mp, pg_catalog as $$
  with i as (select coalesce(a.user_id, a.device_id) k, a.* from app_installs a),
  agg as (
    select k, (array_agg(user_id) filter (where user_id is not null))[1] uid,
      (array_agg(name order by last_seen_at desc) filter (where name is not null))[1] iname,
      (array_agg(platform order by last_seen_at desc))[1] plat, array_agg(distinct platform) plats,
      (array_agg(app_version order by last_seen_at desc) filter (where app_version is not null))[1] ver,
      (array_agg(build_channel order by last_seen_at desc))[1] chan,
      bool_or(auto_tester) auto_t, min(first_seen_at) fs, max(last_seen_at) ls, sum(sessions_count)::bigint ses, count(*)::bigint devs
    from i group by k),
  acc as (
    select p.user_id k, p.user_id uid, null::text iname, null::text plat, '{}'::text[] plats, null::text ver, null::text chan, false auto_t,
      p.created_at fs, coalesce(greatest(u.last_sign_in_at, (select max(l.last_submit) from leaderboard l where l.pid = p.user_id)), p.created_at) ls,
      0::bigint ses, 0::bigint devs
    from profiles p join auth.users u on u.id = p.user_id
    where not exists (select 1 from agg where agg.k = p.user_id)),
  lg as (
    select l.pid k, null::uuid uid, l.name iname, null::text plat, '{}'::text[] plats, null::text ver, null::text chan, false auto_t,
      l.created_at fs, greatest(l.last_submit, l.updated_at) ls, coalesce(l.runs, 0)::bigint ses, 0::bigint devs
    from leaderboard l
    where l.kind = 'guest' and not exists (select 1 from app_installs a where a.device_id = l.pid)),
  allr as (select * from agg union all select * from acc union all select * from lg)
  select r.k, r.uid,
    coalesce(case when r.uid is not null then (select display_name from profiles where user_id = r.uid) end, r.iname, 'Survivor'),
    case when r.uid is null then 'guest' else role_of(r.uid) end,
    case when r.uid is not null then 'google' else 'guest' end,
    r.plat, r.plats, r.ver, r.chan, r.auto_t, tf.is_tester,
    coalesce(tf.is_tester, r.auto_t, false), r.fs, r.ls, r.ses, r.devs
  from allr r left join tester_flags tf on tf.subject_id = r.k
$$;
revoke all on function atq_mp.roster_rows() from public, anon, authenticated;

-- Admin only: the whole list + summary counts.
create or replace function public.atq_admin_roster() returns json
language plpgsql stable security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid;
begin
  uid := atq_mp.need_admin();
  return (
    with r as (select * from atq_mp.roster_rows())
    select json_build_object(
      'summary', json_build_object(
        'total', (select count(*) from r),
        'testers', (select count(*) from r where is_tester),
        'regular', (select count(*) from r where not is_tester),
        'active24', (select count(*) from r where last_seen > now() - interval '24 hours'),
        'active7', (select count(*) from r where last_seen > now() - interval '7 days'),
        'signed_in', (select count(*) from r where kind = 'google'),
        'android', (select count(*) from r where 'android' = any(platforms)),
        'ios', (select count(*) from r where 'ios' = any(platforms)),
        'web', (select count(*) from r where 'web' = any(platforms))),
      'rows', coalesce((select json_agg(json_build_object(
        'id', id, 'user_id', user_id, 'name', name, 'role', role, 'kind', kind, 'platform', platform, 'platforms', platforms,
        'app_version', app_version, 'channel', build_channel, 'auto_tester', auto_tester, 'tester_flag', tester_flag,
        'is_tester', is_tester, 'first_seen', first_seen, 'last_seen', last_seen, 'sessions', sessions, 'devices', devices)
        order by last_seen desc nulls last) from r), '[]'::json),
      'at', now()));
  end $$;
revoke all on function public.atq_admin_roster() from public, anon;
grant execute on function public.atq_admin_roster() to authenticated;

-- Admin only: mark / unmark a tester (p_tester null = go back to the automatic rule).
create or replace function public.atq_admin_set_tester(p_id uuid, p_tester boolean) returns json
language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; tu uuid; res json;
begin
  uid := atq_mp.need_admin();
  if p_id is null or not exists (select 1 from atq_mp.roster_rows() r where r.id = p_id) then raise exception 'rejected: no player' using errcode = 'P0002'; end if;
  if p_tester is null then delete from atq_mp.tester_flags where subject_id = p_id;
  else insert into atq_mp.tester_flags (subject_id, is_tester, set_by, set_at) values (p_id, p_tester, uid, now())
    on conflict (subject_id) do update set is_tester = excluded.is_tester, set_by = uid, set_at = now();
  end if;
  tu := case when exists (select 1 from auth.users where id = p_id) then p_id end;
  perform atq_mp.audit(case when p_tester then 'tester_on' when p_tester = false then 'tester_off' else 'tester_auto' end, tu, 'tester', p_id, '{}'::jsonb);
  select json_build_object('id', r.id, 'is_tester', r.is_tester, 'tester_flag', r.tester_flag, 'auto_tester', r.auto_tester) into res from atq_mp.roster_rows() r where r.id = p_id;
  return res;
end $$;
revoke all on function public.atq_admin_set_tester(uuid, boolean) from public, anon;
grant execute on function public.atq_admin_set_tester(uuid, boolean) to authenticated;
