// AQG-93: walk-in lighthouses. Each tower gets an open archway, a hollow shaft, a cantilevered spiral stair
// (open core, inner handrail) and a gallery deck around the lantern. Movement is analytic (no colliders inside):
// levelAt() finds the floor / tread / deck under a point near a height hint, towerMove() clamps the walkable band,
// blocks walking into the underside of treads and smooths drops. Players, remote players and zombies all use it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const STEP_UP = .45, HEAD = 1.75, WALL_T = .14;
const mod = (a, m) => ((a % m) + m) % m;

/** Build the tower data record. base: world y of the plinth bottom. */
export function makeTower(o) {
  const T = Object.assign({}, o);
  T.y0 = T.y + .42; T.deckY = T.y0 + T.h; T.cf = Math.cos(T.face); T.sf = Math.sin(T.face);
  T.turns = Math.max(3, Math.round(T.h / 3.0)); T.pitch = T.h / T.turns;
  T.N = Math.round(T.h / .24); T.rise = T.h / T.N; T.dphi = TAU * T.turns / T.N;
  T.ri = 1.0; T.doorW = 1.2; T.doorH = 2.2; T.doorHalf = Math.asin(T.doorW / 2 / T.R0);
  T.ths = T.doorHalf + .45; // first tread just left of the archway (stairs climb with increasing angle)
  T.openAng = Math.min(TAU * .85, TAU * (HEAD + T.rise + .15) / T.pitch); // deck hatch over the last ~2.1 m of rise (headroom all the way up)
  T.lanR = .85; T.deckR = T.R1 + .9; T.railR = T.R1 + .85;
  T.rect = { x0: T.x - T.R0 - .5, x1: T.x + T.R0 + .5, z0: T.z - T.R0 - .5, z1: T.z + T.R0 + .5 };
  T.kind = 'tower'; T.tower = true; T.id = 'lh-' + T.tag; T.label = ({ easthead: 'East Head Light', cinderlight: 'Cinder Light', heronlight: 'Heron Light', beacon: 'Gull Rock Beacon Tower' })[T.tag] || 'Lighthouse'; T.Hh = 2.8; T.lampPos = [[T.x, T.y0 + 2.3, T.z]];
  return T;
}
export const wallR = (T, hy) => T.R0 + (T.R1 - T.R0) * Math.max(0, Math.min(1, hy / T.h));
const innerR = (T, hy) => wallR(T, hy) - WALL_T;
export function toLocal(T, x, z) { const dx = x - T.x, dz = z - T.z; const lx = dx * T.cf - dz * T.sf, lz = dx * T.sf + dz * T.cf; return { lx, lz, r: Math.hypot(lx, lz), th: Math.atan2(lx, lz) }; }
export function toWorld(T, lx, lz) { return [T.x + lx * T.cf + lz * T.sf, T.z - lx * T.sf + lz * T.cf]; }
const polar = (T, r, th) => toWorld(T, r * Math.sin(th), r * Math.cos(th));
const inDoor = (T, L) => Math.abs(L.lx) < T.doorW / 2 && L.lz > 0;
/** inside the wall line (colliders are skipped there; towerMove clamps instead) */
export function insideTower(T, x, z) { if (T.mlv) return T.mlv.inside(x, z); const L = toLocal(T, x, z); return L.r < T.R0 - .25; }

// every walkable surface under / around a point: [{ y, k }] (k: 'g' ground, 's' stair, 'd' deck)
function surfaces(T, L) {
  const out = [];
  if (L.r < T.R0 + .45) out.push({ y: T.y0, k: 'g' }); // floor inside, plinth top outside
  const u0 = mod(L.th - T.ths, TAU);
  if (L.r > T.ri - .06) for (let k = 0; k <= T.turns; k++) { const i = Math.floor((u0 + TAU * k) / T.dphi); if (i < 0 || i >= T.N) continue; const y = T.y0 + (i + 1) * T.rise; if (L.r < innerR(T, y - T.y0) + .02) out.push({ y, k: 's', i }); }
  const hatch = L.r > T.ri - .06 && L.r < T.R1 - .1 && u0 > TAU - T.openAng;
  if (L.r < T.deckR && !hatch) out.push({ y: T.deckY, k: 'd' });
  return out;
}
/** the surface you stand on near height yHint (highest at or below yHint + step), or null outside the tower */
export function levelAt(T, x, z, yHint) {
  if (T.mlv) return T.mlv.levelAt(x, z, yHint); // AQG-98 multi-floor houses
  const L = toLocal(T, x, z); if (L.r > T.R0 + .7) return null;
  return pick(T, L, yHint);
}
function pick(T, L, yHint) {
  const S = surfaces(T, L); if (!S.length) return null; let best = null;
  for (const s of S) { if (s.y <= yHint + STEP_UP + 1e-3 || (s.k === 'g' && yHint < T.y0 + STEP_UP)) { if (!best || s.y > best.y) best = s; } }
  if (!best) { best = S.reduce((a, b) => (a.y < b.y ? a : b)); }
  return best;
}
const roof = (T, L, y) => { let m = Infinity; for (const s of surfaces(T, L)) if (s.y > y + STEP_UP && s.y < m) m = s.y; return m; };

/** Move from (ox,oz) to (nx,nz) at level ly. Returns { x, z, ly, mode } or null when the tower is not involved. */
export function towerMove(T, ox, oz, nx, nz, ly, dt) {
  if (T.mlv) return T.mlv.move(ox, oz, nx, nz, ly, dt); // AQG-98 multi-floor houses
  let L = toLocal(T, nx, nz); if (L.r > T.R0 + .7) return null;
  if (ly == null || !Number.isFinite(ly)) ly = T.y0 - .3;
  let s = pick(T, L, ly); if (!s) return null;
  // you cannot walk into the underside of a tread / the deck
  if (roof(T, L, s.y) - s.y < HEAD) { const Lo = toLocal(T, ox, oz); const so = pick(T, Lo, ly); return { x: ox, z: oz, ly: so ? settle(so.y, ly, dt) : ly, mode: so ? so.k : 'g', blocked: true }; }
  // walkable band for the surface you are on
  let r = L.r, th = L.th; const hy = s.y - T.y0;
  if (s.k === 'g') {
    if (r > T.R0 - .25 && !inDoor(T, L)) return { x: nx, z: nz, ly: settle(s.y, ly, dt), mode: 'g' }; // outside: colliders do the work
    if (inDoor(T, L) && L.r > T.R0 - .9) { // archway: stay in the opening
      const lx = Math.max(-(T.doorW / 2 - .3), Math.min(T.doorW / 2 - .3, L.lx)); const p = toWorld(T, lx, L.lz); return { x: p[0], z: p[1], ly: settle(s.y, ly, dt), mode: 'g' }; }
    r = Math.min(r, innerR(T, 0) - .32);
  } else if (s.k === 's' && s.y < T.deckY - .05) r = Math.max(T.ri + .22, Math.min(r, innerR(T, hy) - .28));
  else r = Math.max(T.lanR + .35, Math.min(r, T.railR - .3));
  if (r !== L.r) { const p = polar(T, r, th); nx = p[0]; nz = p[1]; L = toLocal(T, nx, nz); const s2 = pick(T, L, ly); if (s2) s = s2; }
  return { x: nx, z: nz, ly: settle(s.y, ly, dt), mode: s.k };
}
function settle(y, ly, dt) { if (y < ly - .02) return Math.max(y, ly - Math.max(.08, 7 * dt)); return y; }

/** For zombies: which way to walk inside / toward a tower to reach a target at (tx, tz, tly). Returns [dx, dz] or null. */
export function towerSteer(T, zx, zz, zly, tx, tz, tly) {
  if (T.mlv) return null;
  const Z = toLocal(T, zx, zz), P = toLocal(T, tx, tz); const zIn = Z.r < T.R0 - .25, pIn = P.r < T.R0 + .2;
  const zl = zly == null ? T.y0 : zly, pl = tly == null ? T.y0 : tly;
  const go = (lx, lz) => { const w = toWorld(T, lx, lz); const dx = w[0] - zx, dz = w[1] - zz, d = Math.hypot(dx, dz) || 1; return [dx / d, dz / d]; };
  const goP = (r, th) => go(r * Math.sin(th), r * Math.cos(th));
  if (!zIn && pIn) { // walk round to the archway, then in
    if (Z.lz > T.R0 - .6 && Math.abs(Z.lx) < .9) return go(0, T.R0 - 1.2);
    if (Z.lz > 0 && Math.abs(Z.lx) < 3.5 && Z.lz < T.R0 + 2.2) return go(0, T.R0 + 1.0);
    const side = Z.lx >= 0 ? 1 : -1; return Z.lz < T.R0 * .3 ? go(side * (T.R0 + 1.6), Z.lz + 1.8) : go(0, T.R0 + 1.2);
  }
  if (zIn && !pIn) { // go down and out
    if (zl < T.y0 + .15) return Math.abs(Z.lx) < .5 && Z.lz > T.R0 - 1.4 ? go(0, T.R0 + 1.5) : go(0, T.R0 - 1.1);
    return goP(Math.max(T.ri + .45, Z.r), Z.th - .6);
  }
  if (!zIn) return null;
  const onG = (y) => y < T.y0 + .15, onD = (y) => y > T.deckY - .05;
  if (onD(zl) && onD(pl)) { // gallery: walk round the outside of the lantern / hatch
    const dth = Math.atan2(Math.sin(P.th - Z.th), Math.cos(P.th - Z.th)); const dd = Math.hypot(tx - zx, tz - zz);
    if (dd < 1.4 && P.r > T.R1 - .2) return null; const rg = Math.max(T.R1 + .05, Math.min(T.railR - .45, T.R1 + .3));
    if (Z.r < T.R1 - .05) return goP(rg, Z.th); return goP(rg, Z.th + Math.sign(dth || 1) * Math.min(.6, Math.abs(dth))); }
  if ((onG(zl) && onG(pl)) || (onD(zl) && onD(pl)) || (!onG(zl) && !onD(zl) && !onG(pl) && !onD(pl) && Math.abs(pl - zl) < .3)) return null; // same floor: straight at them
  const rm = (hy) => (T.ri + innerR(T, hy)) / 2;
  if (pl > zl) { // up
    if (zl < T.y0 + .15) { const u0 = mod(Z.th - T.ths, TAU); if (Z.r > T.ri - .1 && u0 > .02 && u0 < TAU - .5) return goP(.55, T.ths - .35); return goP(rm(0), T.ths + .12); }
    if (zl > T.deckY - .1) return null;
    return goP(rm(zl - T.y0), Z.th + .6);
  }
  // down
  if (zl > T.deckY - .1) return goP(rm(T.h), T.ths - .2);
  return goP(rm(zl - T.y0), Z.th - .6);
}

// ---------- meshes ----------
/** Shaft (archway + hollow inside), spiral stair, handrail, floor, deck + hatch, gallery rail. g = the tower group (local frame, y 0 = plinth bottom). */
export function buildTowerMeshes(g, T, M) {
  const { R0, R1, h } = T, base = .42, dH = T.doorH + .2; const tDoor = T.doorHalf + .06;
  const rAt = (y) => R0 + (R1 - R0) * (y / h);
  // outer shaft: lower ring with the archway gap + full upper ring (stripes keep one band layout)
  const lo = new THREE.CylinderGeometry(rAt(dH), R0, dH, 28, 1, true, tDoor, TAU - 2 * tDoor);
  { const p = lo.attributes.position, uv = lo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setY(i, (p.getY(i) + dH / 2) / h); }
  const lm = new THREE.Mesh(lo, M.shaft); lm.position.y = base + dH / 2; g.add(lm);
  const hu = h - dH; const up = new THREE.CylinderGeometry(R1, rAt(dH), hu, 28, 1, true);
  { const p = up.attributes.position, uv = up.attributes.uv; for (let i = 0; i < p.count; i++) uv.setY(i, (p.getY(i) + hu / 2 + dH) / h); }
  const um = new THREE.Mesh(up, M.shaft); um.position.y = base + dH + hu / 2; g.add(um);
  // inner wall (white-wash, seen from inside)
  const ilo = new THREE.CylinderGeometry(rAt(dH) - WALL_T, R0 - WALL_T, dH, 28, 1, true, tDoor, TAU - 2 * tDoor); ilo.translate(0, base + dH / 2, 0);
  const iup = new THREE.CylinderGeometry(R1 - WALL_T, rAt(dH) - WALL_T, hu, 28, 1, true); iup.translate(0, base + dH + hu / 2, 0);
  const inner = new THREE.Mesh(mergeGeometries([ilo, iup]), M.inner); g.add(inner);
  // archway reveal (jambs + lintel through the wall thickness) and a threshold
  const parts = [];
  for (const sgn of [-1, 1]) { const a = sgn * tDoor; const b = new THREE.BoxGeometry(.06, dH, WALL_T + .06); b.translate(0, 0, R0 - WALL_T / 2); b.rotateY(a); b.translate(0, base + dH / 2, 0); parts.push(b); }
  { const b = new THREE.BoxGeometry(T.doorW + .3, .26, WALL_T + .1); b.translate(0, base + T.doorH + .13, R0 - WALL_T / 2); parts.push(b); }
  { const b = new THREE.BoxGeometry(T.doorW + .2, .05, .6); b.translate(0, base + .02, R0 - .1); parts.push(b); }
  g.add(new THREE.Mesh(mergeGeometries(parts), M.frame));
  // floor
  { const f = new THREE.Mesh(new THREE.CylinderGeometry(R0 - WALL_T, R0 - WALL_T, .04, 24), M.floor); f.position.y = base + .02; g.add(f); }
  // spiral treads (merged), balusters + handrail along the open core
  const tr = [], bal = [], pts = [];
  for (let i = 0; i < T.N; i++) {
    const top = base + (i + 1) * T.rise, ro = innerR(T, (i + 1) * T.rise) + .02, rm = (T.ri + ro) / 2, th = T.ths + (i + .5) * T.dphi;
    const b = new THREE.BoxGeometry(T.dphi * ro + .06, .2, ro - T.ri); b.translate(0, top - .1, rm); b.rotateY(th); tr.push(b);
    if (i % 3 === 1) { const c = new THREE.CylinderGeometry(.03, .03, .9, 5); c.translate(0, top + .45, T.ri + .06); c.rotateY(th); bal.push(c); }
  }
  const tm = new THREE.Mesh(mergeGeometries(tr), M.tread); tm.castShadow = true; g.add(tm);
  for (let k = 0; k <= T.N * 2; k++) { const u = k / 2 * T.dphi, th = T.ths + u, y = base + Math.min(T.h, (k / 2 + .5) * T.rise) + .9; pts.push(new THREE.Vector3((T.ri + .06) * Math.sin(th), y, (T.ri + .06) * Math.cos(th))); }
  const rail = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), T.N * 2, .04, 5, false);
  bal.push(rail); g.add(new THREE.Mesh(mergeGeometries(bal.map(q => q.index ? q.toNonIndexed() : q)), M.metal));
  // wall lamps (two per turn, emissive)
  const lampG = []; for (let t = 0; t < T.turns * 2; t++) { const y = base + 1.9 + t * T.pitch / 2; if (y > base + h - .4) break; const th = T.ths + Math.PI + t * Math.PI; const r = innerR(T, y - base) - .08; const s = new THREE.SphereGeometry(.13, 8, 6); s.translate(r * Math.sin(th), y, r * Math.cos(th)); lampG.push(s); }
  if (lampG.length) g.add(new THREE.Mesh(mergeGeometries(lampG), M.lamp));
  // deck: centre plate (under the lantern), inner ring with the stair hatch, outer gallery
  const dY = base + h; const dk = [];
  { const c = new THREE.CylinderGeometry(T.ri, T.ri, .12, 18); c.translate(0, dY - .06, 0); dk.push(c.toNonIndexed()); }
  { const a = new THREE.CylinderGeometry(T.R1 - .1, T.R1 - .1, .12, 24, 1, false, T.ths, TAU - T.openAng); a.translate(0, dY - .06, 0); dk.push(a.toNonIndexed()); }
  { const ring = new THREE.RingGeometry(T.R1 - .1, T.deckR, 32, 1); ring.rotateX(-Math.PI / 2); ring.translate(0, dY, 0); dk.push(ring.toNonIndexed()); }
  g.add(new THREE.Mesh(mergeGeometries(dk), M.deck));
  { const u = new THREE.RingGeometry(T.R1 - .1, T.deckR, 32, 1); u.rotateX(Math.PI / 2); const um2 = new THREE.Mesh(u, M.deck); um2.position.y = dY - .12; g.add(um2); }
  // gallery rail
  const rails = [];
  const hoop = (r, y) => { const t = new THREE.TorusGeometry(r, .045, 6, 40); t.rotateX(Math.PI / 2); t.translate(0, y, 0); rails.push(t.toNonIndexed()); };
  hoop(T.railR, dY + 1.0); hoop(T.railR, dY + .5);
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; const c = new THREE.CylinderGeometry(.035, .035, 1.0, 5); c.translate(T.railR * Math.sin(a), dY + .5, T.railR * Math.cos(a)); rails.push(c.toNonIndexed()); }
  g.add(new THREE.Mesh(mergeGeometries(rails), M.metal));
  return { dY };
}
