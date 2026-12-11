-- AQG-134 After the Quiet: career rank level cap raised from 99 to 1000 (Legend tiers up to Apex Legend, Lv 1000).
-- Additive: only the CHECK on atq_mp.career_ranks.lv and the clamp inside public.lb_rank_submit change. No rows are touched or inserted;
-- existing levels (1..99) stay valid, the function body is otherwise identical to 20261211_career_ranks.sql (rate limit, identity, only-ever-goes-up).
alter table atq_mp.career_ranks drop constraint if exists career_ranks_lv_check;
alter table atq_mp.career_ranks add constraint career_ranks_lv_check check (lv between 1 and 1000);

create or replace function public.lb_rank_submit(p_guest uuid, p_secret text, p_lv int, p_xp bigint)
returns json language plpgsql security definer set search_path = atq_mp, extensions, public as $$
declare uid uuid := auth.uid(); v_pid uuid; v_kind text; r atq_mp.career_ranks;
begin
  p_lv := greatest(1, least(coalesce(p_lv, 1), 1000));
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

revoke all on function public.lb_rank_submit(uuid, text, int, bigint) from public;
grant execute on function public.lb_rank_submit(uuid, text, int, bigint) to anon, authenticated;
