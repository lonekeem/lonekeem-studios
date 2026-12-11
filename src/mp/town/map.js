// "Quiet Falls": the original 2x2 core (25 houses: 7 enterable, 18 closed instanced exteriors, a store, a gas station, sheds)
// plus an outer ring of streets — Willow Park, Quiet Falls School, Cedar Plaza, more houses. Some enterable buildings are infested (see infest.js). CORE lots stay fixed so
// co-op mission spots (crates, Marcus shed, store, radio tower, evac) do not move. New roads live on CFG.ZR/XR.
import * as THREE from 'three';
import { trackTrees } from './treeclear.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grassGroundMaterial } from '../../game/grassTex.js';
import { Builder, boxGeo, mulberry, makeMats, bloodTex, crackTex, weedTex, signTex, groundTex, klTex } from './kit.js';
import { makeBuilding, gableGeo, plain, hash, COLORS, FACE_ROT, H } from './building.js';
import { placeOuterHouses, addDistricts } from './districts.js';
import { addRing2, ring2Fence, RING2_CARS } from './ring2.js';
import { addWilds, WILDS_CARS } from './wilds.js';
import { SEMI_CARS } from './semiSpawns.js';
import { registerClosedHouse } from './shells.js';
import { segHitGrid } from '../../game/los.js';

// CORE is the original 2x2 town used by genLots (do not add roads here — that would move existing houses).
export const CORE = { ZR: [-24, 24], XR: [-24, 24], EXT: 80, HOUSES: 25, ENTERABLE: 7 };
// v1.9.62 (world update): a second outer ring (z = +-136, x = +-168), wider roads (10 m), map ~424 x 352 m. Core lots still use the old 4 m half-width (LOT_R) so no house moves.
export const CFG = { ZR: [-136, -72, -24, 24, 72, 136], XR: [-168, -104, -24, 24, 104, 168], EXT: 80, HOUSES: 25, ENTERABLE: 7, ROAD_HALF: 5 };
// TOWN is the original Quiet Falls grid (lots, mission spots, street lamps).
// MAINLAND is the v1.9.141 country (~1600 x 1520 m). BOUNDS is the walkable world after the v1.9.144 islands (~2800 x 2440 m).
export const TOWN = { x: 212, z: 176 };
export const MAINLAND = { x: 800, z: 760 };
export const BOUNDS = { x: 1400, z: 1220 }; export const ROAD_HALF = 5; const LOT_R = 4;

// ---------- spatial grid of rect colliders ----------
export class Colliders {
  constructor(cell = 8) { this.cell = cell; this.g = new Map(); this.list = []; this.nav = null; }
  key(i, j) { return i * 4096 + j; }
  // AQG-146: h = top height (m) of a low obstacle you can jump onto / vault over; undefined = full-height wall (always solid)
  add(x0, x1, z0, z1, tag = '', active = true, h) { const c = { x0, x1, z0, z1, tag, active: false }; if (h != null) c.h = h; this.list.push(c); const C = this.cell; for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) { const k = this.key(i, j); (this.g.get(k) || this.g.set(k, []).get(k)).push(c); } this.set(c, active); return c; }
  set(c, on) { if (c.active === on) return; c.active = on; if (this.nav) this.nav.mark(c, on ? 1 : -1); }
  // lift (optional) = the player's feet height + step: low obstacles whose top is at or below it do not block (you are above them)
  push(x, z, r, ignore, lift) { const C = this.cell; let hit = false;
    for (let it = 0; it < 2; it++) for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) { const L = this.g.get(this.key(i, j)); if (!L) continue;
      for (const c of L) { if (!c.active || c === ignore || (lift != null && c.h != null && c.h <= lift)) continue; const qx = Math.max(c.x0, Math.min(x, c.x1)), qz = Math.max(c.z0, Math.min(z, c.z1)); const dx = x - qx, dz = z - qz; const d2 = dx * dx + dz * dz; if (d2 >= r * r) continue; hit = true;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); x = qx + dx / d * r; z = qz + dz / d * r; } else { const l = x - c.x0, rr = c.x1 - x, t = z - c.z0, b = c.z1 - z, m = Math.min(l, rr, t, b); if (m === l) x = c.x0 - r; else if (m === rr) x = c.x1 + r; else if (m === t) z = c.z0 - r; else z = c.z1 + r; } } }
    return [x, z, hit]; }
  hit(x, z, r) { return this.push(x, z, r)[2]; }
  /** AQG-141: exact segment test (the old 1 m point samples stepped straight over .3 m house walls, so zombies saw / spat / bit through them). first blocking t (0..1) or -1 */
  segHit(x0, z0, x1, z1, pad = 0, strict = false) { return segHitGrid(this, x0, z0, x1, z1, pad, strict); }
  los(x0, z0, x1, z1) { return segHitGrid(this, x0, z0, x1, z1, 0) < 0; }
  /** active colliders whose box comes within R of (x, z) */
  near(x, z, R) { const C = this.cell, out = new Set(); for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) { const L = this.g.get(this.key(i, j)); if (!L) continue; for (const c of L) if (c.active && x > c.x0 - R && x < c.x1 + R && z > c.z0 - R && z < c.z1 + R) out.add(c); } return [...out]; }
}
const NDX = [1, -1, 0, 0, 1, -1, 1, -1], NDZ = [0, 0, 1, -1, 1, 1, -1, -1];
export class Nav { // Counted blockers (doors toggle) and a BFS flow field to the player.
  // Cell is 3 m on the ~2800 x 2440 m island map so the nav arrays stay near the old size.
  constructor(col, cell = 1) {
    this.cell = cell || 1;
    this.W = Math.ceil((BOUNDS.x * 2) / this.cell);
    this.Hh = Math.ceil((BOUNDS.z * 2) / this.cell);
    this.ox = -BOUNDS.x; this.oz = -BOUNDS.z;
    this.cnt = new Uint8Array(this.W * this.Hh);
    this.dist = new Float32Array(this.W * this.Hh).fill(1e9);
    this.q = new Int32Array(this.W * this.Hh);
    col.nav = this;
  }
  _ij(x, z) { return [Math.floor((x - this.ox) / this.cell), Math.floor((z - this.oz) / this.cell)]; }
  mark(c, d) { const m = .32; const [i0r, j0r] = this._ij(c.x0 - m, c.z0 - m), [i1r, j1r] = this._ij(c.x1 + m, c.z1 + m); const i0 = Math.max(0, i0r), i1 = Math.min(this.W - 1, i1r), j0 = Math.max(0, j0r), j1 = Math.min(this.Hh - 1, j1r); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * this.W + i; this.cnt[k] = Math.max(0, this.cnt[k] + d); } }
  idx(x, z) { const [i, j] = this._ij(x, z); return i < 0 || j < 0 || i >= this.W || j >= this.Hh ? -1 : j * this.W + i; }
  field(gx, gz) { let s = this.idx(gx, gz); if (s < 0) return; if (this.cnt[s]) { let best = -1; for (let r = 1; r < 5 && best < 0; r++) for (let dj = -r; dj <= r && best < 0; dj++) for (let di = -r; di <= r; di++) { const k = s + dj * this.W + di; if (k >= 0 && k < this.cnt.length && !this.cnt[k]) { best = k; break; } } if (best < 0) return; s = best; }
    const D = this.dist, W = this.W, N = D.length, q = this.q, cell = this.cell; const rad = 150; const [ia, ja] = this._ij(gx - rad, gz - rad), [ib, jb] = this._ij(gx + rad, gz + rad); const i0 = Math.max(0, ia), i1 = Math.min(W - 1, ib), j0 = Math.max(0, ja), j1 = Math.min(this.Hh - 1, jb); for (let j = j0; j <= j1; j++) { const row = j * W; D.fill(1e9, row + i0, row + i1 + 1); } let h = 0, t = 0; q[t++] = s; D[s] = 0;
    const maxStep = 130 / cell; while (h < t) { const c = q[h++], cd = D[c], ci = c % W; if (cd > maxStep) continue; /* zombies only path toward you inside ~130 m */ for (let k = 0; k < 8; k++) { const di = NDX[k], dj = NDZ[k], ni = ci + di; if (ni < 0 || ni >= W) continue; const n = c + dj * W + di; if (n < 0 || n >= N || this.cnt[n]) continue; if (k > 3 && (this.cnt[c + di] || this.cnt[c + dj * W])) continue; const nd = cd + (k > 3 ? 1.414 : 1); if (nd < D[n]) { D[n] = nd; q[t++] = n; } } } }
  dir(x, z) { const c = this.idx(x, z); if (c < 0) return null; const W = this.W, D = this.dist; let best = D[c], bk = -1; const ci = c % W; for (let k = 0; k < 8; k++) { const di = NDX[k], dj = NDZ[k], ni = ci + di; if (ni < 0 || ni >= W) continue; const n = c + dj * W + di; if (n < 0 || n >= D.length) continue; if (k > 3 && (this.cnt[c + di] || this.cnt[c + dj * W])) continue; if (D[n] < best - 1e-3) { best = D[n]; bk = k; } } if (bk < 0) return D[c] >= 1e8 ? null : [0, 0]; const l = Math.hypot(NDX[bk], NDZ[bk]); return [NDX[bk] / l, NDZ[bk] / l]; }
}

// ---------- lots (generated) ----------
export function genLots() { // houses along every east-west road, both sides, in spans between/outside the north-south roads
  const lots = []; const R = LOT_R; const spans = []; const xs = [-CORE.EXT, ...CORE.XR.flatMap(x => [x - R - 4, x + R + 4]), CORE.EXT];
  for (let i = 0; i < xs.length; i += 2) spans.push([xs[i], xs[i + 1]]);
  for (const z0 of CORE.ZR) for (const side of [-1, 1]) for (const [a, b] of spans) { const pitch = 11, n = Math.floor((b - a) / pitch); if (n < 1) continue; const off = (b - a - n * pitch) / 2;
    for (let k = 0; k < n; k++) { const cx = a + off + (k + .5) * pitch; const d = 9; const cz = z0 + side * (10 + d / 2); lots.push({ cx, cz, w: 9, d, face: side > 0 ? 'N' : 'S', road: z0, side }); } }
  lots.sort((p, q) => Math.hypot(p.cx, p.cz) - Math.hypot(q.cx, q.cz)); lots.forEach((l, i) => { l.id = 'L' + i; }); return lots;
}
export const SPECIAL = [{ id: 'store', kind: 'store', cx: 0, cz: -11, w: 18, d: 12, face: 'S', ci: 3, locked: 0 },   { id: 'shed1', kind: 'shed', cx: -40, cz: 1, w: 4, d: 3.4, face: 'S', ci: 1, locked: 1 }, { id: 'shed2', kind: 'shed', cx: 40, cz: 6, w: 4, d: 3.4, face: 'W', ci: 4, locked: 0 }, { id: 'shed3', kind: 'shed', cx: -14, cz: 0, w: 4, d: 3.4, face: 'N', ci: 8, locked: 1 }];
// Reserved free lot for the gas station (faces the road z=-24, i.e. pumps near z=-13.5, kiosk behind): x 31..62, z -20..-1. Houses never use it.
export const GAS_LOT = { x0: 31, x1: 62, z0: -20, z1: -1, roadZ: -24, pumpZ: -13.5, kioskCX: 46, kioskCZ: -5.5 };
// Player start (a few steps from c1/c13 on the main cross street) and respawn.
export const SPAWN = { x: -6, z: 21.5, ry: Math.PI / 2 };
export const CAR_SPAWNS = [
  { id: 'c1', m: 'sedan', x: -12, z: 26.1, ry: Math.PI / 2, fuel: .55, lock: 0, tint: '#8a3b34' }, { id: 'c2', m: 'suv', x: 8, z: 21.8, ry: -Math.PI / 2 + .06, fuel: .22, lock: 1, tint: '#3d5a73' },
  { id: 'c3', m: 'hatchback-sports', x: 33, z: 25.5, ry: Math.PI / 2 + .35, fuel: .8, lock: 1, tint: '#c2a23a' }, { id: 'c4', m: 'van', x: -26, z: 10, ry: .05, fuel: .08, lock: 1, tint: '#d8d4c6' },
  { id: 'c5', m: 'sedan', x: -10, z: -21.8, ry: Math.PI / 2 + .1, fuel: .4, lock: 1, tint: '#4b6b4b' }, { id: 'c6', m: 'suv-luxury', x: 10, z: -26.2, ry: -Math.PI / 2 - .12, fuel: .7, lock: 1, tint: '#232529' },
  { id: 'c7', m: 'truck', x: 41, z: -15.9, ry: Math.PI / 2, fuel: .0, lock: 0, tint: '#8e5b2e' }, { id: 'c8', m: 'sedan', x: 52, z: -11.1, ry: -Math.PI / 2, fuel: .12, lock: 0, tint: '#7a7f86' },
  { id: 'c9', m: 'hatchback-sports', x: 4, z: -22.6, ry: .55, fuel: .35, lock: 2, tint: '#a8322d' }, { id: 'c10', m: 'suv', x: -48, z: -26, ry: Math.PI / 2, fuel: .9, lock: 1, tint: '#6b7a52' },
  { id: 'c11', m: 'sedan', x: 22, z: -8, ry: Math.PI + .1, fuel: .5, lock: 1, tint: '#9a8f78' }, { id: 'c12', m: 'van', x: -23.8, z: -44, ry: .1, fuel: .3, lock: 0, tint: '#3c4a63' },
  { id: 'c13', m: 'sedan', x: 20, z: -22, ry: -Math.PI / 2, fuel: .65, lock: 0, tint: '#b8b3a6' }, { id: 'c14', m: 'suv', x: 24.2, z: 44, ry: Math.PI + .6, fuel: .45, lock: 1, tint: '#7c3b52' },
  { id: 'c15', m: 'sedan', x: 8, z: -66, ry: Math.PI / 2, fuel: .4, lock: 1, tint: '#6a7a4a' }, { id: 'c16', m: 'van', x: -14, z: -65.5, ry: Math.PI / 2 + .08, fuel: .2, lock: 1, tint: '#c2b8a0' },
  { id: 'c17', m: 'suv', x: -108.6, z: -8, ry: 0, fuel: .55, lock: 1, tint: '#3d4a63' }, { id: 'c18', m: 'sedan', x: -108.6, z: 8, ry: Math.PI, fuel: .15, lock: 0, tint: '#8a5340' },
  { id: 'c19', m: 'hatchback-sports', x: 20, z: 73.8, ry: Math.PI / 2, fuel: .7, lock: 1, tint: '#c9a23a' }, { id: 'c20', m: 'truck', x: 105.8, z: 20, ry: 0, fuel: .3, lock: 1, tint: '#5a5e62' },
  { id: 'c21', m: 'suv', x: -20, z: 70.2, ry: -Math.PI / 2, fuel: .6, lock: 0, tint: '#4a6a58' }, { id: 'c22', m: 'sedan', x: -40, z: -73.8, ry: Math.PI / 2, fuel: .25, lock: 1, tint: '#9a8a72' },
];
// v1.9.163 (AQG-83): three original sports cars (fastest in the game), unlocked with good fuel, parked at the curb near spawn
CAR_SPAWNS.push({ id: 'sp1', m: 'sports', x: -20.6, z: 49.4, ry: Math.PI, fuel: .9, lock: 0, tint: '#d81e2c' }, { id: 'sp2', m: 'sports', x: 20.6, z: 57.7, ry: 0, fuel: .85, lock: 0, tint: '#1f6fe0' }, { id: 'sp3', m: 'sports', x: -58.1, z: 20.6, ry: Math.PI / 2, fuel: .9, lock: 0, tint: '#f2b705' });
CAR_SPAWNS.push(...RING2_CARS); // v1.9.62 parked cars of the second ring (ambulances, police, taxis, trucks...)
CAR_SPAWNS.push(...WILDS_CARS);
CAR_SPAWNS.push(...SEMI_CARS); // v1.9.18x (AQG-99): semi rigs at truck stops, gas stations, the logging camp, the warehouse and on the highways
export const BODIES = [{ x: -4, z: 23, ry: 1.1, k: 'h' }, { x: 12, z: -22, ry: .3, k: 'h' }, { x: 26, z: -24, ry: 4, k: 'z' }, { x: -24.5, z: 0, ry: 5, k: 'h' }, { x: -23, z: -12, ry: 1.7, k: 'z' }, { x: 24.5, z: 12, ry: 2, k: 'h' },
  { x: 44, z: -10, ry: 3, k: 'h' }, { x: 49, z: -11, ry: 1, k: 'z' }, { x: -7, z: -19, ry: 2.8, k: 'h' }, { x: 1, z: -19.3, ry: .2, k: 'z' }, { x: 17, z: 23.5, ry: 4.4, k: 'h' }, { x: -23.5, z: 33, ry: 1.9, k: 'h' }, { x: -34, z: -22, ry: 5.7, k: 'z' }, { x: 0, z: 62, ry: 2.1, k: 'h' }, { x: -10, z: -62, ry: .8, k: 'z' }, { x: -110, z: 4, ry: 4.2, k: 'h' }, { x: 92, z: 18, ry: 1.4, k: 'z' }];

// ---------- closed (instanced) house variants ----------
function part(geos, mat, x0, x1, y0, y1, z0, z1, color) { const g = boxGeo(x1 - x0, y1 - y0, z1 - z0, 2, [(x0 * 3.1) % 1, (y0 * 1.7) % 1]); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); geos.push(g.toNonIndexed()); }
function variantGeos(v, w, d) { const hw = w / 2, hd = d / 2, g = []; const two = v === 1, Hh = two ? 5.4 : v === 3 ? 3.0 : 2.8; part(g, 0, -hw, hw, 0, Hh, -hd, hd, '#ffffff');
  // v1.9.62 detail pass (closed houses): stone base, corner boards, eave fascia, shutters + sills + mullions, back windows, door step + lamp, chimney, downspouts, AC unit
  const TRIM = '#ece8dc', SH = ['#3f5243', '#3d4a5e', '#5a3a32', '#4a4a4a'][v];
  part(g, 0, -hw - .06, hw + .06, 0, .42, -hd - .06, hd + .06, '#8c8476');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) part(g, 0, sx * hw - .08, sx * hw + .08, .42, Hh, sz * hd - .08, sz * hd + .08, TRIM);
  part(g, 0, -hw - .12, hw + .12, Hh - .2, Hh, -hd - .12, hd + .12, TRIM);
  if (two) part(g, 0, -hw - .05, hw + .05, 2.72, 2.86, -hd - .05, hd + .05, TRIM);
  const dx = v === 2 ? -hw / 3 : hw / 3; part(g, 0, dx - .5, dx + .5, 0, 2.1, hd, hd + .05, '#5b4632'); part(g, 0, dx - .6, dx + .6, 2.1, 2.22, hd, hd + .07, TRIM); part(g, 0, dx - .6, dx - .5, 0, 2.2, hd, hd + .07, TRIM); part(g, 0, dx + .5, dx + .6, 0, 2.2, hd, hd + .07, TRIM);
  part(g, 0, dx + .28, dx + .36, .98, 1.06, hd + .05, hd + .1, '#c9b27a'); part(g, 0, dx - .5, dx + .5, 1.55, 1.95, hd + .05, hd + .06, '#2a3238'); // knob + door glass
  part(g, 0, dx - .8, dx + .8, 0, .2, hd, hd + .7, '#a8a397'); part(g, 0, dx + .78, dx + .92, 1.85, 2.05, hd + .02, hd + .14, '#3a3a36');
  const wins = [[-hw / 2, 1.5], [hw / 3 * -1, 1.5]]; if (two) wins.push([-hw / 2, 4.1], [hw / 3, 4.1], [0, 4.1]);
  const fwin = (x, y, z0, z1, side) => { part(g, 0, x - .65, x + .65, y - .6, y + .6, z0, z1, '#1e262d'); const zf = side > 0 ? z1 : z0, s = side; const zz = (a, b) => s > 0 ? [zf + a, zf + b] : [zf - b, zf - a];
    part(g, 0, x - .74, x + .74, y + .6, y + .7, ...zz(0, .06), TRIM); part(g, 0, x - .8, x + .8, y - .74, y - .62, ...zz(0, .14), TRIM); part(g, 0, x - .74, x - .65, y - .6, y + .6, ...zz(0, .05), TRIM); part(g, 0, x + .65, x + .74, y - .6, y + .6, ...zz(0, .05), TRIM);
    part(g, 0, x - .025, x + .025, y - .6, y + .6, ...zz(.01, .04), TRIM); part(g, 0, x - .65, x + .65, y - .025, y + .025, ...zz(.01, .04), TRIM);
    for (const k of [-1, 1]) part(g, 0, x + k * .95 - .22, x + k * .95 + .22, y - .62, y + .62, ...zz(0, .05), SH); };
  for (const [x, y] of (v === 2 ? [[hw * .5, 1.5], [-hw * .05, 1.5]] : wins)) fwin(x, y, hd, hd + .04, 1);
  for (const x of [-hw / 2, hw / 2]) fwin(x, 1.5, -hd - .04, -hd, -1);
  for (const s of [-1, 1]) for (const z of [-hd / 2, hd / 2]) { part(g, 0, s * hw, s * hw + s * .04, 1.0, 2.0, z - .55, z + .55, '#1e262d'); part(g, 0, Math.min(s * hw, s * hw + s * .12), Math.max(s * hw, s * hw + s * .12), .88, .98, z - .65, z + .65, TRIM); }
  for (const sx of [-1, 1]) part(g, 0, sx * (hw - .3) - .06, sx * (hw - .3) + .06, .1, Hh - .1, hd + .1, hd + .22, '#d8d4c8');
  part(g, 0, hw + .02, hw + .72, 0, .7, -hd / 2 - .45, -hd / 2 + .45, '#b4b8b8'); part(g, 0, hw + .72, hw + .74, .15, .6, -hd / 2 - .35, -hd / 2 + .35, '#5a5e60');
  if (v === 0 || v === 2) { part(g, 0, dx - 1.4, dx + 1.4, 0, .22, hd, hd + 1.5, '#9a978d'); for (const s of [-1, 1]) part(g, 0, dx + s * 1.3 - .07, dx + s * 1.3 + .07, .22, 2.4, hd + 1.4, hd + 1.54, TRIM); part(g, 0, dx - 1.5, dx + 1.5, 2.4, 2.52, hd - .05, hd + 1.6, '#55504a'); part(g, 0, dx - 1.45, dx + 1.45, .85, .93, hd + 1.42, hd + 1.5, TRIM); }
  if (v !== 3) { const rise = (d + 1) * .3; part(g, 0, -hw * .55 - .4, -hw * .55 + .4, Hh, Hh + rise + .7, -.45, .35, '#8a5a48'); part(g, 0, -hw * .55 - .5, -hw * .55 + .5, Hh + rise + .6, Hh + rise + .75, -.55, .45, '#5e4a40'); }
  if (v === 1) part(g, 0, hw * .6, hw * .6 + .8, Hh, Hh + 1.6, -hd * .4, -hd * .4 + .8, '#8d7062'); if (v === 3) { part(g, 0, -hw, hw, Hh, Hh + .35, -hd, hd, '#8a8883'); part(g, 0, -hw - .08, hw + .08, Hh + .35, Hh + .55, -hd - .08, hd + .08, TRIM); }
  return { hi: mergeGeometries(g), Hh, hasGable: v !== 3 }; }
class Closed { // all closed houses = 4 instanced variants; LOD swaps hi/lo body by camera distance and culls past the fog
  constructor(W, scene) { this.W = W; this.items = []; this.var = []; const M = W.M; const w = 9, d = 9;
    for (let v = 0; v < 4; v++) { const dims = [[9, 8], [8.6, 8], [11, 7], [9, 8]][v]; const vg = variantGeos(v, dims[0], dims[1]); const lo = boxGeo(dims[0], vg.Hh, dims[1], 2); lo.translate(0, vg.Hh / 2, 0); { const n = lo.attributes.position.count, a = new Float32Array(n * 3).fill(1); lo.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
      const roofG = vg.hasGable ? gableGeo(dims[0] + .8, dims[1] + 1, (dims[1] + 1) * .3) : null; if (roofG) roofG.translate(0, vg.Hh, 0); if (v === 1 && roofG) { /* two-storey roof sits on top */ }
      this.var.push({ dims, vg, lo, roofG, hiM: null, loM: null, roofM: null, list: [] }); } }
  add(l, v, color, roofColor) { this.var[v].list.push({ l, color: new THREE.Color(color), roofColor: new THREE.Color(roofColor), rot: FACE_ROT[l.face] }); }
  init(scene) { const mk = (geo, mat, n, shadow) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; m.setColorAt(0, new THREE.Color('#fff')); scene.add(m); return m; };
    for (const V of this.var) { const n = V.list.length; V.hiM = mk(V.vg.hi, this.W.M.siding, n, true); V.loM = mk(V.lo, this.W.M.siding, n, false); if (V.roofG) { const rm = this.W.M.roofmat.clone(); V.roofM = mk(V.roofG, rm, n, true); } } }
  update(cx, cz) { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    for (const V of this.var) { let hi = 0, lo = 0, rf = 0; for (const it of V.list) { const dx = it.l.cx - cx, dz = it.l.cz - cz, dd = Math.hypot(dx, dz); if (dd > 150) continue; q.setFromAxisAngle(up, it.rot); p.set(it.l.cx, 0, it.l.cz); m.compose(p, q, s);
        if (dd < 55) { V.hiM.setMatrixAt(hi, m); V.hiM.setColorAt(hi, it.color); hi++; } else { V.loM.setMatrixAt(lo, m); V.loM.setColorAt(lo, it.color); lo++; }
        if (V.roofM) { V.roofM.setMatrixAt(rf, m); V.roofM.setColorAt(rf, it.roofColor); rf++; } }
      V.hiM.count = hi; V.loM.count = lo; if (V.roofM) V.roofM.count = rf; for (const mm of [V.hiM, V.loM, V.roofM]) { if (!mm) continue; mm.instanceMatrix.needsUpdate = true; if (mm.instanceColor) mm.instanceColor.needsUpdate = true; } this.stats = { hi: (this.stats?.hi || 0) }; }
    this.shown = this.var.reduce((a, V) => a + V.hiM.count + V.loM.count, 0); this.shownHi = this.var.reduce((a, V) => a + V.hiM.count, 0); }
}

export function buildTown(scene, opts = {}) {
  const phone = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent); const M = makeMats(); const B = new Builder(); const col = new Colliders(); const nav = new Nav(col, 3); const rnd = mulberry(4242);
  const root = new THREE.Group(); scene.add(root);
  const W = { M, B, col, nav, root, doors: [], containers: [], buildings: [], seats: [], lots: [], decals: { blood: [], crack: [] }, closed: null, bounds: BOUNDS, enterable: [], rnd, hash , TQ: opts.TQ || null };
  const R = ROAD_HALF, MX = TOWN.x + 30, MZ = TOWN.z + 30;
  // ground
  // v1.9.173 (AQG-90): procedural world-space grass ground (grassTex.js) instead of the repeating 3.6 m tile; the same plane, so roads / sidewalks / floors above it are untouched
  const gm = grassGroundMaterial('#ffffff', opts.TQ ? { low: opts.TQ.name === 'low', aniso: opts.TQ.aniso } : {}); const ground = new THREE.Mesh(new THREE.PlaneGeometry(MAINLAND.x * 2 + 80, MAINLAND.z * 2 + 80), gm); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.userData.grassSurface = true; root.add(ground); W.ground = ground;
  // roads: east-west full strips, north-south strips between east-west roads (no overlap at intersections)
  const roadMesh = (x0, x1, z0, z1) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / 6, uv.getY(i) * (z1 - z0) / 6); const m = new THREE.Mesh(g, M.asphalt); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, .02, (z0 + z1) / 2); m.receiveShadow = true; root.add(m); };
  const zs = [...CFG.ZR].sort((a, b) => a - b), xsr = [...CFG.XR].sort((a, b) => a - b);
  for (const z of zs) roadMesh(-MX, MX, z - R, z + R);
  { const edges = [-MZ, ...zs.flatMap(z => [z - R, z + R]), MZ]; for (const x of xsr) for (let i = 0; i < edges.length; i += 2) roadMesh(x - R, x + R, edges[i], edges[i + 1]); }
  // paint + sidewalks
  const paint = []; const pline = (x0, z0, x1, z1, wd, c, dash) => { const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(x1 - x0, z1 - z0); if (!dash) { paint.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, ang, l: len, w: wd, c }); return; } const n = Math.floor(len / 6); for (let i = 0; i < n; i++) { if (rnd() < .2) continue; const t = (i + .5) / n; paint.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, ang, l: 2.6, w: wd, c }); } };
  const gaps = (a, b, G) => { const out = []; let s = a; for (const [g0, g1] of G.sort((p, q) => p[0] - q[0])) { if (g0 > s) out.push([s, g0]); s = Math.max(s, g1); } if (s < b) out.push([s, b]); return out; };
  const SW = (x0, x1, z0, z1) => B.bounds('concrete', x0, x1, 0, .16, z0, z1, '#cfcdc4', 2);
  for (const z of zs) { const G = xsr.map(x => [x - R - 2.2, x + R + 2.2]); for (const [a, b] of gaps(-MX, MX, G.map(g => g.slice()))) { SW(a, b, z - R - 2.2, z - R); SW(a, b, z + R, z + R + 2.2); }
    for (const [a, b] of gaps(-MX, MX, xsr.map(x => [x - R, x + R]))) { pline(a, z, b, z, .16, '#d6c25a', true); pline(a, z + R - .4, b, z + R - .4, .12, '#cfcfc4'); pline(a, z - R + .4, b, z - R + .4, .12, '#cfcfc4'); } }
  for (const x of xsr) { const G = zs.map(z => [z - R - 2.2, z + R + 2.2]); for (const [a, b] of gaps(-MZ, MZ, G)) { SW(x - R - 2.2, x - R, a, b); SW(x + R, x + R + 2.2, a, b); } for (const [a, b] of gaps(-MZ, MZ, zs.map(z => [z - R, z + R]))) { pline(x, a, x, b, .16, '#d6c25a', true); pline(x + R - .4, a, x + R - .4, b, .12, '#cfcfc4'); pline(x - R + .4, a, x - R + .4, b, .12, '#cfcfc4'); } }
  { const geos = paint.map(p => { const g = new THREE.PlaneGeometry(p.w, p.l); g.rotateX(-Math.PI / 2); g.rotateY(p.ang); g.translate(p.x, .04, p.z); const n = g.attributes.position.count, c = new THREE.Color(p.c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r * .75; a[i * 3 + 1] = c.g * .75; a[i * 3 + 2] = c.b * .75; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; }); const merged = mergeGeometries(geos); const m = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2 })); m.receiveShadow = true; root.add(m); for (const g of geos) { try { g.dispose(); } catch (e) { /* ignore */ } } }
  // ----- lots -> houses -----
  const lots = genLots(); const occupied = (l) => SPECIAL.some(s => Math.abs(s.cx - l.cx) < (s.w + l.w) / 2 && Math.abs(s.cz - l.cz) < (s.d + l.d) / 2 + .5) || (l.cx > 31 && l.cx < 62 && l.cz > -20 && l.cz < -2);
  const free = lots.filter(l => !occupied(l)).slice(0, CFG.HOUSES); W.lots = free; const nEnt = CFG.ENTERABLE;
  const entIdx = new Set(); { const stride = Math.max(1, Math.floor(free.length / nEnt)); for (let i = 2; entIdx.size < nEnt && i < free.length * 3; i += stride) entIdx.add(i % free.length); }
  W.closed = new Closed(W, scene); const rr = mulberry(77);
  free.forEach((l, i) => { l.enterable = entIdx.has(i); l.ci = Math.floor(rr() * COLORS.length); if (l.enterable) { const kind = 'house'; const bd = makeBuilding(W, { id: l.id, kind, cx: l.cx, cz: l.cz, w: l.w, d: l.d, face: l.face, ci: l.ci, locked: rr() < .6 ? 1 : 0, back: rr() < .5 ? 1 : 0 }); l.bd = bd; W.enterable.push(bd); }
    else { const v = Math.floor(rr() * 4); const dims = [[9, 8], [8.6, 8], [11, 7], [9, 8]][v]; l.v = v; const tint = new THREE.Color(COLORS[l.ci]).multiplyScalar(.55 + rr() * .3); W.closed.add(l, v, tint, new THREE.Color(['#d0c0b0', '#a8a8a2', '#c8a08c', '#9aa296'][Math.floor(rr() * 4)]).multiplyScalar(1)); const fw = (Math.abs(Math.sin(l.face === 'E' || l.face === 'W' ? 1 : 0)) ? dims[1] : dims[0]); const swap = l.face === 'E' || l.face === 'W'; const hx = (swap ? dims[1] : dims[0]) / 2, hz = (swap ? dims[0] : dims[1]) / 2; col.add(l.cx - hx, l.cx + hx, l.cz - hz, l.cz + hz, 'wall', true); registerClosedHouse(W, l, v, dims); } });
  placeOuterHouses(W);
  for (const s of SPECIAL) { const bd = makeBuilding(W, s); W.enterable.push(bd); }
  // new districts (park, school, plaza) before gas/loot hooks so their colliders exist when loot is placed.
  addDistricts(W);
  addRing2(W); // v1.9.62 second ring: Main Street, hospital, water tower, rail/industrial yard, farm, Maple Heights + Pine Hollow houses
  addWilds(W); // v1.9.126 wilds + v1.9.141 outer country (streamed)
  W.closed.init(scene);
  // gas station: owned by the props helper (gas.js). The lot is reserved (GAS_LOT) and addGas(W) is called from the town via opts.hooks (before the statics are merged).
  for (const h of (opts.hooks || [])) h(W);
  // street furniture, fences, junk, lamp poles
  // v1.9.62 street lights on EVERY road (both directions), staggered sides, curved arm over the lane; heads/pools/cones are lit by townNight.js
  { const L = W.lampPos = []; const SP = 26;
    const pole = (x, z, ax, s) => { const ox = ax === 'x' ? s : 0, oz = ax === 'z' ? s : 0; const px = x + ox * (R + 1.0), pz = z + oz * (R + 1.0);
      if (col.hit(px, pz, .5) || (opts.lampOk && !opts.lampOk(px, pz))) return;
      const g = new THREE.CylinderGeometry(.075, .12, 6.3, 7); g.translate(px, 3.15, pz); B.addGeo('dark', g, null, '#2c3036');
      const bs = new THREE.CylinderGeometry(.2, .24, .55, 8); bs.translate(px, .27, pz); B.addGeo('dark', bs, null, '#30343a');
      const hx = px - ox * 1.75, hz = pz - oz * 1.75; // arm reaches 1.75 m out over the road
      if (ax === 'z') B.bounds('dark', px - .05, px + .05, 6.12, 6.24, Math.min(pz, hz), Math.max(pz, hz), '#2c3036', 1); else B.bounds('dark', Math.min(px, hx), Math.max(px, hx), 6.12, 6.24, pz - .05, pz + .05, '#2c3036', 1);
      col.add(px - .16, px + .16, pz - .16, pz + .16, 'pole', true); L.push([hx, hz, s, ax]); };
    for (const z of zs) { let k = 0; for (let x = -TOWN.x + 10; x < TOWN.x - 6; x += SP) { if (xsr.some(xr => Math.abs(x - xr) < R + 4)) continue; pole(x, z, 'z', (k++ % 2) ? 1 : -1); } }
    for (const x of xsr) { let k = 0; for (let z = -TOWN.z + 10; z < TOWN.z - 6; z += SP) { if (zs.some(zr => Math.abs(z - zr) < R + 4)) continue; pole(x, z, 'x', (k++ % 2) ? 1 : -1); } } }
  for (const l of free) { if (rnd() < .5) { const a = rnd() * 6.28; const bx = l.cx + (l.face === 'N' ? 1 : -1) * 0, by = l.cz; /* yard junk */ const jx = l.cx + (rnd() - .5) * 6, jz = l.cz + (l.side || 1) * (6 + rnd() * 2); B.bounds(rnd() < .5 ? 'plank' : 'rust', jx - .4, jx + .4, 0, .5 + rnd() * .5, jz - .4, jz + .4, '#a09070', 1); } if (rnd() < .45 && Number.isFinite(l.road) && Number.isFinite(l.side)) { const z0 = l.road + l.side * 7.4; for (let k = -4; k <= 4; k++) { if (rnd() < .25) continue; const fx = l.cx + k * 1.1; B.bounds('plank', fx - .06, fx + .06, 0, 1.0 - rnd() * .3, z0 - .02, z0 + .02, '#cbc3b0', 1); } } }
  // decals: blood by bodies + inside enterables, cracks on roads
  for (const b of BODIES) W.decals.blood.push({ x: b.x, z: b.z, s: 2.2 + rnd() * 1.2, r: rnd() * 6.28 }); for (let i = 0; i < 70; i++) { const z = zs[Math.floor(rnd() * zs.length)]; W.decals.crack.push({ x: (rnd() - .5) * 2 * TOWN.x, z: z + (rnd() - .5) * 6, s: 3 + rnd() * 4, r: rnd() * 6.28 }); }
  for (const bd of W.enterable) for (let i = 0; i < 2 + Math.floor(rnd() * 2); i++) { const [wx, wz] = bd.toW((rnd() - .5) * (bd.cfg.w - 2), (rnd() - .5) * (bd.cfg.d - 2)); W.decals.blood.push({ x: wx, z: wz, s: 1.2 + rnd() * 1.2, r: rnd() * 6.28, y: .075 }); }
  for (const [k, tx] of [['blood', bloodTex(3)], ['crack', crackTex()]]) { const L = W.decals[k]; if (!L.length) continue; const geos = L.map(d => { const g = new THREE.PlaneGeometry(d.s, d.s); g.rotateX(-Math.PI / 2); g.rotateY(d.r); g.translate(d.x, d.y || (k === 'crack' ? .045 : .05), d.z); return g; }); const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: tx, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: k === 'blood' ? .3 : 1, opacity: 1 })); m.receiveShadow = true; m.renderOrder = 1; root.add(m); }
  W.statics = B.build(scene, M); ring2Fence(W, mergeGeometries);
  // weeds + trees (instanced)
  { const wt = weedTex(); const wm = new THREE.MeshStandardMaterial({ map: wt, alphaTest: .4, side: THREE.DoubleSide, roughness: 1, color: '#9aa070' }); const n = 1300; const q1 = new THREE.PlaneGeometry(1.1, 1), q2 = q1.clone(); q2.rotateY(Math.PI / 2); const wg = mergeGeometries([q1.translate(0, .5, 0), q2.translate(0, .5, 0)]); const im = new THREE.InstancedMesh(wg, wm, n); const m4 = new THREE.Matrix4(); let c = 0;
    for (let i = 0; i < n * 3 && c < n; i++) { const x = (rnd() - .5) * 2 * (TOWN.x - 16), z = (rnd() - .5) * 2 * (TOWN.z - 16); if (zs.some(zz => Math.abs(z - zz) < R + 2.5) || xsr.some(xx => Math.abs(x - xx) < R + 2.5)) continue; if (W.noTree && W.noTree(x, z)) continue; if (col.hit(x, z, .3) || W.buildings.some(b => x > b.rect.x0 - 1 && x < b.rect.x1 + 1 && z > b.rect.z0 - 1 && z < b.rect.z1 + 1)) continue; m4.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6), new THREE.Vector3(1 + rnd(), .7 + rnd() * 1.1, 1 + rnd())); im.setMatrixAt(c++, m4); } im.count = c; im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; root.add(im); }
  { const tr = new THREE.CylinderGeometry(.22, .34, 3.2, 5, 1, true); tr.translate(0, 1.6, 0); const cn = (r, h, y) => { const g = new THREE.ConeGeometry(r, h, 7, 1, true); g.translate(0, y, 0); return g; }; const parts = [[tr, '#5a3f2a'], [cn(2.5, 4.2, 4.1), '#35602f'], [cn(1.9, 3.4, 6.0), '#3d6d34'], [cn(1.2, 2.6, 7.6), '#477a3b']].map(([g, c]) => { const n = g.attributes.position.count, cc = new THREE.Color(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; });
    const spots = []; const inTown = (x, z) => Math.abs(x) < TOWN.x - 18 && Math.abs(z) < TOWN.z - 16; const onRoad = (x, z) => zs.some(zz => Math.abs(z - zz) < R + 3) || xsr.some(xx => Math.abs(x - xx) < R + 3);
    for (let i = 0; i < 6000 && spots.length < 1000; i++) { const x = (rnd() - .5) * 2 * (TOWN.x + 4), z = (rnd() - .5) * 2 * (TOWN.z + 4); if (inTown(x, z) || onRoad(x, z) || (W.noTree && W.noTree(x, z))) continue; spots.push([x, z]); }
    for (let i = 0; i < 260; i++) { const x = (rnd() - .5) * 2 * (TOWN.x - 20), z = (rnd() - .5) * 2 * (TOWN.z - 20); if (W.noTree && W.noTree(x, z)) continue; if (onRoad(x, z) || col.hit(x, z, 3.2)) continue; if (Math.abs(z) < 20 && Math.abs(x) < CFG.EXT) continue; if (free.some(l => Math.hypot(l.cx - x, l.cz - z) < 9)) continue; spots.push([x, z]); }
    // chunked into 36 m cells so the camera frustum culls whole chunks (phone perf); no tree shadows
    const tg = mergeGeometries(parts), tmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }); const cells = new Map(); spots.forEach(([x, z]) => { const k = Math.floor(x / 36) + ',' + Math.floor(z / 36); (cells.get(k) || cells.set(k, []).get(k)).push([x, z]); });
    const m4 = new THREE.Matrix4(), cc = new THREE.Color(); for (const arr of cells.values()) { const im = new THREE.InstancedMesh(tg, tmat, arr.length); arr.forEach(([x, z], i) => { const s2 = .8 + rnd() * .8; m4.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6), new THREE.Vector3(s2, s2 * (.9 + rnd() * .4), s2)); im.setMatrixAt(i, m4); cc.setScalar(.8 + rnd() * .35); im.setColorAt(i, cc); col.add(x - .35, x + .35, z - .35, z + .35, 'tree', true); }); im.castShadow = false; im.computeBoundingSphere(); root.add(im); trackTrees(W, im, 2.3); }
    W.treeCount = spots.length; W.trees = spots; }
  return W;
}
