// Camera collision test for the multiplayer town (kept out of town.js): is a camera point inside a wall, tall prop, tree or car?
//   if (camBlocked(W, cars, me.drv, px, py, pz)) ...   // used by the spring-arm loop in town.js
// Cars are tested as real oriented boxes (the old two-circle test left a gap between the circles and the sides), props by height.
const CAR_HALF_W = 1.0, CAR_H = 1.85, M = .3; // car body is +-0.95 wide and up to 1.71 high (measured) + camera margin
const WALL_H = 3.2, POLE_H = 7.8, LOW_H = 2.2;
export function camBlocked(W, cars, ignore, x, y, z, opt) {
  if (y < .18) return true; // below the ground
  opt = opt || {}; const col = W.col, C = col.cell, r = .28, skip = opt.skipRect, skipFurn = !!opt.skipFurn;
  if (y < WALL_H + .5) { const i0 = Math.floor((x - r) / C), i1 = Math.floor((x + r) / C), j0 = Math.floor((z - r) / C), j1 = Math.floor((z + r) / C);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const L = col.g.get(col.key(i, j)); if (!L) continue;
      for (const c of L) { if (!c.active) continue; if (x < c.x0 - r || x > c.x1 + r || z < c.z0 - r || z > c.z1 + r) continue;
        const tag = c.tag || '';
        if (skip && (tag === 'wall' || tag.startsWith('door') || (skipFurn && tag === 'furn'))) { if (c.x0 > skip.x0 - .35 && c.x1 < skip.x1 + .35 && c.z0 > skip.z0 - .35 && c.z1 < skip.z1 + .35) continue; }
        const tall = tag === 'fdblock' ? 1.1 : (c.x1 - c.x0 < .75 && c.z1 - c.z0 < .75) ? POLE_H : tag === 'wall' ? WALL_H : tag.startsWith('door') ? 2.4 : LOW_H; // (fdblock = low roadblock cover: shots and the camera clear it) thin posts/pillars are tall, furniture and pumps are low
        if (y < tall + .2) return true; } } }
  else if (y < POLE_H) { const i = Math.floor(x / C), j = Math.floor(z / C); const L = col.g.get(col.key(i, j)); if (L) for (const c of L) if (c.active && c.x1 - c.x0 < .75 && c.z1 - c.z0 < .75 && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return true; }
  if (y < CAR_H + M && cars) for (const k of cars) { if (k === ignore || (k.g && !k.g.visible)) continue; const dx = x - k.x, dz = z - k.z; if (dx * dx + dz * dz > 20) continue; const s = Math.sin(k.ry), c = Math.cos(k.ry); const lz = dx * s + dz * c, lx = dx * c - dz * s; // local forward / side
    if (Math.abs(lz) < k.L / 2 + .1 + M && Math.abs(lx) < CAR_HALF_W + M) return true; }
  return false;
}

/** Spring arm: from `tgt` along the camera direction (yaw/pitch, length dd). If something blocks it, first tilt the arm UP (over cars and low walls),
 *  then shorten it. Returns { x, y, z (unit direction), dist, hit }. */
export function armSolve(W, cars, ignore, tgt, yaw, pitch, dd) {
  const dirOf = p => [-Math.sin(yaw) * Math.cos(p), Math.sin(p), -Math.cos(yaw) * Math.cos(p)];
  const freeOf = (dir) => { for (let d = .6; d <= dd + .01; d += .3) if (camBlocked(W, cars, ignore, tgt.x + dir[0] * d, tgt.y + dir[1] * d, tgt.z + dir[2] * d)) return Math.max(.7, d - .45); return dd; };
  let dir = dirOf(pitch), free = freeOf(dir), best = { dir, free, pitch };
  if (free < dd * .92) for (let p = pitch + .1; p <= 1.2; p += .1) { const dr = dirOf(p), f = freeOf(dr); if (f > best.free + .05) best = { dir: dr, free: f, pitch: p }; if (f >= dd * .92) break; }
  return { x: best.dir[0], y: best.dir[1], z: best.dir[2], dist: best.free, hit: best.free < dd - .01 };
}

/** v1.9.261: exact, allocation-free bullet-vs-wall test for EVERY mode. The old wallDist samples the ray every 0.3 m (and the TDM / bot checks every 0.25 - 0.9 m),
 *  which can step over thin house walls. This walks the collider grid cell by cell (Amanatides-Woo) and tests each box with the slab method, using the same
 *  wall / door / fence / low-prop heights as camBlocked. Returns the ray distance (t0 <= t <= t1) where the bullet first enters a solid box, or t1. Boxes that
 *  already contain the start point are ignored (a player pressed into a wall can still shoot out). No arrays or vectors are created. */
export function shotClip(col, ox, oy, oz, dx, dy, dz, t0, t1) {
  const C = col.cell, sx = ox + dx * t0, sz = oz + dz * t0, ex = ox + dx * t1, ez = oz + dz * t1; let best = t1;
  const si = dx > 0 ? 1 : dx < 0 ? -1 : 0, sj = dz > 0 ? 1 : dz < 0 ? -1 : 0; if (!si && !sj) return t1;
  let i = Math.floor(sx / C), j = Math.floor(sz / C); const ie = Math.floor(ex / C), je = Math.floor(ez / C);
  const tdx = si ? Math.abs(C / dx) : Infinity, tdz = sj ? Math.abs(C / dz) : Infinity;
  let tmx = si > 0 ? t0 + ((i + 1) * C - sx) / dx : si < 0 ? t0 + (i * C - sx) / dx : Infinity, tmz = sj > 0 ? t0 + ((j + 1) * C - sz) / dz : sj < 0 ? t0 + (j * C - sz) / dz : Infinity;
  for (let n = 0; n < 600; n++) {
    const L = col.g.get(col.key(i, j));
    if (L) for (let q = 0; q < L.length; q++) { const c = L[q]; if (!c.active) continue;
      let ta = t0, tb = best;
      if (dx > -1e-9 && dx < 1e-9) { if (ox <= c.x0 || ox >= c.x1) continue; } else { let a = (c.x0 - ox) / dx, b = (c.x1 - ox) / dx; if (a > b) { const w = a; a = b; b = w; } if (a > ta) ta = a; if (b < tb) tb = b; if (ta > tb) continue; }
      if (dz > -1e-9 && dz < 1e-9) { if (oz <= c.z0 || oz >= c.z1) continue; } else { let a = (c.z0 - oz) / dz, b = (c.z1 - oz) / dz; if (a > b) { const w = a; a = b; b = w; } if (a > ta) ta = a; if (b < tb) tb = b; if (ta > tb) continue; }
      if (ta <= t0 + 1e-6) continue; /* the start is already inside this box */
      const tag = c.tag || '', tall = tag === 'fdblock' ? 1.1 : (c.x1 - c.x0 < .75 && c.z1 - c.z0 < .75) ? POLE_H : tag === 'wall' ? WALL_H : tag.startsWith('door') ? 2.4 : LOW_H;
      const y = oy + dy * ta; if (y < tall + .2 && y > -.2 && ta < best) best = ta; }
    if (i === ie && j === je) break;
    if (tmx < tmz) { if (tmx > best) break; i += si; tmx += tdx; } else { if (tmz > best) break; j += sj; tmz += tdz; }
  }
  return best < t1 ? Math.max(t0 + .02, best - .12) : t1;
}

/** v1.9.263: the farmhouse keeps its interior walls and solid furniture in its own list (they stop feet, but they are not in the town collider grid),
 *  so bullets went through them. Exact slab test against those boxes, height aware (y0..y1), no allocations. Returns the first hit distance or t1. */
export function shotClipFarm(mlvs, ox, oy, oz, dx, dy, dz, t0, t1) {
  if (!mlvs || !mlvs.length) return t1; let best = t1; const ex = ox + dx * t1, ez = oz + dz * t1;
  for (let m = 0; m < mlvs.length; m++) { const H = mlvs[m]; if (!H || !H.house || !H.walls || !H.rect) continue; const R = H.rect;
    if (Math.max(ox, ex) < R.x0 - 1 || Math.min(ox, ex) > R.x1 + 1 || Math.max(oz, ez) < R.z0 - 1 || Math.min(oz, ez) > R.z1 + 1) continue;
    for (let pass = 0; pass < 2; pass++) { const WL = pass ? H.lintels : H.walls; if (!WL) continue;
      for (let q = 0; q < WL.length; q++) { const w = WL[q], r = w.r; let ta = t0, tb = best;
        if (dx > -1e-9 && dx < 1e-9) { if (ox <= r[0] || ox >= r[1]) continue; } else { let a = (r[0] - ox) / dx, b = (r[1] - ox) / dx; if (a > b) { const u = a; a = b; b = u; } if (a > ta) ta = a; if (b < tb) tb = b; if (ta > tb) continue; }
        if (dz > -1e-9 && dz < 1e-9) { if (oz <= r[2] || oz >= r[3]) continue; } else { let a = (r[2] - oz) / dz, b = (r[3] - oz) / dz; if (a > b) { const u = a; a = b; b = u; } if (a > ta) ta = a; if (b < tb) tb = b; if (ta > tb) continue; }
        if (ta <= t0 + 1e-6) continue; const y = oy + dy * ta; if (y < w.y0 || y > w.y1) continue; if (ta < best) best = ta; } } }
  return best < t1 ? Math.max(t0 + .02, best - .08) : t1;
}
