-- AQG-134 After the Quiet: a player must be career Level 10 (Survivor) to CREATE (buy) a clan. JOINING a clan stays open at any level.
-- Additive: one helper + one extra guard inside public.clan_create (body otherwise identical to the live function). No tables or rows are touched,
-- existing clans/members are unaffected, clan_join / invite accept / request flows are not changed.
-- The level comes from atq_mp.career_ranks (filled by public.lb_rank_submit; the client syncs its rank right before calling clan_create).
create or replace function atq_mp.clan_create_min_lv() returns int
language sql immutable set search_path = pg_catalog as $$ select 10 $$;

create or replace function public.clan_create(p_name text, p_tag text, p_banner jsonb default '{}'::jsonb, p_join text default 'request')
returns json language plpgsql security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid; nm text; tg text; bn jsonb; jm text; c clans; price int; new_cash int; mylv int;
begin
  uid := atq_mp.clan_need_auth();
  nm := atq_mp.clan_clean_name(p_name); tg := atq_mp.clan_clean_tag(p_tag); bn := atq_mp.clan_clean_banner(p_banner);
  jm := case when p_join = 'invite' then 'invite' else 'request' end;
  if exists (select 1 from clan_members where user_id = uid) then raise exception 'rejected: already in a clan' using errcode = '22023'; end if;
  select lv into mylv from career_ranks where pid = uid;
  if coalesce(mylv, 1) < atq_mp.clan_create_min_lv() then raise exception 'rejected: level 10 needed to create a clan' using errcode = '22023'; end if;
  if (select count(*) from clan_create_log where user_id = uid and created_at > now() - interval '1 day') >= 3 then
    raise exception 'rejected: create limit' using errcode = '22023';
  end if;
  if exists (select 1 from clans where lower(name) = lower(nm)) then raise exception 'rejected: name taken' using errcode = '23505'; end if;
  if exists (select 1 from clans where upper(tag) = tg) then raise exception 'rejected: tag taken' using errcode = '23505'; end if;
  -- Charge only after every check passes. Any exception after this rolls the debit back.
  price := atq_mp.clan_create_price();
  new_cash := atq_mp.debit_save_cash(uid, price, 'clan_create');
  insert into clans (name, tag, banner, join_mode, leader_id, member_count) values (nm, tg, bn, jm, uid, 0) returning * into c;
  insert into clan_members (clan_id, user_id, role) values (c.id, uid, 'leader');
  insert into clan_create_log (user_id) values (uid);
  select * into c from clans where id = c.id;
  return json_build_object('clan', atq_mp.clan_public_row(c), 'members', atq_mp.clan_members_json(c.id), 'role', 'leader', 'cash', new_cash, 'price', price);
end $$;

revoke all on function public.clan_create(text,text,jsonb,text) from public, anon;
grant execute on function public.clan_create(text,text,jsonb,text) to authenticated;
