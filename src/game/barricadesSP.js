// AQG-143 Board Up doors & windows in Story / Survival (single player, no network).
// Spots come from world.barSpots (Keem's house: the front doorway once it is open, and the hall doorway to the bedroom).
// Same planks / zombie damage / repair rules and the same 3D planks as Quiet Falls (barricadeKit.js).
import { BAR_MAX, freshBar, damageBar, nailBar, bangDmg, bangGap, plankStock, payPlanks, makeBarMesh, fallingPlank } from './barricadeKit.js';

export function attachBarricadesSP(g) {
  const W = g.world, scene = g.scene, spots = (W.barSpots || []).slice(), stock = plankStock();
  const S = new Map(), V = new Map(), debris = [];
  const wallet = { count: k => (k === 'cash' ? (g.save && g.save.cash) || 0 : 0), remove: (k, n) => { if (k === 'cash' && g.save) g.save.cash = Math.max(0, (g.save.cash || 0) - n); } };
  const sfx = (x, z, v = .8) => { try { const a = g.audio; if (a && a.play && (a.play('plank' + ((Math.random() * 5) | 0), { vol: v, pos: { x, y: 1.2, z } }) || a.play('chop', { vol: v * .8, pos: { x, y: 1.2, z } }))) return; a && a.thud && a.thud(); } catch (e) { /* sfx */ } };
  for (const sp of spots) { const ax = Math.abs(sp.nz) > .5, hw = (sp.w + .3) / 2; const c = ax ? { x0: sp.x - hw, x1: sp.x + hw, z0: sp.z - .2, z1: sp.z + .2, skip: true } : { x0: sp.x - .2, x1: sp.x + .2, z0: sp.z - hw, z1: sp.z + hw, skip: true }; c.bar = sp.key; W.colliders.push(c); sp.col = c; }
  const st = k => S.get(k) || null; const outer = (sp, k) => [sp.x + sp.nx * k, sp.z + sp.nz * k];
  function vis(sp, make) { let v = V.get(sp.key); if (!v && make) { const mesh = makeBarMesh(sp); scene.add(mesh.g); v = { mesh, t: 0 }; V.set(sp.key, v); } return v; }
  function board(sp) { const s = S.get(sp.key) || freshBar(); const need = BAR_MAX - s.p; if (need <= 0) return; const P = g.player.root.position; if (sp.kind === 'door' && Math.abs((P.x - sp.x) * sp.nx + (P.z - sp.z) * sp.nz) < .45 && Math.abs((P.x - sp.x) * sp.nz - (P.z - sp.z) * sp.nx) < sp.w / 2 + .2) { g.toast('Step out of the doorway first'); return; }
    const pay = payPlanks(need, stock, wallet); if (!pay.got) { g.toast('Out of planks. A free plank comes back in ' + stock.nextIn() + 's'); return; } const was = s.p; nailBar(s, pay.got); S.set(sp.key, s); vis(sp, true); g.toast((was ? 'Barricade repaired ' : (sp.kind === 'door' ? 'Doorway boarded up ' : 'Window boarded up ')) + s.p + '/' + BAR_MAX + ' (' + pay.note + ')', 1.8); }
  function tear(sp) { const s = st(sp.key); if (!s) return; stock.give(Math.max(1, s.p - 1)); S.delete(sp.key); const v = V.get(sp.key); if (v) v.mesh.set(0, false); g.toast('Boards torn down'); }
  /** nearUse hook: { fn, label, d } */
  function use(P) { let best = null, bd = 1.8; for (const sp of spots) { if (sp.ok && !sp.ok()) continue; const d = Math.hypot(sp.x - P.x, sp.z - P.z); if (d < bd) { bd = d; best = sp; } } if (!best) return null; const s = st(best.key), p = s ? s.p : 0;
    if (p < BAR_MAX) return { d: bd - .6, label: p ? `Repair barricade ${p}/${BAR_MAX}` : `Board up ${best.kind === 'door' ? 'doorway' : 'window'} (${BAR_MAX} planks · ${stock.n} left)`, fn: () => board(best), bar: best.key };
    return { d: bd - .6, label: 'Tear down boards', fn: () => tear(best), bar: best.key }; }
  function blocks(ax, az, bx, bz) { for (const sp of spots) { const s = st(sp.key); if (!s || s.p <= 0) continue; const da = (ax - sp.x) * sp.nx + (az - sp.z) * sp.nz, db = (bx - sp.x) * sp.nx + (bz - sp.z) * sp.nz; if (da * db >= 0) continue; const t = da / (da - db); const ix = ax + (bx - ax) * t, iz = az + (bz - az) * t; if (Math.abs((ix - sp.x) * sp.nz - (iz - sp.z) * sp.nx) < sp.w / 2 + .3) return true; } return false; }
  function update(dt) {
    for (const sp of spots) { if (sp.ok && !sp.ok() && S.has(sp.key)) { S.delete(sp.key); const v0 = V.get(sp.key); if (v0) v0.mesh.set(0, false); } /* the story closed that door again */
      const s = st(sp.key), p = s ? s.p : 0; sp.col.skip = !(p > 0) || !!(sp.ok && !sp.ok()); const v = vis(sp, p > 0); if (!v) continue;
      if (v.mesh.n < p) { v.t -= Math.min(dt, .5); let k = 0; while (v.t <= 0 && v.mesh.n < p && k++ < 4) { v.t += .17; v.mesh.set(v.mesh.n + 1, true); if (k === 1) sfx(sp.x, sp.z, .7); } }
      else if (v.mesh.n > p) { for (let i = v.mesh.n - 1; i >= p; i--) { const f = fallingPlank(scene, v.mesh, i, 0); if (f) debris.push(f); } v.mesh.set(p, false); sfx(sp.x, sp.z, 1); g.toast(p ? `A plank broke off! (${p}/${BAR_MAX})` : 'The boards gave way!', 1.4); }
      v.mesh.update(dt);
      if (p > 0) { const [ox, oz] = outer(sp, .5), [ix, iz] = outer(sp, -.5); for (const z of g.zombies || []) { if (z.dead || z.raider || z.st === 'eat' || z.st === 'feast' || z.st === 'idle') continue; const q = z.root.position; if (Math.min(Math.hypot(q.x - ox, q.z - oz), Math.hypot(q.x - ix, q.z - iz)) > 1.0) continue;
        z._barT = (z._barT == null ? .4 : z._barT) - dt; if (z._barT > 0) continue; z._barT = bangGap(z); v.mesh.bang(z.tank || z.boss ? 1.8 : 1); sfx(ox, oz, .95); try { z.play('Punch_Jab', { once: true, force: true, speed: .9, cb: () => { z.curName = ''; } }); } catch (e) { /* anim */ } damageBar(s, bangDmg(z)); if (s.p <= 0) { S.delete(sp.key); break; } } }
      if (!p && v.mesh.n <= 0) { scene.remove(v.mesh.g); V.delete(sp.key); } }
    for (let i = debris.length - 1; i >= 0; i--) { const d = debris[i]; if (!d.update(dt)) { d.dispose(); debris.splice(i, 1); continue; } const P = g.player.root.position; if (d.landed && Math.hypot(d.x - P.x, d.z - P.z) < 1) { d.dispose(); debris.splice(i, 1); stock.give(1); g.toast('+1 plank (' + stock.n + ')', 1); } }
  }
  function reset() { for (const [, v] of V) scene.remove(v.mesh.g); V.clear(); S.clear(); for (const d of debris) d.dispose(); debris.length = 0; for (const sp of spots) sp.col.skip = true; }
  return { use, update, blocks, reset, board, tear, spots, state: k => st(k), meshOf: k => { const v = V.get(k); return v ? v.mesh : null; }, stock };
}
