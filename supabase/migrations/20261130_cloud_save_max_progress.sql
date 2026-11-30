-- Keep the furthest story position and the larger wallet when a device save is behind the account
-- (e.g. a reinstall that would otherwise rewind chapter/checkpoint/cash). Intentional New Game
-- may set data.reset=true to start the account over. Own-row RLS is unchanged.
create or replace function atq_mp.save_guard(old_d jsonb, new_d jsonb, last_at timestamptz) returns jsonb language plpgsql immutable as $$
declare o jsonb := coalesce(old_d -> 'save', '{}'::jsonb); n jsonb := new_d -> 'save'; k text; allow numeric; up jsonb; w text; s text; d jsonb := new_d; ock jsonb; nck jsonb;
begin
  if n is null or jsonb_typeof(n) <> 'object' then return new_d; end if;
  if last_at is null then allow := 250000; else allow := least(250000, 3000 + 400 * greatest(0, extract(epoch from (now() - last_at)) / 60)); end if;
  if atq_mp.num(n, 'cash') > atq_mp.num(o, 'cash') + allow then n := jsonb_set(n, '{cash}', to_jsonb(floor(atq_mp.num(o, 'cash') + allow))); end if;
  if atq_mp.num(n, 'cash') < 0 then n := jsonb_set(n, '{cash}', '0'); end if;
  -- Intentional New Game on this account: accept the fresh save (cash already clamped).
  if coalesce(new_d ->> 'reset', 'false') in ('true', 't', '1') then
    d := jsonb_set(new_d, '{save}', n);
    d := d - 'reset';
    return d;
  end if;
  if old_d is null or o = '{}'::jsonb then return jsonb_set(new_d, '{save}', n); end if;
  foreach k in array array['maxCh', 'kills', 'cash', 'ch', 'step'] loop
    if atq_mp.num(o, k) > atq_mp.num(n, k) then n := jsonb_set(n, array[k], o -> k); end if; end loop;
  if atq_mp.num(o, 'level') > atq_mp.num(n, 'level') or (atq_mp.num(o, 'level') = atq_mp.num(n, 'level') and atq_mp.num(o, 'xp') > atq_mp.num(n, 'xp')) then
    n := jsonb_set(jsonb_set(n, '{level}', o -> 'level'), '{xp}', coalesce(o -> 'xp', '0')); end if;
  foreach k in array array['done', 'done2', 'played'] loop
    if (o ->> k) = 'true' then n := jsonb_set(n, array[k], 'true'); end if; end loop;
  -- If we kept the older further step, also keep its chapter field when present.
  if atq_mp.num(o, 'step') >= atq_mp.num(n, 'step') and o ? 'ch' then n := jsonb_set(n, '{ch}', o -> 'ch'); end if;
  ock := o -> 'ck'; nck := n -> 'ck';
  if jsonb_typeof(ock) = 'object' then
    if jsonb_typeof(nck) is distinct from 'object'
       or atq_mp.num(ock, 'step') > atq_mp.num(nck, 'step') then
      n := jsonb_set(n, '{ck}', ock);
    end if;
  end if;
  foreach k in array array['owned', 'outfits', 'cosmetics', 'armors', 'pages', 'items'] loop
    if o ? k or n ? k then n := jsonb_set(n, array[k], atq_mp.jarr_union(o -> k, n -> k)); end if; end loop;
  up := coalesce(n -> 'up', '{}'::jsonb);
  if jsonb_typeof(o -> 'up') = 'object' and jsonb_typeof(up) = 'object' then
    for w in select jsonb_object_keys(o -> 'up') loop
      if jsonb_typeof(o -> 'up' -> w) = 'object' then
        if jsonb_typeof(up -> w) <> 'object' or up -> w is null then up := jsonb_set(up, array[w], '{}'::jsonb); end if;
        for s in select jsonb_object_keys(o -> 'up' -> w) loop
          if atq_mp.num(o -> 'up' -> w, s) > atq_mp.num(up -> w, s) then up := jsonb_set(up, array[w, s], o -> 'up' -> w -> s); end if; end loop;
      end if; end loop;
    n := jsonb_set(n, '{up}', up); end if;
  d := jsonb_set(new_d, '{save}', n);
  if atq_mp.num(old_d, 'survBest') > atq_mp.num(d, 'survBest') then d := jsonb_set(d, '{survBest}', old_d -> 'survBest'); end if;
  d := d - 'reset';
  return d;
end $$;
