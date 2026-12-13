// AQG-98: Keem Family Farm (Safe Haven) — Quiet Falls country, East Flats (x 505..675, z -600..-440).
// A big Maine farm run by Keem's family: white clapboard farmhouse (two floors + attic + root cellar, see farmHouse.js),
// red gambrel barn + silo, maple sugar shack, guest house (free beds for everyone), apple orchard, hay + corn fields,
// vegetable garden, chicken coop, pond with ducks, fenced pastures with cute animals (farmAnimals.js), fieldstone walls,
// split-rail fences, a tall log palisade with gates and guard towers, and Dad / Mom / Nia + Biscuit (farmFamily.js).
// Safe zone: zombies never spawn inside, are held at the fence (a rare climber gets shot), and players take no damage.
// Built lazily when you come within ~420 m; animals / family / interiors only update and draw when close.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { registerShell } from './shells.js';
import { patchMat } from './indoor.js';
import { addSeat } from './rest.js';
import { signTex } from './kit.js';
import { ITEMS } from './loot.js';
import { makeFarmhouse } from './farmHouse.js';
import { createFarmAnimals } from './farmAnimals.js';
import { createFamily } from './farmFamily.js';
import { cullTreesRect } from './treeclear.js';
import { createDelivery } from './farmDelivery.js';
import { buildWorkbench, createWorkbenchUI } from './farmWorkbench.js'; // AQG-114 Weapon Workbench
import { attachFarmStash } from './farmStash.js'; /* AQG-113 Farm Storage Chest */

export const FARM_RECT = { x0: 505, x1: 675, z0: -600, z1: -440 };
const F = FARM_RECT, CX = (F.x0 + F.x1) / 2, CZ = (F.z0 + F.z1) / 2;
const GATE_N = { x: 590, z: F.z1, w: 8 }, GATE_S = { x: 590, z: F.z0, w: 8 };
export const FARM_NAME = 'Keem Family Farm (Safe Haven)';
const HOUSE = { x: 590, z: -470 }, GUEST = { x: 616, z: -458, w: 9, d: 7 }, BARN = { x: 552, z: -468, w: 14, d: 12 }, SHACK = { x: 622, z: -520, w: 7, d: 5 };
const POND = { x: 648, z: -528, r: 9 };
const PENS = {
  pasture: { r: [512, 548, -560, -505] }, paddock: { r: [552, 574, -540, -505] }, sheepfold: { r: [578, 600, -540, -505] },
  pigpen: { r: [528, 541, -478, -462] }, run: { r: [602, 616, -494, -481] }, pond: { c: [POND.x, POND.z, POND.r + 1.5], ring: 0 },
  yard: { r: [560, 610, -460, -446] }, barnyard: { r: [544, 562, -460, -452] },
};
const HERD = [['cow', 'pasture', 4], ['calf', 'pasture', 2], ['horse', 'paddock', 3], ['goat', 'sheepfold', 3], ['kid', 'sheepfold', 2], ['sheep', 'sheepfold', 4], ['lamb', 'sheepfold', 3], ['pig', 'pigpen', 2], ['piglet', 'pigpen', 4], ['chicken', 'run', 7], ['chick', 'run', 5], ['duck', 'pond', 5], ['duckling', 'pond', 4], ['dog', 'yard', 1], ['cat', 'barnyard', 1]];
// patrol waypoints [x, z, pause?, faceYaw?]
const ROUTES = {
  dad: [[590, -446, 3, 0], [560, -446], [530, -446], [512, -450, 3, -Math.PI / 2], [512, -498, 2], [549, -500], [562, -452], [590, -446, 2, 0], [620, -446], [646, -446], [671, -450, 3, Math.PI / 2], [671, -505], [671, -548, 3, Math.PI / 2], [671, -595, 2, Math.PI], [646, -596, 2, Math.PI], [671, -548], [671, -505], [646, -446], [604, -446]],
  mom: [[590, -459, 4, 0], [604, -462], [612, -450, 3], [622, -450, 2], [606, -476], [586, -487, 4, -Math.PI / 2], [600, -499], [606, -468], [600, -461]],
  nia: [[550, -500, 3, Math.PI], [576, -502, 3, Math.PI], [602, -499, 3, 0], [618, -499], [633, -511, 2], [638, -518, 4, Math.PI / 2], [618, -500], [576, -501], [550, -501], [544, -483], [542, -457, 3, -Math.PI / 2], [562, -456], [548, -500]],
};

export function attachFarm(o) {
  const { scene, W, col, Z, aud, net, DN, toast, heightAt } = o;
  const inside = (x, z, m = 0) => x > F.x0 - m && x < F.x1 + m && z > F.z0 - m && z < F.z1 + m;
  const stats = { shots: 0, kills: 0, breaches: 0, held: 0, spawned: 0, relocated: 0 };
  const FX = { built: false, house: null, animals: null, family: null, groups: {}, gates: [], lights: [], info: {} };
  const PLACE_FARM = { id: 'keemfarm', name: FARM_NAME, x: GATE_N.x, z: GATE_N.z + 6, group: 'mainland', haven: true }, PLACE_GUEST = { id: 'keemfarm-guest', name: 'Guest House', x: GUEST.x, z: GUEST.z + GUEST.d / 2 + 2, group: 'mainland', guest: true };

  // ---------- map, GPS, roads, keep-out (cheap, at attach) ----------
  try { if (o.places && !o.places.some(p => p.id === PLACE_FARM.id)) o.places.push(PLACE_FARM, PLACE_GUEST); } catch (e) { /* places */ }
  (W.wildMarks || (W.wildMarks = [])).push({ kind: 'havenFarm', x: CX, z: CZ, label: FARM_NAME });
  W.wildRoads = W.wildRoads || []; if (!W.wildRoads.some(r => r.farm)) W.wildRoads.push({ x0: 587, x1: 593, z0: -470, z1: -415, dirt: true, farm: true }, { x0: 587, x1: 593, z0: -625, z1: -598, dirt: true, farm: true }, { x0: 590, x1: 620, z0: -462, z1: -456, dirt: true, farm: true });
  (W.keepOut || (W.keepOut = [])).push(Object.assign({ pad: 4, farm: true }, F));
  { const prev = W.noTree; W.noTree = (x, z) => inside(x, z, 6) || (prev ? prev(x, z) : false); }
  // multi-floor farmhouse: same contract as the lighthouse lookup (keeps lighthouses working)
  W.mlvs = W.mlvs || [];
  W.towerAt = (px, pz, pad = 0.7) => { for (const q of (W.towers || [])) { const dx = px - q.x, dz = pz - q.z; if (dx * dx + dz * dz < (q.R0 + pad) * (q.R0 + pad)) return q; } for (const h of W.mlvs) { const r = h.rect; if (px > r.x0 && px < r.x1 && pz > r.z0 && pz < r.z1) return h; } return null; };
  // zombies: never spawn inside; held at the palisade / gates unless they climb (rare, host decides)
  if (Z) {
    Z.inSafe = (x, z) => inside(x, z, 1.5); /* AQG-116: night packs ignore players in here and never camp the fence */
    Z.noSpawn = (x, z) => { if (!inside(x, z, 6)) return null; stats.relocated++; return edgeOut(x, z, 14); };
    Z.keepOut = (zed, ox, oz, nx, nz) => { if (zed._farmIn) { if (!inside(nx, nz, 2)) zed._farmIn = false; return null; } if (!inside(nx, nz, .45)) return null; if (!inside(ox, oz, .45)) { if (!zed._pressT) zed._pressT = performance.now(); stats.held++; return [ox, oz]; } return edgeOut(nx, nz, 1.2); };
  }
  function edgeOut(x, z, d) { const e = [x - F.x0, F.x1 - x, z - F.z0, F.z1 - z]; const m = Math.min(...e); if (m === e[0]) return [F.x0 - d, z]; if (m === e[1]) return [F.x1 + d, z]; if (m === e[2]) return [x, F.z0 - d]; return [x, F.z1 + d]; }

  // ---------- helpers ----------
  const paint = (g, c) => { g = g.index ? g.toNonIndexed() : g; const col3 = new THREE.Color(c); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = col3.r; a[i * 3 + 1] = col3.g; a[i * 3 + 2] = col3.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g; };
  const B = {}; const add = (k, g) => (B[k] || (B[k] = [])).push(g);
  const gy = (x, z) => heightAt(W, x, z);
  const box = (k, x0, x1, y0, y1, z0, z1, c, ry = 0, ox = 0, oz = 0) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); if (ry) { g.translate(-ox, 0, -oz); g.rotateY(ry); g.translate(ox, 0, oz); } add(k, paint(g, c)); };
  const cyl = (k, x, y0, y1, z, r0, r1, c, seg = 10, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(r0, r1, y1 - y0, seg); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, (y0 + y1) / 2, z); add(k, paint(g, c)); };
  const sph = (k, x, y, z, r, c, sx = 1, sy = 1, sz = 1, seg = 10) => { const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg * .75 | 0)); g.scale(sx, sy, sz); g.translate(x, y, z); add(k, paint(g, c)); };
  const flat = (k, x0, x1, z0, z1, y, c) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); add(k, paint(g, c)); };
  const colB = (x0, x1, z0, z1, tag = 'farm') => col.add(Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1), tag, true);
  // split-rail fence between two points (posts every ~2.4 m), optional gate gaps [[a, b]] along the run (0..len)
  function rail(x0, z0, x1, z1, gaps = [], collide = true) {
    const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, ry = Math.atan2(ux, uz); const segs = []; let a = 0;
    for (const [g0, g1] of gaps) { segs.push([a, g0]); a = g1; } segs.push([a, len]);
    for (const [s0, s1] of segs) { if (s1 - s0 < .2) continue; const n = Math.max(1, Math.round((s1 - s0) / 2.4));
      for (let i = 0; i <= n; i++) { const t = s0 + (s1 - s0) * i / n, x = x0 + ux * t, z = z0 + uz * t; cyl('stat', x, gy(x, z), gy(x, z) + 1.25, z, .07, .08, '#8a6a48', 6); }
      for (const h of [.55, 1.0]) { const L = s1 - s0, cx = x0 + ux * (s0 + L / 2), cz = z0 + uz * (s0 + L / 2); const g = new THREE.BoxGeometry(.07, .1, L); g.rotateY(ry); g.translate(cx, gy(cx, cz) + h, cz); add('stat', paint(g, '#9c7a54')); }
      if (collide) { const xa = x0 + ux * s0, za = z0 + uz * s0, xb = x0 + ux * s1, zb = z0 + uz * s1; colB(Math.min(xa, xb) - .12, Math.max(xa, xb) + .12, Math.min(za, zb) - .12, Math.max(za, zb) + .12, 'fence'); } }
  }
  // fieldstone wall (stacked grey rocks)
  function stoneWall(x0, z0, x1, z1, rr, collide = true) { const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len; for (let t = .3; t < len; t += .42) for (let k = 0; k < 3; k++) { const x = x0 + ux * t + (rr() - .5) * .15, z = z0 + uz * t + (rr() - .5) * .15; const r = .22 + rr() * .12; sph('stat', x, gy(x, z) + .18 + k * .25, z, r, ['#8d8a84', '#a09d96', '#7a7770', '#9a938a'][(rr() * 4) | 0], 1.2, .75, 1.1, 6); } if (collide) colB(Math.min(x0, x1) - .35, Math.max(x0, x1) + .35, Math.min(z0, z1) - .35, Math.max(z0, z1) + .35, 'wall'); }
  let seedV = 9898; const rr = () => ((seedV = (seedV * 16807) % 2147483647) / 2147483647);

  function build() {
    if (FX.built) return; FX.built = true; const t0 = performance.now();
    const root = new THREE.Group(); root.name = 'keem-farm'; scene.add(root); FX.root = root;
    const y0 = gy(CX, CZ);
    // ---------- ground: yard, lanes, fields ----------
    flat('ground', F.x0, F.x1, F.z0, F.z1, y0 + .015, '#6f8a48');
    flat('ground', 586.5, 593.5, -462, F.z1 + 14, y0 + .03, '#9a8462'); flat('ground', 548, 612, -461, -452, y0 + .032, '#9a8462'); flat('ground', 603, 609, -520, -461, y0 + .031, '#9a8462'); flat('ground', 586.5, 593.5, F.z0 - 20, -476, y0 + .03, '#9a8462');
    { const g = new THREE.CircleGeometry(7, 24); g.rotateX(-Math.PI / 2); g.translate(590, y0 + .034, -452); add('ground', paint(g, '#a08a66')); }
    flat('ground', 512, 574, -592, -570, y0 + .03, '#c9a84a'); for (let z = -591; z < -570; z += 1.2) flat('ground', 512, 574, z, z + .25, y0 + .033, '#b0903a');
    flat('ground', 582, 640, -592, -560, y0 + .03, '#6a5a3a');
    flat('ground', 568, 582, -492, -482, y0 + .03, '#5a4a32'); flat('ground', 528, 541, -478, -462, y0 + .03, '#7a6248'); { const g = new THREE.CircleGeometry(2.4, 16); g.rotateX(-Math.PI / 2); g.translate(534, y0 + .036, -472); add('ground', paint(g, '#5a4430')); }
    flat('ground', 602, 616, -494, -481, y0 + .03, '#8a7a5a');
    // ---------- palisade (instanced logs) + gates + guard towers ----------
    { const logs = []; const side = (x0, z0, x1, z1, gap) => { const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len; for (let t = 0; t <= len; t += .36) { const x = x0 + ux * t, z = z0 + uz * t; if (gap && Math.abs((ux ? x : z) - gap.c) < gap.w / 2 + .1) continue; logs.push([x, z, 3.0 + rr() * .5]); } };
      side(F.x0, F.z1, F.x1, F.z1, { c: GATE_N.x, w: GATE_N.w }); side(F.x0, F.z0, F.x1, F.z0, { c: GATE_S.x, w: GATE_S.w }); side(F.x0, F.z0, F.x0, F.z1); side(F.x1, F.z0, F.x1, F.z1);
      const lg = mergeGeometries([paint(new THREE.CylinderGeometry(.17, .19, 1, 6).translate(0, .5, 0), '#7a5634'), paint(new THREE.ConeGeometry(.17, .35, 6).translate(0, 1.17, 0), '#8a6440')]);
      const im = new THREE.InstancedMesh(lg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), logs.length); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(); const cc = new THREE.Color();
      logs.forEach(([x, z, h], i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rr() * 6); v.set(x, gy(x, z) - .1, z); s.set(1, h, 1); m4.compose(v, q, s); im.setMatrixAt(i, m4); cc.setScalar(.85 + rr() * .25); im.setColorAt(i, cc); });
      im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); im.userData.noGrass = 1; root.add(im); FX.palisade = im;
      for (const h of [.9, 2.3]) { box('stat', F.x0, F.x1, y0 + h, y0 + h + .14, F.z1 + .2, F.z1 + .32, '#5e4129'); box('stat', F.x0, F.x1, y0 + h, y0 + h + .14, F.z0 - .32, F.z0 - .2, '#5e4129'); box('stat', F.x0 - .32, F.x0 - .2, y0 + h, y0 + h + .14, F.z0, F.z1, '#5e4129'); box('stat', F.x1 + .2, F.x1 + .32, y0 + h, y0 + h + .14, F.z0, F.z1, '#5e4129'); }
      // colliders: four sides with the two gate gaps (gates themselves never block players / cars; the fence logic keeps zombies out)
      const T = .3; colB(F.x0, GATE_N.x - GATE_N.w / 2, F.z1 - T, F.z1 + T, 'palisade'); colB(GATE_N.x + GATE_N.w / 2, F.x1, F.z1 - T, F.z1 + T, 'palisade'); colB(F.x0, GATE_S.x - GATE_S.w / 2, F.z0 - T, F.z0 + T, 'palisade'); colB(GATE_S.x + GATE_S.w / 2, F.x1, F.z0 - T, F.z0 + T, 'palisade'); colB(F.x0 - T, F.x0 + T, F.z0, F.z1, 'palisade'); colB(F.x1 - T, F.x1 + T, F.z0, F.z1, 'palisade');
    }
    for (const G of [GATE_N, GATE_S]) { // two swinging wooden leaves on posts; open when anyone is close
      for (const sx of [-1, 1]) { cyl('stat', G.x + sx * (G.w / 2 + .2), y0, y0 + 4.2, G.z, .26, .28, '#6a4a2c', 8); }
      box('stat', G.x - G.w / 2 - .4, G.x + G.w / 2 + .4, y0 + 3.9, y0 + 4.3, G.z - .2, G.z + .2, '#6a4a2c');
      const leaves = []; for (const sx of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(G.x + sx * G.w / 2, y0, G.z); const P = []; for (let i = 0; i < 7; i++) P.push(paint(new THREE.BoxGeometry(.5, 2.8, .12).translate(-sx * (.3 + i * .55), 1.5, 0), '#8a6440')); P.push(paint(new THREE.BoxGeometry(G.w / 2, .2, .16).translate(-sx * G.w / 4, .7, .05), '#5e4129')); P.push(paint(new THREE.BoxGeometry(G.w / 2, .2, .16).translate(-sx * G.w / 4, 2.4, .05), '#5e4129')); { const d = new THREE.BoxGeometry(G.w / 2 * 1.15, .18, .16); d.rotateZ(sx * .52); d.translate(-sx * G.w / 4, 1.55, .06); P.push(paint(d, '#5e4129')); }
        const m = new THREE.Mesh(mergeGeometries(P), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 })); m.castShadow = true; piv.add(m); root.add(piv); leaves.push({ piv, sx }); }
      FX.gates.push({ G, leaves, open: 0 });
    }
    // gate sign
    { const sg = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.6), new THREE.MeshStandardMaterial({ map: signTex(['KEEM FAMILY FARM', 'Safe Haven · Everyone welcome'], '#7a2a20', '#fff4dc'), roughness: .8 })); sg.position.set(GATE_N.x, y0 + 4.95, GATE_N.z + .26); root.add(sg); const sb = sg.clone(); sb.rotation.y = Math.PI; sb.position.z = GATE_N.z - .26; root.add(sb); box('stat', GATE_N.x - 3.3, GATE_N.x + 3.3, y0 + 4.1, y0 + 5.8, GATE_N.z - .22, GATE_N.z + .22, '#5e4129'); }
    // guard towers
    for (const [x, z] of [[F.x0 + 2, F.z1 - 2], [F.x1 - 2, F.z1 - 2], [F.x0 + 2, F.z0 + 2], [F.x1 - 2, F.z0 + 2], [GATE_N.x - 9, F.z1 - 2], [GATE_N.x + 9, F.z1 - 2]]) {
      const b = gy(x, z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('stat', x + sx * 1.1, b, b + 5.2, z + sz * 1.1, .14, .16, '#6a4a2c', 6);
      box('stat', x - 1.5, x + 1.5, b + 4.4, b + 4.6, z - 1.5, z + 1.5, '#8a6440'); box('stat', x - 1.5, x + 1.5, b + 4.6, b + 5.5, z - 1.5, z - 1.4, '#7a5634'); box('stat', x - 1.5, x + 1.5, b + 4.6, b + 5.5, z + 1.4, z + 1.5, '#7a5634'); box('stat', x - 1.5, x - 1.4, b + 4.6, b + 5.5, z - 1.5, z + 1.5, '#7a5634'); box('stat', x + 1.4, x + 1.5, b + 4.6, b + 5.5, z - 1.5, z + 1.5, '#7a5634');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('stat', x + sx * 1.35, b + 5.5, b + 6.7, z + sz * 1.35, .06, .06, '#6a4a2c', 5);
      { const g = new THREE.ConeGeometry(2.3, 1.3, 4); g.rotateY(Math.PI / 4); g.translate(x, b + 7.3, z); add('stat', paint(g, '#5a3a2a')); }
      for (let k = 0; k < 9; k++) box('stat', x - .4, x + .4, b + .4 + k * .48, b + .46 + k * .48, z + 1.12, z + 1.18, '#8a6440'); for (const sx of [-1, 1]) box('stat', x + sx * .42 - .04, x + sx * .42 + .04, b, b + 4.5, z + 1.1, z + 1.2, '#6a4a2c');
      colB(x - 1.3, x + 1.3, z - 1.3, z + 1.3, 'tower');
      FX.lights.push({ x, y: b + 5.2, z });
    }
    // ---------- farmhouse (two floors, attic, root cellar) ----------
    const house = makeFarmhouse(W, { x: HOUSE.x, z: HOUSE.z, y: gy(HOUSE.x, HOUSE.z) }); FX.house = house; root.add(house.root); W.mlvs.push(house.rec);
    try { FX.chest = attachFarmStash({ house, me: o.me, bag: o.bag, toast, save: o.save, onBag: o.onBag, onUnequip: o.onUnequip }); FX.chest.dedupeWeapons(); } catch (e) { console.warn('[farm chest]', e); } /* AQG-113 */
    for (const s of house.seats) addSeat(W, Object.assign({ id: 'farm:seat:' + s.x.toFixed(1) + ',' + s.z.toFixed(1) + ':' + (s.lvY != null ? s.lvY.toFixed(1) : 'p'), b: 'farmhouse', farm: true }, s));
    // hollow exterior cladding just outside a shell footprint (the shell provides the interior); front (+z) door gap
    const clad = (bx, x, z, w, d, b, h, c, door, stripe, sc) => { const t = .07, o = .015, X0 = x - w / 2 - o, X1 = x + w / 2 + o, Z0 = z - d / 2 - o, Z1 = z + d / 2 + o; const dx0 = x + door.x - door.w / 2, dx1 = x + door.x + door.w / 2, dh = door.h || 2.25;
      const runZ = (x0, x1, zz0, zz1, yA, yB) => { bx(x0, dx0, yA, yB, zz0, zz1, c); bx(dx1, x1, yA, yB, zz0, zz1, c); bx(dx0, dx1, Math.max(yA, b + dh), yB, zz0, zz1, c); };
      runZ(X0 - t, X1 + t, Z1, Z1 + t, b, b + h); bx(X0 - t, X1 + t, b, b + h, Z0 - t, Z0, c); bx(X0 - t, X0, b, b + h, Z0, Z1, c); bx(X1, X1 + t, b, b + h, Z0, Z1, c);
      if (stripe) for (let y = b + stripe; y < b + h - .05; y += stripe) { runZ(X0 - t - .02, X1 + t + .02, Z1 + t, Z1 + t + .02, y, y + .03); bx(X0 - t - .02, X1 + t + .02, y, y + .03, Z0 - t - .02, Z0 - t, sc); bx(X0 - t - .02, X0 - t, y, y + .03, Z0 - t, Z1 + t, sc); bx(X1 + t, X1 + t + .02, y, y + .03, Z0 - t, Z1 + t, sc); } };
    // ---------- barn (enterable shell) + silo ----------
    { const { x, z, w, d } = BARN, b = gy(x, z); const wallM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }); patchMat(wallM);
      const P = []; const bx = (x0, x1, yA, yB, z0, z1, c) => { const g = new THREE.BoxGeometry(x1 - x0, yB - yA, z1 - z0); g.translate((x0 + x1) / 2, (yA + yB) / 2, (z0 + z1) / 2); P.push(paint(g, c)); };
      clad(bx, x, z, w, d, b, 5, '#b0342c', { x: 0, w: 2.4, h: 2.3 }, .8, '#9a2a24'); // hollow walls (the shell is the inside)
      for (const sx of [-1, 1]) bx(x + sx * w / 2 - .15, x + sx * w / 2 + .15, b, b + 5, z + d / 2 - .1, z + d / 2 + .06, '#ffffff');
      // big X doors (frame around the doorway) + hayloft door
      bx(x - 1.9, x + 1.9, b + 2.3, b + 2.45, z + d / 2, z + d / 2 + .08, '#ffffff'); bx(x - 1.95, x - 1.8, b, b + 2.45, z + d / 2, z + d / 2 + .08, '#ffffff'); bx(x + 1.8, x + 1.95, b, b + 2.45, z + d / 2, z + d / 2 + .08, '#ffffff');
      for (const sx of [-1, 1]) { const ox = x + sx * 2.9; bx(ox - .85, ox + .85, b + .05, b + 2.3, z + d / 2 + .02, z + d / 2 + .1, '#a02c26'); for (const r of [.62, -.62]) { const g = new THREE.BoxGeometry(.12, 2.6, .06); g.rotateZ(r); g.translate(ox, b + 1.17, z + d / 2 + .12); P.push(paint(g, '#ffffff')); } bx(ox - .9, ox + .9, b + 2.25, b + 2.35, z + d / 2 + .1, z + d / 2 + .14, '#ffffff'); bx(ox - .9, ox + .9, b, b + .1, z + d / 2 + .1, z + d / 2 + .14, '#ffffff'); }
      const walls = new THREE.Mesh(mergeGeometries(P), wallM); walls.castShadow = true; walls.receiveShadow = true; walls.userData.noGrass = 1; root.add(walls);
      // gambrel roof prism (gable ends red, slopes shingled)
      const sh = new THREE.Shape(); const hw = w / 2 + .3; sh.moveTo(-hw, 0); sh.lineTo(-hw + 1.7, 2.7); sh.lineTo(0, 4.6); sh.lineTo(hw - 1.7, 2.7); sh.lineTo(hw, 0); sh.lineTo(-hw, 0);
      const pr = new THREE.ExtrudeGeometry(sh, { depth: d + .6, bevelEnabled: false }); pr.translate(x, b + 5, z - d / 2 - .3); const R = [paint(pr, '#b0342c')];
      const slope = (xa, ya, xb, yb) => { const L = Math.hypot(xb - xa, yb - ya), g = new THREE.BoxGeometry(L + .2, .14, d + .9); g.rotateZ(Math.atan2(yb - ya, xb - xa)); g.translate(x + (xa + xb) / 2, b + 5 + (ya + yb) / 2 + .08, z); R.push(paint(g, '#4a4a50')); };
      slope(-hw - .1, -.05, -hw + 1.7, 2.7); slope(-hw + 1.7, 2.7, 0, 4.6); slope(0, 4.6, hw - 1.7, 2.7); slope(hw - 1.7, 2.7, hw + .1, -.05);
      { const g = new THREE.BoxGeometry(1.6, 1.7, .1); g.translate(x, b + 6.9, z + d / 2 + .33); R.push(paint(g, '#ffffff')); const g2 = new THREE.BoxGeometry(1.4, 1.5, .1); g2.translate(x, b + 6.9, z + d / 2 + .37); R.push(paint(g2, '#7a2420')); }
      const roof = new THREE.Mesh(mergeGeometries(R), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 })); roof.castShadow = true; roof.userData.noGrass = 1; root.add(roof);
      // silo
      cyl('stat', x + w / 2 + 4, b, b + 12, z - 4, 2.6, 2.6, '#c8c4ba', 16); sph('stat', x + w / 2 + 4, b + 12, z - 4, 2.6, '#8a8f96', 1, .7, 1, 16); for (let k = 1; k < 12; k += 1.5) cyl('stat', x + w / 2 + 4, b + k, b + k + .1, z - 4, 2.64, 2.64, '#a8a49a', 16);
      colB(x + w / 2 + 1.5, x + w / 2 + 6.5, z - 6.5, z - 1.5, 'silo');
      const sb = registerShell(W, { id: 'sh-farm-barn', kind: 'barn', cx: x, cz: z, w, d, th: 0, y: b, h: 4.4, door: { x: 0, w: 2.4 }, wall: '#c8a27a', floor: '#7a6448', ceil: '#8a6a4a', label: 'Family Barn', farm: true });
      if (sb) sb.roof = roof; FX.barn = sb;
    }
    // ---------- AQG-114: Weapon Workbench lean-to east of the barn (spend shared cash on gun upgrades) ----------
    try { FX.bench = buildWorkbench({ root, gy, colB }); } catch (e) { console.warn('[workbench]', e); }
    // ---------- guest house (enterable, free beds, stash, campfire, lit porch) ----------
    { const { x, z, w, d } = GUEST, b = gy(x, z); const wallM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }); patchMat(wallM); const P = [];
      const bx = (x0, x1, yA, yB, z0, z1, c) => { const g = new THREE.BoxGeometry(x1 - x0, yB - yA, z1 - z0); g.translate((x0 + x1) / 2, (yA + yB) / 2, (z0 + z1) / 2); P.push(paint(g, c)); };
      clad(bx, x, z, w, d, b, 3.1, '#a9c1d6', { x: 0, w: 1.1, h: 2.2 }, .3, '#93abc0');
      for (const sx of [-1, 1]) bx(x + sx * w / 2 - .1, x + sx * w / 2 + .1, b, b + 3.1, z + d / 2 - .1, z + d / 2 + .05, '#ffffff');
      bx(x - .62, x + .62, b + 2.2, b + 2.32, z + d / 2, z + d / 2 + .06, '#ffffff'); for (const ox of [-2.8, 2.8]) { bx(x + ox - .5, x + ox + .5, b + 1.0, b + 2.1, z + d / 2, z + d / 2 + .04, '#ffe8a8'); bx(x + ox - .6, x + ox + .6, b + .92, b + 1.0, z + d / 2, z + d / 2 + .08, '#ffffff'); }
      const walls = new THREE.Mesh(mergeGeometries(P), wallM); walls.castShadow = true; walls.userData.noGrass = 1; root.add(walls);
      const R = []; for (const s of [1, -1]) { const g = new THREE.BoxGeometry(w + .8, .14, d / 2 / Math.cos(.55) + .5); g.rotateX(s * .55); g.translate(x, b + 3.1 + Math.tan(.55) * d / 4, z + s * d / 4); R.push(paint(g, '#3f5a3a')); }
      for (const sx of [-1, 1]) { const shp = new THREE.Shape(); shp.moveTo(-d / 2, 0); shp.lineTo(d / 2, 0); shp.lineTo(0, Math.tan(.55) * d / 2); shp.lineTo(-d / 2, 0); const g = new THREE.ExtrudeGeometry(shp, { depth: .12, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(x + sx * w / 2 - .06, b + 3.1, z); R.push(paint(g, '#a9c1d6')); }
      const roof = new THREE.Mesh(mergeGeometries(R), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 })); roof.castShadow = true; root.add(roof);
      // porch deck + posts + roof + light, sign
      box('stat', x - 3, x + 3, b, b + .16, z + d / 2, z + d / 2 + 2, '#b89a72'); for (const sx of [-1, 1]) cyl('stat', x + sx * 2.8, b, b + 2.6, z + d / 2 + 1.85, .08, .08, '#ffffff', 6); box('stat', x - 3.2, x + 3.2, b + 2.6, b + 2.75, z + d / 2, z + d / 2 + 2.15, '#3f5a3a');
      box('glow', x + .8, x + 1.0, b + 2.15, b + 2.4, z + d / 2 + .04, z + d / 2 + .12, '#fff0b0'); FX.lights.push({ x: x + .9, y: b + 2.3, z: z + d / 2 + .5, porch: true });
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .7), new THREE.MeshStandardMaterial({ map: signTex(['GUEST HOUSE', 'Free beds · Rest here'], '#3f5a3a', '#fff4dc', 512, 140), roughness: .8 })); sg.position.set(x, b + 2.95, z + d / 2 + .07); root.add(sg);
      for (const [bx2, by] of [[x - 2.0, z + d / 2 + 1.2], [x + 2.0, z + d / 2 + 1.2]]) { box('stat', bx2 - .6, bx2 + .6, b + .55, b + .6, by - .25, by + .25, '#7a5634'); box('stat', bx2 - .6, bx2 + .6, b + .6, b + 1.05, by - .27, by - .22, '#7a5634'); addSeat(W, { id: 'farm:guestporch:' + bx2.toFixed(0), kind: 'bench', x: bx2, z: by, ry: 0, slots: 2, slotGap: .5, back: -.04, sitY: b + .16, hipY: b + .62, reach: 1.4, farm: true }); }
      const gs = registerShell(W, { id: 'sh-farm-guest', kind: 'guest', cx: x, cz: z, w, d, th: 0, y: b, h: 2.9, door: { x: 0, w: 1.1 }, wall: '#efe6d2', floor: '#a7825a', ceil: '#f6f1e6', label: 'Guest House', farm: true, winSpots: [{ f: 'f', u: -2.8, w: 1.0, y0: 1.0, y1: 2.1 }, { f: 'f', u: 2.8, w: 1.0, y0: 1.0, y1: 2.1 }] });
      if (gs) gs.roof = roof; FX.guest = gs;
      // campfire with log seats out front (shared campfire system: makes the spot "Safer here" at night)
      try { if (o.WL && o.WL.fires && !o.WL.fires.some(f => f.farm)) o.WL.fires.push({ x0: x, z0: z + d / 2 + 6.5, x, z: z + d / 2 + 6.5, placed: false, bad: false, farm: true }); } catch (e) { /* fire */ }
      FX.stash = { x: x + w / 2 - 1.0, z: z + 1.4, y: b };
    }
    // ---------- sugar shack ----------
    { const { x, z, w, d } = SHACK, b = gy(x, z); const wallM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }); patchMat(wallM); const P = [];
      const bx = (x0, x1, yA, yB, z0, z1, c) => { const g = new THREE.BoxGeometry(x1 - x0, yB - yA, z1 - z0); g.translate((x0 + x1) / 2, (yA + yB) / 2, (z0 + z1) / 2); P.push(paint(g, c)); };
      clad(bx, x, z, w, d, b, 2.8, '#7a5634', { x: -1.6, w: 1.0, h: 2.1 }, 0); for (let xx = x - w / 2 + .3; xx < x + w / 2; xx += .3) { if (xx > x - 1.6 - .55 && xx < x - 1.6 + .5) continue; bx(xx, xx + .04, b, b + 2.8, z + d / 2 + .085, z + d / 2 + .105, '#5e4129'); }
      const walls = new THREE.Mesh(mergeGeometries(P), wallM); walls.castShadow = true; root.add(walls);
      const R = []; for (const s of [1, -1]) { const g = new THREE.BoxGeometry(w + .6, .12, d / 2 / Math.cos(.6) + .4); g.rotateX(s * .6); g.translate(x, b + 2.8 + Math.tan(.6) * d / 4, z + s * d / 4); R.push(paint(g, '#5a5a5e')); }
      R.push(paint(new THREE.BoxGeometry(1.6, .9, 1.2).translate(x, b + 2.8 + Math.tan(.6) * d / 2 + .3, z), '#7a5634')); R.push(paint(new THREE.BoxGeometry(2.0, .1, 1.6).translate(x, b + 2.8 + Math.tan(.6) * d / 2 + .8, z), '#5a5a5e'));
      for (const sx of [-1, 1]) { const shp = new THREE.Shape(); shp.moveTo(-d / 2, 0); shp.lineTo(d / 2, 0); shp.lineTo(0, Math.tan(.6) * d / 2); shp.lineTo(-d / 2, 0); const g = new THREE.ExtrudeGeometry(shp, { depth: .1, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(x + sx * w / 2 - .05, b + 2.8, z); R.push(paint(g, '#7a5634')); }
      const roof = new THREE.Mesh(mergeGeometries(R), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 })); roof.castShadow = true; root.add(roof);
      const steam = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#ffffff', transparent: true, opacity: .45, depthWrite: false })); steam.position.set(x, b + 2.8 + Math.tan(.6) * d / 2 + 1.8, z); steam.scale.set(1.6, 2.2, 1); root.add(steam); FX.steam = steam;
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .6), new THREE.MeshStandardMaterial({ map: signTex(['SUGAR SHACK', 'Pure Maine maple'], '#5e4129', '#fff4dc', 512, 130), roughness: .8 })); sg.position.set(x, b + 2.45, z + d / 2 + .05); root.add(sg);
      for (let i = 0; i < 6; i++) box('stat', x + w / 2 + .6 + (i % 2) * .5, x + w / 2 + 1.0 + (i % 2) * .5, b, b + .45 + (i / 2 | 0) * .45, z - 1.5 + (i / 2 | 0) * .1, z + 1.5, '#8a6a48'); // woodpile
      const ss = registerShell(W, { id: 'sh-farm-shack', kind: 'shack', cx: x, cz: z, w, d, th: 0, y: b, h: 2.7, door: { x: -1.6, w: 1.0 }, wall: '#9a7a56', floor: '#6a5440', ceil: '#7a5a3a', label: 'Sugar Shack', farm: true });
      if (ss) ss.roof = roof; FX.shack = ss;
    }
    // ---------- chicken coop + run, pig pen, pastures, garden, pond ----------
    { const b = gy(606, -483); box('stat', 603, 609, b, b + .5, -485.5, -481.5, '#6a4a2c'); box('stat', 603.2, 608.8, b + .5, b + 2.4, -485.3, -481.7, '#c03a30'); { const g = new THREE.ConeGeometry(4.3, 1.3, 4); g.rotateY(Math.PI / 4); g.scale(1, 1, .7); g.translate(606, b + 3.0, -483.5); add('stat', paint(g, '#5a5a5e')); } box('stat', 605.4, 606.6, b + .5, b + 1.5, -481.72, -481.6, '#2a1c14'); { const g = new THREE.BoxGeometry(.6, .05, 1.6); g.rotateX(-.5); g.translate(606, b + .3, -480.9); add('stat', paint(g, '#8a6440')); }
      colB(603, 609, -485.5, -481.5, 'coop'); rail(602, -481, 616, -481, [[1.2, 3.0]]); rail(602, -494, 616, -494); rail(602, -494, 602, -481); rail(616, -494, 616, -481); }
    { const R = PENS.pigpen.r; rail(R[0], R[3], R[1], R[3], [[8, 10]]); rail(R[0], R[2], R[1], R[2]); rail(R[0], R[2], R[0], R[3]); rail(R[1], R[2], R[1], R[3]); const b = gy(530, -476); box('stat', 528.6, 532.6, b, b + 1.6, -477.6, -475.2, '#8a6a48'); box('stat', 528.4, 532.8, b + 1.6, b + 1.75, -477.8, -474.8, '#5a5a5e'); box('stat', 536, 539.5, b, b + .35, -464, -463.4, '#7a5634'); }
    { const R = PENS.pasture.r; stoneWall(R[0], R[3], 526, R[3], rr); stoneWall(530.5, R[3], R[1], R[3], rr); rail(R[0], R[2], R[1], R[2]); rail(R[0], R[2], R[0], R[3]); rail(R[1], R[2], R[1], R[3]); const b = gy(540, -540); box('stat', 538, 542, b, b + .5, -541, -540.2, '#6a6a70'); box('stat', 538.1, 541.9, b + .45, b + .5, -540.95, -540.25, '#6aa8d8'); }
    { const R = PENS.paddock.r; rail(R[0], R[3], R[1], R[3], [[10, 12]]); rail(R[0], R[2], R[1], R[2]); rail(R[0], R[2], R[0], R[3]); rail(R[1], R[2], R[1], R[3]); }
    { const R = PENS.sheepfold.r; rail(R[0], R[3], R[1], R[3], [[9, 11]]); rail(R[0], R[2], R[1], R[2]); rail(R[0], R[2], R[0], R[3]); rail(R[1], R[2], R[1], R[3]); const b = gy(589, -536); box('stat', 584, 594, b, b + 1.9, -539.6, -538.9, '#8a6a48'); box('stat', 584, 594, b + 1.9, b + 2.05, -539.8, -536.4, '#5a5a5e'); for (const xx of [584.2, 593.8]) cyl('stat', xx, b, b + 1.9, -536.6, .07, .07, '#6a4a2c', 6); }
    { stoneWall(567.5, -482, 567.5, -492, rr); for (let x = 569; x < 582; x += 3) { box('stat', x, x + 2.2, gy(x, -487), gy(x, -487) + .3, -491, -483, '#7a5634'); for (let k = 0; k < 5; k++) sph('stat', x + .5 + (k % 2) * 1.1, gy(x, -487) + .45, -490 + k * 1.6, .28, k % 3 ? '#4a8a3a' : '#e07a2a', 1, .8, 1, 8); }
      { const x = 575.5, z = -481.2, b = gy(x, z); cyl('stat', x, b, b + 2.2, z, .05, .05, '#6a4a2c', 5); box('stat', x - .8, x + .8, b + 1.5, b + 1.6, z - .05, z + .05, '#6a4a2c'); box('stat', x - .3, x + .3, b + 1.0, b + 1.7, z - .15, z + .15, '#4a6ab0'); sph('stat', x, b + 1.95, z, .22, '#e8c070'); { const g = new THREE.ConeGeometry(.38, .3, 10); g.translate(x, b + 2.2, z); add('stat', paint(g, '#c8a040')); } } }
    { const b = gy(POND.x, POND.z); const g = new THREE.CircleGeometry(POND.r, 32); g.rotateX(-Math.PI / 2); g.translate(POND.x, b + .06, POND.z); const water = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#3f7fa0', roughness: .15, metalness: .1, transparent: true, opacity: .9 })); water.userData.noGrass = 1; root.add(water); const sh = new THREE.RingGeometry(POND.r, POND.r + 1.3, 32); sh.rotateX(-Math.PI / 2); sh.translate(POND.x, b + .05, POND.z); add('ground', paint(sh, '#8a7a5a')); PENS.pond.water = b + .07;
      for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28 + rr() * .3; sph('stat', POND.x + Math.cos(a) * (POND.r + .9), b + .1, POND.z + Math.sin(a) * (POND.r + .9), .35 + rr() * .25, '#8d8a84', 1.2, .6, 1, 6); } for (let i = 0; i < 10; i++) { const a = rr() * 6.28; const x = POND.x + Math.cos(a) * (POND.r - .4), z = POND.z + Math.sin(a) * (POND.r - .4); cyl('stat', x, b, b + 1.1, z, .02, .03, '#5a7a3a', 4); sph('stat', x, b + 1.15, z, .05, '#6a4a2a', 1, 2.4, 1, 5); }
      box('stat', POND.x - POND.r - 2.4, POND.x - POND.r + 2.4, b + .25, b + .35, POND.z - .7, POND.z + .7, '#9a7a54'); }
    // ---------- fields: corn (instanced), hay bales ----------
    { const pts = []; for (let x = 583.5; x < 639.5; x += 1.25) for (let z = -591; z < -561; z += .85) pts.push([x + (rr() - .5) * .2, z + (rr() - .5) * .2]);
      const cg = mergeGeometries([paint(new THREE.CylinderGeometry(.03, .04, 1, 4).translate(0, .5, 0), '#6a8a3a'), paint(new THREE.ConeGeometry(.28, .9, 4).translate(0, .85, 0), '#7a9a42'), paint(new THREE.ConeGeometry(.2, .6, 4).translate(0, 1.25, 0), '#8aa84a'), paint(new THREE.CylinderGeometry(.05, .05, .25, 4).translate(.08, 1.0, 0), '#e8c84a')]);
      const im = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }), pts.length); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
      pts.forEach(([x, z], i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rr() * 6); v.set(x, gy(x, z), z); const h = 1.6 + rr() * .6; s.set(1, h, 1); m4.compose(v, q, s); im.setMatrixAt(i, m4); }); im.castShadow = false; im.computeBoundingSphere(); im.userData.noGrass = 1; root.add(im); FX.corn = im; }
    for (let i = 0; i < 12; i++) { const x = 516 + (i % 6) * 10 + rr() * 3, z = -588 + (i / 6 | 0) * 10 + rr() * 2; cyl('stat', x, gy(x, z) + .1, gy(x, z) + 1.5, z, .7, .7, '#d8b85a', 14, 0, Math.PI / 2); colB(x - .8, x + .8, z - .75, z + .75, 'hay'); }
    // ---------- apple orchard (rows, away from buildings) ----------
    { const pts = []; for (let x = 634; x <= 668; x += 5.6) for (let z = -452; z >= -500; z -= 6) pts.push([x + (rr() - .5) * .6, z + (rr() - .5) * .6]);
      const P = [paint(new THREE.CylinderGeometry(.14, .2, 1.6, 6).translate(0, .8, 0), '#6a4a2c'), paint(new THREE.SphereGeometry(1.5, 10, 8).scale(1, .85, 1).translate(0, 2.4, 0), '#4f8a3a'), paint(new THREE.SphereGeometry(1.0, 8, 6).translate(.8, 2.1, .4), '#5a9640'), paint(new THREE.SphereGeometry(1.0, 8, 6).translate(-.7, 2.2, -.5), '#5a9640')];
      for (let k = 0; k < 10; k++) { const a = k * 2.1, y = 1.8 + (k % 3) * .4; P.push(paint(new THREE.IcosahedronGeometry(.13, 0).translate(Math.cos(a) * 1.4, y, Math.sin(a) * 1.4), '#d8302a')); }
      const tg = mergeGeometries(P); const im = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), pts.length); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
      pts.forEach(([x, z], i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rr() * 6); v.set(x, gy(x, z), z); const k = .9 + rr() * .25; s.set(k, k, k); m4.compose(v, q, s); im.setMatrixAt(i, m4); colB(x - .25, x + .25, z - .25, z + .25, 'tree'); }); im.castShadow = true; im.computeBoundingSphere(); im.userData.noGrass = 1; root.add(im); FX.orchard = im; FX.orchardPts = pts; }
    // ---------- trees OUTSIDE the palisade only (pines, birches, maples), never on roads / gates ----------
    { const spots = []; const tryAt = (x, z) => { if (inside(x, z, 5)) return; if (Math.abs(x - 590) < 14 && (z > F.z1 - 2 || z < F.z0 + 2)) return; if (W.noTree && W.noTree(x, z)) return; spots.push([x, z]); };
      for (let i = 0; i < 520 && spots.length < 150; i++) { const s = rr() * 4 | 0, t = rr(), off = 6 + rr() * 9; if (s === 0) tryAt(F.x0 - off, F.z0 + t * (F.z1 - F.z0)); else if (s === 1) tryAt(F.x1 + off, F.z0 + t * (F.z1 - F.z0)); else if (s === 2) tryAt(F.x0 + t * (F.x1 - F.x0), F.z0 - off); else tryAt(F.x0 + t * (F.x1 - F.x0), F.z1 + off); }
      const kinds = { pine: [], birch: [], maple: [] }; spots.forEach((p, i) => kinds[['pine', 'pine', 'birch', 'maple', 'maple'][i % 5]].push(p));
      const G = { pine: mergeGeometries([paint(new THREE.CylinderGeometry(.2, .3, 3, 5).translate(0, 1.5, 0), '#5a3f2a'), paint(new THREE.ConeGeometry(2.2, 4, 7).translate(0, 4, 0), '#35602f'), paint(new THREE.ConeGeometry(1.6, 3.2, 7).translate(0, 5.8, 0), '#3d6d34'), paint(new THREE.ConeGeometry(1.0, 2.4, 7).translate(0, 7.3, 0), '#477a3b')]),
        birch: mergeGeometries([paint(new THREE.CylinderGeometry(.14, .18, 5, 6).translate(0, 2.5, 0), '#ecebe4'), paint(new THREE.CylinderGeometry(.145, .145, .12, 6).translate(0, 1.4, 0), '#2a2a2a'), paint(new THREE.CylinderGeometry(.145, .145, .1, 6).translate(0, 3.1, 0), '#2a2a2a'), paint(new THREE.SphereGeometry(1.4, 8, 6).translate(0, 5.0, 0), '#8ab84a'), paint(new THREE.SphereGeometry(1.0, 8, 6).translate(.6, 4.3, .3), '#9ac85a')]),
        maple: mergeGeometries([paint(new THREE.CylinderGeometry(.22, .32, 3, 6).translate(0, 1.5, 0), '#5a3f2a'), paint(new THREE.SphereGeometry(2.3, 10, 8).scale(1, .85, 1).translate(0, 4.2, 0), '#c8542a'), paint(new THREE.SphereGeometry(1.5, 8, 6).translate(1.2, 3.6, .5), '#e0862a'), paint(new THREE.SphereGeometry(1.4, 8, 6).translate(-1.1, 3.8, -.6), '#b8402a')]) };
      const tmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(); FX.trees = 0;
      for (const k in kinds) { const L = kinds[k]; if (!L.length) continue; const im = new THREE.InstancedMesh(G[k], tmat, L.length); L.forEach(([x, z], i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rr() * 6); v.set(x, gy(x, z), z); const sc = .85 + rr() * .4; s.set(sc, sc * (.9 + rr() * .2), sc); m4.compose(v, q, s); im.setMatrixAt(i, m4); colB(x - .3, x + .3, z - .3, z + .3, 'tree'); }); im.castShadow = false; im.computeBoundingSphere(); root.add(im); FX.trees += L.length; }
    }
    // ---------- yard props: pickup truck, tractor, mailbox, hay wagon, well, dinner bell, clothesline, porch lights ----------
    // the family pickup is a real drivable car now (farmDelivery.js) — parked at (590, -454), lined up with the north gate
    { const x = 604, z = -451, b = gy(x, z); box('stat', x - .6, x + .6, b + .7, b + 1.4, z - 1.2, z + .9, '#2f8a3a'); box('stat', x - .55, x + .55, b + 1.4, b + 2.4, z - 1.2, z - .1, '#2f8a3a'); box('stat', x - .5, x + .5, b + 1.45, b + 2.3, z - .12, z - .08, '#bfe0f2'); box('stat', x - .65, x + .65, b + 2.4, b + 2.5, z - 1.3, z, '#e8c84a'); cyl('stat', x + .3, b + 1.4, b + 2.3, z + .6, .06, .07, '#333', 6);
      for (const sx of [-1, 1]) { cyl('stat', x + sx * .85, b, b + 1.5, z - .9, .75, .75, '#222', 14, 0, Math.PI / 2); cyl('stat', x + sx * .86, b + .5, b + 1.0, z - .9, .35, .35, '#e8c84a', 10, 0, Math.PI / 2); cyl('stat', x + sx * .7, b + .05, b + .85, z + .7, .4, .4, '#222', 12, 0, Math.PI / 2); } colB(x - 1.2, x + 1.2, z - 1.8, z + 1.2, 'tractor'); }
    { const x = 597.5, z = F.z1 + 4, b = gy(x, z); cyl('stat', x, b, b + 1.1, z, .05, .05, '#6a4a2c', 6); box('stat', x - .2, x + .2, b + 1.1, b + 1.4, z - .3, z + .3, '#3a5a8a'); cyl('stat', x, b + 1.25, b + 1.4, z, .2, .2, '#3a5a8a', 10, Math.PI / 2); box('stat', x + .2, x + .24, b + 1.3, b + 1.6, z - .05, z + .05, '#d03028'); }
    { const x = 600, z = -464, b = gy(x, z); cyl('stat', x, b, b + .8, z, .7, .75, '#8d8a84', 12); cyl('stat', x, b + .79, b + .84, z, .6, .6, '#3f7fa0', 12); for (const sx of [-1, 1]) cyl('stat', x + sx * .7, b + .8, b + 2.0, z, .05, .05, '#6a4a2c', 5); { const g = new THREE.ConeGeometry(1.1, .6, 4); g.rotateY(Math.PI / 4); g.translate(x, b + 2.25, z); add('stat', paint(g, '#5a3a2a')); } colB(x - .8, x + .8, z - .8, z + .8, 'well'); }
    { const x = 571, z = -476; for (const xx of [x, x + 8]) cyl('stat', xx, gy(xx, z), gy(xx, z) + 2.0, z, .05, .05, '#6a4a2c', 5); for (let k = 0; k < 5; k++) box('stat', x + .8 + k * 1.4, x + 1.6 + k * 1.4, gy(x, z) + 1.2, gy(x, z) + 1.95, z - .02, z + .02, ['#e86a7a', '#4a8ad8', '#ffffff', '#e8c84a', '#8a64c8'][k]); }
    // ---------- merge statics ----------
    const mats = { stat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 }), ground: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }) };
    for (const k in B) { const g = mergeGeometries(B[k]); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mats[k] || mats.stat); m.castShadow = k === 'stat'; m.receiveShadow = true; m.userData.noGrass = 1; m.name = 'farm-' + k; if (k === 'ground') m.renderOrder = -1; root.add(m); FX.groups[k] = m; }
    // ---------- animals + family ----------
    FX.animals = createFarmAnimals({ scene, aud, heightAt, W, pens: PENS, herd: HERD });
    FX.family = createFamily({ scene, W, Z, aud, heightAt, getMe: () => o.me, toast, pushChat: o.pushChat, isAuthority: () => !!(Z && Z.authority), DN, HD: o.HD, animals: FX.animals, petAnim: petAnim,
      farm: { rect: F, routes: ROUTES, stats, safeAt, inside: (x, z, m = 0) => inside(x, z, -m), routeTo, heal, food, delivery: DLV } });
    // trees from other systems that were already standing inside the yard
    try { cullTreesRect(W, { x0: F.x0 - 2, x1: F.x1 + 2, z0: F.z0 - 2, z1: F.z1 + 2 }); } catch (e) { /* trees */ }
    FX.buildMs = Math.round(performance.now() - t0);
    let tris = 0, calls = 0; root.traverse(q => { if (q.isMesh && q.geometry && q.geometry.attributes.position) { calls++; tris += (q.geometry.index ? q.geometry.index.count : q.geometry.attributes.position.count) / 3 * (q.isInstancedMesh ? q.count : 1); } });
    FX.info = { buildMs: FX.buildMs, staticTris: Math.round(tris), staticCalls: calls, house: house.info, animals: FX.animals.info(), trees: FX.trees, orchard: FX.orchardPts.length };
  }

  // ---------- farm delivery (works from anywhere on the map, not only near the farm) ----------
  const DLV = createDelivery({ scene, W, col, Z, aud, net, DN, HD: o.HD, MAP: o.MAP, me: o.me, bag: o.bag, toast, heightAt, cars: o.cars, hurtMe: o.hurtMe, save: o.save, places: o.places, family: () => FX.family, farm: { safeAt }, farmPlace: PLACE_FARM, myName: o.myName });

  // ---------- actions / services ----------
  function routeTo(which) { try { const p = which === 'guest' ? PLACE_GUEST : PLACE_FARM; o.MAP && o.MAP.setWaypoint && o.MAP.setWaypoint({ x: p.x, z: p.z, name: p.name }); } catch (e) { /* gps */ } }
  function heal() { try { o.me.hp = 100; } catch (e) { /* hp */ } toast('Mom patched you up. Health full.'); }
  const foodKey = 'atq.farm.food';
  function food() { let last = 0; try { last = +localStorage.getItem(foodKey) || 0; } catch (e) { /* ls */ } if (Date.now() - last < 4 * 60e3) return 'You just ate! Come back in a little while, sweetheart.'; const a = o.bag.add('food', 1), b = o.bag.add('water', 1); try { localStorage.setItem(foodKey, String(Date.now())); } catch (e) { /* ls */ } try { o.save && o.save(); } catch (e) { /* save */ } if (!a && !b) return 'Your bag is full, sweetheart. Make some room first.'; toast('+1 Canned food (Mom\'s apple pie) · +1 Water'); return 'Here. A slice of apple pie and some water. Eat up.'; }
  function petAnim(small) { try { const P = o.me.av && o.me.av.motion; if (P && P.play) P.play(small ? 'Fixing_Kneeling' : 'Interact', { once: true, force: true, speed: 1.3, cb: () => { P.curName = ''; } }); } catch (e) { /* anim */ } }
  // farmhouse searches (one per spot per real day, level aware)
  const LOOT = { kitchen: [['food', 2], ['water', 1]], fridge: [['water', 2], ['food', 1]], cellar: [['food', 3]], med: [['bandage', 2]], tools: [['ammo_shell', 6]], books: [['water', 1]], clothes: [['bandage', 1]], toys: [['food', 1]], attic: [['ammo_light', 12], ['bandage', 1]] };
  const searchedKey = 'atq.farm.searched';
  function searched() { try { const d = JSON.parse(localStorage.getItem(searchedKey) || '{}'); const day = new Date().toDateString(); return d.day === day ? d : { day, ids: [] }; } catch (e) { return { day: '', ids: [] }; } }
  function doSearch(s) { const st = searched(); if (st.ids.includes(s.id)) { toast('Already searched today. Mom restocks tomorrow.'); return; } const got = []; for (const [id, n] of LOOT[s.table] || []) { const k = o.bag.add(id, n); if (k) got.push('+' + k + ' ' + ((ITEMS[id] && ITEMS[id].n) || id)); } st.ids.push(s.id); try { localStorage.setItem(searchedKey, JSON.stringify(st)); } catch (e) { /* ls */ } try { o.save && o.save(); } catch (e) { /* save */ } toast(got.length ? got.join(' · ') : 'Nothing you can carry.'); }
  // per-player guest stash (local to this device)
  const stashKey = 'atq.farm.stash.v1'; let panel = null;
  const readStash = () => { try { return JSON.parse(localStorage.getItem(stashKey) || '{}') || {}; } catch (e) { return {}; } };
  function openStash() {
    if (!panel) { panel = document.createElement('div'); panel.id = 'farmStash'; panel.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:95;width:min(560px,calc(100% - 24px));max-height:calc(100% - 40px);overflow:auto;background:#1d241cf4;border:1px solid #f0c27a99;border-radius:14px;padding:10px 12px;color:#fff;font:600 13px system-ui'; panel.addEventListener('pointerdown', e => e.stopPropagation()); panel.addEventListener('touchstart', e => e.stopPropagation(), { passive: true }); document.body.appendChild(panel); }
    const S = readStash(); const bag = o.bag; const row = (id, n, act) => `<button data-a="${act}" data-id="${id}" style="display:flex;justify-content:space-between;width:100%;margin:3px 0;padding:8px 10px;border-radius:10px;border:1px solid #ffffff33;background:#ffffff14;color:#fff;font:600 13px system-ui"><span>${(ITEMS[id] && ITEMS[id].ic) || ''} ${(ITEMS[id] && ITEMS[id].n) || id}</span><span>×${n} ${act === 'put' ? '→' : '←'}</span></button>`;
    const bagRows = Object.entries(bag.items || {}).filter(([id, n]) => n > 0 && id !== 'cash' && ITEMS[id] && ITEMS[id].cat !== 'weapon').map(([id, n]) => row(id, n, 'put')).join('') || '<p style="opacity:.7">Nothing to store.</p>';
    const stRows = Object.entries(S).filter(([, n]) => n > 0).map(([id, n]) => row(id, n, 'take')).join('') || '<p style="opacity:.7">Empty.</p>';
    panel.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><b style="color:#ffcf7a;letter-spacing:.1em">🧺 GUEST STASH</b><button data-a="x" style="padding:6px 12px;border-radius:10px;border:1px solid #ffffff55;background:#ffffff22;color:#fff">Close</button></div><p style="margin:4px 0 8px;opacity:.75;font-size:11.5px">Only you can open your stash (saved on this device).</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div><h4 style="margin:2px 0">YOUR BAG</h4>${bagRows}</div><div><h4 style="margin:2px 0">STASH</h4>${stRows}</div></div>`;
    panel.style.display = 'block';
    panel.onclick = (ev) => { const b = ev.target.closest('button[data-a]'); if (!b) return; ev.stopPropagation(); const a = b.getAttribute('data-a'), id = b.getAttribute('data-id'); if (a === 'x') { panel.style.display = 'none'; return; } const S2 = readStash(); if (a === 'put') { if (o.bag.remove(id, 1)) S2[id] = (S2[id] || 0) + 1; } else if (a === 'take') { if ((S2[id] || 0) > 0 && o.bag.add(id, 1)) { S2[id]--; if (!S2[id]) delete S2[id]; } else toast('Bag is full'); } try { localStorage.setItem(stashKey, JSON.stringify(S2)); } catch (e) { /* ls */ } try { o.save && o.save(); } catch (e) { /* save */ } openStash(); };
  }
  let wbUI = null; const WBUI = () => wbUI || (wbUI = createWorkbenchUI({ bag: o.bag, toast, save: () => { try { o.save && o.save(); } catch (e) { /* save */ } }, sv: () => window.__atq && window.__atq.save }));
  function acts(px, pz) {
    const L = []; try { L.push(...DLV.acts(px, pz)); } catch (e) { /* delivery */ } if (!FX.built || !inside(px, pz, 30)) return L; const me = o.me; const ly = me.ly != null ? me.ly : null;
    try { if (FX.family && (!FX.house || !FX.house.inside(px, pz))) L.push(...FX.family.acts(px, pz)); } catch (e) { /* family */ }
    try { if (FX.animals && ly == null) { const h = FX.animals.nearest(px, pz, 2.3); if (h) L.push({ label: FX.animals.label(h.a), d: h.d - .3, run: () => { FX.animals.pet(h.a, me.x, me.z); petAnim(h.a.sc < .7 || /chick|duck|cat|chicken|piglet|lamb|kid/.test(h.a.k)); stats.pets = (stats.pets || 0) + 1; try { FX.family && FX.family.say && Math.random() < .3 && 0; } catch (e) { /* family */ } } }); } } catch (e) { /* animals */ }
    if (FX.house) for (const s of FX.house.searches) { const d = Math.hypot(s.x - px, s.z - pz); if (d > 1.5) continue; if (ly == null ? s.y > FX.house.yG + .5 : Math.abs(s.y - ly) > 1.2) continue; L.push({ label: s.label, d: d - .2, dur: .9, run: () => doSearch(s) }); }
    if (FX.bench && ly == null && pz > FX.bench.z - 1.2) { const d = Math.hypot(FX.bench.useX - px, FX.bench.useZ - pz); if (d < FX.bench.reach) L.push({ label: 'Weapon Workbench', d: d - .4, run: () => WBUI().open() }); }
    if (FX.stash && Math.hypot(FX.stash.x - px, FX.stash.z - pz) < 1.6) L.push({ label: 'Open guest stash', d: .5, run: () => openStash() });
    try { if (FX.chest) L.push(...FX.chest.acts(px, pz)); } catch (e) { /* farm chest */ } /* AQG-113 */
    return L;
  }

  // ---------- per frame ----------
  let tick = 0, spawnT = 20, breachT = 25, nightPrev = false, sleepT = 0, sleptMsg = 0, sleepAt = 0, glowK = -1, porchL = null;
  function update(dt) {
    if (!porchL) { try { porchL = new THREE.PointLight('#ffd59a', 0, 16, 1.6); porchL.castShadow = false; porchL.position.set(HOUSE.x, gy(HOUSE.x, HOUSE.z) + 2.6, HOUSE.z + 7.2); scene.add(porchL); } catch (e) { porchL = null; } } // v1.9.233: from the first frame, long before the farm streams in
    const me = o.me; if (!me) return; try { DLV.update(dt); } catch (e) { if (!DLV._w) { DLV._w = 1; console.warn('[delivery]', e); } } const dC = Math.hypot(me.x - CX, me.z - CZ);
    if (!FX.built) { if (dC < 420) build(); else return; }
    if (wbUI && wbUI.isOpen() && (!FX.bench || Math.hypot(FX.bench.useX - me.x, FX.bench.useZ - me.z) > 5)) wbUI.close(); // walked off: close the workbench menu
    const near = dC < 260; if (FX.root) FX.root.visible = dC < 520 && !FX.hide;
    const p = (() => { try { return DN.phase(); } catch (e) { return .5; } })(); const night = p > .72 || p < .23; const horde = (() => { try { return !!(o.HD && o.HD.active()); } catch (e) { return false; } })();
    // animals + family (client-local)
    try { FX.animals && FX.animals.update(dt, me.x, me.z, dC < 200); } catch (e) { /* animals */ }
    try { FX.family && FX.family.update(dt, dC < 230); } catch (e) { /* family */ }
    // gates swing open when anyone is close (players, remotes, cars)
    for (const g of FX.gates) { let want = 0; const pts = [[me.x, me.z]]; try { for (const r of (o.remotes ? o.remotes.values() : [])) if (r.av) pts.push([r.x, r.z]); } catch (e) { /* r */ } for (const [x, z] of pts) if (Math.hypot(x - g.G.x, z - g.G.z) < 11) want = 1; g.open += (want - g.open) * Math.min(1, dt * 2.5); for (const l of g.leaves) l.piv.rotation.y = -l.sx * g.open * 1.5 * (g.G === GATE_N ? 1 : -1); }
    // farmhouse: levels / cutaway, window glow
    if (FX.house) { const inH = FX.house.inside(me.x, me.z) && me.ly != null; FX.house.show(inH, me.ly != null ? me.ly : 0, dC < 120); try { if (FX.chest) { const lv = me.ly != null ? FX.house.levelOf(me.ly) : 0; FX.chest.update(dt, dC < 120 && (!inH || lv <= 0)); } } catch (e) { /* farm chest */ } const k = night ? 1 : 0; if (k !== glowK) { glowK = k; FX.house.mats.glass.emissiveIntensity = k ? .9 : 0; } FX.inHouse = inH; }
    if (FX.steam) { FX.steam.material.opacity = .25 + Math.sin(performance.now() / 700) * .1; FX.steam.position.y += Math.sin(performance.now() / 900) * .002; }
    // porch light at night (one point light, only near)
    /* v1.9.233: the porch light stays in the scene and only fades on/off (adding/removing a light recompiles every shader in the town = a hitch on phones) */
    if (porchL) porchL.intensity = near && night ? 6 : 0;
    // guest / farmhouse beds: sleep through the night (not during an active horde), like the safehouse bed
    { const R = me.rest; if (R && R.kind === 'bed' && R.seat && (R.seat.farm || /^sh-farm-/.test(R.seat.b || ''))) { const nw = performance.now(); if (sleepT >= 0) sleepT += Math.min(.5, Math.max(dt, (nw - (sleepAt || nw)) / 1000)); sleepAt = nw;
      if (sleepT > 2.5 && night) { const host = o.isHost ? o.isHost() : true; if ((DN.hordeLock && DN.hordeLock()) || horde) { if (!sleptMsg) { sleptMsg = 1; toast('You can\'t sleep through a horde night. The family is holding the fence until the last wave is down.', 3.2); } } else if (host) { sleepT = -999; try { if (o.SH && o.SH.sleepSkip) o.SH.sleepSkip(); else { DN.setPhase(.26); me.hp = 100; } } catch (e) { /* sleep */ } setTimeout(() => { sleepT = 0; }, 4000); stats.slept = (stats.slept || 0) + 1; } else if (!sleptMsg) { sleptMsg = 1; toast('Only the lobby host can sleep through the night. Resting here heals you.', 3); } } }
      else { sleepT = Math.max(0, sleepT); if (sleepT > 0) sleepT = 0; sleptMsg = 0; sleepAt = 0; } }
    // fence testers + rare climbers (host / solo only)
    if (Z && Z.authority && dC < 170) {
      if ((spawnT -= dt) <= 0) { spawnT = horde ? 18 : night ? 30 : 80; let nearN = 0; for (const z of Z.zombies) if (!z.dead && inside(z.root.position.x, z.root.position.z, 40)) nearN++; if (nearN < (horde ? 10 : night ? 6 : 3)) spawnTesters(horde ? 3 : night ? 2 : 1); }
      if ((breachT -= dt) <= 0) { breachT = 22 + Math.random() * 25; const now = performance.now(); const c = Z.zombies.find(z => !z.dead && !z.nite && !z._farmIn && z._pressT && now - z._pressT > 6000 && inside(z.root.position.x, z.root.position.z, 2)); if (c && Math.random() < .5) climb(c); }
      for (const z of Z.zombies) if (z._pressT && !inside(z.root.position.x, z.root.position.z, 2.5)) z._pressT = 0;
    }
    nightPrev = night; tick++;
  }
  function spawnTesters(n, force) {
    const me = o.me; let side = (() => { const e = [Math.abs(me.x - F.x0), Math.abs(me.x - F.x1), Math.abs(me.z - F.z0), Math.abs(me.z - F.z1)]; return e.indexOf(Math.min(...e)); })(); let got = 0;
    for (let i = 0; i < n * 4 && got < n; i++) { const off = 16 + Math.random() * 12; let x, z; const along = (Math.random() - .5) * 50; if (side === 0) { x = F.x0 - off; z = Math.max(F.z0, Math.min(F.z1, me.z + along)); } else if (side === 1) { x = F.x1 + off; z = Math.max(F.z0, Math.min(F.z1, me.z + along)); } else if (side === 2) { z = F.z0 - off; x = Math.max(F.x0, Math.min(F.x1, me.x + along)); } else { z = F.z1 + off; x = Math.max(F.x0, Math.min(F.x1, me.x + along)); if (Math.abs(x - GATE_N.x) < 10) x += 14; }
      try { const c = Z.spawnAt(x, z, { chase: true, force: !!force }); if (c) { got++; stats.spawned++; c._farmTester = 1; } } catch (e) { /* spawn */ } }
    return got;
  }
  function climb(z) { const p = z.root.position; const e = [Math.abs(p.x - F.x0), Math.abs(p.x - F.x1), Math.abs(p.z - F.z0), Math.abs(p.z - F.z1)]; const m = e.indexOf(Math.min(...e)); if (m === 0) p.x = F.x0 + 1.4; else if (m === 1) p.x = F.x1 - 1.4; else if (m === 2) p.z = F.z0 + 1.4; else p.z = F.z1 - 1.4; z._farmIn = true; z._pressT = 0; stats.breaches++; }
  function safeAt(x, z) { return inside(x, z, -.3); }

  // ---------- minimap: palisade outline + upright farm icon ----------
  function drawIcon(g, s) { g.fillStyle = '#c0392b'; g.beginPath(); g.moveTo(-s, s * .2); g.lineTo(0, -s * .85); g.lineTo(s, s * .2); g.closePath(); g.fill(); g.fillRect(-s * .8, s * .15, s * 1.6, s * .85); g.fillStyle = '#ffffff'; g.fillRect(-s * .25, s * .45, s * .5, s * .55); g.strokeStyle = '#2a1a10'; g.lineWidth = 1.2; g.strokeRect(-s * .8, s * .15, s * 1.6, s * .85); g.fillStyle = '#59e07a'; g.beginPath(); g.arc(s * .95, -s * .6, s * .38, 0, 7); g.fill(); }
  function mini(g, X, Z2) {
    try { DLV.mini(g, X, Z2); } catch (e) { /* delivery marks */ }
    try { const a = [X(F.x0), Z2(F.z0)], b = [X(F.x1), Z2(F.z0)], c = [X(F.x1), Z2(F.z1)], d = [X(F.x0), Z2(F.z1)]; g.save(); g.strokeStyle = '#d8a860'; g.lineWidth = 2; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); g.stroke(); g.restore();
      const R = g.canvas.width / 2 - 8; let px = X(CX), pz = Z2(CZ); const dd = Math.hypot(px, pz); const wp = o.MAP && o.MAP.getWaypoint && o.MAP.getWaypoint(); const routing = !!(wp && Math.hypot(wp.x - CX, wp.z - CZ) < 120);
      if (dd > R) { if (!routing) return; px = px / dd * R; pz = pz / dd * R; }
      g.save(); g.translate(px, pz); try { const t = g.getTransform(); g.rotate(-Math.atan2(t.b, t.a)); } catch (e) { /* t */ } drawIcon(g, 7); g.restore(); } catch (e) { /* mini */ }
  }
  // ---------- camera: dollhouse view inside the farmhouse ----------
  // v1.9.188: the dollhouse camera used to sit behind the way the CHARACTER faced (me.ry), while the joystick / WASD move
  // relative to the CAMERA yaw (camYaw). Walk backwards or sideways and the character turned, the camera swung round behind it,
  // the screen spun and every direction felt flipped (and it stuttered). Now the view is anchored to camYaw (what the
  // controls use), only the height / distance ease (frame-rate independent), and the look target is never lerped.
  const camL = new THREE.Vector3();
  function cam(camera, me, fp, camYaw, dt) {
    const ov = typeof window !== 'undefined' && window.__farmCamOv; if (ov) { camera.position.set(ov.p[0], ov.p[1], ov.p[2]); camera.lookAt(ov.l[0], ov.l[1], ov.l[2]); FX.camOn = true; return 1; } // proof/debug camera only (1: keep the normal roof cutaway)
    if (!FX.house || !FX.inHouse || fp || me.drv) { FX.camOn = false; return false; }
    const H = FX.house; const ly = me.ly; const lv = H.levelOf(ly); const yaw = camYaw != null ? camYaw : (me.ry || 0) + Math.PI; // camYaw: look direction the controls use
    const sx = Math.sin(yaw), sz = Math.cos(yaw);
    let tD = lv === -1 ? 2.4 : 3.4, tH = lv === -1 ? 2.0 : 6.2;
    if (lv === -1) { // root cellar: pull the camera in along the same ray so it stays inside the room (never re-aim it)
      const x0 = H.cx + 2.3, x1 = H.cx + 7.7, z0 = H.cz - 4.7, z1 = H.cz - .3;
      for (let d = tD; d > .5; d -= .1) { const cx = me.x - sx * d, cz = me.z - sz * d; if (cx > x0 && cx < x1 && cz > z0 && cz < z1) { tD = d; break; } if (d - .1 <= .5) tD = .5; }
    }
    else { tD = H.camReach(me.x, me.z, ly, sx, sz, tD, tH); } // a wall behind you: sit closer / higher (never re-aim) so the player is never hidden by it
    const k = 1 - Math.exp(-(dt > 0 ? Math.min(dt, .1) : .016) * 9);
    if (!FX.camOn) { FX.camD = tD; FX.camH = tH; }
    if (tD < FX.camD) FX.camD = tD; else FX.camD += (tD - FX.camD) * k; FX.camH += (tH - FX.camH) * k;
    camera.position.set(me.x - sx * FX.camD, ly + FX.camH, me.z - sz * FX.camD); camL.set(me.x, ly + (lv === -1 ? 1.0 : .9), me.z); camera.lookAt(camL); FX.camOn = true; return true;
  }
  function onChat(line, extra) {
    if (!FX.family) return; let x = o.me.x, z = o.me.z; if (!line.self) { const r = o.remotes && extra && extra.id && o.remotes.get(extra.id); if (!r) return; x = r.x; z = r.z; } if (!inside(x, z, 40)) return; FX.family.onChat(line, x, z);
  }
  function dispose() { try { DLV.dispose(); } catch (e) { /* delivery */ } try { FX.family && FX.family.dispose(); } catch (e) { /* f */ } try { FX.animals && FX.animals.dispose(); } catch (e) { /* a */ } try { FX.root && scene.remove(FX.root); } catch (e) { /* r */ } if (porchL) scene.remove(porchL); try { if (panel) panel.remove(); } catch (e) { /* p */ } try { wbUI && wbUI.dispose(); } catch (e) { /* wb */ } try { FX.chest && FX.chest.dispose(); } catch (e) { /* chest */ } if (Z) { Z.noSpawn = null; Z.inSafe = null; Z.keepOut = null; } try { const i = W.mlvs.indexOf(FX.house && FX.house.rec); if (i >= 0) W.mlvs.splice(i, 1); } catch (e) { /* mlv */ } }
  function onHurt(dmg) { try { FX.family && FX.family.onHurt && FX.family.onHurt(dmg); } catch (e) { /* mom */ } }
  return { delivery: DLV, onEvt: DLV.onEvt, deliveryBusy: DLV.busy, deliveryActive: DLV.active, abandonDelivery: DLV.abandon, onHurt, update, acts, mini, cam, safeAt, inside, onChat, dispose, routeTo, spawnTesters, climb, stats, FX, F, PLACE_FARM, PLACE_GUEST, info: () => Object.assign({ built: FX.built, inHouse: !!FX.inHouse, room: FX.house && o.me ? FX.house.roomAt(o.me.x, o.me.z, o.me.ly != null ? o.me.ly : 0) : null }, FX.info, { stats }), build, ROUTES, HOUSE, GUEST, BARN, SHACK, POND };
}
