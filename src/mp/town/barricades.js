// AQG-143 Board Up Any Doors & Windows (Quiet Falls, solo + multiplayer).
// Walk up to ANY outside doorway or window of an enterable building (inside or outside) and hold the hand button / E:
// "Board up" nails 4 wooden planks across it, plank by plank. Boarded doorways are solid for zombies AND players
// (inside, "Tear down boards" on the ⟳ button lets you out). Chasing zombies crowd the boards and bang / claw at them:
// planks fall off one at a time (4 -> 3 -> 2 -> 1 -> broken) with wood-hit audio, a shake and chips; fallen planks can be
// picked up again. "Repair barricade" nails missing planks back on, as often as you like. Houses you claimed as a
// safehouse keep using the safehouse boards (safehouse.js); everything else uses this.
// Planks: 16 free starter planks that come back (1 every 12 s), then scavenged Wood (1 = 2 planks), then $5 a plank.
// Multiplayer: every build / repair / tear-down / plank lost is one tiny room event ({t:'bar',k,p,h}); zombie damage is
// decided by the zombie host (like every other zombie move). New joiners ask once ({t:'barQ'}) and the host answers
// with the full state ({t:'barS'}); the host also re-sends it every 12 s while anything is boarded.
import * as THREE from 'three';
import { BAR_MAX, PLANK_HP, freshBar, damageBar, nailBar, bangDmg, bangGap, plankStock, payPlanks, makeBarMesh, fallingPlank, barMats } from '../../game/barricadeKit.js';

export function attachBarricades(o) {
  const { scene, W, col, me, bag, toast, aud, net, insideB, isHost, getZ, heightAt, onBuilt, skipBuilding, save } = o;
  const stock = plankStock();
  const spots = [], byKey = new Map(), byB = new Map(); let built = false;
  const state = new Map(); // key -> { p, h }
  const vis = new Map(); // key -> { mesh, c (door collider), nailT }
  const debris = [], chips = [];
  const center = bd => ({ x: (bd.rect.x0 + bd.rect.x1) / 2, z: (bd.rect.z0 + bd.rect.z1) / 2 });
  const inRect = (bd, x, z, m = 0) => x > bd.rect.x0 + m && x < bd.rect.x1 - m && z > bd.rect.z0 + m && z < bd.rect.z1 - m;
  function build() {
    if (built) return; built = true;
    for (const bd of W.buildings || []) {
      if (!bd || !bd.rect || !bd.cfg || !bd.cfg.id || bd.tower) continue; const bid = bd.cfg.id, c = center(bd); const L = [];
      for (const D of bd.doors || []) { if (Math.min(Math.abs(D.x - bd.rect.x0), Math.abs(D.x - bd.rect.x1), Math.abs(D.z - bd.rect.z0), Math.abs(D.z - bd.rect.z1)) > .4) continue; // outside doorways only
        let nx = Math.sin(D.ang || 0), nz = Math.cos(D.ang || 0); if (nx * (D.x - c.x) + nz * (D.z - c.z) < 0) { nx = -nx; nz = -nz; }
        L.push({ key: 'd:' + D.id, kind: 'door', bid, bd, D, x: D.x, z: D.z, nx, nz, w: D.ww || 1.05, y0: 0, y1: 2.12, off: .17 }); }
      (bd.wins || []).forEach((w, i) => { const l = Math.hypot(w.nx, w.nz) || 1; L.push({ key: 'w:' + bid + ':' + w.k, kind: 'win', bid, bd, x: w.x, z: w.z, nx: w.nx / l, nz: w.nz / l, w: w.w, y0: w.y0, y1: w.y1, off: (w.T || .2) / 2 + .06, diag: i % 2 ? 1 : -1 }); });
      if (!L.length) continue; byB.set(bid, L); for (const s of L) { spots.push(s); byKey.set(s.key, s); }
    }
  }
  const st = (k) => state.get(k) || null;
  const planksOf = (k) => { const s = state.get(k); return s ? s.p : 0; };
  const skip = (sp) => { try { return !!(skipBuilding && skipBuilding(sp.bid)); } catch (e) { return false; } };
  const outer = (sp, k = .55) => [sp.x + sp.nx * k, sp.z + sp.nz * k];
  const sfx = (name, x, z, vol = .8) => { try { aud && aud.play && aud.play(name, { vol, pos: { x, y: 1.2, z } }); } catch (e) { /* sfx */ } };
  const wood = (x, z, vol = .9) => { if (!(aud && aud.play && aud.play('plank' + ((Math.random() * 5) | 0), { vol, pos: { x, y: 1.2, z } }))) sfx('chop', x, z, vol * .8); };
  const ground = (x, z) => { try { return heightAt ? heightAt(W, x, z) || 0 : 0; } catch (e) { return 0; } };

  // ---------- visuals ----------
  function doorCollider(sp) { const ax = Math.abs(sp.nz) > .5; const hw = (sp.w + .3) / 2; const r = ax ? [sp.x - hw, sp.x + hw, sp.z - .22, sp.z + .22] : [sp.x - .22, sp.x + .22, sp.z - hw, sp.z + hw]; const c = col.add(r[0], r[1], r[2], r[3], 'barricade', false); c.active = false; /* not in the nav grid: the dead walk up to it and smash it */ return c; }
  function visOf(sp, make) { let V = vis.get(sp.key); if (!V && make) { const mesh = makeBarMesh(sp); scene.add(mesh.g); V = { mesh, c: sp.kind === 'door' ? doorCollider(sp) : null, nailT: 0 }; vis.set(sp.key, V); } return V; }
  function chipsAt(sp, n = 6) { const M = barMats(); for (let i = 0; i < n && chips.length < 60; i++) { const m = new THREE.Mesh(M.geo, M.planks[i % 4]); m.scale.set(.06 + Math.random() * .05, .02, .02); const [ox, oz] = outer(sp, .25); m.position.set(ox + (Math.random() - .5) * sp.w * .7, (sp.y0 + sp.y1) / 2 + (Math.random() - .5) * .8, oz + (Math.random() - .5) * sp.w * .7 * Math.abs(sp.nx)); scene.add(m); chips.push({ m, v: new THREE.Vector3(sp.nx * (1 + Math.random() * 2) + (Math.random() - .5), 1 + Math.random() * 2, sp.nz * (1 + Math.random() * 2) + (Math.random() - .5)), t: .7 }); } }
  function bangFx(sp, z) { const V = visOf(sp, false); if (V) V.mesh.bang(z && (z.brute || z.tank || z.mega) ? 1.8 : 1); const [ox, oz] = outer(sp, .3); wood(ox, oz, .95); chipsAt(sp, 4); try { if (z && z.play && !z.oneShot && !z.dead) { z.play('Punch_Jab', { once: true, force: true, speed: .95, cb: () => { z.curName = ''; } }); z.root.rotation.y = Math.atan2(-sp.nx, -sp.nz); } } catch (e) { /* anim */ } }
  let breakToastT = 0;
  function sync(sp, quiet) { // make the mesh / collider match the state (planks pop on one by one, broken ones fall off)
    const s = st(sp.key); const want = s ? s.p : 0; let V = visOf(sp, want > 0); if (!V) return;
    const has = V.mesh.n;
    if (want < has && quiet) { V.mesh.set(want, false); const [ox, oz] = outer(sp, .3); wood(ox, oz, .7); }
    else if (want < has) { for (let i = has - 1; i >= want; i--) { const f = fallingPlank(scene, V.mesh, i, ground(sp.x + sp.nx, sp.z + sp.nz)); if (f) { debris.push(f); if (debris.length > 24) { const d = debris.shift(); d.dispose(); } } } V.mesh.set(want, false); const [ox, oz] = outer(sp, .3); wood(ox, oz, 1); sfx('chop', ox, oz, .7); chipsAt(sp, 10);
      if (Math.hypot(me.x - sp.x, me.z - sp.z) < 28 && performance.now() - breakToastT > 1500) { breakToastT = performance.now(); toast(want > 0 ? `A plank broke off! (${want}/${BAR_MAX})` : (sp.kind === 'door' ? 'A barricaded door was smashed open!' : 'A boarded window was smashed open!'), 1.6); } }
    if (V.c) { const on = want > 0; if (V.c.active !== on) V.c.active = on; }
  }
  function tickVis(dt) {
    for (const [k, V] of vis) { const s = st(k); const want = s ? s.p : 0; const sp = byKey.get(k);
      if (V.mesh.n < want) { V.nailT -= Math.min(dt, .5); let k = 0; while (V.nailT <= 0 && V.mesh.n < want && k++ < 4) { V.nailT += .17; V.mesh.set(V.mesh.n + 1, true); if (sp && k === 1) { wood(sp.x + sp.nx * .3, sp.z + sp.nz * .3, .7); sfx('chop', sp.x, sp.z, .45); } } }
      else if (V.mesh.n > want && sp) sync(sp);
      V.mesh.update(dt); if (V.c) V.c.active = want > 0;
      if (want <= 0 && V.mesh.n <= 0) { scene.remove(V.mesh.g); if (V.c) V.c.active = false; vis.delete(k); } }
    for (let i = debris.length - 1; i >= 0; i--) { const d = debris[i]; if (!d.update(dt)) { d.dispose(); debris.splice(i, 1); continue; } if (d.landed && me.dead <= 0 && !me.drv && Math.hypot(d.x - me.x, d.z - me.z) < 1.0) { d.dispose(); debris.splice(i, 1); stock.give(1); toast('+1 plank (' + stock.n + ')', 1); } }
    for (let i = chips.length - 1; i >= 0; i--) { const c = chips[i]; c.t -= dt; c.v.y -= 9.8 * dt; c.m.position.addScaledVector(c.v, dt); c.m.rotation.x += dt * 9; c.m.rotation.z += dt * 7; if (c.t <= 0 || c.m.position.y < 0) { scene.remove(c.m); chips.splice(i, 1); } }
  }
  // ---------- state changes ----------
  function setBar(k, p, h, quiet) { const sp = byKey.get(k); if (!sp) return; const s = state.get(k) || freshBar(); s.p = Math.max(0, Math.min(BAR_MAX, p | 0)); s.h = s.p ? Math.max(1, Math.min(PLANK_HP, +h || PLANK_HP)) : 0; state.set(k, s); sync(sp, quiet); if (!s.p) state.delete(k); }
  const send = (sp, q) => { const s = st(sp.key) || freshBar(); try { const e = { t: 'bar', k: sp.key, p: s.p, h: Math.round(s.h) }; if (q) e.q = 1; net && net.evt && net.evt(e); } catch (e) { /* net */ } };
  const blockedDoorway = (sp) => sp.kind === 'door' && Math.abs((me.x - sp.x) * sp.nx + (me.z - sp.z) * sp.nz) < .5 && Math.abs((me.x - sp.x) * sp.nz - (me.z - sp.z) * sp.nx) < sp.w / 2 + .25;
  function boardUp(sp) {
    const s = state.get(sp.key) || freshBar(); const need = BAR_MAX - s.p; if (need <= 0) return false;
    if (blockedDoorway(sp)) { toast('Step out of the doorway first', 1.6); return false; }
    const pay = payPlanks(need, stock, bag); if (!pay.got) { const t = stock.nextIn(); toast('Out of planks. A free plank comes back in ' + t + 's, or loot Wood / grab fallen planks', 2.6); return false; }
    const was = s.p; nailBar(s, pay.got); state.set(sp.key, s); visOf(sp, true); send(sp); try { save && save(); } catch (e) { /* save */ }
    toast((was ? 'Barricade repaired' : (sp.kind === 'door' ? 'Doorway boarded up' : 'Window boarded up')) + ` ${s.p}/${BAR_MAX} (${pay.note})`, 1.8);
    if (!was) try { onBuilt && onBuilt(sp); } catch (e) { /* jobs */ }
    return true;
  }
  function tearDown(sp) { const s = st(sp.key); if (!s || s.p <= 0) return false; const back = s.p; s.p = 0; s.h = 0; stock.give(Math.max(1, back - 1)); sync(sp, true); state.delete(sp.key); send(sp, true); toast('Boards torn down (+' + Math.max(1, back - 1) + ' planks back)', 1.6); return true; }

  // ---------- hand-button actions ----------
  function acts(px, pz) {
    const L = []; if (me.drv || me.ride || me.rest || me.dead > 0) return L; build();
    let best = null, bd = 1.8; for (const sp of spots) { const dx = sp.x - px, dz = sp.z - pz; if (Math.abs(dx) > 2 || Math.abs(dz) > 2) continue; const d = Math.hypot(dx, dz); if (d < bd && !skip(sp)) { bd = d; best = sp; } }
    if (!best) return L; const sp = best, s = st(sp.key), p = s ? s.p : 0, need = BAR_MAX - p, what = sp.kind === 'door' ? 'doorway' : 'window';
    const doorShut = sp.D && sp.D.installed && (sp.D.state === 'closed' || sp.D.state === 'locked');
    const have = stock.n;
    if (p < BAR_MAX) L.push({ label: p ? `Repair barricade ${p}/${BAR_MAX} (+${need} plank${need > 1 ? 's' : ''})` : `Board up ${what} (${need} planks · ${have} left)`, d: doorShut ? bd + .3 : Math.min(bd - 1.25, .04), alt: doorShut ? 1 : 0, dur: p ? .9 : 1.2, bar: sp.key, run: () => boardUp(sp) });
    if (p > 0) L.push({ label: 'Tear down boards', d: bd + .2, alt: 1, dur: .7, bar: sp.key, run: () => tearDown(sp) });
    return L;
  }

  // ---------- zombies ----------
  const activeB = () => { const out = new Set(); for (const [k, s] of state) if (s.p > 0) { const sp = byKey.get(k); if (sp) out.add(sp.bid); } return out; };
  let actCache = new Set(), actT = 0;
  /** chained after the safehouse siege in town.js: the target hides in a building with boarded openings -> go bang on the boards (or climb an open window) */
  function siege(z, near, x, zz) {
    if (!actCache.size || !near) return null; const nb = insideB(near.x, near.z); const bid = nb && nb.cfg && nb.cfg.id; if (!bid || !actCache.has(bid)) return null;
    if (inRect(nb, x, zz, -.2)) return null; const c = center(nb); if (Math.hypot(c.x - x, c.z - zz) > 40) return null;
    const L = byB.get(bid) || []; let best = null, bdist = 1e9;
    for (const sp of L) { const p = planksOf(sp.key); if (sp.kind === 'door') { const closed = sp.D && sp.D.installed && sp.D.state !== 'open' && sp.D.state !== 'broken'; if (p <= 0 && !closed) return null; /* open doorway: the nav field walks them in */ if (closed && p <= 0) continue; }
      const [ox, oz] = outer(sp, .6); const d = Math.hypot(ox - x, oz - zz) + (p > 0 ? 0 : 1.5); if (d < bdist) { bdist = d; best = [ox, oz, 1]; } }
    return best;
  }
  /** true when a boarded opening sits between a and b (zombie can't punch through the boards) */
  function blocks(ax, az, bx, bz) { for (const [k, V] of vis) { if (!V.mesh.n) continue; const sp = byKey.get(k); if (!sp) continue; const da = (ax - sp.x) * sp.nx + (az - sp.z) * sp.nz, db = (bx - sp.x) * sp.nx + (bz - sp.z) * sp.nz; if (da * db >= 0) continue; const t = da / (da - db); const ix = ax + (bx - ax) * t, iz = az + (bz - az) * t; if (Math.abs((ix - sp.x) * sp.nz - (iz - sp.z) * sp.nx) < sp.w / 2 + .3) return true; } return false; }
  let snapT = 0;
  function zombies(dt) {
    const Z = getZ && getZ(); if (!Z || !Z.zombies) return; const host = isHost(); let any = false;
    for (const [k, s] of state) { if (s.p <= 0) continue; const sp = byKey.get(k); if (!sp) continue; any = true; const [ox, oz] = outer(sp, .5), [ix, iz] = outer(sp, -.5);
      for (const z of Z.zombies) { if (z.dead || z.st === 'prey' || z.st === 'feed') continue; const q = z.root.position; if (Math.abs(q.x - sp.x) > 2 || Math.abs(q.z - sp.z) > 2) continue;
        if (Math.min(Math.hypot(q.x - ox, q.z - oz), Math.hypot(q.x - ix, q.z - iz)) > 1.0) continue; if (!(z.st === 'chase' || z.horde || z.nite)) continue;
        z._barT = (z._barT == null ? .4 + Math.random() * .4 : z._barT) - dt; if (z._barT > 0) continue; z._barT = bangGap(z);
        bangFx(sp, z); if (host) { const lost = damageBar(s, bangDmg(z)); if (lost) { send(sp); sync(sp); if (s.p <= 0) state.delete(k); } }
        if (s.p <= 0) break; } }
    // an open window of a boarded-up building: a zombie standing at it climbs in (host)
    if (host && actCache.size) for (const z of Z.zombies) { if (z.dead || z.st !== 'chase') { if (z) z._winT = 0; continue; } const q = z.root.position; let at = null;
      for (const bid of actCache) { const L = byB.get(bid); if (!L) continue; const bd0 = L[0].bd; if (q.x < bd0.rect.x0 - 1.5 || q.x > bd0.rect.x1 + 1.5 || q.z < bd0.rect.z0 - 1.5 || q.z > bd0.rect.z1 + 1.5) continue; for (const sp of L) { if (sp.kind !== 'win' || planksOf(sp.key) > 0) continue; const [ox, oz] = outer(sp, .6); if (Math.hypot(q.x - ox, q.z - oz) < .8) { at = sp; break; } } if (at) break; }
      if (!at) { z._winT = 0; continue; } z._winT = (z._winT || 0) + dt; if (z._winT > 1.8) { z._winT = 0; q.x = at.x - at.nx * .8; q.z = at.z - at.nz * .8; wood(at.x, at.z, .8); if (insideB(me.x, me.z) === at.bd) toast('A zombie climbed in through a window!', 2); } }
    if (host && any && (snapT -= dt) <= 0) { snapT = 12; sendAll(); }
  }
  function pack() { const s = {}; for (const [k, v] of state) if (v.p > 0) s[k] = [v.p, Math.round(v.h)]; return s; }
  function sendAll(to) { const s = pack(); if (!Object.keys(s).length && !to) return; try { net && net.evt && net.evt({ t: 'barS', s }); } catch (e) { /* net */ } }
  function onEvt(e) {
    if (!e || typeof e.t !== 'string' || e.t.slice(0, 3) !== 'bar') return false; build();
    if (e.t === 'bar') { setBar(String(e.k), +e.p || 0, +e.h || 0, !!e.q); return true; }
    if (e.t === 'barS' && e.s && typeof e.s === 'object') { for (const k in e.s) { const v = e.s[k]; if (Array.isArray(v)) setBar(k, v[0], v[1], true); } if (!isHost()) for (const k of [...state.keys()]) if (!(k in e.s)) setBar(k, 0, 0, true); return true; }
    if (e.t === 'barQ') { if (isHost()) sendAll(true); return true; }
    return false;
  }
  setTimeout(() => { try { net && net.evt && net.peers && net.peers.size && net.evt({ t: 'barQ' }); } catch (e) { /* net */ } }, 2500);
  function update(dt) { build(); if ((actT -= dt) <= 0) { actT = .5; actCache = activeB(); } try { zombies(dt); } catch (e) { if (!update._w) { update._w = 1; console.warn('[barricades] zombies', e); } } tickVis(dt); }
  function mini(g, X, Z2) { g.fillStyle = '#c8955a'; for (const [k, s] of state) { if (s.p <= 0) continue; const sp = byKey.get(k); if (sp) g.fillRect(X(sp.x) - 1.5, Z2(sp.z) - 1.5, 3, 3); } }
  function near(px, pz, r = 6) { for (const [k, s] of state) { if (s.p <= 0) continue; const sp = byKey.get(k); if (sp && Math.hypot(sp.x - px, sp.z - pz) < r) return true; } return false; }
  function dispose() { for (const [, V] of vis) { scene.remove(V.mesh.g); if (V.c) V.c.active = false; } vis.clear(); for (const d of debris) d.dispose(); debris.length = 0; for (const c of chips) scene.remove(c.m); chips.length = 0; }
  return { acts, update, siege, blocks, onEvt, mini, near, dispose, boardUp, tearDown, setBar, stock, spots: () => (build(), spots), spot: k => (build(), byKey.get(k)), state: k => st(k), planks: planksOf, meshOf: k => { const V = vis.get(k); return V ? V.mesh : null; }, colliderOf: k => { const V = vis.get(k); return V ? V.c : null; }, debris: () => debris.length, pack };
}
