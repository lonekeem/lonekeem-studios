// AQG-98: Keem's family farmhouse — a full two-story Maine farmhouse you can walk through.
// Ground floor: front hall + stairs, living room with a fieldstone fireplace, dining room, kitchen, mudroom, bathroom.
// Upstairs: Mom & Dad's room, Nia's room (Biscuit's hutch), Keem's room, sewing / storage room with the attic stairs.
// Attic under the gable roof, and a root cellar with canned food under the mudroom.
// Movement is analytic like the lighthouse stairs (stairs.js dispatches to T.mlv): floors, ramps, holes and wall boxes per
// floor, so players, remote players and zombies all stand on the right floor. Colliders (W.col) are only used outside.
// The house is axis aligned, front (porch + red door) facing +z. All geometry is merged per floor (about 8 draw calls).
// AQG-106 interior polish (original cartoon furniture, no logos): soft rounded furniture, smooth shading, baked corner shading, baseboards / crown / door casings,
// interior windows with curtains, plank floors, warm baked light pools under every lamp (one additive mesh per floor, no real-time lights) and a warm self-lit interior material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const STEP_UP = .45, HEAD = 1.75, RAD = .28;
const inR = (r, x, z, m = 0) => x > r[0] - m && x < r[1] + m && z > r[2] - m && z < r[3] + m;

export function makeFarmhouse(W, o) {
  const cx = o.x, cz = o.z, h0 = o.y || 0;
  const yG = h0 + .35, yU = yG + 3.0, yA = yU + 3.0, yC = yG - 2.8;
  const X = lx => cx + lx, Zw = lz => cz + lz;
  const HX = 8, HZ = 5, T = .2; // half size, exterior wall thickness

  // ---------- mesh builder (local coords -> world), merged per group ----------
  const G = {}; const geo = (k) => (G[k] || (G[k] = []));
  const paint = (g, c) => { const col = new THREE.Color(c); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
  const INTK = { l0: 0, l1: 1, l2: 2, lc: -1 }; const BASE = { 0: yG, 1: yU, 2: yA, c: yC }; const pools = []; let SOFTN = 0;
  // hbox = always a flat box (walls, floors, thin trim). box = flat for the shell, but bulky furniture-sized boxes in the interior groups become soft rounded boxes.
  const hbox = (k, x0, x1, y0, y1, z0, z1, c) => { if (x1 - x0 < .005 || y1 - y0 < .005 || z1 - z0 < .005) return; const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate(X((x0 + x1) / 2), (y0 + y1) / 2, Zw((z0 + z1) / 2)); geo(k).push(paint(g, c)); };
  const rbox = (k, x0, x1, y0, y1, z0, z1, c, r, seg) => { const w = x1 - x0, h = y1 - y0, d = z1 - z0; if (w < .005 || h < .005 || d < .005) return; const m = Math.min(w, h, d); r = Math.min(r == null ? .045 : r, m * .48); const g = new RoundedBoxGeometry(w, h, d, seg || (m > .3 ? 2 : 1), r); g.translate(X((x0 + x1) / 2), (y0 + y1) / 2, Zw((z0 + z1) / 2)); geo(k).push(paint(g, c)); SOFTN++; };
  const box = (k, x0, x1, y0, y1, z0, z1, c) => { if (k.startsWith('lamp') && k !== 'lampx') pools.push({ lv: k.slice(4), x: (x0 + x1) / 2, z: (z0 + z1) / 2, hi: y1 }); const m = Math.min(x1 - x0, y1 - y0, z1 - z0), M = Math.max(x1 - x0, y1 - y0, z1 - z0); if (INTK[k] != null && m >= .1 && M <= 2.6) return rbox(k, x0, x1, y0, y1, z0, z1, c); if (k.startsWith('lamp') && m >= .1 && M < 1) return rbox(k, x0, x1, y0, y1, z0, z1, c, .06, 1); return hbox(k, x0, x1, y0, y1, z0, z1, c); };
  const cyl = (k, x, y0, y1, z, r, c, seg = 10) => { const g = new THREE.CylinderGeometry(r, r, y1 - y0, seg); g.translate(X(x), (y0 + y1) / 2, Zw(z)); geo(k).push(paint(g, c)); };
  const sph = (k, x, y, z, r, c, sy = 1) => { const g = new THREE.SphereGeometry(r, 10, 8); g.scale(1, sy, 1); g.translate(X(x), y, Zw(z)); geo(k).push(paint(g, c)); };

  // ---------- movement data ----------
  const floors = [], ramps = [], walls = [], lintels = [], seats = [], searches = [], rooms = [];
  const floor = (lv, y, x0, x1, z0, z1, holes = []) => floors.push({ lv, y, r: [X(x0), X(x1), Zw(z0), Zw(z1)], holes: holes.map(h => [X(h[0]), X(h[1]), Zw(h[2]), Zw(h[3])]) });
  // ramp along z from (za, ya) to (zb, yb)
  const ramp = (x0, x1, za, ya, zb, yb) => ramps.push({ r: [X(x0), X(x1), Zw(Math.min(za, zb)), Zw(Math.max(za, zb))], za: Zw(za), zb: Zw(zb), ya, yb });
  const solid = (x0, x1, y0, y1, z0, z1) => walls.push({ r: [X(x0), X(x1), Zw(z0), Zw(z1)], y0, y1 });
  // wall with optional door gaps along its long axis: gaps [[a, b]] (local coords along that axis)
  // trim: baseboards both sides of a wall (cut at door gaps), crown moulding, door casings (flat boxes; no colliders, the walls list is untouched)
  const TRIM = '#fbf7ee', TRIMD = '#e6dcc6';
  const trimX = (k, x, z0, z1, y0, y1, t, gaps, doorH) => { const cuts = [z0, ...gaps.flat(), z1]; for (const sx of [-1, 1]) { const xa = sx > 0 ? x + t / 2 : x - t / 2 - .025, xb = sx > 0 ? x + t / 2 + .025 : x - t / 2; for (let i = 0; i < cuts.length; i += 2) { hbox(k, xa, xb, y0, y0 + .13, cuts[i], cuts[i + 1], TRIM); hbox(k, xa - (sx > 0 ? 0 : .02), xb + (sx > 0 ? .02 : 0), y1 - .09, y1, cuts[i], cuts[i + 1], TRIMD); } for (const [a, b] of gaps) { hbox(k, xa, xb + (sx > 0 ? .012 : -.012), y0, y0 + doorH + .06, a - .07, a, TRIM); hbox(k, xa, xb + (sx > 0 ? .012 : -.012), y0, y0 + doorH + .06, b, b + .07, TRIM); hbox(k, xa, xb + (sx > 0 ? .012 : -.012), y0 + doorH, y0 + doorH + .07, a - .07, b + .07, TRIM); } } };
  const trimZ = (k, z, x0, x1, y0, y1, t, gaps, doorH) => { const cuts = [x0, ...gaps.flat(), x1]; for (const sz of [-1, 1]) { const za = sz > 0 ? z + t / 2 : z - t / 2 - .025, zb = sz > 0 ? z + t / 2 + .025 : z - t / 2; for (let i = 0; i < cuts.length; i += 2) { hbox(k, cuts[i], cuts[i + 1], y0, y0 + .13, za, zb, TRIM); hbox(k, cuts[i], cuts[i + 1], y1 - .09, y1, za - (sz > 0 ? 0 : .02), zb + (sz > 0 ? .02 : 0), TRIMD); } for (const [a, b] of gaps) { hbox(k, a - .07, a, y0, y0 + doorH + .06, za, zb + (sz > 0 ? .012 : -.012), TRIM); hbox(k, b, b + .07, y0, y0 + doorH + .06, za, zb + (sz > 0 ? .012 : -.012), TRIM); hbox(k, a - .07, b + .07, y0 + doorH, y0 + doorH + .07, za, zb + (sz > 0 ? .012 : -.012), TRIM); } } };
  const wallX = (k, x, z0, z1, y0, y1, c, gaps = [], t = .15, doorH = 2.1) => { // wall along z at x
    const cuts = [z0, ...gaps.flat(), z1]; for (let i = 0; i < cuts.length; i += 2) { hbox(k, x - t / 2, x + t / 2, y0, y1, cuts[i], cuts[i + 1], c); solid(x - t / 2, x + t / 2, y0, y1, cuts[i], cuts[i + 1]); }
    for (const [a, b] of gaps) { hbox(k, x - t / 2, x + t / 2, y0 + doorH, y1, a, b, c); lintels.push({ r: [X(x - t / 2), X(x + t / 2), Zw(a), Zw(b)], y0: y0 + doorH, y1 }); }
    if (INTK[k] != null && y1 - y0 > 2.5) trimX(k, x, z0, z1, y0, y1, t, gaps, doorH); };
  const wallZ = (k, z, x0, x1, y0, y1, c, gaps = [], t = .15, doorH = 2.1) => {
    const cuts = [x0, ...gaps.flat(), x1]; for (let i = 0; i < cuts.length; i += 2) { hbox(k, cuts[i], cuts[i + 1], y0, y1, z - t / 2, z + t / 2, c); solid(cuts[i], cuts[i + 1], y0, y1, z - t / 2, z + t / 2); }
    for (const [a, b] of gaps) { hbox(k, a, b, y0 + doorH, y1, z - t / 2, z + t / 2, c); lintels.push({ r: [X(a), X(b), Zw(z - t / 2), Zw(z + t / 2)], y0: y0 + doorH, y1 }); }
    if (INTK[k] != null && y1 - y0 > 2.5) trimZ(k, z, x0, x1, y0, y1, t, gaps, doorH); };
  const furn = (k, x0, x1, y0, y1, z0, z1, c, blocks = true) => { box(k, x0, x1, y0, y1, z0, z1, c); if (blocks) solid(x0, x1, y0, y1, z0, z1); };
  const seat = (kind, lx, lz, y, ry, extra = {}) => seats.push(Object.assign({ kind, x: X(lx), z: Zw(lz), ry, lvY: y, sitY: y, hipY: y + (kind === 'bed' ? .55 : .46), lieY: y + .6, sleepRy: ry, reach: kind === 'bed' ? 1.75 : 1.4, slots: kind === 'couch' ? 2 : 1, slotGap: .6, back: kind === 'couch' ? -.12 : -.1 }, extra));
  const search = (id, label, lx, lz, y, table) => searches.push({ id: 'farm:' + id, label, x: X(lx), z: Zw(lz), y, table });
  const room = (name, lv, x0, x1, z0, z1) => rooms.push({ name, lv, r: [X(x0), X(x1), Zw(z0), Zw(z1)] });

  // colours
  const C = { clap: '#f4f1e8', trim: '#ffffff', red: '#b3262a', roof: '#4a4f57', found: '#8b867c', porch: '#c9b48e', wall: '#efe6d2', wallB: '#e8dcc4', floor: '#a7825a', floorD: '#8d6b48', tile: '#d9d4c9', ceil: '#f6f1e6', stone: '#9b948a', stoneD: '#6f6a63', wood: '#8a6240', woodD: '#5e4129', fabricB: '#4f6d8f', fabricG: '#5f7f4f', fabricR: '#9a3c36', pink: '#e7a3c3', purple: '#8a64c8', blue: '#4f7fc4', glass: '#bfe0f2', cellar: '#7c7468', cellarF: '#6a5d4f' };

  // ================= EXTERIOR (split per story so the cutaway can drop the upper one) =================
  // foundation + clapboard walls (front door gap lx -0.6..0.6, back door gap lx 3..4)
  box('ext0', -HX - .05, HX + .05, h0 - .3, yG, -HZ - .05, HZ + .05, C.found);
  const extWalls = (k, y0, y1, ground) => {
    wallZ(k, HZ - T / 2, -HX, HX, y0, y1, C.clap, ground ? [[-.6, .6]] : [], T, ground ? 2.2 : 9); // front
    wallZ(k, -HZ + T / 2, -HX, HX, y0, y1, C.clap, ground ? [[3, 4]] : [], T, ground ? 2.2 : 9);   // back
    wallX(k, -HX + T / 2, -HZ, HZ, y0, y1, C.clap, [], T); wallX(k, HX - T / 2, -HZ, HZ, y0, y1, C.clap, [], T);
    // clapboard lines + corner boards
    for (let y = y0 + .3; y < y1 - .05; y += .3) { box(k, -HX - .02, HX + .02, y, y + .03, HZ + .0, HZ + .02, '#dcd8cc'); box(k, -HX - .02, HX + .02, y, y + .03, -HZ - .02, -HZ, '#dcd8cc'); box(k, HX, HX + .02, y, y + .03, -HZ, HZ, '#dcd8cc'); box(k, -HX - .02, -HX, y, y + .03, -HZ, HZ, '#dcd8cc'); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(k, sx * HX - .08, sx * HX + .08, y0, y1, sz * HZ - .08, sz * HZ + .08, C.trim);
  };
  extWalls('ext0', yG, yU, true); extWalls('ext1', yU, yA, false);
  // windows (outside face): shutters dark green, panes glow at night (shared 'glass' material)
  const winF = (k, lx, y0, z) => { box(k === 'ext0' ? 'glass0' : 'glass1', lx - .45, lx + .45, y0, y0 + 1.25, z - .02, z + .02, C.glass); box(k, lx - .55, lx + .55, y0 - .08, y0, z - .06, z + .06, C.trim); box(k, lx - .55, lx + .55, y0 + 1.25, y0 + 1.33, z - .06, z + .06, C.trim); box(k, lx - .9, lx - .55, y0, y0 + 1.25, z - .04, z + .04, '#2f4a35'); box(k, lx + .55, lx + .9, y0, y0 + 1.25, z - .04, z + .04, '#2f4a35'); };
  const winS = (k, lz, y0, x) => { box(k === 'ext0' ? 'glass0' : 'glass1', x - .02, x + .02, y0, y0 + 1.25, lz - .45, lz + .45, C.glass); box(k, x - .06, x + .06, y0 - .08, y0, lz - .55, lz + .55, C.trim); box(k, x - .06, x + .06, y0 + 1.25, y0 + 1.33, lz - .55, lz + .55, C.trim); };
  for (const lx of [-5.5, -3, 3, 5.5]) { winF('ext0', lx, yG + .9, HZ + .02, 1); winF('ext0', lx, yG + .9, -HZ - .02, -1); }
  for (const lx of [-5.5, -3, 0, 3, 5.5]) { winF('ext1', lx, yU + .8, HZ + .02, 1); winF('ext1', lx, yU + .8, -HZ - .02, -1); }
  for (const lz of [-2.5, 2.5]) { winS('ext0', lz, yG + .9, HX + .02); winS('ext0', lz, yG + .9, -HX - .02); winS('ext1', lz, yU + .8, HX + .02); winS('ext1', lz, yU + .8, -HX - .02); }
  // red front door (open, swung inside) + back door
  box('ext0', -.68, .68, yG + 2.2, yG + 2.32, HZ - .1, HZ + .08, C.trim); box('ext0', -.68, -.6, yG, yG + 2.25, HZ - .1, HZ + .08, C.trim); box('ext0', .6, .68, yG, yG + 2.25, HZ - .1, HZ + .08, C.trim);
  box('ext0', -.6, -.55, yG, yG + 2.15, HZ - 1.15, HZ - .1, C.red); box('ext0', -.6, -.48, yG + 1.0, yG + 1.08, HZ - .4, HZ - .3, '#d8b04a');
  box('ext0', 2.92, 3.0, yG, yG + 2.15, -HZ + .1, -HZ + 1.05, '#7a5a3a');
  // porch: deck, posts, rail, roof, steps; porch light
  box('ext0', -HX, HX, h0, yG, HZ, HZ + 2.6, C.porch); for (let x = -HX + .2; x < HX; x += .5) box('ext0', x, x + .02, yG - .001, yG + .003, HZ, HZ + 2.6, '#b39f7a');
  box('ext0', -1.1, 1.1, h0, h0 + .17, HZ + 2.6, HZ + 3.2, C.porch);
  for (const px of [-HX + .15, -4, -1.25, 1.25, 4, HX - .15]) box('ext0', px - .09, px + .09, yG, yG + 2.7, HZ + 2.42, HZ + 2.6, C.trim);
  box('ext0', -HX, -1.25, yG + .85, yG + .95, HZ + 2.47, HZ + 2.55, C.trim); box('ext0', 1.25, HX, yG + .85, yG + .95, HZ + 2.47, HZ + 2.55, C.trim);
  for (let x = -HX + .4; x < HX - .2; x += .32) if (Math.abs(x) > 1.35) box('ext0', x - .02, x + .02, yG, yG + .88, HZ + 2.49, HZ + 2.53, C.trim);
  box('ext1', -HX - .1, HX + .1, yG + 2.7, yG + 2.85, HZ, HZ + 2.75, C.roof); box('ext0', -HX, HX, yG + 2.62, yG + 2.7, HZ + 2.4, HZ + 2.62, C.trim);
  box('lampx', -.95, -.8, yG + 1.9, yG + 2.1, HZ + .04, HZ + .14, '#fff2c0'); box('lampx', .8, .95, yG + 1.9, yG + 2.1, HZ + .04, HZ + .14, '#fff2c0');
  // porch rocking chairs + swing (seats)
  for (const px of [-5.2, -3.4]) { box('ext0', px - .3, px + .3, yG + .4, yG + .46, HZ + 1.0, HZ + 1.55, C.woodD); box('ext0', px - .3, px + .3, yG + .46, yG + 1.05, HZ + .95, HZ + 1.0, C.woodD); box('ext0', px - .3, px + .3, yG, yG + .05, HZ + .9, HZ + 1.7, '#4a3220'); seat('chair', px, HZ + 1.3, yG, Math.PI * 0 + 0, { lvY: null }); }
  box('ext0', 3.4, 5.4, yG + .45, yG + .52, HZ + .7, HZ + 1.2, C.woodD); box('ext0', 3.4, 5.4, yG + .52, yG + 1.0, HZ + .62, HZ + .7, C.woodD); for (const px of [3.45, 5.35]) box('ext0', px - .015, px + .015, yG + .52, yG + 2.65, HZ + .95, HZ + .97, '#999'); seat('couch', 4.4, HZ + .95, yG, 0, { lvY: null, slots: 2 });
  // porch walk surface (outside the walls)
  floor('porch', yG, -HX, HX, HZ - .25, HZ + 2.6); floor('porch', h0 + .17, -1.1, 1.1, HZ + 2.6, HZ + 3.2);

  // ================= ROOF (gable, ridge along x) + chimney =================
  { const ov = .45, rise = 3.3, run = HZ + ov, L = Math.hypot(run, rise), ang = Math.atan2(rise, run);
    for (const s of [1, -1]) { const g = new THREE.BoxGeometry(2 * HX + .9, .16, L); g.rotateX(s * ang); g.translate(X(0), yA + .15 + rise / 2 - .1, Zw(s * run / 2)); geo('roof').push(paint(g, C.roof)); }
    // gable end walls (triangles) at both ends
    for (const sx of [-1, 1]) { const sh = new THREE.Shape(); sh.moveTo(-HZ, 0); sh.lineTo(HZ, 0); sh.lineTo(0, rise); sh.lineTo(-HZ, 0); const g = new THREE.ExtrudeGeometry(sh, { depth: .2, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(X(sx * HX - .1), yA, Zw(0)); geo('roof').push(paint(g, C.clap)); box('roof', sx * HX - .04 * sx - .02, sx * HX + .04 * sx + .02, yA + .9, yA + 1.8, -.4, .4, '#efe39a'); }
    box('roof', -HX - .3, HX + .3, yA + rise - .1, yA + rise + .12, -.12, .12, '#3a3e45');
    box('roof', -HX - .55, -HX + .45, h0, yA + rise + 1.0, 2.2, 3.4, C.stone); box('roof', -HX - .65, -HX + .55, yA + rise + .8, yA + rise + 1.0, 2.1, 3.5, C.stoneD);
  }

  // ================= GROUND FLOOR (yG) =================
  const L0 = 'l0', g0 = yG, top0 = yU - .15;
  box(L0, -HX + T, 6.7, g0 - .06, g0, -HZ + T, HZ - T, C.floor); box(L0, 6.7, HX - T, g0 - .06, g0, -.35, HZ - T, C.floor);
  for (let x = -HX + .5; x < 6.6; x += .5) box(L0, x, x + .012, g0, g0 + .002, -HZ + T, HZ - T, C.floorD);
  // inside faces of the exterior walls (warm plaster) + baseboards
  box(L0, -HX + T, HX - T, g0, top0, HZ - T - .02, HZ - T, C.wall); box(L0, -HX + T, HX - T, g0, top0, -HZ + T, -HZ + T + .02, C.wall); box(L0, -HX + T, -HX + T + .02, g0, top0, -HZ + T, HZ - T, C.wall); box(L0, HX - T - .02, HX - T, g0, top0, -HZ + T, HZ - T, C.wall);
  // ceiling (underside of upper floor), cut over the stair well
  // interior walls
  wallX(L0, -2, -HZ + T, HZ - T, g0, top0, C.wallB, [[-2.3, -1.3], [2.0, 3.0]]);        // hall | living+dining
  wallZ(L0, .5, -HX + T, -2, g0, top0, C.wallB, [[-6.2, -3.8]], .15, 2.3);              // living | dining (wide opening)
  wallX(L0, 2, -HZ + T, HZ - T, g0, top0, C.wallB, [[-2.8, -1.8], [3.9, 4.75]]);       // hall | kitchen+mudroom (door to mudroom + kitchen)
  wallZ(L0, 0, 2, HX - T, g0, top0, C.wallB, [[3, 4.3]]);                               // kitchen | mudroom
  wallZ(L0, -3, -2, 2, g0, top0, C.wallB, [[-1.6, -.6]]);                               // hall | bathroom
  room('Front hall', 0, -2, 2, -3, HZ); room('Living room', 0, -HX, -2, .5, HZ); room('Dining room', 0, -HX, -2, -HZ, .5); room('Kitchen', 0, 2, HX, 0, HZ); room('Mudroom', 0, 2, HX, -HZ, 0); room('Bathroom', 0, -2, 2, -HZ, -3);
  // main stair (hall, east side): bottom lz 3.8 (yG) -> top lz -1.2 (yU)
  { const x0 = .95, x1 = 1.9, za = 3.8, zb = -1.2, n = 15; ramp(x0, x1, za, g0, zb, yU);
    for (let i = 0; i < n; i++) { const z1 = za - (za - zb) * i / n, z2 = za - (za - zb) * (i + 1) / n, y = g0 + (yU - g0) * (i + 1) / n; box(L0, x0, x1, y - .05, y, z2, z1, '#7a5636'); box(L0, x0 - .06, x0, g0, y, z2, z1, '#efe6d2'); box(L0, x0, x1, y - .25, y - .05, z1 - .03, z1, '#efe6d2'); }
    for (let i = 0; i <= 10; i++) { const z = za - (za - zb) * i / 10, y = g0 + (yU - g0) * i / 10; box(L0, x0 - .05, x0 - .01, y, y + .9, z - .02, z + .02, '#ffffff'); }
    { const g = new THREE.BoxGeometry(.07, .07, Math.hypot(za - zb, yU - g0)); g.rotateX(Math.atan2(yU - g0, za - zb)); g.translate(X(x0 - .03), (g0 + yU) / 2 + .92, Zw((za + zb) / 2)); geo(L0).push(paint(g, C.woodD)); }
    solid(x0 - .1, x0, g0 - .1, g0 + 1.0, zb, za + .05); // closed side: you climb from the front end only
    solid(x0, x1 + .05, g0 - .1, g0 + 1.0, zb - .1, zb); box(L0, x0, x1, g0, yU - .2, zb - .06, zb, '#efe6d2'); // closet wall under the top end
    box(L0, x0 - .1, x0, g0, g0 + 1.05, za - .05, za + .05, C.woodD); }
  // living room: fireplace (west wall), couch, armchair, rug, coffee table, bookshelf
  furn(L0, -HX + T, -HX + T + .7, g0, g0 + 1.35, 1.9, 3.7, C.stone); box(L0, -HX + T + .69, -HX + T + .72, g0 + .1, g0 + .85, 2.35, 3.25, '#2a2220'); box('lamp0', -HX + T + .5, -HX + T + .7, g0 + .1, g0 + .45, 2.45, 3.15, '#ff9a3a'); box(L0, -HX + T, -HX + T + .9, g0 + 1.35, g0 + 1.48, 1.8, 3.8, C.woodD);
  box(L0, -HX + T, -HX + T + .5, g0 + 1.48, top0, 2.2, 3.4, C.stone); box(L0, -HX + T + .7, -HX + T + .8, g0 + 1.55, g0 + 2.1, 2.5, 3.1, '#c9a46a'); // painting over mantle
  box(L0, -6.3, -2.8, g0, g0 + .01, 1.4, 4.1, C.fabricR);
  furn(L0, -4.1, -3.3, g0, g0 + .45, 1.6, 3.9, C.fabricG); box(L0, -3.5, -3.3, g0 + .45, g0 + .95, 1.6, 3.9, C.fabricG); seat('couch', -3.75, 2.75, g0, -Math.PI / 2, { slots: 2 });
  solid(-5.6, -4.9, g0, g0 + .42, 2.3, 3.2); seat('chair', -6.3, 4.1, g0, Math.PI * .75); furn(L0, -6.7, -5.9, g0, g0 + .45, 3.75, 4.5, C.fabricB, false);
  furn(L0, -7.7, -6.9, g0, g0 + 1.9, .7, 1.2, C.woodD); for (const y of [.5, 1.0, 1.5]) box(L0, -7.65, -6.95, g0 + y, g0 + y + .3, .72, 1.18, ['#8a3a3a', '#3a5a8a', '#4a7a5a'][(y * 2) % 3 | 0]);
  search('bookshelf', 'Search bookshelf', -7.3, 1.4, g0, 'books');
  // dining room: table + 4 chairs + hutch
  solid(-6.2, -3.8, g0, g0 + .78, -3.0, -1.7); for (const [x, z, ry] of [[-5.6, -1.25, Math.PI], [-4.4, -1.25, Math.PI], [-5.6, -3.45, 0], [-4.4, -3.45, 0]]) { box(L0, x - .22, x + .22, g0 + .44, g0 + .48, z - .22, z + .22, C.woodD); box(L0, x - .22, x + .22, g0 + .48, g0 + .95, ry ? z + .18 : z - .22, ry ? z + .22 : z - .18, C.woodD); seat('chair', x, z, g0, ry); }
  furn(L0, -HX + T, -HX + T + .55, g0, g0 + 1.9, -4.2, -2.4, C.woodD); box(L0, -HX + T + .54, -HX + T + .56, g0 + 1.0, g0 + 1.8, -4.1, -2.5, '#cfe3ee'); search('hutch', 'Search china hutch', -7.0, -3.3, g0, 'kitchen');
  box('lamp0', -5.15, -4.85, top0 - .5, top0 - .3, -2.5, -2.2, '#fff2c0');
  // kitchen: counters on the front + east walls, stove, fridge, sink, island
  furn(L0, 2.95, 7.8, g0, g0 + .9, HZ - T - .65, HZ - T, '#e9e4d8'); box(L0, 2.95, 7.8, g0 + .9, g0 + .95, HZ - T - .68, HZ - T, '#8a8a86');
  furn(L0, HX - T - .65, HX - T, g0, g0 + .9, .2, 4.1, '#e9e4d8'); box(L0, HX - T - .68, HX - T, g0 + .9, g0 + .95, .2, 4.1, '#8a8a86');
  box(L0, 4.6, 5.4, g0 + .95, g0 + .97, HZ - T - .55, HZ - T - .1, '#2a2a2a'); for (const [x, z] of [[4.8, 4.3], [5.2, 4.3], [4.8, 4.05], [5.2, 4.05]]) cyl(L0, x, g0 + .97, g0 + .99, z, .08, '#555');
  box(L0, 3.0, 3.6, g0 + .9, g0 + .96, HZ - T - .5, HZ - T - .15, '#b8c4cc');
  furn(L0, 6.9, 7.8, g0, g0 + 1.95, .25, 1.0, '#f2f2ee'); box(L0, 6.88, 6.9, g0 + 1.1, g0 + 1.7, .4, .5, '#888'); search('fridge', 'Search fridge', 6.5, .65, g0, 'fridge');
  furn(L0, 3.9, 5.7, g0, g0 + .9, 1.8, 2.7, C.wood); box(L0, 3.85, 5.75, g0 + .9, g0 + .95, 1.75, 2.75, '#c9b48e'); search('pantry', 'Search kitchen cupboards', 3.0, 3.5, g0, 'kitchen');
  // apple pie + pot on the stove (cute details)
  cyl(L0, 4.6, g0 + .95, g0 + 1.03, 2.2, .16, '#d9a24a'); cyl(L0, 5.0, g0 + .99, g0 + 1.15, HZ - T - .33, .14, '#6a6a70');
  box('lamp0', 4.8, 5.1, top0 - .5, top0 - .3, 2.1, 2.4, '#fff2c0');
  // mudroom: boot bench, coat hooks, washer, back door, cellar stairs (east wall)
  furn(L0, 2.2, 3.4, g0, g0 + .45, -4.75, -4.35, C.woodD); seat('bench', 2.8, -4.5, g0, 0); for (let x = 2.3; x < 3.4; x += .3) box(L0, x, x + .05, g0 + 1.6, g0 + 1.66, -4.8, -4.7, '#333');
  furn(L0, 4.6, 5.4, g0, g0 + .9, -4.8, -4.15, '#f2f2ee'); search('mudroom', 'Search mudroom shelf', 5.0, -3.8, g0, 'tools');
  // cellar stair: top lz -.4 (yG) down to lz -4.4 (yC), hole + railing
  { const x0 = 6.75, x1 = 7.75, za = -.4, zb = -4.4, n = 12; ramp(x0, x1, za, g0, zb, yC);
    for (let i = 0; i < n; i++) { const z1 = za - (za - zb) * i / n, z2 = za - (za - zb) * (i + 1) / n, y = g0 - (g0 - yC) * (i + 1) / n; box('lc', x0, x1, y - .05, y, z2, z1, '#6f5233'); }
    for (let z = -1.0; z > -4.45; z -= .45) box(L0, 6.66, 6.72, g0, g0 + .95, z - .03, z + .03, '#ffffff'); box(L0, 6.64, 6.74, g0 + .9, g0 + .98, -4.45, -.95, C.woodD); solid(6.62, 6.75, g0 - .1, g0 + 1, -4.45, -.95);
    box(L0, 6.62, 7.8, g0 - .06, g0 + .05, -4.52, -4.45, C.woodD); }
  // bathroom: tub, toilet, sink, mirror
  furn(L0, .2, 1.85, g0, g0 + .55, -4.8, -3.3, '#f4f4f0'); box(L0, .3, 1.75, g0 + .45, g0 + .56, -4.7, -3.4, '#a8d4e8');
  furn(L0, -1.85, -1.35, g0, g0 + .45, -4.8, -4.25, '#f4f4f0'); box(L0, -1.85, -1.35, g0 + .45, g0 + .95, -4.8, -4.65, '#f4f4f0');
  furn(L0, -1.0, -.4, g0, g0 + .85, -4.8, -4.4, '#f4f4f0'); box(L0, -1.0, -.4, g0 + 1.2, g0 + 1.85, -4.8, -4.78, '#cfe3ee'); search('medcab', 'Search medicine cabinet', -.7, -4.1, g0, 'med');
  box(L0, -1.9, 1.9, g0 + .001, g0 + .004, -4.8, -3.08, C.tile);
  // front hall: coat rack, little table + lamp, rug
  furn(L0, -1.85, -1.4, g0, g0 + .8, 3.6, 4.5, C.wood); box('lamp0', -1.7, -1.55, g0 + .8, g0 + 1.1, 3.95, 4.1, '#fff2c0'); box(L0, -1.2, .8, g0, g0 + .01, 3.0, 4.7, '#6a4a7a');
  floor(0, g0, -HX + T, HX - T, -HZ + T, HZ - T, [[6.75, 7.8, -4.45, -.35]]);

  // ================= UPPER FLOOR (yU) =================
  const L1 = 'l1', g1 = yU, top1 = yA - .15;
  box(L1, -HX + T, HX - T, g1 - .15, g1, -HZ + T, -1.25, C.floor); box(L1, -HX + T, HX - T, g1 - .15, g1, 2.0, HZ - T, C.floor);
  box(L1, -HX + T, .9, g1 - .15, g1, -1.25, 2.0, C.floor); box(L1, 1.95, HX - T, g1 - .15, g1, -1.25, 2.0, C.floor);
  box(L1, -HX + T, .2, g1, g1 + .01, -.4, .4, '#8a5a4a'); // hall runner
  box(L1, -HX + T, HX - T, g1, top1, HZ - T - .02, HZ - T, C.wall); box(L1, -HX + T, HX - T, g1, top1, -HZ + T, -HZ + T + .02, C.wall); box(L1, -HX + T, -HX + T + .02, g1, top1, -HZ + T, HZ - T, C.wall); box(L1, HX - T - .02, HX - T, g1, top1, -HZ + T, HZ - T, C.wall);
  floor(1, g1, -HX + T, HX - T, -HZ + T, HZ - T, [[.95, 1.9, -1.15, 2.0]]);
  // stair well railing
  for (let z = -.6; z < 2.0; z += .4) box(L1, .84, .9, g1, g1 + .95, z - .025, z + .025, '#ffffff'); box(L1, .82, .92, g1 + .9, g1 + .98, -.65, 2.05, C.woodD); solid(.8, .92, g1 - .1, g1 + 1, -.65, 2.05);
  box(L1, .9, 1.95, g1 + .9, g1 + .98, 1.98, 2.06, C.woodD); for (let x = 1.0; x < 1.95; x += .3) box(L1, x - .025, x + .025, g1, g1 + .95, 2.0, 2.04, '#ffffff'); solid(.9, 1.95, g1 - .1, g1 + 1, 1.96, 2.08);
  wallX(L1, -2, -HZ + T, HZ - T, g1, top1, C.wallB, [[-1.8, -.8], [1.2, 2.2]]);
  wallZ(L1, .5, -HX + T, -2, g1, top1, '#e9d3e3');
  wallX(L1, 2, -HZ + T, HZ - T, g1, top1, C.wallB, [[-3.6, -2.6], [2.9, 3.9]]);
  wallZ(L1, 0, 2, HX - T, g1, top1, '#cfdbe8');
  room('Upstairs hall', 1, -2, 2, -HZ, HZ); room("Mom & Dad's room", 1, -HX, -2, .5, HZ); room("Nia's room", 1, -HX, -2, -HZ, .5); room("Keem's room", 1, 2, HX, 0, HZ); room('Sewing room', 1, 2, HX, -HZ, 0);
  // Mom & Dad: queen bed (headboard on the west wall), nightstands, dresser, wardrobe, rug
  furn(L1, -7.8, -5.7, g1, g1 + .55, 1.7, 3.5, '#efe9df'); box(L1, -7.8, -5.7, g1 + .55, g1 + .6, 1.7, 3.5, '#7a8fb0'); box(L1, -7.8, -7.6, g1, g1 + 1.25, 1.6, 3.6, C.woodD); box(L1, -7.55, -7.2, g1 + .6, g1 + .72, 1.85, 2.5, '#ffffff'); box(L1, -7.55, -7.2, g1 + .6, g1 + .72, 2.7, 3.35, '#ffffff');
  seat('bed', -6.7, 2.6, g1, Math.PI / 2, { pillow: { x: X(-7.4), z: Zw(2.6) }, slots: 2, slotGap: .7 });
  furn(L1, -7.8, -7.3, g1, g1 + .6, 1.0, 1.5, C.wood); furn(L1, -7.8, -7.3, g1, g1 + .6, 3.7, 4.2, C.wood); box('lamp1', -7.65, -7.45, g1 + .6, g1 + .9, 3.85, 4.05, '#fff2c0');
  furn(L1, -4.6, -2.8, g1, g1 + 1.0, HZ - T - .5, HZ - T, C.wood); search('dresser', 'Search dresser', -3.7, 4.0, g1, 'clothes'); furn(L1, -3.2, -2.2, g1, g1 + 2.0, .65, 1.25, C.woodD);
  box(L1, -6.3, -4.0, g1, g1 + .01, 1.2, 4.2, '#c8b28a'); box(L1, -4.4, -3.0, g1 + 1.4, g1 + 2.2, HZ - T - .03, HZ - T - .01, '#d7c08a'); // family photo
  // Nia: purple bed, bunny hutch with hay, toy chest, desk, posters, pink rug
  furn(L1, -7.8, -6.2, g1, g1 + .5, -4.8, -3.6, C.purple); box(L1, -7.8, -6.2, g1 + .5, g1 + .55, -4.8, -3.6, '#f3d2ea'); box(L1, -7.75, -7.35, g1 + .55, g1 + .67, -4.6, -3.8, '#ffffff');
  seat('bed', -7.0, -4.2, g1, Math.PI / 2, { pillow: { x: X(-7.55), z: Zw(-4.2) } });
  // Biscuit's hutch: wood frame, wire front, hay, water bottle, carrot
  furn(L1, -4.4, -2.9, g1, g1 + .9, -4.8, -4.05, C.wood); box(L1, -4.35, -2.95, g1 + .1, g1 + .82, -4.06, -4.03, '#c8ccd0'); box(L1, -4.35, -2.95, g1 + .08, g1 + .2, -4.75, -4.1, '#d8b85a'); cyl(L1, -3.1, g1 + .4, g1 + .75, -4.0, .04, '#9ad0ff'); box(L1, -4.4, -2.9, g1 + .9, g1 + .96, -4.85, -4.0, C.woodD);
  { const g = new THREE.ConeGeometry(.04, .2, 6); g.rotateZ(Math.PI / 2); g.translate(X(-3.6), g1 + .25, Zw(-4.3)); geo(L1).push(paint(g, '#ff8a2a')); }
  box(L1, -2.9, -2.6, g1 + 1.1, g1 + 1.5, -4.79, -4.78, '#ffffff'); // "BISCUIT" sign (plain)
  furn(L1, -7.8, -7.2, g1, g1 + .55, -1.6, -.6, C.pink); search('toychest', "Search Nia's toy chest", -6.9, -1.1, g1, 'toys');
  furn(L1, -5.4, -4.2, g1, g1 + .75, .0, .35, '#f0e0f0'); seat('chair', -4.8, -.3, g1, Math.PI);
  box(L1, -6.6, -5.0, g1, g1 + .01, -3.0, -1.2, '#f3b6d4'); box(L1, -7.78, -7.77, g1 + 1.3, g1 + 2.0, -2.4, -1.7, '#ffcf5a'); box(L1, -7.78, -7.77, g1 + 1.2, g1 + 1.9, -3.4, -2.8, '#9ad8a0');
  sph(L1, -6.0, g1 + .14, -1.0, .14, '#a87a50'); sph(L1, -6.0, g1 + .33, -1.0, .1, '#a87a50'); // teddy bear
  // Keem: blue bed, desk + computer + gaming chair, poster, dresser, beanbag
  furn(L1, 6.2, 7.8, g1, g1 + .5, 3.4, 4.8, C.blue); box(L1, 6.2, 7.8, g1 + .5, g1 + .55, 3.4, 4.8, '#9cc0ea'); box(L1, 7.35, 7.75, g1 + .55, g1 + .67, 3.6, 4.6, '#ffffff');
  seat('bed', 7.0, 4.1, g1, -Math.PI / 2, { pillow: { x: X(7.55), z: Zw(4.1) } });
  furn(L1, 2.3, 3.7, g1, g1 + .75, 4.2, 4.8, '#2c2f36'); box(L1, 2.7, 3.3, g1 + .75, g1 + 1.15, 4.55, 4.6, '#111'); box('lamp1', 2.74, 3.26, g1 + .79, g1 + 1.11, 4.53, 4.55, '#4fd0ff'); box(L1, 2.6, 3.1, g1 + .75, g1 + .78, 4.25, 4.45, '#333');
  seat('chair', 3.0, 3.7, g1, Math.PI); box(L1, 2.75, 3.25, g1 + .45, g1 + .5, 3.45, 3.95, '#c03030'); box(L1, 2.75, 3.25, g1 + .5, g1 + 1.1, 3.4, 3.45, '#c03030');
  box(L1, 4.2, 5.6, g1 + 1.3, g1 + 2.1, HZ - T - .03, HZ - T - .01, '#2f9a6a'); box(L1, 4.4, 5.4, g1 + 1.5, g1 + 1.9, HZ - T - .04, HZ - T - .03, '#f0e24a');
  furn(L1, 7.2, 7.8, g1, g1 + 1.1, .4, 1.6, C.wood); search('keemdesk', "Search Keem's dresser", 6.8, 1.0, g1, 'clothes');
  sph(L1, 5.2, g1 + .25, 1.2, .45, '#e08a2a', .55); seat('chair', 5.2, 1.2, g1, Math.PI * .8, { hipY: g1 + .3 });
  box(L1, 4.0, 6.0, g1, g1 + .01, 1.6, 3.6, '#5a8ac8');
  // sewing / storage room: sewing table, shelves, boxes; attic stair (east wall) lz -4.4 (yU) -> -0.5 (yA)
  furn(L1, 2.3, 3.6, g1, g1 + .75, -.7, -.2, C.wood); box(L1, 2.7, 3.1, g1 + .75, g1 + 1.0, -.6, -.35, '#e8e8e8'); seat('chair', 2.95, -1.05, g1, 0);
  furn(L1, 2.2, 2.6, g1, g1 + 1.8, -4.8, -3.7, C.woodD); search('sewing', 'Search storage shelves', 2.9, -4.2, g1, 'tools');
  for (const [x, z, s] of [[4.0, -4.4, .5], [4.6, -4.5, .4], [4.3, -4.45, .35]]) furn(L1, x - s / 2, x + s / 2, g1, g1 + s, z - s / 2, z + s / 2, '#b8946a', false);
  { const x0 = 6.75, x1 = 7.75, za = -4.4, zb = -.5, n = 13; ramp(x0, x1, za, g1, zb, yA);
    for (let i = 0; i < n; i++) { const z1 = za + (zb - za) * i / n, z2 = za + (zb - za) * (i + 1) / n, y = g1 + (yA - g1) * (i + 1) / n; box(L1, x0, x1, y - .05, y, z1, z2, '#7a5636'); }
    box(L1, x0 - .06, x0, g1, yA, za, zb, '#efe6d2'); for (let i = 0; i <= 8; i++) { const z = za + (zb - za) * i / 8, y = g1 + (yA - g1) * i / 8; box(L1, x0 - .05, x0 - .01, y, y + .9, z - .02, z + .02, '#ffffff'); } solid(x0 - .08, x0, g1, g1 + .9, -3.2, -.4); }
  for (const [x, z] of [[-5, 2.7], [-5, -2.3], [5, 2.5], [5, -2.5], [0, 0]]) box('lamp1', x - .15, x + .15, top1 - .25, top1 - .05, z - .15, z + .15, '#fff2c0');

  // ================= ATTIC (yA, under the gable) =================
  const L2 = 'l2', g2 = yA;
  box(L2, -HX + T, 6.7, g2 - .15, g2, -HZ + T, HZ - T, '#9a7a56'); box(L2, 6.7, HX - T, g2 - .15, g2, -.45, HZ - T, '#9a7a56'); box(L2, 6.7, HX - T, g2 - .15, g2, -HZ + T, -3.05, '#9a7a56');
  floor(2, g2, -HX + T, HX - T, -3.6, 3.6, [[6.75, 7.8, -3.05, -.45]]);
  wallZ(L2, 3.65, -HX + T, HX - T, g2, g2 + 1.1, '#b8a07a', [], .12); wallZ(L2, -3.65, -HX + T, HX - T, g2, g2 + 1.1, '#b8a07a', [], .12);
  for (let x = -7.4; x <= 7.4; x += 1.85) { const g = new THREE.BoxGeometry(.1, .14, 10.4); g.rotateX(0); for (const s of [1, -1]) { const q = g.clone(); q.rotateX(s * Math.atan2(3.3, 5.45)); q.translate(X(x), g2 + 1.55, Zw(s * 2.7)); geo(L2).push(paint(q, '#7a5a3a')); } }
  box(L2, 6.66, 6.72, g2, g2 + .95, -3.05, -.45, '#ffffff'); solid(6.6, 6.72, g2 - .1, g2 + 1, -3.05, -.45);
  // trunks, boxes, rocking chair, old crib, dress form, lantern
  furn(L2, -6.8, -5.6, g2, g2 + .6, -2.8, -2.1, '#6a3f22'); box(L2, -6.8, -5.6, g2 + .6, g2 + .7, -2.8, -2.1, '#8a5a32'); search('trunk', 'Open old trunk', -6.2, -1.8, g2, 'attic');
  for (const [x, z, s] of [[-3.5, 2.6, .6], [-2.8, 2.7, .5], [-3.2, 2.0, .45], [3.4, 2.6, .55], [4.1, 2.5, .4]]) furn(L2, x - s / 2, x + s / 2, g2, g2 + s, z - s / 2, z + s / 2, '#b8946a', false);
  furn(L2, 1.2, 2.6, g2, g2 + .9, -2.9, -2.2, '#d8d0c0'); for (let x = 1.3; x < 2.6; x += .15) box(L2, x - .01, x + .01, g2 + .3, g2 + .9, -2.25, -2.22, '#ffffff');
  box(L2, -.6, .4, g2 + .4, g2 + .45, .6, 1.2, C.woodD); box(L2, -.6, .4, g2 + .45, g2 + 1.0, .6, .65, C.woodD); seat('chair', -.1, .95, g2, Math.PI);
  box('lamp2', -.15, .15, g2 + 2.6, g2 + 2.85, -.15, .15, '#ffd890');
  room('Attic', 2, -HX, HX, -3.6, 3.6);

  // ================= ROOT CELLAR (yC) =================
  const LC = 'lc', gc = yC, topc = yG - .1;
  box(LC, 2.2, HX - T, gc - .1, gc, -HZ + T, -.2, C.cellarF);
  floor(-1, gc, 2.2, HX - T, -HZ + T, -.2);
  // stone walls all round (the stair comes down along the east wall)
  for (const [x0, x1, z0, z1] of [[2.0, 2.2, -HZ + T, -.2], [HX - T, HX, -HZ + T, -.2], [2.0, HX, -HZ + T - .2, -HZ + T], [2.0, HX, -.2, 0]]) { box(LC, x0, x1, gc, topc, z0, z1, C.cellar); solid(x0, x1, gc - .1, topc, z0, z1); }
  solid(6.62, 6.75, gc - .1, gc + 1.0, -4.0, -.2); // under the cellar stair
  for (let x = 2.5; x < 7.8; x += .6) box(LC, x, x + .1, topc - .2, topc - .04, -HZ + T, -.2, '#4a3a2a');
  // shelves of canned food + maple syrup, potato bins, a bulb
  for (const [x0, x1, z0, z1, id] of [[2.25, 2.7, -4.7, -1.0, 'cansW'], [2.9, 5.4, -4.75, -4.3, 'cansS']]) { furn(LC, x0, x1, gc, gc + 1.9, z0, z1, '#6a5038'); for (const y of [.35, .85, 1.35]) { box(LC, x0, x1, gc + y, gc + y + .04, z0, z1, '#4a3828'); const along = (x1 - x0) > (z1 - z0); const n = Math.floor((along ? x1 - x0 : z1 - z0) / .16); for (let i = 0; i < n; i++) { const t = (along ? x0 : z0) + .1 + i * .16; const cc = ['#c9b04a', '#c25a3a', '#d98c3a', '#a83a3a', '#6a9a4a', '#b8862a'][(i + (y * 10 | 0)) % 6]; if (along) cyl(LC, t, gc + y + .04, gc + y + .24, (z0 + z1) / 2, .055, cc, 7); else cyl(LC, (x0 + x1) / 2, gc + y + .04, gc + y + .24, t, .055, cc, 7); } } }
  search('cellar1', 'Search canned food shelf', 3.1, -2.6, gc, 'cellar'); search('cellar2', 'Search preserves shelf', 4.6, -3.8, gc, 'cellar');
  furn(LC, 3.6, 4.6, gc, gc + .6, -1.4, -.4, '#7a5a3a'); for (let i = 0; i < 9; i++) sph(LC, 3.75 + (i % 3) * .3, gc + .66, -1.2 + (i / 3 | 0) * .3, .1, '#b0884a', .8);
  box('lampc', 4.4, 4.6, topc - .35, topc - .2, -2.6, -2.4, '#ffd890');
  room('Root cellar', -1, 2.2, HX, -HZ, 0);

  // ================= AQG-106 INTERIOR POLISH (original cartoon furniture; visuals only, colliders / walls / camera data untouched) =================
  const cone = (k, x, y0, y1, z, r0, r1, c, seg = 14) => { const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, seg); g.translate(X(x), (y0 + y1) / 2, Zw(z)); geo(k).push(paint(g, c)); };
  const ell = (k, x, y, z, rx, ry, rz, c, seg = 14) => { const g = new THREE.SphereGeometry(1, seg, Math.max(6, seg >> 1)); g.scale(rx, ry, rz); g.translate(X(x), y, Zw(z)); geo(k).push(paint(g, c)); };
  const disc = (k, x, y, z, rx, rz, c, h = .012) => { const g = new THREE.CylinderGeometry(1, 1, h, 28); g.scale(rx, 1, rz); g.translate(X(x), y + h / 2, Zw(z)); geo(k).push(paint(g, c)); };
  const cush = (k, x0, x1, y0, y1, z0, z1, c) => rbox(k, x0, x1, y0, y1, z0, z1, c, Math.min(x1 - x0, y1 - y0, z1 - z0) * .45, 3); // pillow / cushion: very soft
  const plant = (k, x, z, y, s, pot = '#c4693f') => { cone(k, x, y, y + .32 * s, z, .17 * s, .24 * s, pot, 12); cyl(k, x, y + .32 * s, y + .35 * s, z, .2 * s, '#4a3220', 12); for (const [dx, dz, dy, r] of [[0, 0, .62, .24], [.13, .05, .5, .17], [-.12, -.08, .48, .18], [.02, .14, .44, .15], [-.06, .1, .78, .14]]) ell(k, x + dx * s, y + dy * s + .12 * s, z + dz * s, r * s, r * s * 1.1, r * s, ['#4f9a54', '#3f8a4a', '#61a85c'][((dx * 10 + dz * 7 + 9) | 0) % 3]); };
  const shadeLamp = (lv, k, x, z, y, h = .55, sc = 1) => { cone(k, x, y, y + .06, z, .13 * sc, .13 * sc, '#6a4a30'); cyl(k, x, y, y + h * .7, z, .022 * sc, '#6a4a30', 8); cone('lamp' + lv, x, y + h * .5, y + h, z, .21 * sc, .12 * sc, '#ffe7ad', 14); pools.push({ lv: String(lv), x, z, hi: y + h, small: 1 }); };
  const framed = (k, x0, x1, y0, y1, z0, z1, art, fr = '#8a6240') => { // wall picture: soft frame + coloured art panel (one dimension is the thin one)
    const th = (x1 - x0) < (z1 - z0), e = .045; rbox(k, x0, x1, y0, y1, z0, z1, fr, .012, 1); if (th) hbox(k, x0 - .004, x1 + .004, y0 + e, y1 - e, z0 + e, z1 - e, art); else hbox(k, x0 + e, x1 - e, y0 + e, y1 - e, z0 - .004, z1 + .004, art); };
  // plank floors: alternating warm tones (replaces the thin line texture)
  const planks = (k, y, x0, x1, z0, z1, hole) => { const tones = ['#b08a60', '#a7825a', '#b8946a', '#a07a52']; let i = 0; for (let z = z0; z < z1 - .01; z += .3, i++) { const za = z, zb = Math.min(z1, z + .3), c = tones[(i * 7 + (i >> 2)) % 4]; if (hole && zb > hole[2] && za < hole[3]) { hbox(k, x0, hole[0], y, y + .004, za, zb, c); hbox(k, hole[1], x1, y, y + .004, za, zb, c); } else hbox(k, x0, x1, y, y + .004, za, zb, c); } };
  planks(L0, g0, -HX + T, 6.7, -HZ + T, HZ - T); planks(L1, g1, -HX + T, HX - T, -HZ + T, HZ - T, [.95, 1.9, -1.15, 2.0]);
  // exterior inner faces: baseboard + crown on every level (cut at the two ground doors)
  const ring = (k, g, top, doors) => { const tb = (x0, x1, z0, z1, h0, h1, c) => hbox(k, x0, x1, h0, h1, z0, z1, c);
    const zf = HZ - T - .02, zb = -HZ + T + .02, xl = -HX + T + .02, xr = HX - T - .02; const fr = doors ? [[xl, -.7], [.7, xr]] : [[xl, xr]], bk = doors ? [[xl, 2.9], [4.1, xr]] : [[xl, xr]];
    for (const [a, b] of fr) tb(a, b, zf - .025, zf, g, g + .13, TRIM); for (const [a, b] of bk) tb(a, b, zb, zb + .025, g, g + .13, TRIM);
    tb(xl, xl + .025, zb, zf, g, g + .13, TRIM); tb(xr - .025, xr, zb, zf, g, g + .13, TRIM);
    tb(xl, xr, zf - .045, zf, top - .09, top, TRIMD); tb(xl, xr, zb, zb + .045, top - .09, top, TRIMD); tb(xl, xl + .045, zb, zf, top - .09, top, TRIMD); tb(xr - .045, xr, zb, zf, top - .09, top, TRIMD); };
  ring(L0, g0, top0, true); ring(L1, g1, top1, false);
  // inside windows: frame, cross bars, sill, glowing pane (shared glass material = warm at night), curtains + rod
  const inWin = (lv, y0, face, S, c0, cc) => { const k = 'l' + lv, gk = 'glassi' + lv; const w = .45, h = 1.25, n = S > 0 ? -1 : 1; // S = interior wall surface coordinate, n = direction into the room
    const sp = (a, b) => [Math.min(a, b), Math.max(a, b)]; const [pa, pb] = sp(S, S + n * .05), [qa, qb] = sp(S + n * .03, S + n * .14), [ra, rb] = sp(S + n * .006 - .002, S + n * .006 + .002), [ta, tb] = sp(S, S + n * .11);
    // one set of boxes for both orientations: u = position along the wall
    const B = (g, u0, u1, a0, a1, d, c, soft) => { const f = soft ? rbox : hbox; const sg = soft ? 1 : undefined; if (face === 'z') f(g, u0, u1, a0, a1, d[0], d[1], c, soft ? .04 : undefined, sg); else f(g, d[0], d[1], a0, a1, u0, u1, c, soft ? .04 : undefined, sg); };
    const lx = c0; B(gk, lx - w, lx + w, y0, y0 + h, [ra, rb], '#c9e6f6');
    B(k, lx - w - .06, lx + w + .06, y0 - .06, y0, [pa, pb], TRIM); B(k, lx - w - .06, lx + w + .06, y0 + h, y0 + h + .06, [pa, pb], TRIM); B(k, lx - w - .06, lx - w, y0, y0 + h, [pa, pb], TRIM); B(k, lx + w, lx + w + .06, y0, y0 + h, [pa, pb], TRIM); B(k, lx - .02, lx + .02, y0, y0 + h, [pa, pb], TRIM); B(k, lx - w, lx + w, y0 + h * .5 - .02, y0 + h * .5 + .02, [pa, pb], TRIM);
    B(k, lx - w - .12, lx + w + .12, y0 - .09, y0 - .05, [ta, tb], TRIM, 1); B(k, lx - w - .32, lx + w + .32, y0 + h + .2, y0 + h + .25, [qa, qb], '#6a4a30', 1);
    for (const sx of [-1, 1]) { const a0 = sx < 0 ? lx - w - .3 : lx + w - .02, a1 = sx < 0 ? lx - w + .32 : lx + w + .3; B(k, a0, a1, y0 - .15, y0 + h + .22, [qa, qb], cc, 2); } };
  { const CUR = ['#c8553d', '#d9a441', '#5f8fb0', '#8e6bb8', '#5a9b6a']; const zF = HZ - T - .02, zB = -HZ + T + .02, xR = HX - T - .02, xL = -HX + T + .02;
    [-5.5, -3, 3, 5.5].forEach((lx, i) => { inWin(0, yG + .9, 'z', zF, lx, CUR[i % 5]); inWin(0, yG + .9, 'z', zB, lx, CUR[(i + 2) % 5]); });
    [-5.5, -3, 0, 3, 5.5].forEach((lx, i) => { inWin(1, yU + .8, 'z', zF, lx, CUR[(i + 1) % 5]); inWin(1, yU + .8, 'z', zB, lx, CUR[(i + 3) % 5]); });
    [-2.5, 2.5].forEach((lz, i) => { inWin(0, yG + .9, 'x', xR, lz, CUR[(i + 4) % 5]); inWin(0, yG + .9, 'x', xL, lz, CUR[(i + 1) % 5]); inWin(1, yU + .8, 'x', xR, lz, CUR[(i + 2) % 5]); inWin(1, yU + .8, 'x', xL, lz, CUR[(i + 3) % 5]); }); }
  // ---- living room: sofa cushions + arms, throw pillows, armchair back, round coffee table + rug, floor lamp, plants, pictures, fireplace mantel
  disc(L0, -4.55, g0, 2.75, 1.6, 1.25, '#b5483e', .014); disc(L0, -4.55, g0, 2.75, 1.25, .95, '#d9a441', .016); disc(L0, -4.55, g0, 2.75, .95, .66, '#b5483e', .018);
  for (const [z0, z1] of [[1.66, 2.72], [2.78, 3.84]]) { cush(L0, -4.06, -3.5, g0 + .45, g0 + .6, z0, z1, '#7da36c'); cush(L0, -3.6, -3.34, g0 + .55, g0 + 1.02, z0 + .02, z1 - .02, '#8bb47a'); }
  for (const [z0, z1] of [[1.56, 1.8], [3.7, 3.94]]) rbox(L0, -4.14, -3.28, g0 + .08, g0 + .74, z0, z1, '#557a47', .1, 2);
  cush(L0, -3.95, -3.65, g0 + .66, g0 + .94, 1.8, 2.15, '#e0b04a'); cush(L0, -3.95, -3.65, g0 + .66, g0 + .94, 3.45, 3.8, '#d8794a');
  rbox(L0, -6.7, -6.4, g0 + .02, g0 + .98, 3.75, 4.5, C.fabricB, .12, 2); rbox(L0, -6.7, -5.9, g0 + .02, g0 + .98, 4.22, 4.52, C.fabricB, .12, 2); cush(L0, -6.4, -5.95, g0 + .45, g0 + .6, 3.78, 4.2, '#7a9ec4');
  { const lg = [[-5.55, 2.35], [-4.95, 2.35], [-5.55, 3.15], [-4.95, 3.15]]; for (const [x, z] of lg) cyl(L0, x, g0, g0 + .36, z, .035, C.woodD, 8); disc(L0, -5.25, g0 + .36, 2.75, .46, .5, C.wood, .06); cyl(L0, -5.25, g0 + .42, g0 + .5, 2.75, .12, '#e8e0d0', 14); }
  cone(L0, -2.6, g0, g0 + .05, 4.45, .16, .16, '#4a3a2a'); cyl(L0, -2.6, g0, g0 + 1.45, 4.45, .02, '#4a3a2a', 8); cone('lamp0', -2.6, g0 + 1.25, g0 + 1.65, 4.45, .26, .14, '#ffe7ad'); pools.push({ lv: '0', x: -2.6, z: 4.45, hi: 1.65 + g0 });
  plant(L0, -7.35, 4.25, g0, 1.25); plant(L0, -2.45, 1.0, g0, 1.0, '#d9a441');
  framed(L0, -HX + T + .02, -HX + T + .06, g0 + 1.5, g0 + 2.2, .9, 1.7, '#5b8fb0'); framed(L0, -HX + T + .02, -HX + T + .06, g0 + 1.5, g0 + 2.2, 4.0, 4.6, '#d9a441');
  ell(L0, -HX + T + .6, g0 + 1.62, 2.55, .09, .09, .09, '#d98c3a', 10); ell(L0, -HX + T + .6, g0 + 1.62, 3.05, .09, .09, .09, '#d98c3a', 10); // pumpkins on the mantel
  // ---- dining room: round-edged table top on legs, runner, plates, flowers, chair cushions
  for (const [x, z] of [[-6.1, -2.9], [-3.9, -2.9], [-6.1, -1.8], [-3.9, -1.8]]) cyl(L0, x, g0, g0 + .7, z, .05, C.woodD, 8); rbox(L0, -6.28, -3.72, g0 + .68, g0 + .8, -3.08, -1.62, C.wood, .05, 2); rbox(L0, -5.8, -4.2, g0 + .8, g0 + .812, -2.55, -2.15, '#d9a441', .004, 1);
  for (const [x, z] of [[-5.7, -2.95], [-4.3, -2.95], [-5.7, -1.75], [-4.3, -1.75]]) { disc(L0, x, g0 + .8, z, .13, .13, '#f6f2ea', .012); }
  cone(L0, -5.0, g0 + .8, g0 + .98, -2.35, .05, .07, '#7ab0d0', 10); for (const [dx, dz, c] of [[0, 0, '#e0556b'], [.06, .04, '#f2c14a'], [-.05, .05, '#f08aa8'], [.03, -.06, '#e0556b']]) ell(L0, -5.0 + dx, g0 + 1.05, -2.35 + dz, .06, .06, .06, c, 8);
  for (const [x, z, ry] of [[-5.6, -1.25, Math.PI], [-4.4, -1.25, Math.PI], [-5.6, -3.45, 0], [-4.4, -3.45, 0]]) cush(L0, x - .19, x + .19, g0 + .48, g0 + .54, z - .19, z + .19, '#c8553d');
  // ---- kitchen: cabinet doors + knobs, backsplash, hood, pendant lamp, fruit bowl, stools
  for (let x = 3.0; x < 7.7; x += .55) { rbox(L0, x, x + .5, g0 + .1, g0 + .82, HZ - T - .685, HZ - T - .65, '#f6efe2', .012, 1); cyl(L0, x + .44, g0 + .55, g0 + .6, HZ - T - .7, .018, '#c9a24a', 8); }
  for (let z = .3; z < 4.0; z += .55) { rbox(L0, HX - T - .685, HX - T - .65, g0 + .1, g0 + .82, z, z + .5, '#f6efe2', .012, 1); cyl(L0, HX - T - .7, g0 + .55, g0 + .6, z + .44, .018, '#c9a24a', 8); }
  hbox(L0, 2.95, 7.8, g0 + .95, g0 + 1.45, HZ - T - .06, HZ - T - .02, '#9fd0d8'); hbox(L0, HX - T - .06, HX - T - .02, g0 + .95, g0 + 1.45, .2, 4.1, '#9fd0d8');
  for (let x = 3.05; x < 7.8; x += .3) hbox(L0, x, x + .008, g0 + .95, g0 + 1.45, HZ - T - .066, HZ - T - .06, '#ffffff');
  rbox(L0, 4.5, 5.5, g0 + 1.75, g0 + 2.05, HZ - T - .5, HZ - T - .06, '#9a9a96', .05, 2); cone(L0, 5.0, g0 + 2.05, top0, HZ - T - .3, .14, .1, '#9a9a96', 10);
  cyl('lamp0', 3.6, top0 - .55, top0, 1.2, .01, '#444', 6); cone('lamp0', 3.6, top0 - .78, top0 - .55, 1.2, .2, .07, '#ffe3a0', 14); pools.push({ lv: '0', x: 3.6, z: 1.2, hi: g0 + 2.3 }); 
  disc(L0, 4.8, g0 + .95, 2.25, .22, .22, '#8a5a3a', .05); for (const [dx, dz, c] of [[-.07, 0, '#e0453a'], [.07, .03, '#f2c14a'], [0, -.07, '#6db04a']]) ell(L0, 4.8 + dx, g0 + 1.03, 2.25 + dz, .07, .07, .07, c, 8);
  for (const x of [4.3, 5.3]) { cyl(L0, x, g0, g0 + .52, 1.35, .035, C.woodD, 8); disc(L0, x, g0 + .52, 1.35, .17, .17, '#c8553d', .07); }
  // ---- bathroom: round mirror, towels, duck, tub feet, bath mat
  disc(L0, -.7, g0, -3.9, .45, .3, '#8fc7d8', .012); ell(L0, 1.5, g0 + .62, -4.0, .08, .07, .08, '#f2d03a', 8); ell(L0, 1.57, g0 + .66, -4.0, .035, .03, .03, '#e8872a', 6);
  for (const [x, z] of [[.3, -4.7], [1.75, -4.7], [.3, -3.4], [1.75, -3.4]]) ell(L0, x, g0 - .0, z, .07, .07, .07, '#c9a24a', 8);
  cush(L0, -1.28, -1.1, g0 + 1.1, g0 + 1.7, -4.78, -4.72, '#e0556b'); cush(L0, -1.5, -1.3, g0 + 1.1, g0 + 1.6, -4.78, -4.72, '#5f8fb0');
  // ---- hall: round rug, coat hooks with coats, mirror, umbrella stand
  disc(L0, -.2, g0, 3.85, .95, 1.1, '#7a5aa0', .016); disc(L0, -.2, g0, 3.85, .6, .72, '#d9a441', .018);
  cush(L0, -1.8, -1.45, g0 + 1.3, g0 + 1.85, 4.45, 4.8, '#5f8fb0'); framed(L0, -.7, .7, g0 + 1.5, g0 + 2.3, HZ - T - .06, HZ - T - .02, '#cfe3ee', '#d9a441');
  // ---- upstairs: round bedside lamps, pillows, duvet folds, rugs, posters
  shadeLamp(1, L1, -7.55, 3.95, g1 + .6, .5); shadeLamp(1, L1, -7.55, 1.25, g1 + .6, .5);
  for (const z of [2.05, 3.15]) cush(L1, -7.6, -7.05, g1 + .56, g1 + .78, z - .3, z + .3, '#fdfaf2'); cush(L1, -6.9, -5.78, g1 + .56, g1 + .68, 1.74, 3.46, '#6f8fb8'); cush(L1, -6.0, -5.72, g1 + .58, g1 + .72, 1.74, 3.46, '#d9a441');
  disc(L1, -4.9, g1, 2.7, 1.3, 1.5, '#d8b88a', .014); disc(L1, -4.9, g1, 2.7, .9, 1.1, '#f0dcc0', .016);
  cush(L1, -7.7, -6.9, g1 + .55, g1 + .8, -4.75, -4.15, '#fdf1fa'); cush(L1, -7.7, -6.25, g1 + .55, g1 + .66, -3.95, -3.65, '#b79cf0'); cush(L1, -7.7, -6.25, g1 + .5, g1 + .62, -4.78, -3.62, '#e4d2f6');
  disc(L1, -5.8, g1, -2.1, 1.0, 1.0, '#f3b6d4', .014); disc(L1, -5.8, g1, -2.1, .65, .65, '#fbe0ee', .016);
  for (const [dx, dy, dz, r] of [[-.1, .26, .0, .06], [.1, .26, .0, .06], [-.16, .1, .0, .06], [.16, .1, .0, .06], [-.12, .5, -.02, .045], [.12, .5, -.02, .045]]) ell(L1, -6.0 + dx, g1 + dy, -1.0 + dz, r, r, r, '#a87a50', 8); ell(L1, -6.0, g1 + .46, -.9, .05, .04, .04, '#6a4a30', 8); // teddy: ears, arms, legs, snout
  shadeLamp(1, L1, -5.0, .12, g1 + .75, .45, .8);
  framed(L1, -HX + T + .02, -HX + T + .06, g1 + 1.4, g1 + 2.0, -4.2, -3.5, '#f3b6d4', '#b79cf0');
  cush(L1, 6.25, 7.3, g1 + .55, g1 + .72, 3.45, 4.75, '#4f9ad0'); cush(L1, 7.3, 7.7, g1 + .56, g1 + .78, 3.65, 4.55, '#fdfaf2');
  disc(L1, 5.0, g1, 2.6, 1.3, 1.3, '#4f7fc4', .014); disc(L1, 5.0, g1, 2.6, .85, .85, '#9cc0ea', .016); shadeLamp(1, L1, 2.55, 4.5, g1 + .75, .4, .7); plant(L1, 7.4, 2.3, g1, 1.1);
  plant(L1, -1.6, 4.3, g1, 1.0, '#d9a441'); disc(L1, -.3, g1, .4, .5, 1.55, '#8a5a4a', .014);
  // ---- attic: warm string of bulbs along the rafters
  for (let x = -6.4; x <= 6.4; x += .8) { const y = g2 + 2.2 - Math.abs(Math.sin(x * .8)) * .12; hbox('lamp2', x - .035, x + .035, y, y + .07, -.035, .035, '#ffd890'); } pools.push({ lv: '2', x: -4, z: 0, hi: g2 + 2.3 }, { lv: '2', x: 0, z: 0, hi: g2 + 2.3 }, { lv: '2', x: 4, z: 0, hi: g2 + 2.3 });
  // ---- cellar: hanging bulb glow
  pools.push({ lv: 'c', x: 5.0, z: -2.5, hi: gc + 2.3 });
  // ---- warm baked light pools (one additive mesh per floor)
  { const seen = new Set(); for (const q of pools) { const base = BASE[q.lv]; if (base == null) continue; const key = q.lv + ':' + Math.round(q.x * 2) + ':' + Math.round(q.z * 2); if (seen.has(key)) continue; seen.add(key); const R = q.small ? 1.1 : (q.hi - base > 2.2 ? 2.3 : 1.2); const g = new THREE.PlaneGeometry(R * 2, R * 2); g.rotateX(-Math.PI / 2); g.translate(X(q.x), base + .02, Zw(q.z)); geo('pool' + q.lv).push(g); } }

  // ---------- build meshes ----------
  const warmTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 1, 32, 32, 31); gr.addColorStop(0, 'rgba(255,196,110,.62)'); gr.addColorStop(.45, 'rgba(255,170,80,.26)'); gr.addColorStop(1, 'rgba(255,150,60,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  // interior material: soft roughness + a warm self-lit tint (diffuse colour x warm), so rooms read cozy without any real-time light
  const intMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: 0 });
  intMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, .74, .44) * .26;'); };
  intMat.customProgramCacheKey = () => 'atq-farm-int-warm';
  const mats = {
    std: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }),
    int: intMat,
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .2, emissive: new THREE.Color('#ffcf7a'), emissiveIntensity: 0 }),
    lamp: new THREE.MeshBasicMaterial({ vertexColors: true }),
    pool: new THREE.MeshBasicMaterial({ map: warmTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  };
  const groups = {}; const root = new THREE.Group(); root.name = 'farmhouse';
  let tris = 0;
  // baked corner shading for the interior groups: vertical faces darken toward the floor and the ceiling line (soft ambient occlusion), tops stay bright
  const bakeAO = (g, k) => { const lv = INTK[k]; const base = BASE[lv === -1 ? 'c' : lv]; const pa = g.attributes.position, na = g.attributes.normal, ca = g.attributes.color; for (let i = 0; i < pa.count; i++) { const ny = na.getY(i), h = pa.getY(i) - base; let f = 1; if (Math.abs(ny) < .6) { const t = Math.max(0, Math.min(1, h / .5)); f *= .74 + .26 * (t * t * (3 - 2 * t)); const hc = 2.85 - h; if (hc < .45 && hc > -1) { const u = Math.max(0, hc) / .45; f *= .86 + .14 * u; } } else if (ny < -.6) f *= .8; ca.setXYZ(i, ca.getX(i) * f, ca.getY(i) * f, ca.getZ(i) * f); } ca.needsUpdate = true; };
  for (const k of Object.keys(G)) { if (!G[k].length) continue; const g = mergeGeometries(G[k]); const interior = INTK[k] != null; if (!interior) g.computeVertexNormals(); else bakeAO(g, k); g.computeBoundingSphere(); const mat = k.startsWith('pool') ? mats.pool : k.startsWith('glass') ? mats.glass : k.startsWith('lamp') ? mats.lamp : interior ? mats.int : mats.std; const m = new THREE.Mesh(g, mat); m.castShadow = k === 'ext0' || k === 'ext1' || k === 'roof'; m.receiveShadow = !k.startsWith('pool'); if (k.startsWith('pool')) m.renderOrder = 3; m.userData.noGrass = 1; m.name = 'fh-' + k; groups[k] = m; root.add(m); tris += g.attributes.position.count / 3; }

  // ---------- colliders outside (exterior walls with the two door gaps, porch rail, chimney) ----------
  const cols = [];
  const cAdd = (x0, x1, z0, z1, tag = 'farmhouse') => cols.push(W.col.add(X(x0), X(x1), Zw(z0), Zw(z1), tag, true));
  cAdd(-HX, -.6, HZ - T, HZ); cAdd(.6, HX, HZ - T, HZ); cAdd(-HX, 3, -HZ, -HZ + T); cAdd(4, HX, -HZ, -HZ + T); cAdd(-HX, -HX + T, -HZ, HZ); cAdd(HX - T, HX, -HZ, HZ);
  cAdd(-HX, -1.25, HZ + 2.45, HZ + 2.6, 'rail'); cAdd(1.25, HX, HZ + 2.45, HZ + 2.6, 'rail'); cAdd(-HX - .1, -HX + .05, HZ, HZ + 2.6, 'rail'); cAdd(HX - .05, HX + .1, HZ, HZ + 2.6, 'rail');
  cAdd(-HX - .55, -HX, 2.2, 3.4, 'chimney');

  // ---------- movement (stairs.js dispatches here) ----------
  const inner = [X(-HX + .25), X(HX - .25), Zw(-HZ + .25), Zw(HZ - .25)];
  const rect = { x0: X(-HX - .8), x1: X(HX + .8), z0: Zw(-HZ - .8), z1: Zw(HZ + 3.4) };
  function surfaces(x, z) {
    const out = [];
    for (const f of floors) { if (!inR(f.r, x, z)) continue; if (f.holes.some(h => inR(h, x, z))) continue; out.push({ y: f.y, k: f.lv === 'porch' ? 'p' : 'f', lv: f.lv }); }
    for (const r of ramps) { if (!inR(r.r, x, z)) continue; const t = Math.max(0, Math.min(1, (z - r.za) / (r.zb - r.za))); out.push({ y: r.ya + (r.yb - r.ya) * t, k: 's' }); }
    return out;
  }
  function pick(x, z, ly) {
    const S = surfaces(x, z); if (!S.length) return null; let best = null;
    for (const s of S) if (s.y <= ly + STEP_UP + 1e-3) { if (!best || s.y > best.y) best = s; }
    if (!best) best = S.reduce((a, b) => (a.y < b.y ? a : b));
    return best;
  }
  function headroom(x, z, y) { let m = Infinity; for (const f of floors) { if (f.lv === 'porch') continue; const fy = f.y - .15; if (fy <= y + STEP_UP || fy >= m) continue; if (!inR(f.r, x, z) || f.holes.some(h => inR(h, x, z))) continue; m = fy; } return m - y; }
  function pushWalls(x, z, y) {
    for (let it = 0; it < 3; it++) { let moved = false;
      for (const w of walls) { if (w.y1 < y + .3 || w.y0 > y + 1.6) continue; const r = w.r; const qx = Math.max(r[0], Math.min(x, r[1])), qz = Math.max(r[2], Math.min(z, r[3])); const dx = x - qx, dz = z - qz, d = Math.hypot(dx, dz);
        if (d >= RAD) continue; if (d > 1e-5) { x = qx + dx / d * RAD; z = qz + dz / d * RAD; } else { const e = [x - r[0], r[1] - x, z - r[2], r[3] - z], m = Math.min(...e); if (m === e[0]) x = r[0] - RAD; else if (m === e[1]) x = r[1] + RAD; else if (m === e[2]) z = r[2] - RAD; else z = r[3] + RAD; } moved = true; }
      if (!moved) break; }
    return [x, z];
  }
  const settle = (y, ly, dt) => (y < ly - .02 ? Math.max(y, ly - Math.max(.08, 7 * dt)) : y);
  const isIn = (x, z) => inR(inner, x, z);
  const mlv = {
    inside: isIn,
    levelAt(x, z, yHint) { if (!inR([rect.x0, rect.x1, rect.z0, rect.z1], x, z)) return null; return pick(x, z, yHint == null ? yG : yHint); },
    move(ox, oz, nx, nz, ly, dt) {
      if (!inR([rect.x0, rect.x1, rect.z0, rect.z1], nx, nz)) return null;
      if (ly == null || !Number.isFinite(ly)) ly = isIn(ox, oz) ? yG : h0;
      if (!isIn(nx, nz)) { const s = pick(nx, nz, ly); if (!s || s.k !== 'p') return null; return { x: nx, z: nz, ly: settle(s.y, ly, dt), mode: 'g' }; }
      let s = pick(nx, nz, ly); if (!s) return null;
      const [px, pz] = pushWalls(nx, nz, s.y); nx = px; nz = pz; s = pick(nx, nz, ly) || s;
      if (headroom(nx, nz, s.y) < HEAD) { const so = pick(ox, oz, ly); return { x: ox, z: oz, ly: so ? settle(so.y, ly, dt) : ly, mode: 'g', blocked: true }; }
      return { x: nx, z: nz, ly: settle(s.y, ly, dt), mode: s.k === 's' ? 's' : 'g' };
    },
  };
  const rec = { mlv, id: 'farmhouse', label: 'Keem Family Farmhouse', x: cx, z: cz, R0: 9.5, y0: yG, deckY: -1e9, rect, house: true, walls, lintels };

  // ---------- level visibility (dollhouse cutaway when you are inside) ----------
  const levelOf = (y) => (y < yG - 1 ? -1 : y < yU - 1 ? 0 : y < yA - 1 ? 1 : 2);
  const GLV = { ext0: 0, ext1: 1, roof: 3, glass0: 0, glass1: 1, glassi0: 0, glassi1: 1, lampx: 0, l0: 0, l1: 1, l2: 2, lc: -1, lamp0: 0, lamp1: 1, lamp2: 2, lampc: -1, pool0: 0, pool1: 1, pool2: 2, poolc: -1 };
  const INT = { l0: 1, l1: 1, l2: 1, lc: 1, lamp0: 1, lamp1: 1, lamp2: 1, lampc: 1, pool0: 1, pool1: 1, pool2: 1, poolc: 1, glassi0: 1, glassi1: 1 };
  let shown = '';
  function show(inside, ly, near) {
    const lv = inside ? levelOf(ly) : 9; const key = lv + ':' + (near ? 1 : 0); if (key === shown) return; shown = key;
    for (const k in groups) { const g = GLV[k] != null ? GLV[k] : 0; groups[k].visible = INT[k] ? (near && (lv === 9 || g <= lv)) : (lv === 9 || g <= lv); }
  }
  function roomAt(x, z, y) { const lv = levelOf(y); const r = rooms.find(q => q.lv === lv && inR(q.r, x, z)); return r ? r.name : null; }
  // camera helper: the farthest the dollhouse camera (tH above the floor) may sit behind (x, z) along (-sx, -sz) so that no tall wall,
  // door lintel or shelf between it and the player hides the player (sight line must clear the wall top). min .6.
  function camReach(x, z, y, sx, sz, maxD, tH) {
    let best = maxD; const hh = tH - .9;
    const chk = (w) => { if (w.y1 - y < 2.2 || w.y0 > y + 2.4) return; const r = w.r;
      for (let e = .15; e <= best + 1e-6; e += .1) { const px = x - sx * e, pz = z - sz * e; if (px > r[0] - .05 && px < r[1] + .05 && pz > r[2] - .05 && pz < r[3] + .05) { const d = Math.max(.6, hh * e / (w.y1 - y - .9 + .3)); if (d < best) best = d; break; } } };
    for (const w of walls) chk(w); for (const w of lintels) chk(w);
    return best;
  }
  const info = { tris: Math.round(tris), soft: SOFTN, calls: Object.keys(groups).length, floors: floors.length, ramps: ramps.length, walls: walls.length, rooms: rooms.map(r => r.name) };
  function dispose() { root.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); for (const c of cols) W.col.set(c, false); }
  if (o.debug) o.debug.walls = walls, o.debug.floors = floors, o.debug.ramps = ramps;
  return { walls, camReach, root, rec, seats, searches, rooms, roomAt, show, levelOf, yG, yU, yA, yC, h0, inside: isIn, rect, info, mats, dispose, cx, cz, door: { x: X(0), z: Zw(HZ + 1.4) } };
}
