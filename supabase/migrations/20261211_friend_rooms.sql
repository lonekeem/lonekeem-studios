-- 1-Tap Join Friend: which online Quiet Falls room each signed-in player is in, readable ONLY by their accepted friends
-- (atq_mp.friendships, AQG-123). Additive only: one tiny table + two RPCs. Rows are touched every ~60 s while the player is in a room
-- and cleared on a normal exit; anything older than 3 minutes is treated as "not in a room" (phone closed / lost signal).
create table if not exists atq_mp.friend_rooms (
  user_id uuid primary key references auth.users(id) on delete cascade,
  room text not null,
  mission text,
  updated_at timestamptz not null default now(),
  constraint friend_rooms_room_fmt check (room ~ '^(w-[a-z0-9]{1,16}|code-[0-9]{4})$'),
  constraint friend_rooms_mission_fmt check (mission is null or mission ~ '^[A-Za-z0-9_-]{1,32}$')
);
alter table atq_mp.friend_rooms enable row level security;
revoke all on atq_mp.friend_rooms from anon, authenticated, public;

-- set (or clear with null) my current room. Test rooms (w-test-*) and anything malformed are never stored.
create or replace function public.set_my_room(p_room text, p_mission text default null)
returns json language plpgsql volatile security definer set search_path = atq_mp, public, pg_catalog as $$
declare uid uuid := auth.uid(); r text := nullif(btrim(coalesce(p_room, '')), ''); mi text := nullif(btrim(coalesce(p_mission, '')), '');
begin
  if uid is null then return json_build_object('ok', false, 'error', 'sign in first'); end if;
  if r is null or r ~ '^w-test' or r !~ '^(w-[a-z0-9]{1,16}|code-[0-9]{4})$' then
    delete from friend_rooms where user_id = uid;
    return json_build_object('ok', true, 'room', null);
  end if;
  if mi is not null and mi !~ '^[A-Za-z0-9_-]{1,32}$' then mi := null; end if;
  insert into friend_rooms (user_id, room, mission, updated_at) values (uid, r, mi, now())
  on conflict (user_id) do update set room = excluded.room, mission = excluded.mission, updated_at = excluded.updated_at
  where friend_rooms.room is distinct from excluded.room or friend_rooms.mission is distinct from excluded.mission
     or friend_rooms.updated_at < now() - interval '30 seconds';
  return json_build_object('ok', true, 'room', r);
end $$;

-- rooms of my accepted friends who are in a game right now: [{id, room, mission, at}]
create or replace function public.friends_rooms()
returns json language sql stable security definer set search_path = atq_mp, public, pg_catalog as $$
  select coalesce(json_agg(json_build_object('id', fr.user_id, 'room', fr.room, 'mission', fr.mission, 'at', fr.updated_at)), '[]'::json)
  from friendships f
  join friend_rooms fr on fr.user_id = case when f.sender_id = auth.uid() then f.receiver_id else f.sender_id end
  where auth.uid() is not null and f.status = 'accepted' and (f.sender_id = auth.uid() or f.receiver_id = auth.uid())
    and fr.updated_at > now() - interval '3 minutes'
$$;

revoke all on function public.set_my_room(text, text), public.friends_rooms() from public, anon;
grant execute on function public.set_my_room(text, text), public.friends_rooms() to authenticated;
