-- AQG-126 Auto-Mod chat filter + auto-kick, Staff report alerts, staff check badges on leaderboards.
-- Additive: new columns on atq_mp.reports, new helper functions, mp_chat_send no longer rejects with an error
-- for flagged language (it blocks, logs an Auto-Mod report and may auto-kick, and returns {blocked:true}).

alter table atq_mp.reports add column if not exists source text not null default 'player';
alter table atq_mp.reports add column if not exists severity text;
alter table atq_mp.reports add column if not exists auto_kicked boolean not null default false;
alter table atq_mp.reports add column if not exists room text;
alter table atq_mp.reports add column if not exists flagged_text text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'reports_source_check') then
    alter table atq_mp.reports add constraint reports_source_check check (source in ('player','automod'));
  end if;
end $$;
create index if not exists reports_automod_idx on atq_mp.reports (target_user, created_at desc) where source = 'automod';

-- ---------- filter (mirror of src/mp/filter.js) ----------
create or replace function atq_mp.chat_tokens(t text) returns text[]
language plpgsql immutable set search_path = pg_catalog as $$
declare s text; raw text[]; o text[] := '{}'; i int := 1; j int; w text; n int;
begin
  s := lower(coalesce(t, ''));
  s := regexp_replace(normalize(s, NFKD), '[\u0300-\u036f]', '', 'g');
  s := translate(s, '01!|34@5$7+89', 'oiiieaassttbg');
  s := regexp_replace(s, '([a-z])[*._''`~^-]+(?=[a-z])', '\1', 'g');
  raw := array_remove(regexp_split_to_array(s, '[^a-z]+'), '');
  n := coalesce(array_length(raw, 1), 0);
  while i <= n loop
    if length(raw[i]) = 1 then
      j := i; w := '';
      while j <= n and length(raw[j]) = 1 loop w := w || raw[j]; j := j + 1; end loop;
      if length(w) >= 3 then o := o || w; i := j; continue; end if;
    end if;
    o := o || raw[i]; i := i + 1;
  end loop;
  return o;
end $$;

create or replace function atq_mp.chat_word_hit(words text[], tok text) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select exists (
    select 1 from unnest(array['','s','es','z','er','ers','ed','ing','in','head','heads','face']) sf
    where (sf = '' or right(tok, length(sf)) = sf)
      and length(tok) - length(sf) >= 2
      and left(tok, length(tok) - length(sf)) = any (words)
  )
$$;

create or replace function atq_mp.chat_severity(t text) returns text
language plpgsql immutable set search_path = atq_mp, pg_catalog as $$
declare toks text[]; tok text; v text; sev text; joined text; p text;
  sevw text[] := array['nigger','nigga','niggah','nigguh','niga','faggot','fagot','fag','kike','chink','spic','wetback','tranny','gook','raghead','towelhead','beaner','coon','darkie','rape','raped','rapes','raping','rapist','pedo','pedophile','paedo','paedophile','molest','molester','blowjob','porn','porno','cum','jizz','nazi','hitler','kkk','swastika','heil','kys','killyourself','killurself','kysnow']::text[];
  phr text[] := array['kill yourself','kill urself','kill ur self','kill your self','kill yourselves','hang yourself','hang urself','neck yourself','neck urself','hope you die','hope u die','slit your wrists','slit ur wrists','unalive yourself','go die in a hole','heil hitler','white power']::text[];
  warnw text[] := array['fuck','fck','fuk','fuq','fucker','fucking','fuckin','motherfucker','mofo','stfu','gtfo','shit','sht','shitty','bullshit','horseshit','shithead','bitch','btch','biatch','asshole','ass','dumbass','jackass','arse','cunt','dick','dickhead','cock','cocksucker','pussy','whore','slut','bastard','twat','wank','wanker','prick','douche','douchebag','retard','retarded','tard','dildo','tits','titties','boobs','penis','vagina','horny','nsfw','onlyfans']::text[];
begin
  toks := atq_mp.chat_tokens(t);
  if coalesce(array_length(toks, 1), 0) = 0 then return null; end if;
  foreach tok in array toks loop
    foreach v in array array[tok, regexp_replace(tok, '(.)\1{2,}', '\1\1', 'g'), regexp_replace(tok, '(.)\1{2,}', '\1', 'g')] loop
      if atq_mp.chat_word_hit(sevw, v) then return 'severe'; end if;
      if sev is null and atq_mp.chat_word_hit(warnw, v) then sev := 'warn'; end if;
    end loop;
  end loop;
  joined := ' ' || array_to_string(toks, ' ') || ' ';
  foreach p in array phr loop
    if position(' ' || p || ' ' in joined) > 0 then return 'severe'; end if;
  end loop;
  return sev;
end $$;

-- Block + log + (maybe) auto-kick. Only called from inside mp_chat_send / mp_chat_flag (never directly by clients).
create or replace function atq_mp.automod_flag(p_uid uuid, p_room text, p_text text, p_sev text) returns json
language plpgsql security definer set search_path = atq_mp, pg_catalog as $$
declare strikes int; kicked boolean; rid uuid; staff boolean; recent int; rm text;
begin
  rm := nullif(left(btrim(coalesce(p_room, '')), 40), '');
  staff := role_of(p_uid) in ('admin','moderator');
  select count(*)::int into strikes from reports
    where source = 'automod' and target_user = p_uid and created_at > now() - interval '2 hours';
  strikes := strikes + 1;
  kicked := (not staff) and (p_sev = 'severe' or strikes >= 2);
  select count(*)::int into recent from reports
    where source = 'automod' and target_user = p_uid and created_at > now() - interval '10 minutes';
  if recent < 8 then
    insert into reports (reporter_id, target_type, target_user, reason, detail, source, severity, auto_kicked, room, flagged_text)
      values (p_uid, 'chat', p_uid,
        case when p_sev = 'severe' then 'Auto-Mod: severe language' else 'Auto-Mod: inappropriate language' end,
        'strike ' || strikes, 'automod', p_sev, kicked, rm, left(coalesce(p_text, ''), 80))
      returning id into rid;
  end if;
  if kicked then
    insert into kicks (user_id, room, reason, kicked_by) values (p_uid, rm, 'Removed for inappropriate chat', p_uid);
    insert into mod_audit (actor_id, action, target_user, target_type, target_id, detail)
      values (p_uid, 'automod_kick', p_uid, 'chat', rid,
        jsonb_build_object('room', rm, 'severity', p_sev, 'strikes', strikes, 'text', left(coalesce(p_text, ''), 80)));
  end if;
  return json_build_object('blocked', true, 'severity', p_sev, 'strikes', strikes, 'kicked', kicked, 'report_id', rid,
    'notice', case when kicked then 'Removed for inappropriate chat' else 'That message is not allowed' end);
end $$;
revoke all on function atq_mp.automod_flag(uuid, text, text, text) from public, anon, authenticated;

create or replace function public.mp_chat_send(p_room text, p_text text, p_name text default null)
returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; room text; body text; nm text; id uuid; sev text;
begin
  uid := atq_mp.need_user();
  if atq_mp.is_banned(uid) then raise exception 'rejected: banned' using errcode = '42501'; end if;
  if atq_mp.is_muted(uid) then raise exception 'rejected: muted' using errcode = '42501'; end if;
  room := left(btrim(coalesce(p_room, '')), 40);
  if room = '' or room !~ '^[A-Za-z0-9._-]+$' then raise exception 'rejected: room' using errcode = '22023'; end if;
  if room in ('lobby','atq-world-lobby') or room like 'atq-world-%' then
    raise exception 'rejected: room' using errcode = '22023';
  end if;
  body := left(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), 80);
  if body = '' then raise exception 'rejected: empty' using errcode = '22023'; end if;
  sev := atq_mp.chat_severity(body);
  if sev is not null then return atq_mp.automod_flag(uid, room, body, sev); end if;
  if (select count(*) from chat_messages where user_id = uid and created_at > now() - interval '10 seconds') >= 5 then
    raise exception 'rejected: too fast' using errcode = '22023';
  end if;
  nm := left(coalesce(nullif(btrim(p_name), ''), (select display_name from profiles where user_id = uid), 'Survivor'), 16);
  if atq_mp.clan_is_bad(nm) then nm := 'Survivor'; end if;
  insert into chat_messages (room, user_id, name, body) values (room, uid, nm, body) returning chat_messages.id into id;
  return json_build_object('id', id, 'room', room, 'user_id', uid, 'name', nm, 'text', body, 'at', now(),
    'role', (select role from user_roles where user_id = uid and role in ('admin','moderator')));
end $$;

-- Same gate for chat that never persists (lobby-style rooms): the server re-checks the text itself,
-- so a client can only flag what really is flagged.
create or replace function public.mp_chat_flag(p_room text, p_text text)
returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; body text; sev text;
begin
  uid := atq_mp.need_user();
  body := left(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), 80);
  sev := atq_mp.chat_severity(body);
  if sev is null then return json_build_object('blocked', false); end if;
  return atq_mp.automod_flag(uid, p_room, body, sev);
end $$;

-- ---------- staff report list (adds Auto-Mod fields; resolved banner queues stay closed) ----------
create or replace function public.mp_mod_reports(p_status text default 'open', p_limit int default 50)
returns json language plpgsql stable security definer set search_path = atq_mp, public, pg_catalog as $$
declare st text; lim int;
begin
  perform atq_mp.need_staff();
  st := lower(coalesce(nullif(p_status, ''), 'open'));
  if st not in ('open','resolved','dismissed','all') then st := 'open'; end if;
  lim := least(greatest(coalesce(p_limit, 50), 1), 100);
  return coalesce((
    select json_agg(q.row_json order by q.at desc)
    from (
      select * from (
        select json_build_object(
          'id', r.id, 'type', r.target_type, 'reason', r.reason, 'detail', r.detail, 'status', r.status, 'at', r.created_at,
          'source', case when r.source = 'automod' then 'automod' else 'reports' end,
          'automod', r.source = 'automod', 'severity', r.severity, 'auto_kicked', r.auto_kicked,
          'room', r.room, 'flagged_text', r.flagged_text,
          'reporter_id', case when r.source = 'automod' then null else r.reporter_id end,
          'reporter', case when r.source = 'automod' then 'Auto-Mod' else coalesce((select display_name from profiles where user_id = r.reporter_id), 'Player') end,
          'target_user', r.target_user,
          'target_name', coalesce((select display_name from profiles where user_id = r.target_user), null),
          'target_role', atq_mp.role_of(r.target_user),
          'target_muted', atq_mp.is_muted(r.target_user), 'target_banned', atq_mp.is_banned(r.target_user),
          'target_chat', r.target_chat,
          'chat', (select json_build_object('id', m.id, 'text', m.body, 'name', m.name, 'deleted', m.deleted_at is not null) from chat_messages m where m.id = r.target_chat),
          'target_clan', r.target_clan,
          'clan', (select json_build_object('id', c.id, 'name', c.name, 'tag', c.tag, 'banner_hidden', c.banner_hidden, 'banner_reports', c.banner_reports) from clans c where c.id = r.target_clan)
        ) as row_json, r.created_at as at
        from reports r
        where (st = 'all' or r.status = st)
        union all
        select json_build_object(
          'id', c.id, 'type', 'banner', 'reason', 'banner',
          'detail', (count(*)::text || ' banner report' || case when count(*) = 1 then '' else 's' end),
          'status', 'open', 'at', max(br.created_at), 'source', 'clan_banner_reports', 'automod', false,
          'reporter_id', null, 'reporter', count(*)::text || ' player' || case when count(*) = 1 then '' else 's' end,
          'target_user', c.leader_id, 'target_name', c.name, 'target_role', atq_mp.role_of(c.leader_id),
          'target_chat', null, 'chat', null, 'target_clan', c.id,
          'clan', json_build_object('id', c.id, 'name', c.name, 'tag', c.tag, 'banner_hidden', c.banner_hidden, 'banner_reports', c.banner_reports)
        ), max(br.created_at)
        from clan_banner_reports br
        join clans c on c.id = br.clan_id
        where st in ('open','all') and atq_mp.banner_queue_open(c.id)
        group by c.id
      ) u
      order by u.at desc
      limit lim
    ) q
  ), '[]'::json);
end $$;

create or replace function atq_mp.banner_queue_open(p_clan uuid) returns boolean
language sql stable security definer set search_path = atq_mp, pg_catalog as $$
  select exists (select 1 from clan_banner_reports where clan_id = p_clan)
    and not exists (
      select 1 from reports r2
      where r2.target_type = 'banner' and r2.target_clan = p_clan
        and (r2.status = 'open' or r2.resolved_at >= (select max(created_at) from clan_banner_reports where clan_id = p_clan))
    )
$$;

-- Badge counts for the Staff tab + new-report banner (staff only).
create or replace function public.mp_mod_report_count()
returns json language plpgsql stable security definer set search_path = atq_mp, public, pg_catalog as $$
declare n int; a int; b int; last_at timestamptz; last_id uuid; last_auto boolean; last_name text;
begin
  perform atq_mp.need_staff();
  select count(*)::int, count(*) filter (where source = 'automod')::int into n, a from reports where status = 'open';
  select count(distinct clan_id)::int into b from clan_banner_reports br where atq_mp.banner_queue_open(br.clan_id);
  select r.created_at, r.id, r.source = 'automod', (select display_name from profiles where user_id = r.target_user)
    into last_at, last_id, last_auto, last_name
    from reports r where r.status = 'open' order by r.created_at desc limit 1;
  return json_build_object('open', n + b, 'automod', a, 'player', n - a + b, 'latest_at', last_at, 'latest_id', last_id,
    'latest_automod', coalesce(last_auto, false), 'latest_name', last_name);
end $$;

-- ---------- red / blue checks on the public leaderboards ----------
create or replace function public.lb_top(p_sort text default 'wave', p_limit int default 50, p_me uuid default null)
returns json language sql stable security definer set search_path = atq_mp, public as $$
  with ranked as (
    select pid, name, avatar, kind, best_wave, best_kills, total_kills, total_hs, runs,
      row_number() over (order by case p_sort when 'kills' then total_kills when 'hs' then total_hs else best_wave end desc,
                                  case p_sort when 'wave' then total_kills else best_wave end desc, created_at) as rank
    from leaderboard where runs > 0)
  select json_build_object(
    'rows', coalesce((select json_agg(json_build_object('rank', rank, 'name', name, 'avatar', avatar, 'kind', kind, 'best_wave', best_wave, 'best_kills', best_kills, 'total_kills', total_kills, 'total_hs', total_hs, 'me', pid = coalesce(auth.uid(), p_me),
                        'staff', (select ur.role from user_roles ur where ur.user_id = ranked.pid and ur.role in ('admin','moderator'))) order by rank)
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
                        'staff', (select ur.role from user_roles ur where ur.user_id = ranked.pid and ur.role in ('admin','moderator'))) order by rank)
                      from ranked where rank <= least(greatest(coalesce(p_limit, 100), 1), 100)), '[]'::json),
    'me', (select json_build_object('rank', rank, 'name', name, 'avatar', avatar, 'total_kills', total_kills, 'total_hs', total_hs) from ranked where pid = coalesce(auth.uid(), p_me)),
    'players', (select count(*) from ranked))
$$;

grant execute on function public.mp_chat_flag(text, text) to authenticated;
grant execute on function public.mp_mod_report_count() to authenticated;
