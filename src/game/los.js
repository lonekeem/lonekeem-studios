// AQG-141: exact 2D line-of-sight / segment-vs-wall tests shared by Story/Survival (game.js) and Online Quiet Falls (map.js Colliders).
// A collider is an axis-aligned rect { x0, x1, z0, z1 } (+ optional tag / active / skip). Walls, closed doors, fences, buildings block;
// things you can see / spit over (water, river banks, docks, seats, camp fires, furniture, chests) do not.
// Rects that contain either end of the segment are ignored (a player on the lighthouse stairs or a zombie that clipped into a prop
// must not lose sight of everything), so only a rect the segment ENTERS between its two ends counts as a wall in the way.
export const SEE_THROUGH = new Set(['water', 'bank', 'dock', 'seat', 'fire', 'furn', 'shchest']);

/** solid for line of sight / projectiles? */
export function losSolid(c) {
  if (!c || c.skip || c.active === false || c.noLos) return false;
  const t = c.tag; if (!t) return true;
  return !SEE_THROUGH.has(t);
}

/** entry parameter t (0..1) where segment (x0,z0)->(x1,z1) first enters rect c grown by pad, or -1 (miss / an end inside the rect) */
export function segRect(x0, z0, x1, z1, c, pad = 0, strict = false) {
  const ax = c.x0 - pad, bx = c.x1 + pad, az = c.z0 - pad, bz = c.z1 + pad;
  const in0 = x0 > ax && x0 < bx && z0 > az && z0 < bz, in1 = x1 > ax && x1 < bx && z1 > az && z1 < bz;
  if (strict) { if (in0) return 0; } /* projectile sweeps: a short substep that ends INSIDE a wall is a hit (it must never tunnel through a .3 m wall) */
  else if (in0 || in1) return -1;
  const dx = x1 - x0, dz = z1 - z0; let t0 = 0, t1 = 1;
  if (Math.abs(dx) < 1e-9) { if (x0 <= ax || x0 >= bx) return -1; }
  else { let ta = (ax - x0) / dx, tb = (bx - x0) / dx; if (ta > tb) { const s = ta; ta = tb; tb = s; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return -1; }
  if (Math.abs(dz) < 1e-9) { if (z0 <= az || z0 >= bz) return -1; }
  else { let ta = (az - z0) / dz, tb = (bz - z0) / dz; if (ta > tb) { const s = ta; ta = tb; tb = s; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return -1; }
  return t0;
}

/** first blocking t along the segment over a plain array of rects (Story world.colliders), or -1 */
export function segHitList(list, x0, z0, x1, z1, pad = 0, strict = false) {
  if (!list) return -1; let best = -1;
  const mnx = Math.min(x0, x1) - pad, mxx = Math.max(x0, x1) + pad, mnz = Math.min(z0, z1) - pad, mxz = Math.max(z0, z1) + pad;
  for (let i = 0; i < list.length; i++) { const c = list[i]; if (c.x1 < mnx || c.x0 > mxx || c.z1 < mnz || c.z0 > mxz) continue; if (!losSolid(c)) continue;
    const t = segRect(x0, z0, x1, z1, c, pad, strict); if (t >= 0 && (best < 0 || t < best)) best = t; }
  return best;
}

/** first blocking t over a uniform grid (map.js Colliders: g Map of cell -> rect list, cell size C, key(i,j)), Amanatides-Woo cell walk */
export function segHitGrid(col, x0, z0, x1, z1, pad = 0, strict = false) {
  const C = col.cell; let best = -1; const seen = new Set();
  const visit = (i, j) => { for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { if (pad <= 0 && (di || dj)) continue; const L = col.g.get(col.key(i + di, j + dj)); if (!L) continue;
    for (const c of L) { if (seen.has(c)) continue; seen.add(c); if (!losSolid(c)) continue; const t = segRect(x0, z0, x1, z1, c, pad, strict); if (t >= 0 && (best < 0 || t < best)) best = t; } } };
  let i = Math.floor(x0 / C), j = Math.floor(z0 / C); const ie = Math.floor(x1 / C), je = Math.floor(z1 / C);
  const dx = x1 - x0, dz = z1 - z0; const si = dx > 0 ? 1 : dx < 0 ? -1 : 0, sj = dz > 0 ? 1 : dz < 0 ? -1 : 0;
  const tdx = si ? Math.abs(C / dx) : Infinity, tdz = sj ? Math.abs(C / dz) : Infinity;
  let tmx = si > 0 ? ((i + 1) * C - x0) / dx : si < 0 ? (i * C - x0) / dx : Infinity; let tmz = sj > 0 ? ((j + 1) * C - z0) / dz : sj < 0 ? (j * C - z0) / dz : Infinity;
  for (let n = 0; n < 4096; n++) { visit(i, j); if (i === ie && j === je) break; if (tmx < tmz) { if (tmx > 1) break; i += si; tmx += tdx; } else { if (tmz > 1) break; j += sj; tmz += tdz; } }
  return best;
}
