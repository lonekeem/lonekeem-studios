-- Anonymous, insert-only crash breadcrumbs. No user id, name, or email.
create table if not exists atq_mp.crash_crumbs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  ver text,
  reason text not null,
  mode text,
  wave int,
  qual text,
  heap int,
  heap_total int,
  geo int,
  tex int,
  prog int,
  live_z int,
  dead_z int,
  plat text,
  vw int,
  vh int,
  dpr real,
  pr real,
  sm int
);

comment on table atq_mp.crash_crumbs is 'Anonymous device crash breadcrumbs. No user ids or personal data.';

alter table atq_mp.crash_crumbs enable row level security;

revoke all on table atq_mp.crash_crumbs from public, anon, authenticated;
grant insert on table atq_mp.crash_crumbs to anon, authenticated;

-- Identity sequence must be usable by the roles that insert.
do $$
declare seq regclass;
begin
  select pg_get_serial_sequence('atq_mp.crash_crumbs', 'id')::regclass into seq;
  if seq is not null then
    execute format('grant usage, select on sequence %s to anon, authenticated', seq);
  end if;
end $$;

drop policy if exists crash_crumbs_insert on atq_mp.crash_crumbs;
create policy crash_crumbs_insert on atq_mp.crash_crumbs
  for insert to anon, authenticated
  with check (
    reason in ('play', 'contextlost', 'pagehide', 'pressure', 'boot')
    and (ver is null or char_length(ver) <= 24)
    and (mode is null or char_length(mode) <= 24)
    and (plat is null or plat in ('ios', 'android', 'desktop'))
    and (qual is null or char_length(qual) <= 16)
  );

create or replace function public.atq_crash_crumb(p jsonb)
returns void
language plpgsql
security definer
set search_path = pg_catalog, atq_mp
as $$
declare
  r text;
  plat text;
begin
  if p is null then raise exception 'null crumb'; end if;
  if octet_length(p::text) > 2000 then raise exception 'crumb too big'; end if;
  r := p->>'reason';
  if r not in ('play', 'contextlost', 'pagehide', 'pressure', 'boot') then
    raise exception 'bad reason';
  end if;
  plat := nullif(p->>'plat', '');
  if plat is not null and plat not in ('ios', 'android', 'desktop') then
    raise exception 'bad plat';
  end if;
  insert into atq_mp.crash_crumbs (
    ver, reason, mode, wave, qual, heap, heap_total, geo, tex, prog,
    live_z, dead_z, plat, vw, vh, dpr, pr, sm
  ) values (
    left(p->>'ver', 24),
    r,
    left(p->>'mode', 24),
    nullif(p->>'wave', '')::int,
    left(p->>'qual', 16),
    nullif(p->>'heap', '')::int,
    nullif(p->>'heap_total', '')::int,
    nullif(p->>'geo', '')::int,
    nullif(p->>'tex', '')::int,
    nullif(p->>'prog', '')::int,
    nullif(p->>'live_z', '')::int,
    nullif(p->>'dead_z', '')::int,
    plat,
    nullif(p->>'vw', '')::int,
    nullif(p->>'vh', '')::int,
    nullif(p->>'dpr', '')::float4,
    nullif(p->>'pr', '')::float4,
    nullif(p->>'sm', '')::int
  );
end
$$;

revoke all on function public.atq_crash_crumb(jsonb) from public;
grant execute on function public.atq_crash_crumb(jsonb) to anon, authenticated;

comment on function public.atq_crash_crumb(jsonb) is 'Insert an anonymous crash breadcrumb. No user identity is stored.';
