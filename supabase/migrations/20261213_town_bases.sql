-- AQG-172 Co-op Base Building: each signed-in player's base layout in the online Quiet Falls town (one row per player).
-- Additive only. RLS on, owner-only policies, no direct grants: the game reads / writes through the two security-definer RPCs below,
-- which check auth.uid(), the house id format and the layout size (max 40 pieces, ~24 KB). Other players get a base over the room channel.
create table if not exists atq_mp.town_bases (
  owner uuid primary key references auth.users(id) on delete cascade,
  house text not null,
  layout jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint town_bases_house_fmt check (house ~ '^[A-Za-z0-9_:.-]{1,48}$'),
  constraint town_bases_layout_size check (pg_column_size(layout) < 24000)
);
alter table atq_mp.town_bases enable row level security;
revoke all on atq_mp.town_bases from anon, authenticated, public;
drop policy if exists town_bases_owner_select on atq_mp.town_bases;
create policy town_bases_owner_select on atq_mp.town_bases for select to authenticated using (owner = auth.uid());
drop policy if exists town_bases_owner_write on atq_mp.town_bases;
create policy town_bases_owner_write on atq_mp.town_bases for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());

create or replace function public.my_town_base()
returns json language sql stable security definer set search_path = atq_mp, public, pg_catalog as $$
  select json_build_object('house', b.house, 'layout', b.layout, 'updated_at', b.updated_at)
  from town_bases b where auth.uid() is not null and b.owner = auth.uid()
$$;

create or replace function public.save_my_town_base(p_house text, p_layout jsonb)
returns json language plpgsql volatile security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := auth.uid(); h text := nullif(btrim(coalesce(p_house, '')), '');
begin
  if uid is null then return json_build_object('ok', false, 'error', 'sign in first'); end if;
  if h is null or h !~ '^[A-Za-z0-9_:.-]{1,48}$' then return json_build_object('ok', false, 'error', 'bad house'); end if;
  if p_layout is null or jsonb_typeof(p_layout) <> 'object' then return json_build_object('ok', false, 'error', 'bad layout'); end if;
  if jsonb_typeof(coalesce(p_layout->'p', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_layout->'p', '[]'::jsonb)) > 40 then return json_build_object('ok', false, 'error', 'too many pieces'); end if;
  if pg_column_size(p_layout) >= 24000 then return json_build_object('ok', false, 'error', 'layout too big'); end if;
  insert into town_bases (owner, house, layout, updated_at) values (uid, h, p_layout, now())
  on conflict (owner) do update set house = excluded.house, layout = excluded.layout, updated_at = excluded.updated_at;
  return json_build_object('ok', true);
end $$;

create or replace function public.clear_my_town_base()
returns json language plpgsql volatile security definer set search_path = atq_mp, public, pg_catalog as $$
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'sign in first'); end if;
  delete from town_bases where owner = auth.uid();
  return json_build_object('ok', true);
end $$;

revoke all on function public.my_town_base(), public.save_my_town_base(text, jsonb), public.clear_my_town_base() from public, anon;
grant execute on function public.my_town_base(), public.save_my_town_base(text, jsonb), public.clear_my_town_base() to authenticated;
