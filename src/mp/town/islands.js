// Quiet Falls islands (v1.9.144): the country grows to about 2800 x 2440 m.
// Four islands sit across open water and are reached by drivable two-lane bridges.
// Each island is its own streamed zone (phone radius 180 m, desktop 280 m).
// Water colliders and the sea mesh stay loaded; island props stream in and out.
import * as THREE from 'three';
import { signTex } from './kit.js';
import { addHill, heightAt } from './ring3.js';
import { addOutpostGas, stationsForZone } from './gas.js';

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
  m.receiveShadow = true;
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

function lighthouse(group, col, x, z, first, W) {
  const y = heightAt(W, x, z);
  box(group, 3.2, 11, 3.2, x, y + 5.5, z, '#c4c0b4');
  box(group, 4.0, 0.35, 4.0, x, y + 11.1, z, '#3a3a36');
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffe9a8' }));
  lamp.position.set(x, y + 12.0, z); group.add(lamp);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.4, 4), std('#4a3a28'));
  cap.position.set(x, y + 13.2, z); cap.rotation.y = Math.PI / 4; group.add(cap);
  if (first) col.add(x - 1.7, x + 1.7, z - 1.7, z + 1.7, 'lighthouse', true);
}

function beaconTower(group, col, x, z, first, W) {
  const y = heightAt(W, x, z);
  box(group, 2.4, 9, 2.4, x, y + 4.5, z, '#6a6558');
  box(group, 3.2, 0.3, 3.2, x, y + 9.1, z, '#3a3a32');
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd19a' }));
  lamp.position.set(x, y + 9.8, z); group.add(lamp);
  if (first) col.add(x - 1.3, x + 1.3, z - 1.3, z + 1.3, 'beacon', true);
}

export function addIslands(W, ctx) {
  const { groups, addRoad, firstOf, seed, scatterTrees, addCabin, asphalt } = ctx;
  const col = W.col;
  const grass = new THREE.MeshStandardMaterial({ color: '#5b7d47', roughness: 1 });
  grass.userData.shared = true;
  if (W._wildShared) W._wildShared.add(grass);

  // Sea mesh + water colliders are permanent (not streamed) so the channel is solid before a zone builds.
  if (!W._seaReady) {
    W._seaReady = 1;
    const waters = waterRects();
    W.waters = waters.map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1 }));
    const sea = new THREE.Group(); sea.name = 'islands-sea';
    const waterMat = new THREE.MeshBasicMaterial({ color: '#3a88a0', transparent: true, opacity: .92, side: THREE.DoubleSide, depthWrite: false });
    waterMat.userData.shared = true;
    if (W._wildShared) W._wildShared.add(waterMat);
    for (const [x0, x1, z0, z1] of waters) {
      if (x1 - x0 < 2 || z1 - z0 < 2) continue;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), waterMat);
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
    box(g, 4.5, 2.4, 3.2, 1170, 1.2, 12, '#c4b89a');
    box(g, 4.5, 2.4, 3.2, 1188, 1.2, 12, '#b8a078');
    box(g, 3.6, 2.2, 3.0, 1178, 1.1, -10, '#8a6a48');
    poleSign(g, 1180, 32, 0, ['SALT MARKET', 'Heron Isle'], '#3a2a18');
    lighthouse(g, col, 1280, 180, first, W);
    poleSign(g, 1268, 168, Math.PI, ['HERON LIGHT', 'Watch the shoals'], '#1a3a48', heightAt(W, 1268, 168));
    if (first) {
      col.add(1003, 1021, 4, 12, 'dock', true);
      col.add(1167.7, 1172.3, 10.4, 13.6, 'stall', true);
      col.add(1185.7, 1190.3, 10.4, 13.6, 'stall', true);
      col.add(1176.2, 1179.8, -11.5, -8.5, 'stall', true);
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
    treesOn(g, land, rr, first, (x, z) => Math.hypot(x + 1180, z - 80) < 24 || Math.hypot(x + 1000, z - 24) < 22 || Math.hypot(x + 1100, z - 40) < 22);
  }

  function buildGull(g, first) {
    const land = ISLAND_LANDS.find(l => l.id === 'gull');
    landPlane(g, land, grass);
    paintRoadsFor('gull', g);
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
    placeGas('cinder', g, first);
    buildBridge(g, col, BRIDGES[3], first, asphalt);
    const rr = seed('cinder');
    poleSign(g, 8, -948, 0, ['CINDER KEY', 'Ferry landing'], '#1a3a48');
    box(g, 8, 0.2, 16, -10, 0.12, -952, '#6a6e72');
    box(g, 14, 0.16, 4, 12, 0.1, -968, '#7a7e82');
    // works
    box(g, 10, 5.5, 8, 80, 2.75, -1080, '#6a6248');
    box(g, 1.6, 9, 1.6, 88, 4.5, -1072, '#8a8a80');
    box(g, 1.6, 8, 1.6, 72, 4.0, -1072, '#8a8a80');
    poleSign(g, 92, -1068, 0, ['CINDER WORKS', 'Keep clear'], '#3a3a32');
    // marina
    box(g, 12, 0.2, 6, -160, 0.12, -1112, '#6a6e72');
    box(g, 2.4, 1.0, 8, -172, 0.35, -1104, '#7a7e82');
    if (first) {
      addCabin(g, col, -148, -1090, 0.2, 7.5, 6.5, '#5a4630', null, W, true);
      col.add(75, 85, -1084, -1076, 'works', true);
      col.add(87.2, 88.8, -1072.8, -1071.2, 'stack', true);
      col.add(71.2, 72.8, -1072.8, -1071.2, 'stack', true);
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
