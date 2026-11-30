// Quiet Falls wilds (v1.9.126): the world beyond the original 424 x 352 m town.
// North: Pine Ridge foothills and mountains. East: Cedar River and a two-lane bridge.
// West: Hunter Cabins. South: South Woods. Core lots and co-op mission spots stay put.
// Zone streaming hides far wilderness groups (the town itself stays loaded).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry, signTex } from './kit.js';

// Must match map.js TOWN (original Quiet Falls extent). Do not import map.js — that would cycle.
const TOWN = { x: 212, z: 176 };

export const STREAM_R = 220;

export const WILDS_ZONES = [
  { id: 'ridge', name: 'Pine Ridge', x0: -220, x1: 220, z0: 190, z1: 370, fill: '#6b7a5a' },
  { id: 'river', name: 'Cedar River', x0: 230, x1: 390, z0: -300, z1: 300, fill: '#4a7a8a' },
  { id: 'cabins', name: 'Hunter Cabins', x0: -390, x1: -220, z0: -90, z1: 90, fill: '#7a6248' },
  { id: 'southwoods', name: 'South Woods', x0: -180, x1: 180, z0: -370, z1: -190, fill: '#4f6a45' },
];

export const WILDS_CARS = [
  { id: 'w1', m: 'truck', x: -278, z: 22.2, ry: Math.PI / 2, fuel: .4, lock: 0, tint: '#5a4632' },
  { id: 'w2', m: 'suv', x: 236, z: 28.6, ry: 0, fuel: .55, lock: 1, tint: '#3d5a73' },
  { id: 'w3', m: 'sedan', x: 8, z: 200.4, ry: Math.PI / 2, fuel: .3, lock: 0, tint: '#8a3b34' },
];

const ROAD_HALF = 5;

function std(c, extra = {}) {
  return new THREE.MeshStandardMaterial({ color: c, roughness: extra.roughness ?? .92, metalness: extra.metalness ?? 0, vertexColors: !!extra.vc, ...extra });
}

function paintGeo(g, color) {
  const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g.index ? g.toNonIndexed() : g;
}

function roadPlane(x0, x1, z0, z1, y, mat) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / 8, uv.getY(i) * (z1 - z0) / 8);
  const m = new THREE.Mesh(g, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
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
function addCabin(group, col, x, z, ry, w, d, color, roof, W) {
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
  const crate = new THREE.Mesh(new THREE.BoxGeometry(.55, .4, .55), std('#8a6a40')); crate.position.set(w * 0.22, 0.28, d * 0.18); g.add(crate);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd19a' }));
  lamp.position.set(0, H - 0.22, 0); g.add(lamp);
  group.add(g);
  const inset = T / 2 + 0.02;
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
  }
}

function treeGeo() {
  const tr = new THREE.CylinderGeometry(.22, .34, 3.2, 5, 1, true); tr.translate(0, 1.6, 0);
  const cn = (r, h, y) => { const g = new THREE.ConeGeometry(r, h, 7, 1, true); g.translate(0, y, 0); return g; };
  const parts = [[tr, '#5a3f2a'], [cn(2.5, 4.2, 4.1), '#35602f'], [cn(1.9, 3.4, 6.0), '#3d6d34'], [cn(1.2, 2.6, 7.6), '#477a3b']];
  return mergeGeometries(parts.map(([g, c]) => paintGeo(g, c)));
}

function scatterTrees(group, col, spots, rnd) {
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
      m4.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6), new THREE.Vector3(s2, s2 * (.9 + rnd() * .4), s2));
      im.setMatrixAt(i, m4);
      cc.setScalar(.8 + rnd() * .35);
      im.setColorAt(i, cc);
      col.add(x - .35, x + .35, z - .35, z + .35, 'tree', true);
    });
    im.castShadow = false;
    im.computeBoundingSphere();
    group.add(im);
  }
}

function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// Jagged rocky peak: a tapered cone with a strongly irregular radius so the silhouette is a ridge, not a smooth green cone.
function hillGeo(p) {
  const g = new THREE.ConeGeometry(p.r, p.h, 16, 6, false);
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
    const lobe = 0.62 + 0.55 * Math.abs(Math.sin(ang * 2.5 + p.x * 0.05)) + (n - 0.5) * 0.35;
    const flare = lobe * (1 - t * 0.12) + n2 * 0.12;
    let x = x0 * flare, z = z0 * flare;
    let y = y0 - (n3 > 0.7 && t > 0.25 && t < 0.8 ? p.h * 0.1 * (n3 - 0.7) : 0);
    if (t < 0.1) { x *= 1.12; z *= 1.12; }
    pos.setXYZ(i, x, y, z);
    const k = t < 0.08 ? moss.clone().lerp(dirt, n) : t < 0.55 ? rock.clone().lerp(dirt, n * 0.35) : rock.clone().lerp(pale, (t - 0.55) * 0.9 + n * 0.15);
    tmp.copy(k);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.translate(p.x, p.h / 2, p.z);
  return g;
}

function mountainRidge(group, col, spine, color, rnd) {
  const parts = [];
  const rocks = [];
  for (const p of spine) {
    parts.push(hillGeo(p));
    const nRock = 3 + ((p.r / 8) | 0);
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
  if (rocks.length) {
    const rm = new THREE.Mesh(mergeGeometries(rocks), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true }));
    rm.castShadow = false; rm.receiveShadow = true; group.add(rm);
  }
  return mesh;
}

function makeBackdrop(root) {
  // Far north silhouette, fog-free so the ridge reads from town.
  const g = new THREE.Group(); g.name = 'wilds-backdrop';
  const parts = [];
  const peaks = [
    { x: -200, z: 520, r: 80, h: 48, shade: '#4a4840' },
    { x: -90, z: 545, r: 95, h: 62, shade: '#3e403a' },
    { x: 30, z: 535, r: 88, h: 56, shade: '#4a4842' },
    { x: 150, z: 550, r: 100, h: 68, shade: '#3a3c38' },
    { x: 250, z: 525, r: 78, h: 50, shade: '#4a483e' },
    { x: -300, z: 510, r: 70, h: 42, shade: '#3e423c' },
  ];
  for (const p of peaks) {
    parts.push(hillGeo({ x: p.x, z: p.z, r: p.r, h: p.h, moss: '#3a3e36', rock: p.shade, dirt: '#4a4e44', pale: '#6a6860' }));
  }
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: true });
  const m = new THREE.Mesh(mergeGeometries(parts), mat);
  m.frustumCulled = false;
  m.matrixAutoUpdate = false;
  m.updateMatrix();
  g.add(m);
  root.add(g);
  return g;
}

export function addWilds(W) {
  const { root, col, rnd } = W;
  const rr = mulberry(1260);
  W.zones = (W.zones || []).concat(WILDS_ZONES);
  const prevNo = W.noTree || (() => false);
  const inZone = (x, z, pad = 0) => WILDS_ZONES.some(v => x > v.x0 - pad && x < v.x1 + pad && z > v.z0 - pad && z < v.z1 + pad);
  // Keep town tree scatter off the new roads, river, and cabin clearings.
  W.noTree = (x, z) => prevNo(x, z) || inRiver(x, z, 8) || onWildRoad(x, z, 7) || inClearing(x, z);
  W.wildRoads = [];
  W.wilds = [];

  const asphalt = std('#3c4045', { roughness: .85 });
  const dirt = std('#6a5a42', { roughness: .95 });
  const water = new THREE.MeshBasicMaterial({ color: '#3a88a0', transparent: true, opacity: .92, side: THREE.DoubleSide, depthWrite: false });

  function addRoad(zone, x0, x1, z0, z1, kind = 'asphalt') {
    zone.add(roadPlane(x0, x1, z0, z1, kind === 'dirt' ? .03 : .025, kind === 'dirt' ? dirt : asphalt));
    W.wildRoads.push({ x0, x1, z0, z1, dirt: kind === 'dirt' });
  }

  const groups = {};
  for (const zn of WILDS_ZONES) {
    const g = new THREE.Group();
    g.name = 'wilds-' + zn.id;
    g.userData.zone = zn;
    root.add(g);
    groups[zn.id] = g;
    W.wilds.push({ id: zn.id, zone: zn, group: g, always: zn.id === 'ridge' || zn.id === 'cabins' });
  }

  // ----- roads out of town -----
  // East: extend the z=24 arterial to the river and over the bridge.
  addRoad(groups.river, TOWN.x - 4, 250, 24 - ROAD_HALF, 24 + ROAD_HALF);
  addRoad(groups.river, 310, 380, 24 - ROAD_HALF, 24 + ROAD_HALF);
  // West: dirt then asphalt to the cabins along z=24.
  addRoad(groups.cabins, -380, -TOWN.x + 4, 24 - ROAD_HALF, 24 + ROAD_HALF, 'dirt');
  // North: from Main Street (z=136) out to the ridge trailhead.
  addRoad(groups.ridge, -ROAD_HALF, ROAD_HALF, TOWN.z - 4, 250);
  addRoad(groups.ridge, -ROAD_HALF, ROAD_HALF, 250, 310, 'dirt');
  // South: out of the z=-136 ring into the woods.
  addRoad(groups.southwoods, -ROAD_HALF, ROAD_HALF, -250, -TOWN.z + 4);
  addRoad(groups.southwoods, -ROAD_HALF, ROAD_HALF, -330, -250, 'dirt');

  // ----- Cedar River + bridge -----
  {
    const g = groups.river;
    const riverX = 280, halfW = 16;
    // Water in two spans, leaving a gap under the bridge.
    for (const [z0, z1] of [[-300, 10], [38, 300]]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2, z1 - z0), water);
      w.rotation.x = -Math.PI / 2;
      w.position.set(riverX, 0.04, (z0 + z1) / 2);
      w.receiveShadow = true;
      g.add(w);
    }
    // Low grassy banks, gap at the bridge. Basic materials stay visible on software GL.
    const bankMat = new THREE.MeshBasicMaterial({ color: '#6a7a4a' });
    for (const sx of [-1, 1]) {
      for (const [z0, z1] of [[-300, 12], [36, 300]]) {
        const bank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, z1 - z0), bankMat);
        bank.position.set(riverX + sx * (halfW + 1.0), 0.1, (z0 + z1) / 2);
        g.add(bank);
        col.add(riverX + sx * (halfW - 0.2) - 1.2, riverX + sx * (halfW + 1.0) + 1.4, z0, z1, 'bank', true);
      }
    }
    // Shallow water collider (you have to use the bridge), gap 12..36.
    col.add(riverX - halfW + 1, riverX + halfW - 1, -300, 12, 'water', true);
    col.add(riverX - halfW + 1, riverX + halfW - 1, 36, 300, 'water', true);

    // Deck sits almost flush with the road so cars don't need a heightfield.
    const deck = new THREE.Mesh(new THREE.BoxGeometry(64, 0.16, 11.5), new THREE.MeshBasicMaterial({ color: '#6a6e72' }));
    deck.position.set(riverX, 0.1, 24); g.add(deck);
    const railMat = new THREE.MeshBasicMaterial({ color: '#2e3236' });
    for (const sz of [-5.5, 5.5]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(64, 1.05, 0.14), railMat);
      rail.position.set(riverX, 0.7, 24 + sz); g.add(rail);
      col.add(riverX - 32, riverX + 32, 24 + sz - .2, 24 + sz + .2, 'rail', true);
    }
    const pierMat = new THREE.MeshBasicMaterial({ color: '#7a7e82' });
    for (const px of [-18, 0, 18]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 2.2), pierMat);
      pier.position.set(riverX + px, -0.05, 24); g.add(pier);
    }
        poleSign(g, 248, 30.5, Math.PI / 2, ['CEDAR RIVER', 'Bridge ahead'], '#1a3a48');
    poleSign(g, 312, 17.5, -Math.PI / 2, ['QUIET FALLS', '2 km'], '#1d3b26');
    (W.wildMarks || (W.wildMarks = [])).push({ kind: 'bridge', x: 280, z: 24 }, { kind: 'river', x: 280, z: 24 });
  }

  // ----- Pine Ridge foothills -----
  {
    const g = groups.ridge;
    const clearRidge = (x, z, r = 0) => (Math.abs(x) < 24 + r && z > 168 && z < 322) || Math.hypot(x, z - 248) < 20 + r || Math.hypot(x, z - 300) < 18 + r;
    const spine = [];
    const push = (x, z, r, h, i) => { if (clearRidge(x, z, r * 0.45)) return; spine.push({ x, z, r, h, moss: '#3f4a38', rock: ['#6a6560', '#5a554c', '#7a7670'][i % 3], dirt: '#5a5340', pale: '#8a8680' }); };
    // Two rocky flanks along the north road, leaving a valley for the trail and lookout.
    for (let i = 0; i < 9; i++) {
      push(-48 - i * 18 - rr() * 8, 210 + i * 16 + (rr() - .5) * 10, 12 + rr() * 9, 11 + rr() * 14, i);
      push(48 + i * 18 + rr() * 8, 214 + i * 16 + (rr() - .5) * 10, 12 + rr() * 9, 11 + rr() * 14, i + 3);
    }
    for (let i = 0; i < 6; i++) {
      push(-120 - rr() * 40, 250 + rr() * 80, 20 + rr() * 14, 16 + rr() * 18, i);
      push(120 + rr() * 40, 250 + rr() * 80, 20 + rr() * 14, 16 + rr() * 18, i + 2);
    }
    // Closer rocky outcrops just north of the lookout, with rocks and slope trees.
    for (const q of [
      { x: -40, z: 324, r: 15, h: 17, i: 0 }, { x: 42, z: 328, r: 14, h: 16, i: 1 },
      { x: -62, z: 348, r: 18, h: 22, i: 2 }, { x: 64, z: 344, r: 17, h: 20, i: 3 },
      { x: -28, z: 360, r: 16, h: 24, i: 4 }, { x: 30, z: 358, r: 15, h: 22, i: 5 },
    ]) push(q.x, q.z, q.r, q.h, q.i);
    mountainRidge(g, col, spine, '#4a5c44', rr);
    for (const p of spine) {
      if (p.h > 16) col.add(p.x - p.r * 0.28, p.x + p.r * 0.28, p.z - p.r * 0.28, p.z + p.r * 0.28, 'peak', true);
    }
    // Trees on the lower slopes, kept off the road and pads
    const slopeTrees = [];
    for (const p of spine) {
      for (let i = 0; i < 5 && slopeTrees.length < 80; i++) {
        const a = rr() * Math.PI * 2, d = p.r * (0.65 + rr() * 0.45);
        const tx = p.x + Math.cos(a) * d, tz = p.z + Math.sin(a) * d;
        if (clearRidge(tx, tz, 4) || col.hit(tx, tz, 2) || onWildRoad(tx, tz, 8)) continue;
        slopeTrees.push([tx, tz]);
      }
    }
    if (slopeTrees.length) scatterTrees(g, col, slopeTrees, rr);
    // Trailhead pullout and a fire ring
    const pad = new THREE.Mesh(new THREE.CircleGeometry(8, 16), dirt);
    pad.rotation.x = -Math.PI / 2; pad.position.set(0, 0.04, 248); g.add(pad);
    poleSign(g, 8, 236, Math.PI, ['PINE RIDGE', 'Trailhead'], '#2a3a28');
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, .12, 6, 16), std('#4a3a32'));
    ring.rotation.x = Math.PI / 2; ring.position.set(-6, 0.08, 250); g.add(ring);
    // Lookout: a low wooden deck and rail at the end of the dirt road, ridges on both sides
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
    (W.wildMarks || (W.wildMarks = [])).push({ kind: 'trailhead', x: 0, z: 248 }, { kind: 'lookout', x: 0, z: 300 });
  }

  // ----- Hunter Cabins -----
  {
    const g = groups.cabins;
    const spots = [
      { x: -272, z: 36, ry: Math.PI / 2, w: 8, d: 7, c: '#8a6a48' },
      { x: -298, z: 8, ry: 0, w: 7.5, d: 6.5, c: '#6a4a32' },
      { x: -286, z: -28, ry: -0.3, w: 9, d: 7, c: '#7a5a3a' },
      { x: -318, z: 32, ry: 1.2, w: 6.5, d: 6, c: '#5a4630' },
      { x: -254, z: -8, ry: Math.PI, w: 8, d: 6.5, c: '#745038' },
    ];
    for (const s of spots) addCabin(g, col, s.x, s.z, s.ry, s.w, s.d, s.c, null, W);
    // A short dirt spur off the main west road to the cluster
    addRoad(g, -310, -250, 6, 14, 'dirt');
    poleSign(g, -230, 30.5, Math.PI / 2, ["HUNTER CABINS", 'Keep out'], '#3a2a1c');
    // Split-rail fence bits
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

  // ----- South Woods (cabin + stand of trees) -----
  {
    const g = groups.southwoods;
    addCabin(g, col, -18, -280, 0, 8, 7, '#6e5238', null, W);
    addCabin(g, col, 22, -305, 0, 7, 6.5, '#5a4630', null, W);
    poleSign(g, 8, -210, Math.PI, ['SOUTH WOODS', 'Logging road'], '#2a3a28');
  }

  // Trees in each wild zone (skip roads, river, cabin pads)
  for (const zn of WILDS_ZONES) {
    const g = groups[zn.id];
    const spots = [];
    for (let i = 0; i < 2200 && spots.length < 280; i++) {
      const x = zn.x0 + rr() * (zn.x1 - zn.x0);
      const z = zn.z0 + rr() * (zn.z1 - zn.z0);
      if (onWildRoad(x, z, 8) || inRiver(x, z, 14) || inClearing(x, z) || col.hit(x, z, 3)) continue;
      if (Math.abs(x) < 14 && (z > 170 || z < -170)) continue; // keep the north/south roads clear
      spots.push([x, z]);
    }
    scatterTrees(g, col, spots, rr);
  }

  makeBackdrop(root);
  W.streamWilds = (x, z, r = STREAM_R) => streamWilds(W, x, z, r);
  streamWilds(W, 0, 0, STREAM_R);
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

export function streamWilds(W, x, z, r = STREAM_R) {
  if (!W || !W.wilds) return;
  for (const w of W.wilds) {
    const zn = w.zone;
    const cx = (zn.x0 + zn.x1) / 2, cz = (zn.z0 + zn.z1) / 2;
    const hx = (zn.x1 - zn.x0) / 2, hz = (zn.z1 - zn.z0) / 2;
    const dx = Math.max(Math.abs(x - cx) - hx, 0), dz = Math.max(Math.abs(z - cz) - hz, 0);
    const vis = !!w.always || (dx * dx + dz * dz) < r * r;
    if (w.group) w.group.visible = vis;
  }
}

export { inRiver, onWildRoad, inClearing };
