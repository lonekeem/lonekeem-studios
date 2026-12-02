// Quiet Falls islands (v1.9.144): the country grows to about 2800 x 2440 m.
// Four islands sit across open water and are reached by drivable two-lane bridges.
// Each island is its own streamed zone (phone radius 180 m, desktop 280 m).
// Water colliders and the sea mesh stay loaded; island props stream in and out.
import { townGrassMat } from '../../game/grassTex.js';
import * as THREE from 'three';
import { signTex } from './kit.js';
import { addHill, heightAt } from './ring3.js';
import { addOutpostGas, stationsForZone } from './gas.js';
import { waterMaterial, markWater, waterPlane, setWaterShores } from '../../game/water.js';

export const MAINLAND = { x: 800, z: 760 };
export const OUTER_SEA = { x: 1400, z: 1220 }; // matches map.js BOUNDS after the island expansion

export const ISLAND_LANDS = [
  { id: 'heron', name: 'Heron Isle', x0: 1000, x1: 1360, z0: -280, z1: 280 },
  { id: 'otter', name: 'Otter Cay', x0: -1340, x1: -980, z0: -220, z1: 220 },
  { id: 'gull', name: 'Gull Rock', x0: -240, x1: 240, z0: 920, z1: 1180 },
  { id: 'cinder', name: 'Cinder Key', x0: -280, x1: 320, z0: -1180, z1: -940 },
];

// Streamed zones include the channel and a mainland approach so the bridge loads before you drive onto it.
export const ISLAND_ZONES = [
  { id: 'heron', name: 'Heron Isle', x0: 720, x1: 1400, z0: -400, z1: 400, fill: '#5a8a6a' },
  { id: 'otter', name: 'Otter Cay', x0: -1400, x1: -720, z0: -300, z1: 300, fill: '#4a6a5a' },
  { id: 'gull', name: 'Gull Rock', x0: -320, x1: 320, z0: 680, z1: 1220, fill: '#5a7a6a' },
  { id: 'cinder', name: 'Cinder Key', x0: -400, x1: 400, z0: -1220, z1: -680, fill: '#6a6a4a' },
];

export const BRIDGES = [
  { id: 'heron-bridge', label: 'Heron Bridge', x0: 800, x1: 1000, z0: 17, z1: 31, axis: 'x' },
  { id: 'otter-bridge', label: 'Otter Bridge', x0: -1000, x1: -800, z0: 17, z1: 31, axis: 'x' },
  { id: 'gull-bridge', label: 'Gull Bridge', x0: -7, x1: 7, z0: 760, z1: 920, axis: 'z' },
  { id: 'cinder-bridge', label: 'Cinder Bridge', x0: -7, x1: 7, z0: -940, z1: -760, axis: 'z' },
];

export const PLACES = [
  { id: 'town', name: 'Quiet Falls', x: 0, z: 0, group: 'mainland' },
  { id: 'ash', name: 'Ash Farm', x: 496, z: 430, group: 'mainland' },
  { id: 'rivergas', name: 'River Gas', x: 650, z: 14, group: 'mainland' },
  { id: 'pinecamp', name: 'Pine Camp', x: -640, z: 18, group: 'mainland' },
  { id: 'logging', name: 'Logging Camp', x: 0, z: -500, group: 'mainland' },
  { id: 'quarry', name: 'Granite Quarry', x: -520, z: -450, group: 'mainland' },
  { id: 'lookout', name: 'Ridge Lookout', x: 0, z: 530, group: 'mainland' },
  { id: 'northgate', name: 'North Gate', x: 0, z: 620, group: 'mainland' },
  { id: 'cabins', name: 'Hunter Cabins', x: -280, z: 10, group: 'mainland' },
  { id: 'pineridge', name: 'Pine Ridge', x: 0, z: 248, group: 'mainland' },
  { id: 'cedarriver', name: 'Cedar River', x: 280, z: 24, group: 'mainland' },
  { id: 'eastflats', name: 'East Flats', x: 470, z: -404, group: 'mainland' },
  { id: 'northwoods', name: 'North Woods', x: -470, z: 404, group: 'mainland' },
  { id: 'herondock', name: 'Heron Dock', x: 1020, z: 24, group: 'heron' },
  { id: 'saltmarket', name: 'Salt Market', x: 1180, z: 24, group: 'heron' },
  { id: 'heronlight', name: 'Heron Light', x: 1280, z: 180, group: 'heron' },
  { id: 'otterdock', name: 'Otter Dock', x: -1000, z: 24, group: 'otter' },
  { id: 'fishcamp', name: 'Fish Camp', x: -1180, z: 80, group: 'otter' },
  { id: 'gulldock', name: 'Gull Dock', x: 0, z: 940, group: 'gull' },
  { id: 'beacon', name: 'Beacon Tower', x: 80, z: 1080, group: 'gull' },
  { id: 'northpoint', name: 'North Point', x: 0, z: 1140, group: 'gull' },
  { id: 'ferry', name: 'Ferry Landing', x: 0, z: -960, group: 'cinder' },
  { id: 'works', name: 'Cinder Works', x: 80, z: -1080, group: 'cinder' },
  { id: 'marina', name: 'South Marina', x: -160, z: -1100, group: 'cinder' },
  { id: 'pinegas', name: 'Pine Gas', x: -580, z: 40, group: 'gas' },
  { id: 'southgas', name: 'South Gas', x: 40, z: -436, group: 'gas' },
  { id: 'ridgegas', name: 'Ridge Gas', x: 120, z: 436, group: 'gas' },
  { id: 'quarrygas', name: 'Quarry Gas', x: -460, z: -436, group: 'gas' },
  { id: 'woodsgas', name: 'Woods Gas', x: -480, z: 436, group: 'gas' },
  { id: 'herongas', name: 'Heron Gas', x: 1100, z: 40, group: 'gas' },
  { id: 'ottergas', name: 'Otter Gas', x: -1100, z: 40, group: 'gas' },
  { id: 'gullgas', name: 'Gull Gas', x: 24, z: 980, group: 'gas' },
  { id: 'cindergas', name: 'Cinder Gas', x: 24, z: -1000, group: 'gas' },
];

export const ISLAND_CARS = [
  { id: 'i1', m: 'truck', x: 1036, z: 18.6, ry: Math.PI / 2, fuel: .45, lock: 0, tint: '#5a6a48' },
  { id: 'i2', m: 'sedan', x: 1188, z: 30.2, ry: -Math.PI / 2, fuel: .3, lock: 1, tint: '#7a5340' },
  { id: 'i3', m: 'suv', x: -1012, z: 30.4, ry: -Math.PI / 2, fuel: .5, lock: 0, tint: '#3d4a63' },
  { id: 'i4', m: 'van', x: 16, z: 948, ry: 0, fuel: .25, lock: 1, tint: '#8a7a60' },
  { id: 'i5', m: 'truck', x: -16, z: -968, ry: Math.PI, fuel: .4, lock: 0, tint: '#6a4a2e' },
];

const RH = 5;

// Paved loops and dirt spurs on each island, plus the four bridges and short mainland approaches.
export const ISLAND_ROADS = [
  { kind: 'asphalt', segs: [
    // east approach + Heron Bridge + island spine and loop
    [700, 800, 24 - RH, 24 + RH],
    [800, 1000, 24 - RH, 24 + RH],
    [1000, 1320, 24 - RH, 24 + RH],
    [1180 - RH, 1180 + RH, -200, 200],
    [1040, 1320, 160 - RH, 160 + RH],
    [1040, 1320, -160 - RH, -160 + RH],
    // west approach + Otter Bridge + island roads
    [-800, -700, 24 - RH, 24 + RH],
    [-1000, -800, 24 - RH, 24 + RH],
    [-1280, -1000, 24 - RH, 24 + RH],
    [-1180 - RH, -1180 + RH, -80, 140],
    [-1280, -1080, 80 - RH, 80 + RH],
    // north approach + Gull Bridge + island roads
    [-RH, RH, 620, 760],
    [-RH, RH, 760, 920],
    [-RH, RH, 920, 1160],
    [-180, 180, 1080 - RH, 1080 + RH],
    [-180, 180, 1140 - RH, 1140 + RH],
    // south approach + Cinder Bridge + island roads
    [-RH, RH, -760, -620],
    [-RH, RH, -940, -760],
    [-RH, RH, -1140, -940],
    [-200, 200, -1080 - RH, -1080 + RH],
    [-200, 40, -1100 - 4, -1100 + 4],
  ] },
  { kind: 'dirt', segs: [
    // Heron Light switchback
    [1180, 1240, 160 - 4, 160 + 4],
    [1240 - 4, 1240 + 4, 160, 200],
    [1240, 1280, 200 - 4, 200 + 4],
    [1280 - 4, 1280 + 4, 160, 200],
    // Otter woods loop
    [-1280, -1180, -80 - 4, -80 + 4],
    [-1280 - 4, -1280 + 4, -80, 24],
    // Gull Beacon spur
    [0, 80, 1080 - 4, 1080 + 4],
    [80 - 4, 80 + 4, 1080, 1120],
    // Cinder marina / works dirt
    [-160 - 4, -160 + 4, -1140, -1080],
    [80 - 4, 80 + 4, -1140, -1080],
  ] },
];

export function roadLengthM(segs) {
  let n = 0;
  for (const [x0, x1, z0, z1] of segs) n += Math.max(x1 - x0, z1 - z0);
  return n;
}

function subtractOne(rect, cut) {
  const [x0, x1, z0, z1] = rect;
  const [cx0, cx1, cz0, cz1] = cut;
  const ix0 = Math.max(x0, cx0), ix1 = Math.min(x1, cx1), iz0 = Math.max(z0, cz0), iz1 = Math.min(z1, cz1);
  if (ix1 - ix0 < 1 || iz1 - iz0 < 1) return [rect];
  const out = [];
  if (iz0 - z0 > 1) out.push([x0, x1, z0, iz0]);
  if (z1 - iz1 > 1) out.push([x0, x1, iz1, z1]);
  if (ix0 - x0 > 1) out.push([x0, ix0, iz0, iz1]);
  if (x1 - ix1 > 1) out.push([ix1, x1, iz0, iz1]);
  return out;
}

function subtractAll(rects, cuts) {
  let cur = rects.slice();
  for (const c of cuts) {
    const next = [];
    for (const r of cur) next.push(...subtractOne(r, c));
    cur = next;
  }
  return cur;
}

function landCuts() {
  const cuts = [
    [-MAINLAND.x, MAINLAND.x, -MAINLAND.z, MAINLAND.z],
    ...ISLAND_LANDS.map(l => [l.x0, l.x1, l.z0, l.z1]),
    ...BRIDGES.map(b => [b.x0, b.x1, b.z0, b.z1]),
  ];
  return cuts;
}

export function waterRects() {
  const world = [[-OUTER_SEA.x, OUTER_SEA.x, -OUTER_SEA.z, OUTER_SEA.z]];
  return subtractAll(world, landCuts());
}

export function onBridge(x, z, pad = 0) {
  return BRIDGES.some(b => x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad);
}

export function onIslandLand(x, z, pad = 0) {
  return ISLAND_LANDS.some(l => x >= l.x0 - pad && x <= l.x1 + pad && z >= l.z0 - pad && z <= l.z1 + pad);
}

export function onMainland(x, z, pad = 0) {
  return x >= -MAINLAND.x - pad && x <= MAINLAND.x + pad && z >= -MAINLAND.z - pad && z <= MAINLAND.z + pad;
}

export function inSea(x, z, pad = 0) {
  if (onBridge(x, z, 1) || onIslandLand(x, z, pad) || onMainland(x, z, pad)) return false;
  return Math.abs(x) <= OUTER_SEA.x + pad && Math.abs(z) <= OUTER_SEA.z + pad;
}

function std(c, extra = {}) {
  return new THREE.MeshStandardMaterial({ color: c, roughness: extra.roughness ?? .92, metalness: extra.metalness ?? 0, vertexColors: !!extra.vc, ...extra });
}

function box(group, w, h, d, x, y, z, color) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(color));
  m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = true; group.add(m); return m;
}

function poleSign(group, x, z, ry, lines, bg = '#1d3b26', y = 0) {
  const pole = new THREE.Mesh(new THREE.BoxGeometry(.1, 2.5, .1), std('#2a2d33'));
  pole.position.set(x, y + 1.25, z); group.add(pole);
  const t = signTex(lines, bg, '#e8efe4', 512, 160);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, .88), new THREE.MeshBasicMaterial({ map: t }));
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.9, .95, .08), new THREE.MeshBasicMaterial({ color: bg }));
  const g = new THREE.Group(); g.position.set(x, y + 2.9, z); g.rotation.y = ry; g.add(back); m.position.z = .05; g.add(m); group.add(g);
}

function clipRect(x0, x1, z0, z1, cx0, cx1, cz0, cz1) {
  const a = Math.max(x0, cx0), b = Math.min(x1, cx1), c = Math.max(z0, cz0), d = Math.min(z1, cz1);
  if (b - a < 1 || d - c < 1) return null;
  return [a, b, c, d];
}

function landPlane(group, land, mat) {
  const g = new THREE.PlaneGeometry(land.x1 - land.x0, land.z1 - land.z0);
  const uv = g.attributes.uv;
  const sx = (land.x1 - land.x0) / 12, sz = (land.z1 - land.z0) / 12;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sz);
  const m = new THREE.Mesh(g, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set((land.x0 + land.x1) / 2, 0.01, (land.z0 + land.z1) / 2);
  m.receiveShadow = true; m.userData.grassSurface = true;
  group.add(m);
}

function buildBridge(group, col, b, first, mat) {
  const sx = b.x1 - b.x0, sz = b.z1 - b.z0;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.18, sz), mat);
  deck.position.set((b.x0 + b.x1) / 2, 0.12, (b.z0 + b.z1) / 2);
  group.add(deck);
  const railMat = new THREE.MeshBasicMaterial({ color: '#2e3236' });
  if (b.axis === 'x') {
    for (const z of [b.z0, b.z1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(sx, 1.05, 0.16), railMat);
      rail.position.set((b.x0 + b.x1) / 2, 0.7, z);
      group.add(rail);
      if (first) col.add(b.x0, b.x1, z - 0.25, z + 0.25, 'rail', true);
    }
    const pierMat = new THREE.MeshBasicMaterial({ color: '#7a7e82' });
    const midZ = (b.z0 + b.z1) / 2;
    for (let t = 0.15; t <= 0.85; t += 0.23) {
      const px = b.x0 + sx * t;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 2.4), pierMat);
      pier.position.set(px, -0.2, midZ); group.add(pier);
    }
  } else {
    for (const x of [b.x0, b.x1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.05, sz), railMat);
      rail.position.set(x, 0.7, (b.z0 + b.z1) / 2);
      group.add(rail);
      if (first) col.add(x - 0.25, x + 0.25, b.z0, b.z1, 'rail', true);
    }
    const pierMat = new THREE.MeshBasicMaterial({ color: '#7a7e82' });
    const midX = (b.x0 + b.x1) / 2;
    for (let t = 0.15; t <= 0.85; t += 0.23) {
      const pz = b.z0 + sz * t;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 1.6), pierMat);
      pier.position.set(midX, -0.2, pz); group.add(pier);
    }
  }
}

// Horizontal red / white bands for a cartoon lighthouse shaft. Shared so zone rebuilds reuse the texture.
let _lhStripe;
function lighthouseStripeTex() {
  if (_lhStripe) return _lhStripe;
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const bands = 7, h = c.height / bands;
  for (let i = 0; i < bands; i++) {
    g.fillStyle = i % 2 ? '#c43b2e' : '#f3efe6';
    g.fillRect(0, Math.floor(i * h), c.width, Math.ceil(h) + 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  _lhStripe = t;
  return t;
}

// Smooth cartoon lighthouse: tapered striped shaft, door, lantern room with glass + lamp, railing gallery.
// face is a yaw (door sits on the +z side of the unrotated tower).
function lighthouse(group, col, x, z, first, W, look = {}) {
  const y = heightAt(W, x, z);
  const h = look.h || 11.4;
  const r0 = look.r0 || 1.85;
  const r1 = look.r1 || 1.12;
  const face = look.face || 0;
  const tag = look.tag || 'lighthouse';
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = face; group.add(g);
  const white = std(look.white || '#efe8dc');
  const red = std(look.red || '#c43b2e');
  const dark = std('#3a2a22');
  const metal = std('#c5cdd2', { metalness: .35, roughness: .4 });
  const glass = new THREE.MeshStandardMaterial({ color: '#9ad6ea', roughness: .18, metalness: .15, transparent: true, opacity: .42, side: THREE.DoubleSide });
  // plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(r0 + 0.4, r0 + 0.52, 0.42, 14), white);
  plinth.position.y = 0.21; g.add(plinth);
  // tapered striped shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 16), new THREE.MeshStandardMaterial({ map: lighthouseStripeTex(), roughness: .86, metalness: 0 }));
  shaft.position.y = 0.42 + h / 2; g.add(shaft);
  // door + frame on the +z face
  const doorZ = r0 - 0.08;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.72, 0.1), dark);
  frame.position.set(0, 0.95, doorZ); g.add(frame);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.48, 0.08), std('#5a3a28'));
  door.position.set(0, 0.88, doorZ + 0.05); g.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), metal);
  knob.position.set(0.2, 0.85, doorZ + 0.1); g.add(knob);
  // gallery deck
  const deckY = 0.42 + h;
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(r1 + 0.62, r1 + 0.62, 0.12, 16), white);
  deck.position.y = deckY; g.add(deck);
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(r1 + 0.66, r1 + 0.58, 0.08, 16), red);
  lip.position.y = deckY + 0.08; g.add(lip);
  // railing: posts + hoop
  const railR = r1 + 0.55;
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(railR, 0.045, 6, 18), metal);
  hoop.rotation.x = Math.PI / 2; hoop.position.y = deckY + 0.72; g.add(hoop);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 5), metal);
    post.position.set(Math.cos(a) * railR, deckY + 0.4, Math.sin(a) * railR);
    g.add(post);
  }
  // lantern room
  const lanH = 1.35, lanY = deckY + 0.12 + lanH / 2, lanR = r1 * 0.72;
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(lanR, lanR, lanH, 12, 1, true), glass);
  lantern.position.y = lanY; g.add(lantern);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, lanH, 0.06), white);
    bar.position.set(Math.cos(a) * lanR, lanY, Math.sin(a) * lanR);
    g.add(bar);
  }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffe6a0' }));
  lamp.position.y = lanY; g.add(lamp);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(lanR + 0.18, 0.85, 12), red);
  cap.position.y = deckY + 0.12 + lanH + 0.42; g.add(cap);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), std('#f4e08a', { metalness: .45, roughness: .35 }));
  ball.position.y = deckY + 0.12 + lanH + 0.9; g.add(ball);
  if (first) col.add(x - r0, x + r0, z - r0, z + r0, tag, true);
}

function beaconTower(group, col, x, z, first, W) {
  lighthouse(group, col, x, z, first, W, { h: 10.6, r0: 1.7, r1: 1.05, tag: 'beacon', face: Math.atan2(68 - x, 1066 - z) });
}

function marketStall(group, col, x, z, ry, cloth, wood, first) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; group.add(g);
  const postM = std(wood || '#6a4a30');
  const clothM = std(cloth);
  const dark = std('#4a3424');
  // counter / table
  const top = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.7), postM);
  top.position.set(0, 0.92, 0.15); g.add(top);
  for (const [lx, lz] of [[-1.45, -0.55], [1.45, -0.55], [-1.45, 0.8], [1.45, 0.8]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.92, 6), dark);
    leg.position.set(lx, 0.46, lz); g.add(leg);
  }
  // four awning posts and a slightly peaked cloth roof
  for (const [lx, lz] of [[-1.55, -0.7], [1.55, -0.7], [-1.55, 0.85], [1.55, 0.85]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.35, 6), postM);
    p.position.set(lx, 1.17, lz); g.add(p);
  }
  const awn = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.08, 2.1), clothM);
  awn.position.set(0, 2.42, 0.05); awn.rotation.x = -0.18; g.add(awn);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.06, 0.16), std('#efe8dc'));
  ridge.position.set(0, 2.52, -0.15); g.add(ridge);
  // goods: baskets / crates (no logos)
  const crate = (lx, lz, sy, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.55, sy, 0.45), std(c)); m.position.set(lx, 0.92 + sy / 2 + 0.07, lz); g.add(m); };
  crate(-0.9, 0.15, 0.38, '#c4a060');
  crate(-0.25, 0.2, 0.28, '#8a5a32');
  crate(0.85, 0.1, 0.34, '#d8c07a');
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.16, 8), std('#e8d8b0'));
  bowl.position.set(0.25, 1.12, 0.05); g.add(bowl);
  if (first) col.add(x - 1.8, x + 1.8, z - 1.1, z + 1.1, 'stall', true);
}

function saltMarket(group, col, first) {
  marketStall(group, col, 1170, 12, 0, '#c45a48', '#6a4a30', first);
  marketStall(group, col, 1188, 12, 0, '#3a7a6a', '#6a4a30', first);
  marketStall(group, col, 1178, -10, Math.PI, '#d8a04a', '#5a3a24', first);
  // a couple of loose crates and a barrel so the square isn't empty
  box(group, 0.7, 0.55, 0.7, 1179, 0.28, 6, '#8a6a40');
  box(group, 0.55, 0.4, 0.55, 1181.1, 0.2, 6.4, '#7a5a32');
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.7, 10), std('#6a4a28'));
  barrel.position.set(1176.4, 0.35, 7.2); group.add(barrel);
}

function fishCampDress(group, col, first) {
  // smokehouse
  const sh = new THREE.Group(); sh.position.set(-1172, 0, 82); group.add(sh);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 2.1, 10), std('#6a4a32'));
  body.position.y = 1.05; sh.add(body);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.7, 10), std('#4a3020'));
  roof.position.y = 2.4; sh.add(roof);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.1, 6), std('#4a4a48', { metalness: .3, roughness: .5 }));
  pipe.position.set(0.2, 2.95, 0); sh.add(pipe);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.1, 6), std('#3a3a38'));
  cap.position.set(0.2, 3.5, 0); sh.add(cap);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 0.08), std('#3a2a1c'));
  door.position.set(0, 0.7, 0.9); sh.add(door);
  // drying racks
  const rack = (x, z, ry) => {
    const r = new THREE.Group(); r.position.set(x, 0, z); r.rotation.y = ry; group.add(r);
    for (const lx of [-0.9, 0.9]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.6, 5), std('#5a3a24'));
      p.position.set(lx, 0.8, 0); r.add(p);
    }
    for (const y of [0.7, 1.15, 1.5]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.0, 5), std('#4a3420'));
      bar.rotation.z = Math.PI / 2; bar.position.set(0, y, 0); r.add(bar);
    }
  };
  rack(-1176, 74, 0.3);
  rack(-1168, 86, -0.4);
  // small skiff on stands (original, no logos)
  const boat = new THREE.Group(); boat.position.set(-1174, 0.15, 70); boat.rotation.y = 1.1; group.add(boat);
  const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 2.4, 4, 8), std('#6a7a82'));
  hull.rotation.z = Math.PI / 2; hull.position.y = 0.42; boat.add(hull);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.7), std('#8a6a40'));
  seat.position.y = 0.62; boat.add(seat);
  for (const lx of [-0.9, 0.9]) {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, 0.7), std('#5a4630'));
    stand.position.set(lx, 0.2, 0); boat.add(stand);
  }
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.65, 10), std('#6a4a28'));
  barrel.position.set(-1166, 0.32, 78); group.add(barrel);
  if (first) col.add(-1173.1, -1170.9, 80.9, 83.1, 'smokehouse', true);
}

function cinderWorks(group, col, first) {
  const x = 80, z = -1080;
  const brick = std('#8a4e3a');
  const dark = std('#3a2e28');
  const roofM = std('#4a4a48');
  const glass = std('#9ec4d4', { roughness: .25, metalness: .12 });
  const metal = std('#7a8084', { metalness: .3, roughness: .5 });
  // main hall
  const hall = new THREE.Mesh(new THREE.BoxGeometry(10, 4.4, 8), brick);
  hall.position.set(x, 2.2, z); group.add(hall);
  // slightly peaked roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.22, 8.5), roofM);
  roof.position.set(x, 4.5, z); group.add(roof);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.16, 0.35), dark);
  ridge.position.set(x, 4.85, z); group.add(ridge);
  // two sloped roof halves so it reads as a peaked shed, not a cube
  for (const s of [-1, 1]) {
    const sl = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.16, 4.4), roofM);
    sl.position.set(x, 4.7, z + s * 2.05); sl.rotation.x = s * 0.22; group.add(sl);
  }
  // bay door on the south (-z) face, toward the road
  const bay = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 0.12), dark);
  bay.position.set(x, 1.5, z - 4.02); group.add(bay);
  const bayBar = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.12, 0.14), metal);
  bayBar.position.set(x, 2.95, z - 4.08); group.add(bayBar);
  // side door
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.1), dark);
  door.position.set(x - 5.02, 1.0, z - 1.2); group.add(door);
  // window row
  for (const [lx, ly, lz] of [[-3.2, 2.7, -4.02], [-1.1, 2.7, -4.02], [1.1, 2.7, -4.02], [3.2, 2.7, -4.02], [-3.2, 2.7, 4.02], [3.2, 2.7, 4.02]]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 0.08), glass);
    w.position.set(x + lx, ly, z + lz); group.add(w);
  }
  // office bump
  const office = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 2.4), std('#7a4632'));
  office.position.set(x - 6.4, 1.3, z + 1.4); group.add(office);
  const orf = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 2.6), roofM);
  orf.position.set(x - 6.4, 2.7, z + 1.4); group.add(orf);
  const ow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.9), glass);
  ow.position.set(x - 8.12, 1.5, z + 1.4); group.add(ow);
  // loading dock
  const dock = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.7, 2.2), std('#6a5a48'));
  dock.position.set(x, 0.35, z - 5.3); group.add(dock);
  // rounded stacks with a lip and cap
  const stack = (sx, sz, h) => {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, h, 12), std('#9a9a94'));
    cyl.position.set(sx, h / 2, sz); group.add(cyl);
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.62, 0.18, 12), std('#6a6a66'));
    lip.position.set(sx, h + 0.05, sz); group.add(lip);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.1, 12), std('#c43b2e'));
    band.position.set(sx, h * 0.7, sz); group.add(band);
  };
  stack(88, -1072, 9.2);
  stack(72, -1072, 8.2);
  if (first) {
    col.add(75, 85, -1084, -1076, 'works', true);
    col.add(x - 8.2, x - 4.6, z + 0.1, z + 2.7, 'office', true);
    col.add(87.2, 88.8, -1072.8, -1071.2, 'stack', true);
    col.add(71.2, 72.8, -1072.8, -1071.2, 'stack', true);
  }
}

export function addIslands(W, ctx) {
  const { groups, addRoad, firstOf, seed, scatterTrees, addCabin, asphalt, mountainRidge } = ctx;
  const col = W.col;
  const grass = townGrassMat(W, '#f4fbe8'); // v1.9.173 (AQG-90): procedural world-space grass (shared, shadows / fog / night as before)

  // Sea mesh + water colliders are permanent (not streamed) so the channel is solid before a zone builds.
  if (!W._seaReady) {
    W._seaReady = 1;
    const waters = waterRects();
    W.waters = waters.map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1 }));
    const sea = new THREE.Group(); sea.name = 'islands-sea';
    const waterMat = waterMaterial('ocean');
    if (W._wildShared) W._wildShared.add(waterMat);
    setWaterShores(landCuts());
    for (const [x0, x1, z0, z1] of waters) {
      if (x1 - x0 < 2 || z1 - z0 < 2) continue;
      const m = waterPlane(x1 - x0, z1 - z0, 'ocean');
      m.rotation.x = -Math.PI / 2;
      m.position.set((x0 + x1) / 2, -0.02, (z0 + z1) / 2);
      sea.add(m);
      col.add(x0, x1, z0, z1, 'water', true);
    }
    W.root.add(sea);
    W.sea = sea;
  }

  if (!W._islandRoadsRec) {
    W._islandRoadsRec = 1;
    for (const L of ISLAND_ROADS) {
      for (const [x0, x1, z0, z1] of L.segs) {
        (W.wildRoads || (W.wildRoads = [])).push({ x0, x1, z0, z1, dirt: L.kind === 'dirt' });
      }
    }
  }

  const hills = [
    { x: 1280, z: 180, r: 70, h: 16, smooth: true, moss: '#3f4a38', rock: '#6a6560', dirt: '#5a5340', pale: '#8a8680' },
    { x: 1320, z: 230, r: 28, h: 20, moss: '#3a4234', rock: '#5a554c', dirt: '#5a5340', pale: '#8a8680' },
    { x: 80, z: 1080, r: 50, h: 14, smooth: true, moss: '#3f4a38', rock: '#6a6560', dirt: '#5a5340', pale: '#8a8680' },
    { x: 140, z: 1120, r: 24, h: 18, moss: '#3a4234', rock: '#5a554c', dirt: '#5a5340', pale: '#8a8680' },
    { x: -1260, z: 120, r: 36, h: 12, smooth: true, moss: '#3f4a38', rock: '#6a6560', dirt: '#5a5340', pale: '#8a8680' },
  ];
  if (!W._islandHillsRec) { W._islandHillsRec = 1; for (const p of hills) addHill(W, p); }

  // v1.9.163 (AQG-83): the island hills were only height data (roads / cars climbed them) and never got a mesh, so the hill roads
  // floated in the sky ("seeing through the mountain"). Build the real hill meshes with the zone, like the mainland ridges.
  function hillsFor(id, g, first) {
    const zn = ISLAND_ZONES.find(z => z.id === id); if (!zn || !g || typeof mountainRidge !== 'function') return;
    const spine = hills.filter(p => p.x >= zn.x0 && p.x <= zn.x1 && p.z >= zn.z0 && p.z <= zn.z1);
    if (!spine.length) return;
    mountainRidge(g, col, spine, '#4a5c44', seed(id + '-hills'));
    if (first) for (const p of spine) if (p.h / p.r > 0.55) col.add(p.x - p.r * 0.22, p.x + p.r * 0.22, p.z - p.r * 0.22, p.z + p.r * 0.22, 'peak', true);
  }

  function placeGas(id, g, first) {
    for (const st of stationsForZone(id)) addOutpostGas(g, col, W, st, first);
  }

  function paintRoadsFor(id, g) {
    const zn = ISLAND_ZONES.find(z => z.id === id); if (!zn || !g) return;
    for (const L of ISLAND_ROADS) {
      for (const [x0, x1, z0, z1] of L.segs) {
        const r = clipRect(x0, x1, z0, z1, zn.x0, zn.x1, zn.z0, zn.z1);
        if (r) addRoad(g, r[0], r[1], r[2], r[3], L.kind, false);
      }
    }
  }

  function treesOn(g, land, rr, first, avoid) {
    const spots = [];
    for (let i = 0; i < 1600 && spots.length < 90; i++) {
      const x = land.x0 + 8 + rr() * (land.x1 - land.x0 - 16);
      const z = land.z0 + 8 + rr() * (land.z1 - land.z0 - 16);
      if (avoid && avoid(x, z)) continue;
      if (W.noTree && W.noTree(x, z)) continue;
      spots.push([x, z]);
    }
    if (spots.length) scatterTrees(g, col, spots, rr, first, W);
  }

  function buildHeron(g, first) {
    const land = ISLAND_LANDS.find(l => l.id === 'heron');
    landPlane(g, land, grass);
    paintRoadsFor('heron', g);
    hillsFor('heron', g, first);
    placeGas('heron', g, first);
    buildBridge(g, col, BRIDGES[0], first, asphalt);
    const rr = seed('heron');
    poleSign(g, 1012, 30.5, Math.PI / 2, ['HERON ISLE', 'Dock ahead'], '#1a3a48');
    // dock + pier
    box(g, 18, 0.2, 8, 1012, 0.12, 8, '#6a6e72');
    box(g, 3, 0.7, 10, 1008, 0.2, -2, '#7a7e82');
    box(g, 2.2, 1.1, 5.5, 1016, 0.4, -6, '#5a4630');
    poleSign(g, 1024, 30.5, Math.PI / 2, ['HERON DOCK', 'Keep the lane clear'], '#1d3b26');
    // salt market stalls
    saltMarket(g, col, first);
    poleSign(g, 1180, 32, 0, ['SALT MARKET', 'Heron Isle'], '#3a2a18');
    lighthouse(g, col, 1280, 180, first, W, { face: Math.atan2(1268 - 1280, 168 - 180) });
    poleSign(g, 1268, 168, Math.PI, ['HERON LIGHT', 'Watch the shoals'], '#1a3a48', heightAt(W, 1268, 168));
    if (first) {
      col.add(1003, 1021, 4, 12, 'dock', true);
      (W.wildMarks || (W.wildMarks = [])).push(
        { kind: 'bridge', x: 900, z: 24, label: 'Heron Bridge' },
        { kind: 'dock', x: 1020, z: 24, label: 'Heron Dock' },
        { kind: 'market', x: 1180, z: 24, label: 'Salt Market' },
        { kind: 'light', x: 1280, z: 180, label: 'Heron Light' },
      );
    }
    treesOn(g, land, rr, first, (x, z) => Math.hypot(x - 1280, z - 180) < 16 || Math.hypot(x - 1180, z - 24) < 22 || Math.hypot(x - 1020, z - 24) < 22 || Math.hypot(x - 1100, z - 40) < 22);
  }

  function buildOtter(g, first) {
    const land = ISLAND_LANDS.find(l => l.id === 'otter');
    landPlane(g, land, grass);
    paintRoadsFor('otter', g);
    hillsFor('otter', g, first);
    placeGas('otter', g, first);
    buildBridge(g, col, BRIDGES[1], first, asphalt);
    const rr = seed('otter');
    poleSign(g, -992, 30.5, -Math.PI / 2, ['OTTER CAY', 'Fish Camp'], '#1a3a48');
    box(g, 16, 0.2, 8, -1008, 0.12, 8, '#6a6e72');
    box(g, 2.8, 0.7, 9, -1000, 0.2, -4, '#7a7e82');
    if (first) {
      addCabin(g, col, -1180, 96, Math.PI, 8, 7, '#6a4a32', null, W, true);
      addCabin(g, col, -1164, 70, 0.4, 7, 6.5, '#8a6a48', null, W, true);
      col.add(-1016, -1000, 4, 12, 'dock', true);
      (W.wildMarks || (W.wildMarks = [])).push(
        { kind: 'bridge', x: -900, z: 24, label: 'Otter Bridge' },
        { kind: 'dock', x: -1000, z: 24, label: 'Otter Dock' },
        { kind: 'cabin', x: -1180, z: 80, label: 'Fish Camp' },
      );
    } else {
      addCabin(g, col, -1180, 96, Math.PI, 8, 7, '#6a4a32', null, null, false);
      addCabin(g, col, -1164, 70, 0.4, 7, 6.5, '#8a6a48', null, null, false);
    }
    poleSign(g, -1170, 88, 0, ['FISH CAMP', 'Otter Cay'], '#3a2a1c');
    fishCampDress(g, col, first);
    treesOn(g, land, rr, first, (x, z) => Math.hypot(x + 1180, z - 80) < 36 || Math.hypot(x + 1000, z - 24) < 22 || Math.hypot(x + 1100, z - 40) < 22);
  }

  function buildGull(g, first) {
    const land = ISLAND_LANDS.find(l => l.id === 'gull');
    landPlane(g, land, grass);
    paintRoadsFor('gull', g);
    hillsFor('gull', g, first);
    placeGas('gull', g, first);
    buildBridge(g, col, BRIDGES[2], first, asphalt);
    const rr = seed('gull');
    poleSign(g, 8, 928, Math.PI, ['GULL ROCK', 'Beacon road'], '#1a3a48');
    box(g, 8, 0.2, 16, 10, 0.12, 936, '#6a6e72');
    box(g, 9, 0.7, 2.8, -8, 0.2, 948, '#7a7e82');
    beaconTower(g, col, 80, 1080, first, W);
    const yb = heightAt(W, 80, 1068);
    poleSign(g, 68, 1066, Math.PI, ['BEACON TOWER', 'Gull Rock'], '#2a3a28', yb);
    box(g, 5, 2.2, 5, -8, 1.1, 1140, '#6a5a42');
    poleSign(g, 8, 1128, Math.PI, ['NORTH POINT', 'End of the road'], '#1d3b26');
    if (first) {
      col.add(6, 14, 928, 944, 'dock', true);
      col.add(-10.5, -5.5, 1137.5, 1142.5, 'hut', true);
      (W.wildMarks || (W.wildMarks = [])).push(
        { kind: 'bridge', x: 0, z: 840, label: 'Gull Bridge' },
        { kind: 'dock', x: 0, z: 940, label: 'Gull Dock' },
        { kind: 'lookout', x: 80, z: 1080, label: 'Beacon Tower' },
        { kind: 'gate', x: 0, z: 1140, label: 'North Point' },
      );
    }
    treesOn(g, land, rr, first, (x, z) => Math.hypot(x, z - 940) < 22 || Math.hypot(x - 80, z - 1080) < 16 || Math.hypot(x, z - 1140) < 16 || Math.hypot(x - 24, z - 980) < 22);
  }

  function buildCinder(g, first) {
    const land = ISLAND_LANDS.find(l => l.id === 'cinder');
    landPlane(g, land, grass);
    paintRoadsFor('cinder', g);
    hillsFor('cinder', g, first);
    placeGas('cinder', g, first);
    buildBridge(g, col, BRIDGES[3], first, asphalt);
    const rr = seed('cinder');
    poleSign(g, 8, -948, 0, ['CINDER KEY', 'Ferry landing'], '#1a3a48');
    box(g, 8, 0.2, 16, -10, 0.12, -952, '#6a6e72');
    box(g, 14, 0.16, 4, 12, 0.1, -968, '#7a7e82');
    // works
    cinderWorks(g, col, first);
    poleSign(g, 92, -1068, 0, ['CINDER WORKS', 'Keep clear'], '#3a3a32');
    // marina
    box(g, 12, 0.2, 6, -160, 0.12, -1112, '#6a6e72');
    box(g, 2.4, 1.0, 8, -172, 0.35, -1104, '#7a7e82');
    if (first) {
      addCabin(g, col, -148, -1090, 0.2, 7.5, 6.5, '#5a4630', null, W, true);
      col.add(-166, -154, -1115, -1109, 'dock', true);
      (W.wildMarks || (W.wildMarks = [])).push(
        { kind: 'bridge', x: 0, z: -850, label: 'Cinder Bridge' },
        { kind: 'dock', x: 0, z: -960, label: 'Ferry Landing' },
        { kind: 'quarry', x: 80, z: -1080, label: 'Cinder Works' },
        { kind: 'dock', x: -160, z: -1100, label: 'South Marina' },
      );
    } else {
      addCabin(g, col, -148, -1090, 0.2, 7.5, 6.5, '#5a4630', null, null, false);
    }
    poleSign(g, -150, -1096, Math.PI, ['SOUTH MARINA', 'Cinder Key'], '#1a3a48');
    treesOn(g, land, rr, first, (x, z) => Math.hypot(x, z + 960) < 22 || Math.hypot(x - 80, z + 1080) < 20 || Math.hypot(x + 160, z + 1100) < 20 || Math.hypot(x - 24, z + 1000) < 22);
  }

  const builders = { heron: buildHeron, otter: buildOtter, gull: buildGull, cinder: buildCinder };
  W._islandBuilders = builders;
  W.places = PLACES;
  return builders;
}
