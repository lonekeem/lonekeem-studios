// Host-authoritative roaming-zombie sync for the multiplayer town (AQG-56).
// The elected host (lowest net id, same rule as infest / co-op) simulates zombies and
// broadcasts a compact snapshot at 8 Hz. Clients interpolate. Hits from any player
// go to the host and apply for everyone. Dead zombies despawn on every client.
// Host leave / prune: remaining peers re-elect and the new host takes over at the
// last interpolated poses. Broadcasts are skipped when you're alone, so Practice
// Alone with no other tab costs nothing.
const RATE = 8;
const SNAP_MS = 1000 / RATE;
const SNAP_MS_BUSY = 1000 / 5; // v1.9.230: 3+ players in the room -> 5 Hz snapshots (keeps the room under the realtime message limit)

export function electHost(net, maxAge = 4000) {
  if (!net) return null;
  const now = performance.now();
  let m = net.id;
  for (const [id, p] of net.peers) {
    if (now - (p.seen || 0) > maxAge) continue; // silent / gone (no bye on a closed tab until prune)
    if (String(id) < String(m)) m = id;
  }
  return m;
}

export function attachZedSync({ net, Z, onPunch, dn, hd, nb, wb }) {
  if (!Z || !net) return { tick() {}, refresh() {}, hostId: null, bw: () => 0 };
  let hostId = net.id, acc = 0, seq = 0, bytes = 0, bw = 0, bwT = 0, chkT = 0, lastRows = null;
  let lastZedFrom = null, lastZedAt = 0, startedAt = performance.now();
  Z.syncOn = () => !!(net.peers && net.peers.size);
  /* AQG-149: a guest's hits to the same zombie within 60 ms ride as ONE event with the summed damage (a shotgun used to send one realtime message per pellet,
     an SMG / rifle one per bullet: with the 8 Hz snapshots + 10 Hz state that could pass the room's messages-per-second limit and drop the connection). */
  let hitBuf = new Map(), hitT = 0;
  const flushHits = () => { hitT = 0; const b = hitBuf; hitBuf = new Map(); for (const e of b.values()) { try { net.evt(e); } catch (err) { /* net */ } } };
  Z.onClientHit = (h) => { if (!h || !h.i) return; const key = h.i + '|' + (h.h ? 1 : 0) + (h.f ? 1 : 0) + (h.c ? 1 : 0); const cur = hitBuf.get(key); if (cur) { cur.d += h.d; cur.x = h.x; cur.z = h.z; } else hitBuf.set(key, { t: 'zh', i: h.i, d: h.d, x: h.x, z: h.z, h: !!h.h, f: !!h.f, c: !!h.c }); if (!hitT) hitT = setTimeout(flushHits, 60); };

  function isFresh(id) {
    if (!id) return false;
    if (id === net.id) return true;
    const p = net.peers.get(id);
    return !!(p && performance.now() - (p.seen || 0) <= 4000);
  }

  function refresh() {
    const now = performance.now();
    // A late joiner with a lower net id must not steal the live host and re-seed a new world.
    // Follow whoever has been broadcasting snapshots, and only elect when that host goes silent.
    let h;
    if (lastZedFrom && now - lastZedAt < 4000 && isFresh(lastZedFrom)) h = lastZedFrom;
    else h = electHost(net);
    const mine = h === net.id;
    if (Z.authority !== mine) Z.setAuthority(mine);
    if (mine && dn && dn.unfollow) { try { dn.unfollow(); } catch (e) { /* clock */ } } // the host keeps its own (already synced) clock running
    if (mine) {
      const have = Z.list && Z.list().some(z => !z.dead);
      // If peers exist, wait briefly for their snapshot before seeding our own town.
      if (!have && net.peers.size && now - startedAt < 1200) { hostId = h; return h; }
      if (!have) Z.seedWorld && Z.seedWorld();
    }
    hostId = h;
    return h;
  }

  function send() {
    if (!Z.authority || !net.peers.size) return;
    const rows = Z.snapshot(seq + 1); /* AQG-124: compact rows (the static part rides every 3rd snapshot) */
    const msg = { n: ++seq, z: rows };
    if (Z.wildSnap) { try { const d = Z.wildSnap(); if (d && d.length) msg.d = d; else msg.d = []; } catch (e) { /* wildlife */ } } // AQG-84 deer / moose rows
    if (dn && dn.phase) { try { msg.dn = Math.round(dn.phase() * 1e5) / 1e5; } catch (e) { /* clock */ } } // AQG-89 host-authoritative time of day
    if (hd && hd.snap) { try { msg.hz = hd.snap(); } catch (e) { /* horde */ } } // AQG-96 host-owned horde night state
    if (nb && nb.snap) { try { msg.nb = nb.snap(); } catch (e) { /* AQG-116 nightfall pack */ } }
    if (wb && wb.snap) { try { msg.wb = wb.snap(); } catch (e) { /* AQG-142 world boss */ } }
    lastRows = rows;
    let n = 24 + rows.length * 18;
    try { n = JSON.stringify(msg).length + 16; } catch (e) { /* approx */ }
    bytes += n;
    net.zed(msg);
  }

  function tick(dt) {
    if ((bwT += dt) >= 1) { bw = bytes / bwT; bytes = 0; bwT = 0; }
    if ((chkT += dt) >= .4) { chkT = 0; try { refresh(); } catch (e) { /* elect */ } }
    if (!Z.authority) return;
    if (!net.peers.size) { acc = 0; return; }
    acc += dt;
    if (acc >= (net.peers.size >= 2 ? SNAP_MS_BUSY : SNAP_MS) / 1000) { acc = 0; send(); }
  }

  function onZed(payload, from) {
    if (!payload || !from) return;
    lastZedFrom = from; lastZedAt = performance.now();
    if (from !== hostId) refresh();
    if (from !== hostId || Z.authority) return;
    if (payload.n != null && payload.n < (onZed._n || 0) - 2) return;
    if (payload.n != null) onZed._n = payload.n;
    lastRows = payload.z;
    try { Z.applySnap(payload.z || []); } catch (e) { console.warn('[zed] apply', e); }
    if (dn && dn.follow && typeof payload.dn === 'number') { try { dn.follow(payload.dn); } catch (e) { /* clock */ } }
    if (hd && hd.apply && payload.hz) { try { hd.apply(payload.hz); } catch (e) { console.warn('[zed] horde', e); } }
    if (nb && nb.apply && payload.nb) { try { nb.apply(payload.nb); } catch (e) { console.warn('[zed] nightboss', e); } }
    if (wb && wb.apply && payload.wb) { try { wb.apply(payload.wb); } catch (e) { console.warn('[zed] worldboss', e); } }
    if (payload.d && Z.wildApply) { try { Z.wildApply(payload.d); } catch (e) { console.warn('[zed] wildlife', e); } }
  }

  function onHit(e, from) {
    if (!e || !Z.authority) return;
    const dir = { x: e.x || 0, z: e.z || 0 };
    if (Math.hypot(dir.x, dir.z) < 1e-3) dir.z = 1;
    Z.hurtSid(e.i, e.d, dir, { head: !!e.h, gun: !!e.h && !e.f && !e.c, fly: !!e.f, car: !!e.c, remote: true, by: from }); /* gun headshots (only gun hits send h) pop lower-end zombie heads */ /* AQG-116: who dealt it (Brute bounty split) */
  }

  function onPunchEvt(e) {
    if (!e || e.to !== net.id) return;
    try { onPunch && onPunch(e.d | 0); } catch (err) { /* ignore */ }
  }

  const prevZed = net.onZed;
  net.onZed = (z, id) => { onZed(z, id); prevZed && prevZed(z, id); };
  const prevEvt = net.onEvt;
  net.onEvt = (e, id) => {
    if (e && e.t === 'zh') return onHit(e, id);
    if (e && e.t === 'zhp') return onPunchEvt(e);
    return prevEvt && prevEvt(e, id);
  };
  const prevHello = net.onHello;
  net.onHello = function (p) { const r = prevHello && prevHello.apply(this, arguments); try { refresh(); if (Z.authority) send(); } catch (e) { /* ignore */ } return r; };
  const prevLeave = net.onLeave;
  net.onLeave = function (p) { const r = prevLeave && prevLeave.apply(this, arguments); try { refresh(); } catch (e) { /* ignore */ } return r; };

  refresh();

  return {
    tick, refresh, send,
    get hostId() { return hostId; },
    get authority() { return !!Z.authority; },
    get seq() { return seq; },
    bw: () => Math.round(bw),
    list: () => Z.list(),
    last: () => lastRows
  };
}
