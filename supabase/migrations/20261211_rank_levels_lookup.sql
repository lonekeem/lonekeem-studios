-- AQG-134 After the Quiet: let everyone see each other's career level (friends list, clan members, player cards).
-- Additive, read-only: public.rank_levels(uuid[]) returns { "<user id>": level } for the Google ids asked about (max 100 per call).
-- A level is already public (boards, lobby, nametags). Nothing else about career_ranks is exposed; the table itself stays closed (RLS, no grants).
create or replace function public.rank_levels(p_uids uuid[])
returns json language sql stable security definer set search_path = atq_mp, public as $$
  select coalesce(json_object_agg(c.pid::text, c.lv), '{}'::json)
  from atq_mp.career_ranks c
  where c.kind = 'google' and c.pid = any(p_uids[1:100])
$$;
revoke all on function public.rank_levels(uuid[]) from public;
grant execute on function public.rank_levels(uuid[]) to anon, authenticated;
