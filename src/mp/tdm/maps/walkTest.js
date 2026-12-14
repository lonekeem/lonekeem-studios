// Walk audit for a built TDM arena. Mirrors town collision (src/mp/town/map.js Colliders.push)
// and the step / mantle rules in src/game/pctl.js: radius 0.35 m, step up 0.30 m, mantle up to 1.75 m.
// Sight uses the same segment test as src/game/los.js, but only walls taller than eye height (1.5 m) block.
import { segRect, SEE_THROUGH } from '../../../game/los.js';

const R = 0.35, STEP = 0.3, CLIMB = 1.75, EYE = 1.5;
const GRID = 0.25;

function hashBuild(cols, cell = 4) {
  const g = new Map();
  const add = (c) => {
    const i0 = Math.floor(c.x0 / cell), i1 = Math.floor(c.x1 / cell), j0 = Math.floor(c.z0 / cell), j1 = Math.floor(c.z1 / cell);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = i * 4096 + j; (g.get(k) || g.set(k, []).get(k)).push(c);
    }
  };
  for (const c of cols) if (c.active !== false) add(c);
  return { g, cell };
}
function near(H, x, z, rad) {
  const C = H.cell, out = [], seen = new Set();
  for (let i = Math.floor((x - rad) / C); i <= Math.floor((x + rad) / C); i++) for (let j = Math.floor((z - rad) / C); j <= Math.floor((z + rad) / C); j++) {
    const L = H.g.get(i * 4096 + j); if (!L) continue;
    for (const c of L) { if (seen.has(c)) continue; seen.add(c); out.push(c); }
  }
  return out;
}
/** Colliders.push — desired position in, resolved position out. Two iterations, same as the town grid. */
export function pushOut(H, x, z, r, lift) {
  let hit = false;
  for (let it = 0; it < 2; it++) {
    for (const c of near(H, x, z, r + 0.6)) {
      if (lift != null && c.h != null && c.h <= lift) continue;
      const qx = Math.max(c.x0, Math.min(x, c.x1)), qz = Math.max(c.z0, Math.min(z, c.z1));
      const dx = x - qx, dz = z - qz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      hit = true;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); x = qx + dx / d * r; z = qz + dz / d * r; }
      else {
        const l = x - c.x0, rr = c.x1 - x, t = z - c.z0, b = c.z1 - z, m = Math.min(l, rr, t, b);
        if (m === l) x = c.x0 - r; else if (m === rr) x = c.x1 + r; else if (m === t) z = c.z0 - r; else z = c.z1 + r;
      }
    }
  }
  return [x, z, hit];
}
function overlap(c, x, z, rad) {
  const qx = Math.max(c.x0, Math.min(x, c.x1)), qz = Math.max(c.z0, Math.min(z, c.z1));
  return (x - qx) * (x - qx) + (z - qz) * (z - qz) < rad * rad;
}
/** Highest stand surface at or below feet+step. Same overlap as groundAt (0.24 m). */
function ground(H, x, z, feet) {
  let g = 0;
  for (const c of near(H, x, z, 1)) {
    if (c.h == null || c.h > feet + STEP || c.h <= g) continue;
    if (overlap(c, x, z, 0.24)) g = c.h;
  }
  return g;
}
function tallest(H, x, z, maxH, minH) {
  let g = null;
  for (const c of near(H, x, z, 1)) {
    if (c.h == null || c.h > maxH || c.h < minH) continue;
    if (!overlap(c, x, z, 0.2)) continue;
    if (g == null || c.h > g) g = c.h;
  }
  return g;
}
function inside(c, x, z, m = 0.02) { return x > c.x0 + m && x < c.x1 - m && z > c.z0 + m && z < c.z1 - m; }

/**
 * auditArena(arena) -> { ok, errors, checked }
 * errors[].kind: spawn | reach | deck | wall | fence | los | budget | zombie
 */
export function auditArena(arena, { quality = 'auto' } = {}) {
  const errors = [];
  const cols = arena.colliders || [];
  const Hsh = hashBuild(cols);
  const half = arena.half || 32;
  const ox = arena.center ? arena.center.x : 0, oz = arena.center ? arena.center.z : 0;
  const st = arena.stats || {};
  const triCap = quality === 'low' ? 110000 : 180000;
  if ((st.drawCalls | 0) > 45) errors.push({ kind: 'budget', msg: quality + ' draw calls ' + st.drawCalls + ' (cap 45)' });
  if ((st.triangles | 0) > triCap) errors.push({ kind: 'budget', msg: quality + ' triangles ' + st.triangles + ' (cap ' + triCap + ')' });

  const red = arena.spawnsRed || [], blue = arena.spawnsBlue || [];
  const standOk = (x, z) => {
    const [px, pz] = pushOut(Hsh, x, z, R, STEP);
    return Math.hypot(px - x, pz - z) < 0.08 && ground(Hsh, px, pz, 0) <= 0.4;
  };
  const checkSpawn = (p, team, i) => {
    if (!standOk(p.x, p.z)) errors.push({ kind: 'spawn', msg: team + ' spawn ' + i + ' is not clear', x: +p.x.toFixed(2), z: +p.z.toFixed(2) });
    if (Math.abs(p.x - ox) > half - 1.2 || Math.abs(p.z - oz) > half - 1.2) errors.push({ kind: 'spawn', msg: team + ' spawn ' + i + ' is too close to the edge' });
  };
  red.forEach((p, i) => checkSpawn(p, 'red', i));
  blue.forEach((p, i) => checkSpawn(p, 'blue', i));

  // Flood the walkable grid from every clear spawn. Step up <= 0.30, mantle <= 1.75, fall any distance.
  const min = -half + 0.6, max = half - 0.6;
  const N = Math.ceil((max - min) / GRID);
  const idx = (x, z) => {
    const ix = Math.round((x - min) / GRID), iz = Math.round((z - min) / GRID);
    if (ix < 0 || iz < 0 || ix > N || iz > N) return -1;
    return iz * (N + 1) + ix;
  };
  const at = (id) => {
    const ix = id % (N + 1), iz = (id / (N + 1)) | 0;
    return [min + ix * GRID, min + iz * GRID];
  };
  const seen = new Float32Array((N + 1) * (N + 1));
  seen.fill(NaN);
  const q = [];
  const seed = (x, z, g) => {
    const id = idx(x, z); if (id < 0 || !Number.isNaN(seen[id])) return;
    const [px, pz] = pushOut(Hsh, x, z, R, g + 0.05);
    if (Math.hypot(px - x, pz - z) > 0.12) return;
    seen[id] = g; q.push(id);
  };
  for (const p of [...red, ...blue]) if (standOk(p.x, p.z)) seed(p.x, p.z, ground(Hsh, p.x, p.z, 0));
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let guard = 0;
  while (q.length && guard++ < 400000) {
    const id = q.pop();
    const g = seen[id];
    const [x, z] = at(id);
    for (const [dx, dz] of dirs) {
      const nx = x + dx * GRID, nz = z + dz * GRID;
      const nid = idx(nx, nz); if (nid < 0 || !Number.isNaN(seen[nid])) continue;
      let ng = null;
      const [px, pz] = pushOut(Hsh, nx, nz, R, g + STEP);
      if (Math.hypot(px - nx, pz - nz) < 0.1) ng = ground(Hsh, px, pz, g);
      else {
        const top = tallest(Hsh, nx, nz, g + CLIMB, g + 0.22);
        if (top != null) {
          const [qx, qz] = pushOut(Hsh, nx, nz, R, top + 0.05);
          if (Math.hypot(qx - nx, qz - nz) < 0.1) ng = top;
        }
      }
      if (ng == null) continue;
      seen[nid] = ng; q.push(nid);
    }
  }
  const visitedNear = (x, z, y, rad, tol) => {
    let best = null;
    const r = Math.ceil(rad / GRID);
    const id0 = idx(x, z); if (id0 < 0) return null;
    const ix0 = id0 % (N + 1), iz0 = (id0 / (N + 1)) | 0;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const ix = ix0 + dx, iz = iz0 + dz;
      if (ix < 0 || iz < 0 || ix > N || iz > N) continue;
      const id = iz * (N + 1) + ix;
      if (Number.isNaN(seen[id])) continue;
      const [cx, cz] = at(id);
      const d = Math.hypot(cx - x, cz - z);
      if (d > rad) continue;
      if (Math.abs(seen[id] - y) > tol) continue;
      if (!best || d < best.d) best = { d, g: seen[id], x: cx, z: cz };
    }
    return best;
  };
  const reach = (x, z, y, what, rad = 1.05, tol = 0.45) => {
    const hit = visitedNear(x, z, y, rad, tol);
    if (!hit) {
      const any = visitedNear(x, z, y, 2.5, 8);
      errors.push({ kind: what.kind, msg: what.msg, x: +x.toFixed(2), z: +z.toFixed(2), y, nearest: any ? { g: +any.g.toFixed(2), d: +any.d.toFixed(2) } : null });
    }
  };
  [...red, ...blue].forEach((p, i) => reach(p.x, p.z, 0, { kind: 'reach', msg: 'spawn ' + i + ' is not on the walkable map' }, 0.8, 0.45));
  const decks = (arena.meta && arena.meta.decks) || [];
  for (const [x, z, y] of decks) reach(x + ox, z + oz, y, { kind: 'deck', msg: 'deck is not reached by stairs' }, 1.3, 0.4);

  // Nobody walks through a wall or a fence at ground level (lift = one step).
  const thin = cols.filter(c => c.tag === 'fence' || c.tag === 'wall' || c.tag === 'house' || c.tag === 'screen' || c.tag === 'quay' || c.tag === 'facade' || c.tag === 'shop' || c.tag === 'motel' || c.tag === 'warehouse');
  let probed = 0;
  for (const c of thin) {
    if (probed > 90) break;
    const dx = c.x1 - c.x0, dz = c.z1 - c.z0;
    if (dx < 0.05 || dz < 0.05) continue;
    if (Math.min(dx, dz) > 1.4 && c.tag !== 'screen' && c.tag !== 'quay') continue; // skip thick volumes; the faces of thin walls are the leak test
    probed++;
    const alongX = dx >= dz;
    const samples = 3;
    for (let s = 0; s < samples; s++) {
      const u = (s + 1) / (samples + 1);
      const cx = c.x0 + dx * (alongX ? u : 0.5), cz = c.z0 + dz * (alongX ? 0.5 : u);
      for (const dir of [-1, 1]) {
        const startX = alongX ? cx : (dir < 0 ? c.x0 - 0.9 : c.x1 + 0.9);
        const startZ = alongX ? (dir < 0 ? c.z0 - 0.9 : c.z1 + 0.9) : cz;
        const [sx0, sz0] = pushOut(Hsh, startX, startZ, R, STEP);
        if (Math.hypot(sx0 - startX, sz0 - startZ) > 0.12) continue; // already inside another solid (the map edge behind a perimeter fence)
        let x = startX, z = startZ;
        const step = 0.08;
        const sx = alongX ? 0 : (dir < 0 ? step : -step);
        const sz = alongX ? (dir < 0 ? step : -step) : 0;
        const mid = alongX ? (c.z0 + c.z1) / 2 : (c.x0 + c.x1) / 2;
        const side0 = Math.sign((alongX ? startZ : startX) - mid);
        let bad = false;
        for (let k = 0; k < 18; k++) {
          const [px, pz] = pushOut(Hsh, x + sx, z + sz, R, STEP);
          x = px; z = pz;
          const side = Math.sign((alongX ? z : x) - mid);
          if (inside(c, x, z) || (side0 && side && side !== side0)) { bad = true; break; }
        }
        if (bad) errors.push({ kind: c.tag === 'fence' ? 'fence' : 'wall', msg: 'passed through ' + (c.tag || 'wall'), x: +x.toFixed(2), z: +z.toFixed(2), box: [+c.x0.toFixed(2), +c.x1.toFixed(2), +c.z0.toFixed(2), +c.z1.toFixed(2)] });
      }
    }
  }

  // Eye-height sight: a low crate does not hide a spawn. A wall, fence or bus does.
  const sight = cols.filter(c => c.active !== false && !SEE_THROUGH.has(c.tag) && (c.h == null || c.h >= EYE));
  for (const a of red) for (const b of blue) {
    let blocked = false;
    for (const c of sight) {
      if (c.x1 < Math.min(a.x, b.x) - 0.2 || c.x0 > Math.max(a.x, b.x) + 0.2 || c.z1 < Math.min(a.z, b.z) - 0.2 || c.z0 > Math.max(a.z, b.z) + 0.2) continue;
      if (segRect(a.x, a.z, b.x, b.z, c, 0, false) >= 0) { blocked = true; break; }
    }
    if (!blocked) errors.push({ kind: 'los', msg: 'spawn line of sight', ax: +a.x.toFixed(1), az: +a.z.toFixed(1), bx: +b.x.toFixed(1), bz: +b.z.toFixed(1) });
  }

  for (const p of arena.zombieSpawns || []) {
    const y = p.y || 0;
    const [px, pz] = pushOut(Hsh, p.x, p.z, 0.3, y + STEP);
    if (Math.hypot(px - p.x, pz - p.z) > 0.2) errors.push({ kind: 'zombie', msg: 'zombie spawn inside a collider', x: +p.x.toFixed(2), z: +p.z.toFixed(2), y });
  }

  return { ok: errors.length === 0, errors, draws: st.drawCalls, tris: st.triangles, colliders: st.colliders, probed };
}
