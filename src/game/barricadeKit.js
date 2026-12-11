// AQG-143 Board Up Any Doors & Windows: shared core (plank state, plank stock, zombie bang damage) + the 3D plank mesh.
// Used by Quiet Falls (src/mp/town/barricades.js, synced over the room channel) and Story/Survival (src/game/barricadesSP.js).
// A barricade is 0..4 planks. The top plank has `h` hit points; zombie bangs chip it, and when it hits 0 the plank falls off
// (4 -> 3 -> 2 -> 1 -> broken). Players nail missing planks back on (repair) as often as they like.
import * as THREE from 'three';

export const BAR_MAX = 4;
export const PLANK_HP = 120;
export const STOCK_KEY = 'atq.bar.planks';
export const STOCK_START = 16, STOCK_CAP = 16, STOCK_MAX = 40, STOCK_REGEN_S = 12, PLANK_CASH = 5;

/** damage one zombie bang does to the boards */
export function bangDmg(z) { if (!z) return 30; if (z.mega) return 400; if (z.brute || z.tank || z.boss) return 75; if (z.nrunner) return 34; if (z.runner) return 24; return 30; }
/** seconds between two bangs of one zombie */
export function bangGap(z) { return (z && (z.brute || z.tank || z.mega)) ? 1.9 + Math.random() * .5 : 1.0 + Math.random() * .5; }

export const freshBar = () => ({ p: 0, h: 0 });
/** chip the boards; returns how many planks fell off */
export function damageBar(s, dmg) {
  if (!s || s.p <= 0) return 0; s.h -= Math.max(0, +dmg || 0); let lost = 0;
  while (s.h <= 0 && s.p > 0) { s.p--; lost++; s.h += PLANK_HP; }
  if (s.p <= 0) { s.p = 0; s.h = 0; }
  return lost;
}
/** nail `n` planks back on (default: up to full); returns how many were added */
export function nailBar(s, n = BAR_MAX) { const add = Math.max(0, Math.min(n, BAR_MAX - s.p)); if (s.p <= 0 || add) { s.p += add; s.h = PLANK_HP; } return add; }
export const barNeed = (s) => BAR_MAX - ((s && s.p) || 0);

// ---------- plank stock: free starter planks that come back over time (so you can always keep rebuilding in a siege) ----------
const rd = () => { try { return JSON.parse(localStorage.getItem(STOCK_KEY) || 'null'); } catch (e) { return null; } };
const wr = (v) => { try { localStorage.setItem(STOCK_KEY, JSON.stringify(v)); } catch (e) { /* private mode */ } };
export function plankStock(now = () => Date.now()) {
  let st = rd(); if (!st || typeof st.n !== 'number') st = { n: STOCK_START, t: now() };
  const tick = () => { const t = now(); if (st.n >= STOCK_CAP) { st.t = t; return; } const k = Math.floor((t - st.t) / (STOCK_REGEN_S * 1000)); if (k > 0) { st.n = Math.min(STOCK_CAP, st.n + k); st.t += k * STOCK_REGEN_S * 1000; if (st.n >= STOCK_CAP) st.t = t; wr(st); } };
  tick(); wr(st);
  return {
    get n() { tick(); return st.n; },
    take(k) { tick(); const got = Math.max(0, Math.min(k, st.n)); if (got) { if (st.n >= STOCK_CAP) st.t = now(); st.n -= got; wr(st); } return got; },
    give(k) { tick(); st.n = Math.min(STOCK_MAX, st.n + Math.max(0, k | 0)); wr(st); return st.n; },
    nextIn() { tick(); return st.n >= STOCK_CAP ? 0 : Math.max(0, Math.ceil((st.t + STOCK_REGEN_S * 1000 - now()) / 1000)); },
    set(v) { st.n = v; st.t = now(); wr(st); },
  };
}
/** pay for `need` planks: free stock first, then scavenged wood (1 wood = 2 planks), then $5 a plank. Returns { got, note }. */
export function payPlanks(need, stock, bag) {
  let got = stock ? stock.take(need) : 0; const used = []; if (got) used.push(got + ' plank' + (got > 1 ? 's' : ''));
  if (got < need && bag && bag.count && bag.count('wood') > 0) { const w = Math.min(bag.count('wood'), Math.ceil((need - got) / 2)); bag.remove('wood', w); const p = Math.min(need - got, w * 2); got += p; if (w * 2 > p && stock) stock.give(w * 2 - p); used.push(w + ' wood'); }
  if (got < need && bag && bag.count && bag.count('cash') >= PLANK_CASH) { const c = Math.min(need - got, Math.floor(bag.count('cash') / PLANK_CASH)); bag.remove('cash', c * PLANK_CASH); got += c; used.push('$' + c * PLANK_CASH); }
  return { got, note: used.join(' + ') };
}

// ---------- 3D planks ----------
let MATS = null;
function woodTex(base, seed) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 32; const g = cv.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 256, 32);
  let s = seed; const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < 26; i++) { const y = r() * 32, a = .08 + r() * .18; g.strokeStyle = `rgba(${r() < .5 ? '40,24,10' : '255,235,200'},${a})`; g.lineWidth = .6 + r() * 1.6; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= 256; x += 32) g.lineTo(x, y + Math.sin(x * .03 + i) * (1 + r() * 2)); g.stroke(); }
  for (let i = 0; i < 2; i++) { const x = 30 + r() * 196, y = 6 + r() * 20; g.fillStyle = 'rgba(50,28,12,.55)'; g.beginPath(); g.ellipse(x, y, 5 + r() * 4, 2.5 + r() * 1.5, 0, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, 256, 1.5); g.fillRect(0, 30.5, 256, 1.5); g.fillRect(0, 0, 2, 32); g.fillRect(254, 0, 2, 32);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function barMats() {
  if (MATS) return MATS;
  MATS = { planks: [['#b0844f', 11], ['#9a7046', 23], ['#c09460', 37], ['#8a6440', 51]].map(([c, s]) => new THREE.MeshStandardMaterial({ map: woodTex(c, s), roughness: .88 })),
    nail: new THREE.MeshStandardMaterial({ color: '#3d3d40', roughness: .4, metalness: .8 }), geo: new THREE.BoxGeometry(1, 1, 1), nailG: new THREE.CylinderGeometry(.018, .018, .03, 6) };
  MATS.nailG.rotateX(Math.PI / 2); return MATS;
}
/** plank layout in the opening's local frame (x along the wall, y up, z out of the wall) */
export function plankLayout(spot) {
  const w = spot.w || 1.1, y0 = spot.y0 || 0, y1 = spot.y1 || 2.1, h = y1 - y0, L = w + .36;
  if (spot.kind === 'door') return [[.17, .06], [.4, -.05], [.63, .07], [.86, -.04]].map(([f, r], i) => ({ L: L + (i % 2) * .06, y: y0 + h * f, r, x: (i % 2 ? -.03 : .03), hgt: .21 }));
  return [{ L, y: y0 + h * .16, r: .06, x: .02, hgt: .19 }, { L: L + .05, y: y0 + h * .5, r: -.07, x: -.03, hgt: .19 }, { L, y: y0 + h * .84, r: .05, x: .01, hgt: .19 },
    { L: Math.hypot(w, h) * .98, y: y0 + h / 2, r: Math.atan2(h, w) * (spot.diag || 1), x: 0, hgt: .17, dz: .045 }];
}
/** returns { g, set(n, animate), bang(), update(dt), planks } — g sits on the opening, facing out (rotation.y = atan2(nx, nz)) */
export function makeBarMesh(spot) {
  const M = barMats(); const g = new THREE.Group(); g.name = 'barricade:' + spot.key; const off = spot.off != null ? spot.off : .1;
  g.position.set(spot.x + spot.nx * off, 0, spot.z + spot.nz * off); g.rotation.y = Math.atan2(spot.nx, spot.nz); g.userData.bar = spot.key;
  const planks = plankLayout(spot).map((P, i) => { const pg = new THREE.Group(); pg.position.set(P.x, P.y, (P.dz || 0) + i * .004); pg.rotation.z = P.r; pg.visible = false;
    const m = new THREE.Mesh(M.geo, M.planks[i % M.planks.length]); m.scale.set(P.L, P.hgt, .055); m.castShadow = true; m.receiveShadow = true; pg.add(m);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const n = new THREE.Mesh(M.nailG, M.nail); n.position.set(sx * (P.L / 2 - .08), sy * P.hgt * .22, .032); pg.add(n); }
    pg.userData = { P, k: 1 }; g.add(pg); return pg; });
  let shown = 0, shakeT = 0; const pop = [];
  const api = { g, planks, get n() { return shown; },
    set(n, animate) { n = Math.max(0, Math.min(BAR_MAX, n | 0)); planks.forEach((pg, i) => { const on = i < n; if (on && !pg.visible && animate) { pg.userData.k = 0; pop.push(pg); } if (on && !animate) pg.userData.k = 1; pg.visible = on; if (on) api.apply(pg); }); shown = n; },
    apply(pg) { const k = pg.userData.k, e = 1 - Math.pow(1 - k, 3); pg.scale.set(.6 + .4 * e, 1, 1); pg.position.z = (pg.userData.P.dz || 0) + (1 - e) * .35; },
    bang(k = 1) { shakeT = .18 * k; },
    update(dt) { for (let i = pop.length - 1; i >= 0; i--) { const pg = pop[i]; pg.userData.k = Math.min(1, pg.userData.k + dt * 6); api.apply(pg); if (pg.userData.k >= 1) pop.splice(i, 1); }
      if (shakeT > 0) { shakeT -= dt; const a = Math.max(0, shakeT) * .25; planks.forEach((pg, i) => { if (pg.visible) pg.rotation.z = pg.userData.P.r + Math.sin(performance.now() / 18 + i) * a; }); if (shakeT <= 0) planks.forEach(pg => { pg.rotation.z = pg.userData.P.r; }); } },
  };
  return api;
}
/** a plank that just got ripped off: tumbles out from the wall and lands on the ground. Returns { g, update(dt) -> alive, x, z } */
export function fallingPlank(scene, mesh, idx, groundY = 0) {
  const pg = mesh.planks[idx]; if (!pg) return null; const src = pg.children[0]; const M = barMats();
  const d = new THREE.Mesh(M.geo, src.material); d.scale.copy(src.scale); d.castShadow = true; pg.updateWorldMatrix(true, false); pg.getWorldPosition(d.position); d.quaternion.setFromRotationMatrix(pg.matrixWorld);
  scene.add(d); const out = new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.g.quaternion); const v = new THREE.Vector3(out.x * (1.2 + Math.random()), 1.4 + Math.random(), out.z * (1.2 + Math.random())); const spin = new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 4 - 2, Math.random() * 8 - 4);
  let t = 0, rest = false; const o = { g: d, x: d.position.x, z: d.position.z, landed: false,
    update(dt) { t += dt; if (!rest) { v.y -= 9.8 * dt; d.position.addScaledVector(v, dt); d.rotation.x += spin.x * dt; d.rotation.y += spin.y * dt; d.rotation.z += spin.z * dt; if (d.position.y <= groundY + .04) { d.position.y = groundY + .035; d.rotation.set(-Math.PI / 2, d.rotation.y, 0); rest = true; o.landed = true; } o.x = d.position.x; o.z = d.position.z; } return t < 45; },
    dispose() { scene.remove(d); } };
  return o;
}
