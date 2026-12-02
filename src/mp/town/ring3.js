// Quiet Falls outer country (v1.9.141): about 1600 x 1520 m, streamed in quadrants.
// Paved roads form loops that meet real places. Dirt roads run the woods and climb Pine Ridge.
// Hills are walkable/drivable on gentle slopes and block steep faces and rocks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry, signTex } from './kit.js';
import { addOutpostGas, stationsForZone } from './gas.js';
import { lighthouse } from './lighthouse.js';
import { registerShell } from './shells.js';
import { patchMat } from './indoor.js';

export const OUTER = { x: 700, z: 620 };
export const RH = 5;

export const RING3_ZONES = [
  { id: 'ne', name: 'Ash Farm', x0: 200, x1: 800, z0: 200, z1: 760, fill: '#6a7a4a' },
  { id: 'nw', name: 'North Woods', x0: -800, x1: -200, z0: 200, z1: 760, fill: '#5a6a48' },
  { id: 'se', name: 'East Flats', x0: 200, x1: 800, z0: -760, z1: -200, fill: '#5a6a4a' },
  { id: 'sw', name: 'Granite Quarry', x0: -800, x1: -200, z0: -760, z1: -200, fill: '#6a6248' },
  { id: 'eext', name: 'River Gas', x0: 390, x1: 800, z0: -200, z1: 200, fill: '#4a7a8a' },
  { id: 'wext', name: 'Pine Camp', x0: -800, x1: -390, z0: -200, z1: 200, fill: '#7a6248' },
  { id: 'next', name: 'Ridge Lookout', x0: -200, x1: 200, z0: 370, z1: 760, fill: '#6b7a5a' },
  { id: 'sext', name: 'Logging Camp', x0: -200, x1: 200, z0: -760, z1: -370, fill: '#4f6a45' },
];

export const RING3_CARS = [
  { id: 'r3a', m: 'truck', x: 468, z: 412, ry: 0, fuel: .5, lock: 0, tint: '#6a4a2e' },
  { id: 'r3b', m: 'sedan', x: 636, z: 18.6, ry: Math.PI / 2, fuel: .35, lock: 1, tint: '#4a6a58' },
  { id: 'r3c', m: 'suv', x: -612, z: 28.2, ry: -Math.PI / 2, fuel: .45, lock: 0, tint: '#3d4a63' },
  { id: 'r3d', m: 'van', x: 12, z: -492, ry: Math.PI, fuel: .2, lock: 1, tint: '#8a7a60' },
];

function std(c, extra = {}) {
  return new THREE.MeshStandardMaterial({ color: c, roughness: extra.roughness ?? .92, metalness: extra.metalness ?? 0, vertexColors: !!extra.vc, ...extra });
}

export function heightAt(W, x, z) {
  const hills = (W && W.hills) || [];
  let y = 0;
  for (const p of hills) {
    const dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz, R = p.r * 0.98;
    if (d2 >= R * R) continue;
    const d = Math.sqrt(d2);
    y = Math.max(y, p.h * Math.pow(1 - d / R, 1.08));
  }
  return y;
}

export function slopeBlocked(W, x0, z0, x1, z1) {
  const y0 = heightAt(W, x0, z0), y1 = heightAt(W, x1, z1);
  const d = Math.hypot(x1 - x0, z1 - z0) || 1e-4;
  return (y1 - y0) / d > 0.62;
}

export function addHill(W, p) {
  (W.hills || (W.hills = [])).push(p);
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

function poleSign(group, x, z, ry, lines, bg = '#1d3b26', y = 0) {
  const pole = new THREE.Mesh(new THREE.BoxGeometry(.1, 2.5, .1), std('#2a2d33'));
  pole.position.set(x, y + 1.25, z); group.add(pole);
  const t = signTex(lines, bg, '#e8efe4', 512, 160);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, .88), new THREE.MeshBasicMaterial({ map: t }));
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.9, .95, .08), new THREE.MeshBasicMaterial({ color: bg }));
  const g = new THREE.Group(); g.position.set(x, y + 2.9, z); g.rotation.y = ry; g.add(back); m.position.z = .05; g.add(m); group.add(g);
}

function box(group, w, h, d, x, y, z, color) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(color));
  m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = true; group.add(m); return m;
}

function clipRect(x0, x1, z0, z1, cx0, cx1, cz0, cz1) {
  const a = Math.max(x0, cx0), b = Math.min(x1, cx1), c = Math.max(z0, cz0), d = Math.min(z1, cz1);
  if (b - a < 1 || d - c < 1) return null;
  return [a, b, c, d];
}

export function addRing3(W, ctx) {
  const { groups, addRoad, firstOf, seed, scatterTrees, mountainRidge, addCabin, asphalt, dirt } = ctx;
  const col = W.col;
  const znBox = (id) => {
    const zn = RING3_ZONES.find(z => z.id === id);
    return zn;
  };
  const loops = [
    { kind: 'asphalt', segs: [
      [-OUTER.x - RH, OUTER.x + RH, OUTER.z - RH, OUTER.z + RH],
      [-OUTER.x - RH, OUTER.x + RH, -OUTER.z - RH, -OUTER.z + RH],
      [OUTER.x - RH, OUTER.x + RH, -OUTER.z, OUTER.z],
      [-OUTER.x - RH, -OUTER.x + RH, -OUTER.z, OUTER.z],
      [-OUTER.x - RH, OUTER.x + RH, 420 - RH, 420 + RH],
      [-OUTER.x - RH, OUTER.x + RH, -420 - RH, -420 + RH],
      [480 - RH, 480 + RH, -OUTER.z, OUTER.z],
      [-480 - RH, -480 + RH, -OUTER.z, OUTER.z],
      // spokes from the old wilds ends to the new loops
      [-RH, RH, 310, OUTER.z + RH],
      [-RH, RH, -OUTER.z - RH, -330],
      [380, OUTER.x + RH, 24 - RH, 24 + RH],
      [-OUTER.x - RH, -380, 24 - RH, 24 + RH],
    ] },
    { kind: 'dirt', segs: [
      // South woods dirt that loops to the mid-south paved road and over to the quarry spur
      [-RH, RH, -500, -330],
      [-200, 200, -500 - 4, -500 + 4],
      [-80, -20, -500, -420],
      [20, 80, -500, -420],
      [-520, -480, -500 - 4, -500 + 4],
      [-520 - 4, -520 + 4, -500, -420],
      // Cabin woods dirt loops
      [-620, -390, 80 - 4, 80 + 4],
      [-620, -480, -80 - 4, -80 + 4],
      [-620 - 4, -620 + 4, -80, 80],
      [-540, -480, 24, 80],
      // Farm driveway
      [420, 480, 360 - 4, 360 + 4],
      [420 - 4, 420 + 4, 360, 420],
      // Pine Ridge switchback (climbs the lookout hill)
      [-RH, RH, 370, 430],
      [-55, 8, 430 - 4, 430 + 4],
      [-55 - 4, -55 + 4, 430, 490],
      [-55, 55, 490 - 4, 490 + 4],
      [-RH, RH, 490, 560],
      // AQG-92 East Head Light spur from the SE loop corner
      [700, 750, -620 - 4, -620 + 4],
      [750 - 4, 750 + 4, -724, -616],
    ] },
  ];

  // Record full segments once for the minimap / tree skip, even if a zone is not built yet.
  if (!W._ring3RoadsRec) {
    W._ring3RoadsRec = 1;
    for (const L of loops) {
      for (const [x0, x1, z0, z1] of L.segs) {
        (W.wildRoads || (W.wildRoads = [])).push({ x0, x1, z0, z1, dirt: L.kind === 'dirt' });
      }
    }
  }
  function paintRoadsFor(id, g, first) {
    const zn = znBox(id); if (!zn || !g) return;
    for (const L of loops) {
      for (const [x0, x1, z0, z1] of L.segs) {
        const r = clipRect(x0, x1, z0, z1, zn.x0, zn.x1, zn.z0, zn.z1);
        if (r) addRoad(g, r[0], r[1], r[2], r[3], L.kind, false);
      }
    }
  }

  // Hills: gentle lookout mound (climbable / drivable dirt road) and steeper side peaks (blocked).
  const hills = [
    { x: 0, z: 530, r: 120, h: 18, smooth: true, moss: '#3f4a38', rock: '#6a6560', dirt: '#5a5340', pale: '#8a8680' },
    { x: -70, z: 580, r: 36, h: 28, moss: '#3a4234', rock: '#5a554c', dirt: '#5a5340', pale: '#8a8680' },
    { x: 78, z: 575, r: 34, h: 26, moss: '#3a4234', rock: '#6a6560', dirt: '#5a5340', pale: '#8a8680' },
    { x: -140, z: 640, r: 40, h: 32, moss: '#3a4234', rock: '#5a554c', dirt: '#5a5340', pale: '#8a8680' },
    { x: 150, z: 650, r: 42, h: 34, moss: '#3a4234', rock: '#6a6560', dirt: '#5a5340', pale: '#8a8680' },
    { x: -520, z: -480, r: 48, h: 22, moss: '#4a4a38', rock: '#6a6558', dirt: '#5a5340', pale: '#8a8680' },
    { x: -560, z: -400, r: 30, h: 20, moss: '#4a4a38', rock: '#5a554c', dirt: '#5a5340', pale: '#8a8680' },
    // AQG-92 East Head Light coastal mound (stays on the mainland)
    { x: 750, z: -720, r: 36, h: 14, smooth: true, moss: '#3f4a38', rock: '#6a6560', dirt: '#5a5340', pale: '#8a8680' },
    { x: 775, z: -738, r: 18, h: 10, moss: '#3a4234', rock: '#5a554c', dirt: '#5a5340', pale: '#8a8680' },
  ];
  if (!W._ring3HillsRec) { W._ring3HillsRec = 1; for (const p of hills) addHill(W, p); }

  function buildNE(g, first) {
    paintRoadsFor('ne', g, first);
    const rr = seed('ne');
    poleSign(g, 470, 404, 0, ['ASH FARM', 'Quiet Falls loop'], '#3a2a18');
    patchMat(box(g, 14, 7, 10, 496, 3.5, 430, '#8a3a2a').material); /* AQG-93: enterable barn (doorway hole) */
    box(g, 1.9, 2.2, .06, 496, 1.1, 424.97, '#5a3a28');
    box(g, 15, 1.2, 11, 496, 7.6, 430, '#5a2a1c');
    box(g, 3.2, 9, 3.2, 508, 4.5, 418, '#c4c0b4');
    box(g, 3.2, 9, 3.2, 508, 4.5, 442, '#c4c0b4');
    box(g, 18, .12, 14, 490, 0.07, 424, '#6a5a42');
    if (first) {
      col.add(489, 503, 425, 435, 'barn', true);
      registerShell(W, { id: 'sh-ash-barn', kind: 'barn', cx: 496, cz: 430, w: 14, d: 10, th: Math.PI, h: 4.4, door: { x: 0, w: 1.8 }, solid: [489, 503, 425, 435], wall: '#a8604a', floor: '#7a6448', ceil: '#8a6a4a' });
      col.add(506.4, 509.6, 416.4, 419.6, 'silo', true);
      col.add(506.4, 509.6, 440.4, 443.6, 'silo', true);
      (W.wildMarks || (W.wildMarks = [])).push({ kind: 'farm', x: 496, z: 430, label: 'Ash Farm' });
    }
    const spots = [];
    for (let i = 0; i < 40; i++) {
      const x = 300 + rr() * 450, z = 250 + rr() * 450;
      if (W.noTree && W.noTree(x, z)) continue;
      spots.push([x, z]);
    }
    if (spots.length) scatterTrees(g, col, spots, rr, first, W);
  }

  function buildNW(g, first) {
    paintRoadsFor('nw', g, first);
    placeGas('nw', g, first);
    const rr = seed('nw');
    poleSign(g, -470, 404, Math.PI, ['NORTH WOODS', 'Loop road'], '#2a3a28');
    const spots = [];
    for (let i = 0; i < 50; i++) {
      const x = -700 + rr() * 450, z = 250 + rr() * 450;
      if (W.noTree && W.noTree(x, z)) continue;
      spots.push([x, z]);
    }
    if (spots.length) scatterTrees(g, col, spots, rr, first, W);
  }

  function buildSE(g, first) {
    paintRoadsFor('se', g, first);
    const rr = seed('se');
    poleSign(g, 470, -404, 0, ['EAST FLATS', 'River loop'], '#1a3a48');
    // AQG-92: East Head Light on the south-east coastal point
    const spine = hills.filter(p => p.x > 600 && p.z < -600);
    if (spine.length) mountainRidge(g, col, spine, '#4a5c44', rr);
    lighthouse(g, col, 750, -720, first, W, { h: 13.2, r0: 2.0, r1: 1.2, tag: 'easthead', face: Math.atan2(700 - 750, -620 - (-720)), spin: 0.38, phase: 2.2, rocks: true });
    poleSign(g, 738, -704, -0.5, ['EAST HEAD LIGHT', 'Riverside, Maine'], '#1a3a48', heightAt(W, 738, -704));
    if (first) {
      for (const p of spine) {
        if (p.h / p.r > 0.55) col.add(p.x - p.r * 0.22, p.x + p.r * 0.22, p.z - p.r * 0.22, p.z + p.r * 0.22, 'peak', true);
      }
      (W.wildMarks || (W.wildMarks = [])).push({ kind: 'light', x: 750, z: -720, label: 'East Head Light' });
    }
    const spots = [];
    for (let i = 0; i < 36; i++) {
      const x = 300 + rr() * 450, z = -700 + rr() * 450;
      if (W.noTree && W.noTree(x, z)) continue;
      if (Math.hypot(x - 750, z + 720) < 24) continue;
      spots.push([x, z]);
    }
    if (spots.length) scatterTrees(g, col, spots, rr, first, W);
  }

  function buildSW(g, first) {
    paintRoadsFor('sw', g, first);
    placeGas('sw', g, first);
    const rr = seed('sw');
    poleSign(g, -470, -404, Math.PI, ['GRANITE QUARRY', 'Watch your step'], '#3a3a32');
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(14, 18, 2.2, 12), std('#6a6558'));
    pit.position.set(-520, -0.4, -450); g.add(pit);
    patchMat(box(g, 8, 3.2, 5, -500, 1.6, -430, '#7a6a50').material); box(g, .06, 2.1, 1.0, -495.97, 1.05, -430, '#4a3a28');
    if (first) {
      col.add(-528, -512, -458, -442, 'quarry', true);
      col.add(-504, -496, -432.5, -427.5, 'shed', true);
      registerShell(W, { id: 'sh-quarry-shed', kind: 'shed', cx: -500, cz: -430, w: 5, d: 8, th: Math.PI / 2, h: 2.8, door: { x: 0, w: 1.0 }, solid: [-504, -496, -432.5, -427.5], wall: '#b8a88a' });
      (W.wildMarks || (W.wildMarks = [])).push({ kind: 'quarry', x: -520, z: -450, label: 'Granite Quarry' });
    }
    const spine = hills.filter(p => p.z < -300);
    if (spine.length) mountainRidge(g, col, spine, '#5a5848', rr);
    if (first) {
      for (const p of spine) {
        if (p.h / p.r > 0.55) col.add(p.x - p.r * 0.22, p.x + p.r * 0.22, p.z - p.r * 0.22, p.z + p.r * 0.22, 'peak', true);
      }
    }
    const spots = [];
    for (let i = 0; i < 36; i++) {
      const x = -700 + rr() * 450, z = -700 + rr() * 450;
      if (W.noTree && W.noTree(x, z)) continue;
      spots.push([x, z]);
    }
    if (spots.length) scatterTrees(g, col, spots, rr, first, W);
  }

  function placeGas(id, g, first) { for (const st of stationsForZone(id)) addOutpostGas(g, col, W, st, first); }

  function buildEext(g, first) {
    paintRoadsFor('eext', g, first);
    placeGas('eext', g, first);
    poleSign(g, 630, 30.5, Math.PI / 2, ['RIVER GAS', 'Pumps ahead'], '#1d3b26');
  }

  function buildWext(g, first) {
    paintRoadsFor('wext', g, first);
    placeGas('wext', g, first);
    poleSign(g, -600, 30.5, -Math.PI / 2, ['PINE CAMP', 'Hunter road'], '#3a2a1c');
    if (first) {
      addCabin(g, col, -640, 10, Math.PI / 2, 8, 7, '#8a6a48', null, W, true);
      addCabin(g, col, -655, 36, 0, 7.5, 6.5, '#6a4a32', null, W, true);
      (W.wildMarks || (W.wildMarks = [])).push({ kind: 'cabin', x: -640, z: 18, label: 'Pine Camp' });
    } else {
      addCabin(g, col, -640, 10, Math.PI / 2, 8, 7, '#8a6a48', null, null, false);
      addCabin(g, col, -655, 36, 0, 7.5, 6.5, '#6a4a32', null, null, false);
    }
  }

  function buildNext(g, first) {
    paintRoadsFor('next', g, first);
    placeGas('next', g, first);
    const rr = seed('next');
    const y = heightAt(W, 0, 530);
    poleSign(g, 8, 516, Math.PI, ['RIDGE LOOKOUT', 'Pine Ridge'], '#2a3a28', y);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(8, 0.18, 6.5), std('#6a5a42'));
    deck.position.set(0, y + 0.12, 530); g.add(deck);
    const railM = std('#4a3a28');
    for (const [lx, lz] of [[-3.7, -3], [-3.7, 0], [-3.7, 3], [3.7, -3], [3.7, 0], [3.7, 3]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(.12, 0.9, .12), railM);
      post.position.set(lx, y + 0.55, 530 + lz); g.add(post);
    }
    const spine = hills.filter(p => p.z > 400);
    if (spine.length) mountainRidge(g, col, spine, '#4a5c44', rr);
    if (first) {
      for (const p of spine) {
        if (p.h / p.r > 0.55) col.add(p.x - p.r * 0.22, p.x + p.r * 0.22, p.z - p.r * 0.22, p.z + p.r * 0.22, 'peak', true);
      }
      (W.wildMarks || (W.wildMarks = [])).push({ kind: 'lookout', x: 0, z: 530, label: 'Ridge Lookout' }, { kind: 'gate', x: 0, z: 620, label: 'North Gate' });
    }
    poleSign(g, 8, 608, Math.PI, ['NORTH GATE', 'Outer loop'], '#1d3b26', heightAt(W, 8, 608));
  }

  function buildSext(g, first) {
    paintRoadsFor('sext', g, first);
    placeGas('sext', g, first);
    poleSign(g, 8, -480, Math.PI, ['LOGGING CAMP', 'South Woods'], '#2a3a28');
    if (first) {
      addCabin(g, col, -16, -508, 0, 8, 7, '#6e5238', null, W, true);
      addCabin(g, col, 20, -518, 0.2, 7, 6.5, '#5a4630', null, W, true);
      (W.wildMarks || (W.wildMarks = [])).push({ kind: 'cabin', x: 0, z: -500, label: 'Logging Camp' });
    } else {
      addCabin(g, col, -16, -508, 0, 8, 7, '#6e5238', null, null, false);
      addCabin(g, col, 20, -518, 0.2, 7, 6.5, '#5a4630', null, null, false);
    }
    box(g, 3.2, 1.4, 1.2, 8, 0.7, -512, '#6a4a28');
    box(g, 3.2, 1.4, 1.2, 8, 0.7, -515.2, '#5a3a20');
  }

  const builders = { ne: buildNE, nw: buildNW, se: buildSE, sw: buildSW, eext: buildEext, wext: buildWext, next: buildNext, sext: buildSext };
  W._ring3Builders = builders;
  return builders;
}

export function roadLengthM(segs) {
  let n = 0;
  for (const [x0, x1, z0, z1] of segs) n += Math.max(x1 - x0, z1 - z0);
  return n;
}
