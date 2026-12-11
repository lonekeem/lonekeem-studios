-- AQG-144: endless Survival waves on the worldwide board.
-- Only lb_submit's sanity caps change: no wave ceiling (was 300) and a kills check that grows with the wave
-- (the old one rejected every honest run past about wave 23). Pace checks, rate limits and identity checks are unchanged.
-- Same signature, so existing grants stay in place.
create or replace function public.lb_submit(p_guest uuid, p_secret text, p_name text, p_kills int, p_wave int, p_hs int, p_secs int)
returns json language plpgsql security definer set search_path = atq_mp, extensions, public as $$
declare uid uuid := auth.uid(); v_pid uuid; v_kind text; v_avatar text; v_name text; r atq_mp.leaderboard; meta jsonb;
begin
  -- sanity caps (a wave takes real time; kills per run scale with waves; headshots <= kills)
  -- AQG-144: Survival is endless, so no top wave. Wave N needs 5 + 3N zombies (x1.3 at night), so kills grow with the square
  -- of the wave; the old flat caps (wave 300, 10,000 kills, 30 + 40/wave) rejected every real run past about wave 23.
  p_wave := greatest(0, least(coalesce(p_wave,0), 1000000));
  p_kills := greatest(0, least(coalesce(p_kills,0), 2000000000));
  p_hs := greatest(0, least(coalesce(p_hs,0), p_kills));
  p_secs := greatest(0, coalesce(p_secs,0));
  if p_kills::bigint > 200 + 3::bigint * (p_wave + 1) * (p_wave + 6) then raise exception 'rejected: kills' using errcode = '22023'; end if;
  if p_kills > 10 + p_secs * 4 then raise exception 'rejected: pace' using errcode = '22023'; end if;
  if p_wave > 1 + p_secs / 8 then raise exception 'rejected: pace' using errcode = '22023'; end if;
  if uid is not null then
    v_pid := uid; v_kind := 'google';
    select raw_user_meta_data into meta from auth.users where id = uid;
    v_name := atq_mp.lb_clean_name(coalesce(nullif(p_name,''), meta->>'full_name', meta->>'name'));
    v_avatar := coalesce(meta->>'avatar_url', meta->>'picture'); if v_avatar !~ '^https://' then v_avatar := null; end if;
  else
    if p_guest is null or p_secret is null or length(p_secret) < 16 or length(p_secret) > 128 then raise exception 'rejected: guest id' using errcode = '22023'; end if;
    v_pid := p_guest; v_kind := 'guest'; v_name := atq_mp.lb_clean_name(p_name); v_avatar := null;
  end if;
  select * into r from leaderboard where pid = v_pid for update;
  if found then
    if r.kind = 'guest' and (v_kind <> 'guest' or r.secret_hash <> encode(digest(p_secret, 'sha256'), 'hex')) then raise exception 'rejected: not yours' using errcode = '42501'; end if;
    if r.last_submit > now() - interval '15 seconds' then raise exception 'rejected: too fast' using errcode = '22023'; end if;
    if r.hour_start > now() - interval '1 hour' and r.hour_count >= 60 then raise exception 'rejected: hourly limit' using errcode = '22023'; end if;
    update leaderboard set name = v_name, avatar = v_avatar, best_wave = greatest(best_wave, p_wave), best_kills = greatest(best_kills, p_kills),
      total_kills = least(total_kills + p_kills, 2000000000), total_hs = least(total_hs + p_hs, 2000000000), runs = runs + 1, last_submit = now(),
      hour_start = case when hour_start > now() - interval '1 hour' then hour_start else now() end,
      hour_count = case when hour_start > now() - interval '1 hour' then hour_count + 1 else 1 end, updated_at = now()
      where pid = v_pid returning * into r;
  else
    if (select count(*) from leaderboard where created_at > now() - interval '1 minute') > 60 then raise exception 'rejected: busy' using errcode = '22023'; end if;
    insert into leaderboard (pid, kind, secret_hash, name, avatar, best_wave, best_kills, total_kills, total_hs, runs, last_submit, hour_start, hour_count)
      values (v_pid, v_kind, case when v_kind = 'guest' then encode(digest(p_secret, 'sha256'), 'hex') end, v_name, v_avatar, p_wave, p_kills, p_kills, p_hs, 1, now(), now(), 1)
      returning * into r;
  end if;
  return json_build_object('name', r.name, 'avatar', r.avatar, 'best_wave', r.best_wave, 'best_kills', r.best_kills, 'total_kills', r.total_kills, 'total_hs', r.total_hs, 'runs', r.runs,
    'rank', (select count(*) + 1 from leaderboard o where o.best_wave > r.best_wave or (o.best_wave = r.best_wave and o.total_kills > r.total_kills)));
end $$;
