// Quiet Falls wilds (v1.9.126): the world beyond the original 424 x 352 m town.
// North: Pine Ridge foothills and mountains. East: Cedar River and a two-lane bridge.
// West: Hunter Cabins. South: South Woods. Core lots and co-op mission spots stay put.
// Zone streaming disposes far wilderness groups (the town itself stays loaded). Colliders and marks stay after the first build.
import * as THREE from 'three';
import { trackTrees } from './treeclear.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry, signTex } from './kit.js';
import { RING3_ZONES, RING3_CARS, addRing3, heightAt, slopeBlocked, addHill } from './ring3.js';
import { ISLAND_ZONES, ISLAND_CARS, addIslands, inSea } from './islands.js';
import { waterMaterial, markWater, waterPlane } from '../../game/water.js';
import { GAS_STATIONS } from './gas.js';
import { addSeat, byId } from './rest.js';
import { addRoadside, addRoadsideWelcome } from './roadside.js';

// Must match map.js TOWN (original Quiet Falls extent). Do not import map.js — that would cycle.
const TOWN = { x: 212, z: 176 };

export const STREAM_R = 280;
// Phones keep far wilderness unloaded until you walk toward it, so town spawn stays lighter.
export const STREAM_R_PHONE = 180;
export function streamRadius() {
  return (typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) ? STREAM_R_PHONE : STREAM_R;
}

export const WILDS_ZONES = [
  { id: 'ridge', name: 'Pine Ridge', x0: -220, x1: 220, z0: 190, z1: 370, fill: '#6b7a5a' },
  { id: 'river', name: 'Cedar River', x0: 230, x1: 390, z0: -300, z1: 300, fill: '#4a7a8a' },
  { id: 'cabins', name: 'Hunter Cabins', x0: -390, x1: -220, z0: -90, z1: 90, fill: '#7a6248' },
  { id: 'southwoods', name: 'South Woods', x0: -180, x1: 180, z0: -370, z1: -190, fill: '#4f6a45' },
  ...RING3_ZONES,
  ...ISLAND_ZONES,
];

export const WILDS_CARS = [
  { id: 'w1', m: 'truck', x: -278, z: 22.2, ry: Math.PI / 2, fuel: .4, lock: 0, tint: '#5a4632' },
  { id: 'w2', m: 'suv', x: 236, z: 28.6, ry: 0, fuel: .55, lock: 1, tint: '#3d5a73' },
  { id: 'w3', m: 'sedan', x: 8, z: 200.4, ry: Math.PI / 2, fuel: .3, lock: 0, tint: '#8a3b34' },
  ...RING3_CARS,
  ...ISLAND_CARS,
];

const ROAD_HALF = 5;

function std(c, extra = {}) {
  return new THREE.MeshStandardMaterial({ color: c, roughness: extra.roughness ?? .92, metalness: extra.metalness ?? 0, vertexColors: !!extra.vc, ...extra });
}

function share(mat) { if (mat) mat.userData.shared = true; return mat; }

function disposeObject(obj, sharedSet) {
  if (!obj) return;
  const mats = new Set();
  obj.traverse(o => {
    if (o.geometry) { try { o.geometry.dispose(); } catch (e) { /* ignore */ } o.geometry = null; }
    const list = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of list) if (m) mats.add(m);
    o.material = null;
  });
  for (const m of mats) {
    if (sharedSet && (sharedSet.has(m) || (m.userData && m.userData.shared))) continue;
    for (const k of ['map', 'lightMap', 'aoMap', 'emissiveMap', 'bumpMap', 'normalMap', 'displacementMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'envMap']) {
      if (m[k] && m[k].dispose) try { m[k].dispose(); } catch (e) { /* ignore */ }
    }
    try { m.dispose(); } catch (e) { /* ignore */ }
  }
}

function clearGroup(g, sharedSet) {
  if (!g) return;
  const kids = g.children.slice();
  for (const c of kids) {
    g.remove(c);
    disposeObject(c, sharedSet);
  }
}


function paintGeo(g, color) {
  const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g.index ? g.toNonIndexed() : g;
}

function roadPlane(x0, x1, z0, z1, y, mat, W) {
  const sx = x1 - x0, sz = z1 - z0;
  // v1.9.163: a road that crosses a hill gets a vertex every ~4 m so it hugs the slope instead of cutting chords through it.
  const onHill = !!(W && W.hills && W.hills.some(h => { const qx = Math.max(x0, Math.min(h.x, x1)), qz = Math.max(z0, Math.min(h.z, z1)); return Math.hypot(h.x - qx, h.z - qz) < h.r; }));
  const segX = Math.max(1, Math.min(onHill ? 240 : 32, Math.ceil(sx / (onHill ? 4 : 10))));
  const segZ = Math.max(1, Math.min(onHill ? 240 : 32, Math.ceil(sz / (onHill ? 4 : 10))));
  const g = new THREE.PlaneGeometry(sx, sz, segX, segZ);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx / 8, uv.getY(i) * sz / 8);
  const m = new THREE.Mesh(g, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  if (W && W.hills && W.hills.length) {
    const pos = g.attributes.position, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + cx, wz = -pos.getY(i) + cz;
      pos.setZ(i, heightAt(W, wx, wz));
    }
    g.computeVertexNormals();
  }
  m.receiveShadow = true;
  return m;
}

function poleSign(group, x, z, ry, lines, bg = '#1d3b26') {
  const pole = new THREE.Mesh(new THREE.BoxGeometry(.1, 2.5, .1), std('#2a2d33'));
  pole.position.set(x, 1.25, z); group.add(pole);
  const t = signTex(lines, bg, '#e8efe4', 512, 160);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, .88), new THREE.MeshBasicMaterial({ map: t }));
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.9, .95, .08), new THREE.MeshBasicMaterial({ color: bg }));
  const g = new THREE.Group(); g.position.set(x, 2.9, z); g.rotation.y = ry; g.add(back); m.position.z = .05; g.add(m); group.add(g);
}

function wallBox(col, x, z, ry, lx0, lx1, lz0, lz1, tag) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const pts = [[lx0, lz0], [lx1, lz0], [lx1, lz1], [lx0, lz1]].map(([lx, lz]) => [x + lx * c - lz * s, z + lx * s + lz * c]);
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
  col.add(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), tag, true);
}

// Enterable one-room cabin: door gap in the front wall, interior floor/ceiling/furniture, wall colliders only.
function addCabin(group, col, x, z, ry, w, d, color, roof, W, placeCol = true) {
  const face = Math.round(ry / (Math.PI / 2)) * (Math.PI / 2);
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = face;
  const T = 0.16, gap = 0.95, H = 2.5;
  const wallM = std(color, { side: THREE.DoubleSide }), dark = std('#3a2a1c', { side: THREE.DoubleSide }), glass = std('#9ec4d4', { roughness: .25, metalness: .1, side: THREE.DoubleSide });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w - .02, .06, d - .02), std('#6a5340', { side: THREE.DoubleSide }));
  floor.position.y = 0.04; g.add(floor);
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(w - .02, .08, d - .02), std('#5a4a3a', { side: THREE.DoubleSide }));
  ceil.position.y = H - 0.04; g.add(ceil);
  const wall = (lx, lz, bw, bd) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, H, bd), wallM); m.position.set(lx, H / 2, lz); g.add(m); };
  wall(0, -d / 2 + T / 2, w, T);
  wall(-w / 2 + T / 2, 0, T, d);
  wall(w / 2 - T / 2, 0, T, d);
  const wing = (w - gap) / 2;
  wall((-w / 2 + T) + wing / 2, d / 2 - T / 2, wing, T);
  wall((w / 2 - T) - wing / 2, d / 2 - T / 2, wing, T);
  // Open door, swung inward
  const door = new THREE.Mesh(new THREE.BoxGeometry(.06, 1.7, gap - .08), dark);
  door.position.set(gap / 2 + 0.02, 0.85, d / 2 - gap * 0.45); door.rotation.y = 1.15; g.add(door);
  for (const sx of [-w * 0.28, w * 0.28]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(.5, .45, .05), glass);
    win.position.set(sx, 1.55, d / 2 + .02); g.add(win);
  }
  const stoop = new THREE.Mesh(new THREE.BoxGeometry(1.3, .12, .55), std('#6a5a48'));
  stoop.position.set(0, 0.06, d / 2 + .32); g.add(stoop);
  // porch chair beside the stoop, facing out
  const pch = new THREE.Group(); pch.position.set(.95, 0, d / 2 + .55);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(.46, .06, .42), std('#6a543c')); seat.position.y = .45; pch.add(seat);
  for (const [a, b] of [[-.18, -.16], [.18, -.16], [-.18, .16], [.18, .16]]) { const lg = new THREE.Mesh(new THREE.BoxGeometry(.05, .42, .05), std('#5a4632')); lg.position.set(a, .21, b); pch.add(lg); }
  const bk = new THREE.Mesh(new THREE.BoxGeometry(.46, .47, .06), std('#6a543c')); bk.position.set(0, .715, -.18); pch.add(bk);
  g.add(pch);
  const rf = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 1.35, 4), std(roof || '#5a3a2a'));
  rf.position.y = 3.05; rf.rotation.y = Math.PI / 4; g.add(rf);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(.32, 1.1, .32), std('#8a7a6a'));
  chim.position.set(w * 0.28, 3.3, -d * 0.15); g.add(chim);
  // Simple furniture
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.15, .08, .7), std('#7a6248')); table.position.set(-0.6, 0.74, -0.15); g.add(table);
  for (const [lx, lz] of [[-1.0, -0.4], [-0.2, -0.4], [-1.0, 0.1], [-0.2, 0.1]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(.07, 0.7, .07), std('#5a4632')); leg.position.set(lx, 0.35, lz); g.add(leg);
  }
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.38, 0.85), std('#6a5850')); bed.position.set(w * 0.22, 0.28, -d * 0.18); g.add(bed);
  const pillowM = new THREE.Mesh(new THREE.BoxGeometry(.55, .1, .38), std('#c8c0ae')); pillowM.position.set(w * 0.22 + .52, 0.52, -d * 0.18); g.add(pillowM);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(.55, .4, .55), std('#8a6a40')); crate.position.set(w * 0.22, 0.28, d * 0.18); g.add(crate);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd19a' }));
  lamp.position.set(0, H - 0.22, 0); g.add(lamp);
  group.add(g);
  const inset = T / 2 + 0.02;
  if (placeCol === false) return;
  wallBox(col, x, z, face, -w / 2, w / 2, -d / 2, -d / 2 + T, 'cabin');
  wallBox(col, x, z, face, -w / 2, -w / 2 + T, -d / 2, d / 2, 'cabin');
  wallBox(col, x, z, face, w / 2 - T, w / 2, -d / 2, d / 2, 'cabin');
  wallBox(col, x, z, face, -w / 2, -gap / 2, d / 2 - T, d / 2, 'cabin');
  wallBox(col, x, z, face, gap / 2, w / 2, d / 2 - T, d / 2, 'cabin');
  const c = Math.cos(face), s = Math.sin(face);
  const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([lx, lz]) => [x + lx * c - lz * s, z + lx * s + lz * c]);
  const xs = corners.map(p => p[0]), zs = corners.map(p => p[1]);
  if (W) {
    const bd = { id: 'cabin-' + Math.round(x) + '-' + Math.round(z), kind: 'cabin', rect: { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }, cfg: { cx: x, cz: z, w, d } };
    W.buildings.push(bd);
    (W.wildMarks || (W.wildMarks = [])).push({ kind: 'cabin', x, z, w, d });
    const lx = w * 0.22, lz = -d * 0.18;
    const bx = x + lx * c - lz * s, bz = z + lx * s + lz * c;
    const sid = bd.id + ':bed';
    const plx = lx + .52, plz = lz;
    const px = x + plx * c - plz * s, pz = z + plx * s + plz * c;
    if (!byId(W, sid)) addSeat(W, { id: sid, kind: 'bed', x: bx, z: bz, ry: face, sleepRy: Math.atan2(-c, -s), pillow: { x: px, z: pz }, slots: 1, lieY: .50, reach: 1.7, b: bd.id });
    const clx = .95, clz = d / 2 + .55;
    const cx = x + clx * c + clz * s, cz = z - clx * s + clz * c;
    const cid = bd.id + ':porch';
    if (!byId(W, cid)) addSeat(W, { id: cid, kind: 'chair', x: cx, z: cz, ry: face, slots: 1, back: -.08, sitY: 0, hipY: .50, reach: 1.35, b: bd.id });
  }
}

function treeGeo() {
  const tr = new THREE.CylinderGeometry(.22, .34, 3.2, 5, 1, true); tr.translate(0, 1.6, 0);
  const cn = (r, h, y) => { const g = new THREE.ConeGeometry(r, h, 7, 1, true); g.translate(0, y, 0); return g; };
  const parts = [[tr, '#5a3f2a'], [cn(2.5, 4.2, 4.1), '#35602f'], [cn(1.9, 3.4, 6.0), '#3d6d34'], [cn(1.2, 2.6, 7.6), '#477a3b']];
  return mergeGeometries(parts.map(([g, c]) => paintGeo(g, c)));
}

function scatterTrees(group, col, spots, rnd, placeCol = true, W = null) {
  if (!spots.length) return;
  const tg = treeGeo();
  const tmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const cells = new Map();
  for (const s of spots) {
    const k = Math.floor(s[0] / 36) + ',' + Math.floor(s[1] / 36);
    (cells.get(k) || cells.set(k, []).get(k)).push(s);
  }
  const m4 = new THREE.Matrix4(), cc = new THREE.Color();
  for (const arr of cells.values()) {
    const im = new THREE.InstancedMesh(tg, tmat, arr.length);
    arr.forEach(([x, z], i) => {
      const s2 = .8 + rnd() * .85;
      const gy = W ? heightAt(W, x, z) : 0;
      m4.compose(new THREE.Vector3(x, gy, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6), new THREE.Vector3(s2, s2 * (.9 + rnd() * .4), s2));
      im.setMatrixAt(i, m4);
      cc.setScalar(.8 + rnd() * .35);
      im.setColorAt(i, cc);
      if (placeCol !== false) col.add(x - .35, x + .35, z - .35, z + .35, 'tree', true);
    });
    im.castShadow = false;
    im.computeBoundingSphere();
    group.add(im);
    if (W) trackTrees(W, im, 2.3); // AQG-98: no trees inside/against buildings
  }
}

function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// Jagged rocky peak: a tapered cone with a strongly irregular radius so the silhouette is a ridge, not a smooth green cone.
// v1.9.163 (AQG-83): hills that a road crosses get a finer cone and are carved down to the road surface, so a road never
// vanishes into a mountain or floats over a lower face (roads follow heightAt; the cone's lobes and facets did not).
let HILL_W = null;
function roadCrossesHill(p) {
  if (!HILL_W) return false;
  const R = p.r * 1.25;
  for (let dx = -R; dx <= R; dx += 3) for (let dz = -R; dz <= R; dz += 3) {
    if (dx * dx + dz * dz > R * R) continue;
    if (onAnyRoad(HILL_W, p.x + dx, p.z + dz, 1)) return true;
  }
  return false;
}
function carveHillForRoads(g, p) {
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + p.x, z = pos.getZ(i) + p.z;
    if (!onAnyRoad(HILL_W, x, z, 2.5)) continue;
    const yw = pos.getY(i) + p.h / 2;
    const yr = heightAt(HILL_W, x, z) - 0.1;
    pos.setY(i, yr - p.h / 2); // conform both ways: the road sits exactly on the hill
  }
}
function hillGeo(p) {
  const fine = roadCrossesHill(p);
  const g = new THREE.ConeGeometry(p.r, p.h, fine ? 40 : 16, fine ? 16 : 6, false);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const dirt = new THREE.Color(p.dirt || '#5a5340');
  const rock = new THREE.Color(p.rock || '#6a6560');
  const moss = new THREE.Color(p.moss || '#3f4a38');
  const pale = new THREE.Color(p.pale || '#8a8680');
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x0 = pos.getX(i), y0 = pos.getY(i), z0 = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (y0 + p.h / 2) / p.h));
    const ang = Math.atan2(z0, x0);
    const n = hash2(ang * 3.7 + p.x * 0.02, p.z * 0.02);
    const n2 = hash2(x0 * 0.21 + p.x, z0 * 0.21 + p.z);
    const n3 = hash2(ang * 8.1 + t * 5, p.x + p.z);
    // Star-like lobes plus mid-slope ledges so faces don't read as a smooth cone.
    const lobe = (p.smooth || fine) ? 1 : (0.62 + 0.55 * Math.abs(Math.sin(ang * 2.5 + p.x * 0.05)) + (n - 0.5) * 0.35);
    const flare = (p.smooth || fine) ? (1 + (n2 - 0.5) * 0.04) : (lobe * (1 - t * 0.12) + n2 * 0.12);
    let x = x0 * flare, z = z0 * flare;
    let y = y0 - (!fine && n3 > 0.7 && t > 0.25 && t < 0.8 ? p.h * 0.1 * (n3 - 0.7) : 0);
    if (t < 0.1 && !fine) { x *= 1.12; z *= 1.12; }
    if (fine) { const d = Math.hypot(x, z); y = p.h * Math.pow(Math.max(0, 1 - d / (p.r * 0.98)), 1.08) - p.h / 2; } // same profile as heightAt
    pos.setXYZ(i, x, y, z);
    const k = t < 0.08 ? moss.clone().lerp(dirt, n) : t < 0.55 ? rock.clone().lerp(dirt, n * 0.35) : rock.clone().lerp(pale, (t - 0.55) * 0.9 + n * 0.15);
    tmp.copy(k);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (fine) carveHillForRoads(g, p);
  g.computeVertexNormals();
  g.translate(p.x, p.h / 2, p.z);
  return g;
}

function mountainRidge(group, col, spine, color, rnd) {
  const parts = [];
  const rocks = [];
  for (const p of spine) {
    parts.push(hillGeo(p));
    const nRock = p.smooth ? 0 : (3 + ((p.r / 8) | 0));
    for (let i = 0; i < nRock; i++) {
      const a = (i / nRock) * Math.PI * 2 + (rnd() - .5) * 0.6;
      const d = p.r * (0.45 + rnd() * 0.55);
      const rx = p.x + Math.cos(a) * d, rz = p.z + Math.sin(a) * d;
      const rw = 1.1 + rnd() * 2.4, rh = 0.8 + rnd() * 2.0, rd = 1.0 + rnd() * 2.2;
      const rg = new THREE.BoxGeometry(rw, rh, rd);
      rg.translate(rx, rh / 2, rz);
      rocks.push(paintGeo(rg, rnd() < .5 ? '#6a6560' : '#5a5348'));
    }
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96, flatShading: true }));
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  group.add(mesh);
  for (const g of parts) { try { g.dispose(); } catch (e) { /* ignore */ } }
  if (rocks.length) {
    const rm = new THREE.Mesh(mergeGeometries(rocks), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true }));
    rm.castShadow = false; rm.receiveShadow = true; group.add(rm);
    for (const g of rocks) { try { g.dispose(); } catch (e) { /* ignore */ } }
  }
  return mesh;
}

function makeBackdrop(root) {
  // Far north silhouette, fog-free so the ridge reads from town.
  const g = new THREE.Group(); g.name = 'wilds-backdrop';
  const parts = [];
  const peaks = [
    { x: -200, z: 1480, r: 80, h: 48, shade: '#4a4840' },
    { x: -90, z: 1510, r: 95, h: 62, shade: '#3e403a' },
    { x: 30, z: 1495, r: 88, h: 56, shade: '#4a4842' },
    { x: 150, z: 1520, r: 100, h: 68, shade: '#3a3c38' },
    { x: 250, z: 1485, r: 78, h: 50, shade: '#4a483e' },
    { x: -300, z: 1470, r: 70, h: 42, shade: '#3e423c' },
    { x: 400, z: 1460, r: 72, h: 44, shade: '#4a483e' },
    { x: -400, z: 1465, r: 68, h: 40, shade: '#3e423c' },
  ];
  for (const p of peaks) {
    parts.push(hillGeo({ x: p.x, z: p.z, r: p.r, h: p.h, moss: '#3a3e36', rock: p.shade, dirt: '#4a4e44', pale: '#6a6860' }));
  }
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: true });
  const merged = mergeGeometries(parts);
  const m = new THREE.Mesh(merged, mat);
  m.frustumCulled = false;
  m.matrixAutoUpdate = false;
  m.updateMatrix();
  g.add(m);
  root.add(g);
  for (const p of parts) { try { p.dispose(); } catch (e) { /* ignore */ } }
  return g;
}

export function addWilds(W) {
  HILL_W = W;
  const { root, col } = W;
  W.zones = (W.zones || []).concat(WILDS_ZONES);
  const prevNo = W.noTree || (() => false);
  W.noTree = (x, z) => prevNo(x, z) || inRiver(x, z, 8) || inSea(x, z, 8) || onAnyRoad(W, x, z, 7) || inClearing(x, z);
  W.wildRoads = W.wildRoads || [];
  W.wilds = [];
  try { addRoadsideWelcome(W); } catch (e) { console.warn('[roadside] welcome', e); }

  const asphalt = share(std('#3c4045', { roughness: .85 }));
  const dirt = share(std('#6a5a42', { roughness: .95 }));
  const water = share(waterMaterial('river'));
  const sharedSet = new Set([asphalt, dirt, water]);
  W._wildShared = sharedSet;

  const groups = {};
  for (const zn of WILDS_ZONES) {
    const g = new THREE.Group();
    g.name = 'wilds-' + zn.id;
    g.userData.zone = zn;
    g.visible = false;
    root.add(g);
    groups[zn.id] = g;
    W.wilds.push({ id: zn.id, zone: zn, group: g, built: false, colReady: false, always: false });
  }

  function addRoad(zone, x0, x1, z0, z1, kind = 'asphalt', placeCol = true) {
    zone.add(roadPlane(x0, x1, z0, z1, kind === 'dirt' ? .03 : .025, kind === 'dirt' ? dirt : asphalt, W));
    if (placeCol) W.wildRoads.push({ x0, x1, z0, z1, dirt: kind === 'dirt' });
  }

  function seed(id) {
    return mulberry(1260 + (id === 'ridge' ? 0 : id === 'river' ? 17 : id === 'cabins' ? 31 : 53));
  }

  function scatterZoneTrees(g, zn, rr, first) {
    const spots = [];
    for (let i = 0; i < 2200 && spots.length < 280; i++) {
      const x = zn.x0 + rr() * (zn.x1 - zn.x0);
      const z = zn.z0 + rr() * (zn.z1 - zn.z0);
      if (onAnyRoad(W, x, z, 8) || inRiver(x, z, 14) || inClearing(x, z) || col.hit(x, z, 3)) continue;
      if (Math.abs(x) < 14 && (z > 170 || z < -170)) continue;
      spots.push([x, z]);
    }
    scatterTrees(g, col, spots, rr, first, W);
  }

  function buildRiver(g, first) {
    addRoad(g, TOWN.x - 4, 250, 24 - ROAD_HALF, 24 + ROAD_HALF, 'asphalt', first);
    addRoad(g, 310, 380, 24 - ROAD_HALF, 24 + ROAD_HALF, 'asphalt', first);
    const riverX = 280, halfW = 16;
    for (const [z0, z1] of [[-300, 10], [38, 300]]) {
      const w = waterPlane(halfW * 2, z1 - z0, 'river');
      w.rotation.x = -Math.PI / 2;
      w.position.set(riverX, 0.04, (z0 + z1) / 2);
      g.add(w);
    }
    const bankMat = new THREE.MeshBasicMaterial({ color: '#6a7a4a' });
    for (const sx of [-1, 1]) {
      for (const [z0, z1] of [[-300, 12], [36, 300]]) {
        const bank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, z1 - z0), bankMat);
        bank.position.set(riverX + sx * (halfW + 1.0), 0.1, (z0 + z1) / 2);
        g.add(bank);
        if (first) col.add(riverX + sx * (halfW - 0.2) - 1.2, riverX + sx * (halfW + 1.0) + 1.4, z0, z1, 'bank', true);
      }
    }
    if (first) {
      col.add(riverX - halfW + 1, riverX + halfW - 1, -300, 12, 'water', true);
      col.add(riverX - halfW + 1, riverX + halfW - 1, 36, 300, 'water', true);
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(64, 0.16, 11.5), new THREE.MeshBasicMaterial({ color: '#6a6e72' }));
    deck.position.set(riverX, 0.1, 24); g.add(deck);
    const railMat = new THREE.MeshBasicMaterial({ color: '#2e3236' });
    for (const sz of [-5.5, 5.5]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(64, 1.05, 0.14), railMat);
      rail.position.set(riverX, 0.7, 24 + sz); g.add(rail);
      if (first) col.add(riverX - 32, riverX + 32, 24 + sz - .2, 24 + sz + .2, 'rail', true);
    }
    const pierMat = new THREE.MeshBasicMaterial({ color: '#7a7e82' });
    for (const px of [-18, 0, 18]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 2.2), pierMat);
      pier.position.set(riverX + px, -0.05, 24); g.add(pier);
    }
    poleSign(g, 248, 30.5, Math.PI / 2, ['CEDAR RIVER', 'Bridge ahead'], '#1a3a48');
    poleSign(g, 312, 17.5, -Math.PI / 2, ['QUIET FALLS', '1 mi'], '#1d3b26');
    if (first) (W.wildMarks || (W.wildMarks = [])).push({ kind: 'bridge', x: 280, z: 24 }, { kind: 'river', x: 280, z: 24 });
  }

  function buildRidge(g, first) {
    const rr = seed('ridge');
    addRoad(g, -ROAD_HALF, ROAD_HALF, TOWN.z - 4, 250, 'asphalt', first);
    addRoad(g, -ROAD_HALF, ROAD_HALF, 250, 310, 'dirt', first);
    const clearRidge = (x, z, r = 0) => (Math.abs(x) < 24 + r && z > 168 && z < 322) || Math.hypot(x, z - 248) < 20 + r || Math.hypot(x, z - 300) < 18 + r;
    const spine = [];
    const push = (x, z, r, h, i) => { if (clearRidge(x, z, r * 0.45)) return; spine.push({ x, z, r, h, moss: '#3f4a38', rock: ['#6a6560', '#5a554c', '#7a7670'][i % 3], dirt: '#5a5340', pale: '#8a8680' }); };
    for (let i = 0; i < 9; i++) {
      push(-48 - i * 18 - rr() * 8, 210 + i * 16 + (rr() - .5) * 10, 12 + rr() * 9, 11 + rr() * 14, i);
      push(48 + i * 18 + rr() * 8, 214 + i * 16 + (rr() - .5) * 10, 12 + rr() * 9, 11 + rr() * 14, i + 3);
    }
    for (let i = 0; i < 6; i++) {
      push(-120 - rr() * 40, 250 + rr() * 80, 20 + rr() * 14, 16 + rr() * 18, i);
      push(120 + rr() * 40, 250 + rr() * 80, 20 + rr() * 14, 16 + rr() * 18, i + 2);
    }
    for (const q of [
      { x: -40, z: 324, r: 15, h: 17, i: 0 }, { x: 42, z: 328, r: 14, h: 16, i: 1 },
      { x: -62, z: 348, r: 18, h: 22, i: 2 }, { x: 64, z: 344, r: 17, h: 20, i: 3 },
      { x: -28, z: 360, r: 16, h: 24, i: 4 }, { x: 30, z: 358, r: 15, h: 22, i: 5 },
    ]) push(q.x, q.z, q.r, q.h, q.i);
    if (first) for (const p of spine) addHill(W, p);
    mountainRidge(g, col, spine, '#4a5c44', rr);
    if (first) {
      for (const p of spine) {
        if (p.h / (p.r || 1) > 0.55 || p.h > 16) col.add(p.x - p.r * 0.28, p.x + p.r * 0.28, p.z - p.r * 0.28, p.z + p.r * 0.28, 'peak', true);
      }
    }
    const slopeTrees = [];
    for (const p of spine) {
      for (let i = 0; i < 5 && slopeTrees.length < 80; i++) {
        const a = rr() * Math.PI * 2, d = p.r * (0.65 + rr() * 0.45);
        const tx = p.x + Math.cos(a) * d, tz = p.z + Math.sin(a) * d;
        if (clearRidge(tx, tz, 4) || col.hit(tx, tz, 2) || onAnyRoad(W, tx, tz, 8)) continue;
        slopeTrees.push([tx, tz]);
      }
    }
    if (slopeTrees.length) scatterTrees(g, col, slopeTrees, rr, first, W);
    const pad = new THREE.Mesh(new THREE.CircleGeometry(8, 16), dirt);
    pad.rotation.x = -Math.PI / 2; pad.position.set(0, 0.04, 248); g.add(pad);
    poleSign(g, 8, 236, Math.PI, ['PINE RIDGE', 'Trailhead'], '#2a3a28');
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, .12, 6, 16), std('#4a3a32'));
    ring.rotation.x = Math.PI / 2; ring.position.set(-6, 0.08, 250); g.add(ring);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.16, 6.2), std('#6a5a42'));
    deck.position.set(0, 0.1, 300); g.add(deck);
    const railM = std('#4a3a28');
    for (const [lx, lz] of [[-3.6, -2.8], [-3.6, 0], [-3.6, 2.8], [3.6, -2.8], [3.6, 0], [3.6, 2.8], [-2.4, 3.0], [0, 3.0], [2.4, 3.0]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(.12, 0.9, .12), railM); post.position.set(lx, 0.55, 300 + lz); g.add(post);
    }
    for (const [y, z0, z1, x0, x1] of [[0.78, -3.1, 3.0, -3.6, -3.6], [0.42, -3.1, 3.0, -3.6, -3.6], [0.78, -3.1, 3.0, 3.6, 3.6], [0.42, -3.1, 3.0, 3.6, 3.6], [0.78, 3.0, 3.0, -3.6, 3.6], [0.42, 3.0, 3.0, -3.6, 3.6]]) {
      const len = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)) || 0.12;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(x0 === x1 ? .08 : len, .06, z0 === z1 ? .08 : len), railM);
      rail.position.set((x0 + x1) / 2, y, 300 + (z0 + z1) / 2); g.add(rail);
    }
    poleSign(g, 6, 292, Math.PI, ['LOOKOUT', 'Pine Ridge'], '#2a3a28');
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(.14, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd19a' }));
    lantern.position.set(0, 1.35, 299.2); g.add(lantern);
    const post = new THREE.Mesh(new THREE.BoxGeometry(.08, 1.2, .08), railM); post.position.set(0, 0.7, 299.2); g.add(post);
    if (first) (W.wildMarks || (W.wildMarks = [])).push({ kind: 'trailhead', x: 0, z: 248 }, { kind: 'lookout', x: 0, z: 300 });
  }

  function buildCabins(g, first) {
    addRoad(g, -380, -TOWN.x + 4, 24 - ROAD_HALF, 24 + ROAD_HALF, 'dirt', first);
    const spots = [
      { x: -272, z: 36, ry: Math.PI / 2, w: 8, d: 7, c: '#8a6a48' },
      { x: -298, z: 8, ry: 0, w: 7.5, d: 6.5, c: '#6a4a32' },
      { x: -286, z: -28, ry: -0.3, w: 9, d: 7, c: '#7a5a3a' },
      { x: -318, z: 32, ry: 1.2, w: 6.5, d: 6, c: '#5a4630' },
      { x: -254, z: -8, ry: Math.PI, w: 8, d: 6.5, c: '#745038' },
    ];
    for (const s of spots) addCabin(g, col, s.x, s.z, s.ry, s.w, s.d, s.c, null, first ? W : null, first);
    addRoad(g, -310, -250, 6, 14, 'dirt', first);
    poleSign(g, -230, 30.5, Math.PI / 2, ["HUNTER CABINS", 'Keep out'], '#3a2a1c');
    for (let i = 0; i < 8; i++) {
      const x = -330 + i * 8, z = 50;
      const post = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.0, .12), std('#5a4a32'));
      post.position.set(x, 0.5, z); g.add(post);
      if (i < 7) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(8, .08, .08), std('#6a5a3c'));
        rail.position.set(x + 4, 0.7, z); g.add(rail);
      }
    }
  }

  function buildSouth(g, first) {
    addRoad(g, -ROAD_HALF, ROAD_HALF, -250, -TOWN.z + 4, 'asphalt', first);
    addRoad(g, -ROAD_HALF, ROAD_HALF, -330, -250, 'dirt', first);
    addCabin(g, col, -18, -280, 0, 8, 7, '#6e5238', null, first ? W : null, first);
    addCabin(g, col, 22, -305, 0, 7, 6.5, '#5a4630', null, first ? W : null, first);
    poleSign(g, 8, -210, Math.PI, ['SOUTH WOODS', 'Logging road'], '#2a3a28');
  }

  const firstOf = (id) => { const w = W.wilds.find(z => z.id === id); return !!(w && !w.colReady); };
  const ring3 = addRing3(W, { groups, addRoad, firstOf, seed, scatterTrees, mountainRidge, addCabin, asphalt, dirt });
  const islands = addIslands(W, { groups, addRoad, firstOf, seed, scatterTrees, mountainRidge, addCabin, asphalt, dirt });

  function buildZone(w) {
    if (!w || w.built) return;
    const g = w.group, first = !w.colReady;
    if (w.id === 'river') buildRiver(g, first);
    else if (w.id === 'ridge') buildRidge(g, first);
    else if (w.id === 'cabins') buildCabins(g, first);
    else if (w.id === 'southwoods') buildSouth(g, first);
    else if (ring3 && ring3[w.id]) ring3[w.id](g, first);
    else if (islands && islands[w.id]) islands[w.id](g, first);
    try { addRoadside(W, g, w.zone, first, { onAnyRoad, inRiver, inSea, inClearing, heightAt }); } catch (e) { console.warn('[roadside]', w.id, e); } // AQG-84 Maine roadside dressing
    if (!(islands && islands[w.id])) scatterZoneTrees(g, w.zone, seed(w.id), first);
    w.built = true;
    w.colReady = true;
    if (g) g.visible = true;
    try { if (W.grassScan && g) W.grassScan(g); } catch (e) { /* grass */ }
  }

  function disposeZone(w) {
    if (!w || !w.built || !w.group) return;
    try { if (W.grassUnscan) W.grassUnscan(w.group); } catch (e) { /* grass */ }
    clearGroup(w.group, sharedSet);
    w.built = false;
    w.group.visible = false;
  }

  W.buildWildZone = (id) => { const w = W.wilds.find(z => z.id === id); if (w) buildZone(w); };
  W.disposeWildZone = (id) => { const w = W.wilds.find(z => z.id === id); if (w) disposeZone(w); };
  W.disposeWilds = () => { for (const w of W.wilds) disposeZone(w); };

  makeBackdrop(root);
  W.streamWilds = (x, z, r = STREAM_R) => streamWilds(W, x, z, r);
  streamWilds(W, 0, 0, streamRadius());
  return W;
}

function inRiver(x, z, pad = 0) {
  return x > 280 - 16 - pad && x < 280 + 16 + pad && !(z > 12 && z < 36);
}
function inClearing(x, z) {
  // cabin pads and trailhead
  if (Math.hypot(x + 280, z - 10) < 42) return true;
  if (Math.hypot(x, z - 248) < 16) return true;
  if (Math.hypot(x, z + 290) < 22) return true;
  if (Math.hypot(x - 496, z - 430) < 28) return true;
  if (Math.hypot(x - 650, z - 24) < 22) return true;
  if (Math.hypot(x + 640, z - 18) < 28) return true;
  if (Math.hypot(x, z + 500) < 26) return true;
  if (Math.hypot(x + 520, z + 450) < 28) return true;
  if (Math.hypot(x, z - 530) < 22) return true;
  for (const s of GAS_STATIONS) if (Math.hypot(x - s.x, z - s.z) < 22) return true;
  return false;
}
function onWildRoad(x, z, pad = 6) {
  // east-west at z=24 (town edge to river / cabins)
  if (Math.abs(z - 24) < pad && (x > 200 || x < -200)) return true;
  // north-south at x=0 into ridge / south woods
  if (Math.abs(x) < pad && (z > 170 || z < -170)) return true;
  // cabin spur
  if (z > 4 && z < 16 && x > -314 && x < -246) return true;
  return false;
}

function onAnyRoad(W, x, z, pad = 6) {
  if (onWildRoad(x, z, pad)) return true;
  for (const rd of (W.wildRoads || [])) {
    if (x >= rd.x0 - pad && x <= rd.x1 + pad && z >= rd.z0 - pad && z <= rd.z1 + pad) return true;
  }
  return false;
}

export function streamWilds(W, x, z, r = STREAM_R) {
  if (!W || !W.wilds) return;
  for (const w of W.wilds) {
    const zn = w.zone;
    const cx = (zn.x0 + zn.x1) / 2, cz = (zn.z0 + zn.z1) / 2;
    const hx = (zn.x1 - zn.x0) / 2, hz = (zn.z1 - zn.z0) / 2;
    const dx = Math.max(Math.abs(x - cx) - hx, 0), dz = Math.max(Math.abs(z - cz) - hz, 0);
    const near = (dx * dx + dz * dz) < r * r;
    if (near) {
      if (!w.built && typeof W.buildWildZone === 'function') W.buildWildZone(w.id);
      if (w.group) w.group.visible = true;
    } else if (w.built && typeof W.disposeWildZone === 'function') {
      W.disposeWildZone(w.id);
    } else if (w.group) {
      w.group.visible = false;
    }
  }
}

export { inRiver, onWildRoad, inClearing, heightAt, slopeBlocked, onAnyRoad, inSea };
