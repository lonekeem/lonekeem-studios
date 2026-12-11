-- AQG-157 After the Quiet: creating a clan costs $10,000 in-game cash (was $2,500). Keem: "clan should be sale for like like ten thousand".
-- Only atq_mp.clan_create_price() changes; public.clan_create (level-10 guard version) and public.clan_prices() read it, so both follow.
-- Joining stays free. Existing clans are not charged. No tables or rows are touched.
-- Clan tags: new tags in the app are 2-3 letters/numbers, but the server keeps accepting 2-5 (atq_mp.clan_clean_tag, clans_tag_len 2..5)
-- so older app versions and any existing 4-5 char tags keep working.

create or replace function atq_mp.clan_create_price() returns int
language sql immutable set search_path = pg_catalog as $$
  -- AQG-157: $10,000 (was $2,500).
  select 10000
$$;
