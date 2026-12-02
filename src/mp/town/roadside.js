// AQG-84: Maine roadside dressing along the wild / outer / island roads.
// Pine stands, birch clumps, mailboxes, stone walls, wood piles, deer / moose crossing signs, lobster shacks with
// traps and buoys, blueberry barrens with a farm stand, a general store, green mile markers, plus a
// "Welcome to Riverside, Maine" sign at the town entrances. Original cartoon shapes, no logos or brands.
// Perf: per zone everything is merged into a few vertex-colour meshes (chunked by 200 m for culling) and a few
// InstancedMeshes (pine, birch, bush). Placement is computed once per zone and cached, so streaming a zone back in
// rebuilds the same props and never adds colliders twice. Nothing is placed on or right next to a road.
import * as THREE from 'three';
import { trackTrees } from './treeclear.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry } from './kit.js';
import { GAS_STATIONS } from './gas.js';
import { onIslandLand } from './islands.js';
import { addSeat, byId } from './rest.js';
import { registerShell } from './shells.js';
import { patchMat } from './indoor.js';

const TOWN = { x: 212, z: 176 };
const CHUNK = 200;
const ISLAND_IDS = new Set(['heron', 'otter', 'gull', 'cinder']);
const FARM_IDS = new Set(['ne', 'se', 'eext']);

let MAT = null, SIGN_MAT = null, ATLAS = null, MILE_MAT = null;
function mats() {
  if (MAT) return;
  MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: 0 });
  MAT.userData.shared = true; patchMat(MAT); /* AQG-93: shack / store doorway holes */
  ATLAS = signAtlas();
  SIGN_MAT = new THREE.MeshStandardMaterial({ map: ATLAS, roughness: .7, metalness: 0, alphaTest: .5, side: THREE.DoubleSide });
  SIGN_MAT.userData.shared = true;
  MILE_MAT = new THREE.MeshStandardMaterial({ map: mileAtlas(), roughness: .6, metalness: 0 });
  MILE_MAT.userData.shared = true;
}

// ---------- sign atlas: 4 x 2 cells of 256 px ----------
const CELL = { deer: 0, moose: 1, lobster: 2, berries: 3, store: 4, firewood: 5, maple: 6, bait: 7 };
function signAtlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  const cell = (i) => [(i % 4) * 256, Math.floor(i / 4) * 256];
  const diamond = (i, animal) => {
    const [x, y] = cell(i); g.save(); g.translate(x + 128, y + 128);
    g.clearRect(-128, -128, 256, 256);
    g.rotate(Math.PI / 4); g.fillStyle = '#f2c230'; g.fillRect(-84, -84, 168, 168); g.strokeStyle = '#1b1b1b'; g.lineWidth = 7; g.strokeRect(-76, -76, 152, 152); g.rotate(-Math.PI / 4);
    g.fillStyle = '#1b1b1b';
    // simple original leaping silhouettes
    g.beginPath();
    if (animal === 'deer') {
      g.ellipse(-4, 6, 44, 18, -.18, 0, 7); g.fill();
      g.beginPath(); g.moveTo(30, -6); g.lineTo(52, -44); g.lineTo(64, -40); g.lineTo(44, 0); g.fill(); // neck
      g.beginPath(); g.ellipse(60, -46, 14, 8, -.3, 0, 7); g.fill();
      g.lineWidth = 4; g.strokeStyle = '#1b1b1b'; g.beginPath(); g.moveTo(54, -54); g.lineTo(46, -76); g.moveTo(50, -64); g.lineTo(38, -70); g.moveTo(60, -54); g.lineTo(66, -78); g.stroke();
      g.lineWidth = 8; g.beginPath(); g.moveTo(-30, 14); g.lineTo(-62, 44); g.moveTo(-22, 18); g.lineTo(-40, 56); g.moveTo(20, 16); g.lineTo(46, 46); g.moveTo(26, 12); g.lineTo(58, 30); g.stroke();
    } else {
      g.ellipse(-6, 4, 50, 24, 0, 0, 7); g.fill();
      g.beginPath(); g.moveTo(-20, -18); g.quadraticCurveTo(10, -40, 36, -16); g.fill(); // hump
      g.beginPath(); g.moveTo(36, -12); g.lineTo(62, -6); g.lineTo(70, 14); g.lineTo(56, 20); g.lineTo(38, 8); g.fill(); // head
      g.beginPath(); g.ellipse(44, -30, 16, 7, -.4, 0, 7); g.fill(); // antler paddle
      g.lineWidth = 9; g.strokeStyle = '#1b1b1b'; g.beginPath(); for (const lx of [-40, -26, 18, 30]) { g.moveTo(lx, 20); g.lineTo(lx + (lx < 0 ? -4 : 4), 64); } g.stroke();
    }
    g.restore();
  };
  const board = (i, bg, fg, l1, l2, l3) => {
    const [x, y] = cell(i); g.fillStyle = bg; g.fillRect(x, y, 256, 256);
    g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(x + 10, y + 50, 236, 156);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 44px Georgia, "Times New Roman", serif'; g.fillText(l1, x + 128, y + 100);
    g.font = 'bold 34px Georgia, "Times New Roman", serif'; if (l2) g.fillText(l2, x + 128, y + 150);
    if (l3) { g.font = '24px Georgia, serif'; g.fillText(l3, x + 128, y + 186); }
  };
  diamond(CELL.deer, 'deer'); diamond(CELL.moose, 'moose');
  board(CELL.lobster, '#f2ede2', '#9a2a22', 'LIVE', 'LOBSTER', 'fresh off the boat');
  board(CELL.berries, '#2b3d6b', '#f3efe0', 'WILD', 'BLUEBERRIES', 'pick your own');
  board(CELL.store, '#1f3b2b', '#f1e7c8', 'GENERAL', 'STORE', 'est. 1891');
  board(CELL.firewood, '#6a4a2a', '#f4e8cc', 'FIREWOOD', 'BY THE CORD', 'seasoned');
  board(CELL.maple, '#7a2f1a', '#f6e6c4', 'MAPLE', 'SYRUP', 'made here');
  board(CELL.bait, '#e9e3d0', '#1f3b5a', 'BAIT &', 'TACKLE', 'crawlers');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Mile markers: green plate, "MILE" over 0.1 .. 1.6 (the whole map is under two miles across)
function mileAtlas() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
  for (let i = 0; i < 16; i++) {
    const x = (i % 4) * 128, y = Math.floor(i / 4) * 128;
    g.fillStyle = '#1d6b3a'; g.fillRect(x, y, 128, 128); g.strokeStyle = '#f2f2ea'; g.lineWidth = 5; g.strokeRect(x + 8, y + 8, 112, 112);
    g.fillStyle = '#f2f2ea'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 26px Arial, Helvetica, sans-serif'; g.fillText('MILE', x + 64, y + 40);
    g.font = 'bold 46px Arial, Helvetica, sans-serif'; g.fillText(((i + 1) / 10).toFixed(1), x + 64, y + 84);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function welcomeTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#204a32'; g.fillRect(0, 0, 1024, 512);
  g.strokeStyle = '#efe4c2'; g.lineWidth = 14; g.strokeRect(22, 22, 980, 468);
  // little pines + river line, original art
  g.fillStyle = '#2f6a46'; for (const [px, s] of [[90, 1], [150, .8], [880, .9], [940, 1.1]]) { g.beginPath(); g.moveTo(px, 300 - 140 * s); g.lineTo(px + 46 * s, 330); g.lineTo(px - 46 * s, 330); g.closePath(); g.fill(); }
  g.strokeStyle = '#7fb3c9'; g.lineWidth = 8; g.beginPath(); g.moveTo(60, 400); g.bezierCurveTo(300, 360, 700, 440, 964, 396); g.stroke();
  g.fillStyle = '#efe4c2'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'italic 54px Georgia, "Times New Roman", serif'; g.fillText('Welcome to', 512, 110);
  g.font = 'bold 132px Georgia, "Times New Roman", serif'; g.fillText('RIVERSIDE', 512, 230);
  g.font = 'bold 66px Georgia, "Times New Roman", serif'; g.fillText('MAINE', 512, 336);
  g.font = 'italic 32px Georgia, serif'; g.fillText('The way life should be quiet', 512, 438);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// ---------- geometry helpers ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
function paint(g, color) {
  if (g.index) g = g.toNonIndexed();
  const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
function mat4(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e); return new THREE.Matrix4().compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz));
}
// Collects coloured parts in world space, bucketed by chunk.
class Parts {
  constructor() { this.b = new Map(); this.signs = []; this.miles = []; }
  add(geo, color, local, base) { const g = paint(geo, color); if (local) g.applyMatrix4(local); if (base) g.applyMatrix4(base); g.computeBoundingBox(); const c = g.boundingBox.getCenter(_v); const k = Math.floor(c.x / CHUNK) + ',' + Math.floor(c.z / CHUNK); (this.b.get(k) || this.b.set(k, []).get(k)).push(g); }
  box(w, h, d, color, x, y, z, base, ry = 0, rx = 0, rz = 0) { this.add(new THREE.BoxGeometry(w, h, d), color, mat4(x, y, z, rx, ry, rz), base); }
  cyl(rt, rb, h, color, x, y, z, base, rx = 0, ry = 0, rz = 0, seg = 7) { this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, mat4(x, y, z, rx, ry, rz), base); }
  ball(r, color, x, y, z, base, sx = 1, sy = 1, sz = 1, det = 1) { this.add(new THREE.IcosahedronGeometry(r, det), color, mat4(x, y, z, 0, 0, 0, sx, sy, sz), base); }
  // textured quad from the sign atlas (cell index), both-sided via a dark back box added separately
  sign(cell, w, h, x, y, z, base, ry = 0, rz = 0) { const g = new THREE.PlaneGeometry(w, h); const u0 = (cell % 4) / 4, v1 = 1 - Math.floor(cell / 4) / 2, v0 = v1 - .5, uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * .25, v0 + uv.getY(i) * .5); g.applyMatrix4(mat4(x, y, z, 0, ry, rz)); g.applyMatrix4(base); this.signs.push(g); }
  mile(i, w, x, y, z, base, ry = 0) { const g = new THREE.PlaneGeometry(w, w); const u0 = (i % 4) / 4, v1 = 1 - Math.floor(i / 4) / 4, v0 = v1 - .25, uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * .25, v0 + uv.getY(k) * .25); g.applyMatrix4(mat4(x, y, z, 0, ry, 0)); g.applyMatrix4(base); this.miles.push(g); }
  build(group) {
    let n = 0;
    for (const list of this.b.values()) { const geo = mergeGeometries(list, false); list.forEach(g => g.dispose()); if (!geo) continue; geo.computeBoundingSphere(); const m = new THREE.Mesh(geo, MAT); m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.name = 'roadside'; group.add(m); n++; }
    for (const [list, mt, nm] of [[this.signs, SIGN_MAT, 'roadside-signs'], [this.miles, MILE_MAT, 'roadside-miles']]) {
      if (!list.length) continue; const geo = mergeGeometries(list, false); list.forEach(g => g.dispose()); if (!geo) continue; geo.computeBoundingSphere(); const m = new THREE.Mesh(geo, mt); m.matrixAutoUpdate = false; m.name = nm; group.add(m); n++;
    }
    return n;
  }
}

// ---------- instanced vegetation ----------
let PINE = null, BIRCH = null, BUSH = null;
function vegGeos() {
  if (PINE) return;
  const tr = paint(new THREE.CylinderGeometry(.18, .3, 2.6, 6), '#5a3f2a'); tr.translate(0, 1.3, 0);
  const cn = (r, h, y, c) => { const g = paint(new THREE.ConeGeometry(r, h, 8), c); g.translate(0, y, 0); return g; };
  PINE = mergeGeometries([tr, cn(2.1, 3.6, 3.4, '#2c5530'), cn(1.65, 3.0, 5.1, '#336138'), cn(1.1, 2.4, 6.7, '#3b6d3e'), cn(.6, 1.5, 8.0, '#437844')]);
  // paper birch: white trunk with dark bands, light airy crown
  const trunk = new THREE.CylinderGeometry(.12, .17, 5.2, 7, 8); trunk.translate(0, 2.6, 0);
  { const g = trunk.toNonIndexed(); const p = g.attributes.position, a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), band = (Math.sin(y * 7.3) > .82 || Math.sin(y * 3.1 + 1) > .93); const c = band ? [.16, .15, .14] : [.92, .91, .87]; a.set(c, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
    const cr = (r, x, y, z, c) => { const q = paint(new THREE.IcosahedronGeometry(r, 1), c); q.scale(1, .85, 1); q.translate(x, y, z); return q; };
    BIRCH = mergeGeometries([g, cr(1.25, 0, 5.4, 0, '#8fb04c'), cr(.95, .55, 4.6, .3, '#9cbc56'), cr(.85, -.5, 4.8, -.35, '#86a845'), cr(.7, .1, 6.3, -.1, '#a6c460')]); }
  // lowbush blueberry: flattened clump, vertex colour lets instances tint red (fall barrens) to green
  const b1 = paint(new THREE.IcosahedronGeometry(.5, 1), '#ffffff'); b1.scale(1.3, .45, 1.1); b1.translate(0, .16, 0);
  const b2 = paint(new THREE.IcosahedronGeometry(.32, 1), '#e8e8e8'); b2.scale(1.2, .5, 1); b2.translate(.45, .14, .2);
  const berries = []; for (let i = 0; i < 5; i++) { const g = paint(new THREE.IcosahedronGeometry(.06, 0), '#3a4aa8'); g.translate(Math.cos(i * 1.3) * .4, .32, Math.sin(i * 1.3) * .32); berries.push(g); }
  BUSH = mergeGeometries([b1, b2, ...berries]);
}
const VEG_MAT = () => { if (!VEG_MAT.m) { VEG_MAT.m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }); VEG_MAT.m.userData.shared = true; } return VEG_MAT.m; };
function instanced(group, geo, list, name, W = null, k = 1.6) {
  if (!list.length) return 0;
  const im = new THREE.InstancedMesh(geo.clone(), VEG_MAT(), list.length); const cc = new THREE.Color();
  list.forEach((s, i) => { im.setMatrixAt(i, mat4(s.x, s.y, s.z, 0, s.ry, 0, s.s, s.s * (s.sy || 1), s.s)); cc.set(s.c || '#ffffff'); im.setColorAt(i, cc); });
  im.castShadow = false; im.receiveShadow = true; im.name = name; im.computeBoundingSphere(); group.add(im); if (W) trackTrees(W, im, k); return 1;
}

// ---------- props (local frame: +z faces the road) ----------
const MAILBOX_C = ['#2d3a4a', '#c9c3b5', '#3a5a3a', '#8a2b26', '#1f1f22'];
function mailbox(P, base, r) {
  P.box(.09, 1.05, .09, '#6b5134', 0, .52, 0, base);
  P.box(.24, .2, .46, MAILBOX_C[Math.floor(r() * MAILBOX_C.length)], 0, 1.12, .05, base);
  P.cyl(.12, .12, .46, MAILBOX_C[Math.floor(r() * MAILBOX_C.length)], 0, 1.21, .05, base, Math.PI / 2, 0, 0, 10);
  P.box(.02, .18, .05, '#c8302a', .14, 1.26, -.08, base); P.box(.02, .05, .12, '#c8302a', .14, 1.33, -.02, base);
}
function woodpile(P, base, r) {
  const bark = ['#6b4a2e', '#5e4128', '#74513a'];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) {
    const x = (i - (3 - row) / 2) * .27, y = .13 + row * .23;
    P.cyl(.12, .12, 1.15, bark[(i + row) % 3], x, y, 0, base, Math.PI / 2, 0, 0, 7);
    P.cyl(.1, .1, .02, '#c9a874', x, y, .58, base, Math.PI / 2, 0, 0, 7);
  }
  P.box(.06, 1.0, .06, '#4a3a2a', -.62, .5, 0, base); P.box(.06, 1.0, .06, '#4a3a2a', .62, .5, 0, base);
  if (r() < .5) { P.box(.38, .38, .38, '#7a5636', .95, .19, .1, base, .3); P.box(.05, .5, .05, '#5a4632', .95, .62, .1, base, 0, .3); }
}
function stoneWall(P, base, r, L) {
  const greys = ['#7d7a72', '#8e8a80', '#6a675f', '#757a68', '#9a958a'];
  for (let course = 0; course < 2; course++) {
    let x = -L / 2 + r() * .2;
    while (x < L / 2) { const s = .22 + r() * .14; P.ball(s, greys[Math.floor(r() * greys.length)], x + s * .8, s * .75 + course * .36, (r() - .5) * .14, base, 1.25, .8, 1, 0); x += s * 1.55; }
  }
}
function crossingSign(P, base, moose) {
  P.box(.08, 2.4, .08, '#8d9096', 0, 1.2, -.05, base);
  P.box(1.02, 1.02, .04, '#3a3d42', 0, 2.25, -.09, base, 0, 0, Math.PI / 4);
  P.sign(moose ? CELL.moose : CELL.deer, 1.45, 1.45, 0, 2.25, -.06, base);
}
function boardSign(P, base, cell, w = 1.7) {
  P.box(.1, 2.0, .1, '#5a4632', -w * .42, 1.0, 0, base); P.box(.1, 2.0, .1, '#5a4632', w * .42, 1.0, 0, base);
  P.box(w + .06, w + .06, .06, '#3a2c20', 0, 1.6, -.04, base);
  P.sign(cell, w, w, 0, 1.6, 0, base);
}
function lobsterShack(P, base, r) {
  const wall = r() < .5 ? '#8f8a80' : '#8b3a2e', trim = '#efe9dc', roof = '#4d4f52';
  const W = 4.2, D = 3.4, H = 2.5;
  P.box(W, H, D, wall, 0, H / 2, 0, base);
  // gable roof: two sloped slabs + gable triangles
  const rl = Math.hypot(W / 2, 1.1) + .25, ang = Math.atan2(1.1, W / 2);
  P.box(rl, .12, D + .4, roof, -W / 4, H + .55, 0, base, 0, 0, ang);
  P.box(rl, .12, D + .4, roof, W / 4, H + .55, 0, base, 0, 0, -ang);
  { const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-W / 2, 0, 0, W / 2, 0, 0, 0, 1.1, 0], 3)); tri.computeVertexNormals();
    for (const zz of [D / 2 + .001, -D / 2 - .001]) { const g = tri.clone(); if (zz < 0) g.rotateY(Math.PI); P.add(g, wall, mat4(0, H, zz), base); } }
  P.box(.9, 1.8, .06, '#3a2a20', -.9, .9, D / 2 + .03, base); P.box(1.0, .1, .08, trim, -.9, 1.85, D / 2 + .04, base);
  P.box(.9, .7, .05, '#9ec4d4', .9, 1.5, D / 2 + .03, base); P.box(1.0, .08, .08, trim, .9, 1.9, D / 2 + .04, base); P.box(1.0, .08, .08, trim, .9, 1.12, D / 2 + .04, base);
  // buoys on the side wall (striped capsules)
  const bc = [['#d8352a', '#f2f0e8'], ['#f2c230', '#2a6a4a'], ['#2a5aa8', '#f2f0e8'], ['#f07a2a', '#1f1f22'], ['#e9e6dc', '#2a6a4a']];
  for (let i = 0; i < 7; i++) { const [a, b] = bc[Math.floor(r() * bc.length)]; const x = W / 2 + .07, y = .9 + (i % 2) * .55 + r() * .1, z = -1.2 + i * .38;
    P.add(new THREE.CapsuleGeometry(.1, .22, 2, 8), a, mat4(x + .04, y, z), base); P.add(new THREE.CylinderGeometry(.105, .105, .08, 8), b, mat4(x + .04, y + .04, z), base); P.box(.02, .3, .02, '#c8bfa8', x + .04, y + .3, z, base); }
  // trap stacks out front
  const tc = ['#3f6b5a', '#b8a24a', '#2f5a72', '#7a3a2a'];
  for (let s = 0; s < 2; s++) for (let k = 0; k < 2 + Math.floor(r() * 2); k++) {
    const x = -2.9 - s * .02, z = -.9 + s * 1.0, y = .23 + k * .46, c = tc[Math.floor(r() * tc.length)];
    P.box(.95, .44, .62, c, x, y, z, base, (r() - .5) * .12); P.box(.97, .05, .64, '#1f2a2a', x, y + .2, z, base);
  }
  // rope coil + a crate
  P.add(new THREE.TorusGeometry(.26, .06, 6, 14), '#c9b98a', mat4(2.6, .07, 1.4, Math.PI / 2), base);
  P.box(.6, .45, .5, '#7a5a3a', 2.65, .23, .4, base, .2);
}
function generalStore(P, base) {
  const W = 9, D = 7, H = 4;
  P.box(W, H, D, '#e6e1d4', 0, H / 2, 0, base);
  P.box(W + .4, .22, D + .4, '#7a2f24', 0, H + .1, 0, base);
  P.box(W * .8, 1.6, .12, '#e6e1d4', 0, H + .9, D / 2 - .1, base); // false front
  P.box(4.2, 1.1, .08, '#1f3b2b', 0, H + .95, D / 2 - .02, base);
  P.sign(CELL.store, 1.1, 1.1, 0, H + .95, D / 2 + .03, base);
  // porch
  P.box(W, .25, 2.4, '#7a6248', 0, .12, D / 2 + 1.2, base);
  P.box(W, .14, 2.6, '#5a4a3a', 0, 3.0, D / 2 + 1.25, base, 0, -.08);
  for (const x of [-W / 2 + .3, -1.5, 1.5, W / 2 - .3]) P.box(.18, 2.8, .18, '#efe9dc', x, 1.5, D / 2 + 2.3, base);
  P.box(1.1, 2.1, .08, '#4a3020', 0, 1.15, D / 2 + .02, base);
  for (const x of [-2.8, 2.8]) { P.box(1.8, 1.3, .06, '#9ec4d4', x, 1.8, D / 2 + .02, base); P.box(1.9, .1, .1, '#efe9dc', x, 2.5, D / 2 + .04, base); }
  P.box(1.6, .1, .45, '#7a5a3a', -3, .7, D / 2 + 1.6, base); P.box(.1, .45, .4, '#5a4632', -3.7, .45, D / 2 + 1.6, base); P.box(.1, .45, .4, '#5a4632', -2.3, .45, D / 2 + 1.6, base);
  P.box(.5, .9, .5, '#2f5a72', 3.6, .7, D / 2 + 1.7, base); // ice chest
  P.box(.9, .7, .6, '#7a5636', W / 2 + .8, .35, 1.2, base, .2); P.box(.8, .6, .55, '#6b4a2e', W / 2 + .7, .3, -.2, base, -.1);
}
function farmStand(P, base, r) {
  P.box(2.6, .1, 1.2, '#7a5a3a', 0, .85, 0, base);
  for (const [x, z] of [[-1.2, -.5], [1.2, -.5], [-1.2, .5], [1.2, .5]]) P.box(.08, .85, .08, '#5a4632', x, .42, z, base);
  for (const [x, z] of [[-1.2, -.55], [1.2, -.55]]) P.box(.08, 2.2, .08, '#5a4632', x, 1.1, z, base);
  P.box(2.9, .08, 1.6, '#3f6a4a', 0, 2.2, -.1, base, 0, .16);
  for (let i = 0; i < 4; i++) { const x = -.9 + i * .6; P.cyl(.2, .15, .18, '#b08a54', x, .99, .1, base, 0, 0, 0, 10); P.ball(.17, '#34407a', x, 1.08, .1, base, 1, .45, 1, 1); }
  P.sign(CELL.berries, 1.0, 1.0, 0, 1.55, -.5 + .06, base);
  P.box(1.06, 1.06, .04, '#2b3d6b', 0, 1.55, -.5 + .02, base);
}
function mileMarker(P, base, i) {
  P.box(.07, 1.2, .07, '#8d9096', 0, .6, -.03, base);
  P.box(.46, .46, .03, '#1d6b3a', 0, 1.05, -.05, base);
  P.mile(i, .42, 0, 1.05, -.03, base);
}
function welcomeSign(group, x, z, ry, y = 0) {
  mats();
  const P = new Parts(); const base = mat4(x, y, z, 0, ry, 0);
  for (const sx of [-2.1, 2.1]) { P.box(.26, 3.6, .26, '#5a4632', sx, 1.8, -.05, base); P.box(.36, .2, .36, '#4a3a2a', sx, 3.62, -.05, base); }
  P.box(4.6, 2.3, .14, '#3a2c20', 0, 2.25, -.12, base);
  // stone planter with a few flowers
  for (let i = 0; i < 9; i++) P.ball(.28, i % 2 ? '#7d7a72' : '#8e8a80', -2 + i * .5, .22, .55, base, 1.2, .8, 1, 0);
  for (let i = 0; i < 8; i++) P.ball(.12, ['#d24a5a', '#f2c230', '#e9e6dc', '#9a5ad2'][i % 4], -1.8 + i * .5, .52, .6, base, 1, 1, 1, 0);
  P.build(group);
  const tex = welcomeTex();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.15), new THREE.MeshStandardMaterial({ map: tex, roughness: .7 }));
  face.position.set(0, 2.25, -.04); const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.add(face); g.name = 'welcome-riverside'; group.add(g);
  return g;
}

// ---------- placement ----------

// General-store porch bench: local (-3, D/2+1.6) with D=7, facing the road (local +z).
function addStorePorchSeat(W, it) {
  const D = 7, lx = -3, lz = D / 2 + 1.6, c = Math.cos(it.ry), s = Math.sin(it.ry);
  const x = it.x + lx * c + lz * s, z = it.z - lx * s + lz * c;
  const id = 'porch:store:' + it.x.toFixed(1) + ',' + it.z.toFixed(1);
  if (byId(W, id)) return;
  addSeat(W, { id, kind: 'bench', x, z, ry: it.ry, slots: 2, slotGap: .55, back: 0, sitY: it.y || 0, hipY: (it.y || 0) + .75, reach: 1.5 });
}

export function addRoadsideWelcome(W) {
  // Town entrances on the main east road (z = 24) and the north road (x = 0). Facing drivers heading into town.
  if (!W || W._welcome) return; W._welcome = [];
  const spots = [
    { x: 228, z: 15.2, ry: Math.PI / 2 },    // east road, south shoulder, readable when driving west into town
    { x: 11, z: 190, ry: 0 },               // north road, east shoulder, readable when driving south into town
    { x: -11, z: -190, ry: Math.PI },       // south road
    { x: -226, z: 34.5, ry: -Math.PI / 2 }, // west road toward Hunter Cabins
  ];
  const prevNo = W.noTree || (() => false); W.noTree = (x, z) => prevNo(x, z) || spots.some(s => Math.hypot(x - s.x, z - s.z) < 9);
  for (const s of spots) {
    try { W._welcome.push(welcomeSign(W.root, s.x, s.z, s.ry));
      const side = Math.abs(Math.sin(s.ry)) > .5; // rotated a quarter turn: the board runs along z
      if (W.col) { if (side) W.col.add(s.x - .4, s.x + .4, s.z - 2.4, s.z + 2.4, 'sign', true); else W.col.add(s.x - 2.4, s.x + 2.4, s.z - .4, s.z + .4, 'sign', true); }
    } catch (e) { console.warn('[roadside] welcome', e); }
  }
}

export function addRoadside(W, group, zone, first, h) {
  if (!W || !group || !zone) return;
  mats(); vegGeos();
  W._roadside = W._roadside || {};
  let plan = W._roadside[zone.id];
  if (!plan) { plan = W._roadside[zone.id] = planZone(W, zone, h); }
  const P = new Parts(); const r = mulberry(plan.seed);
  for (const it of plan.items) {
    const base = mat4(it.x, it.y, it.z, 0, it.ry, 0);
    if (it.k === 'mailbox') mailbox(P, base, r);
    else if (it.k === 'woodpile') woodpile(P, base, r);
    else if (it.k === 'wall') stoneWall(P, base, r, it.L);
    else if (it.k === 'deer' || it.k === 'moose') crossingSign(P, base, it.k === 'moose');
    else if (it.k === 'board') boardSign(P, base, it.cell);
    else if (it.k === 'shack') lobsterShack(P, base, r);
    else if (it.k === 'store') generalStore(P, base);
    else if (it.k === 'stand') farmStand(P, base, r);
    else if (it.k === 'mile') mileMarker(P, base, it.i);
  }
  let calls = P.build(group);
  calls += instanced(group, PINE, plan.pines, 'roadside-pines', W, 1.7);
  calls += instanced(group, BIRCH, plan.birches, 'roadside-birch', W, 1.5);
  calls += instanced(group, BUSH, plan.bushes, 'roadside-berries', W, .6);
  if (first && !plan.colDone) {
    plan.colDone = true;
    for (const c of plan.cols) W.col.add(c[0], c[1], c[2], c[3], c[4] || 'prop', true);
    for (const it of plan.items) { if (it.k !== 'shack' && it.k !== 'store') continue; const st = it.k === 'store'; const w = st ? 9 : 4.2, d = st ? 7 : 3.4, c = Math.cos(it.ry), s = Math.sin(it.ry); const ex = (w * Math.abs(c) + d * Math.abs(s)) / 2, ez = (w * Math.abs(s) + d * Math.abs(c)) / 2;
      registerShell(W, { id: 'sh-rs-' + it.k + '-' + Math.round(it.x) + '_' + Math.round(it.z), kind: st ? 'store' : 'shed', cx: it.x, cz: it.z, w, d, th: it.ry, y: it.y, h: st ? 3.4 : 2.4, door: { x: st ? 0 : -.9, w: st ? 1.1 : .9 }, winSpots: st ? [{ f: 'f', u: -2.8, w: 1.8, y0: 1.15, y1: 2.45 }, { f: 'f', u: 2.8, w: 1.8, y0: 1.15, y1: 2.45 }] : [{ f: 'f', u: .9, w: .9, y0: 1.15, y1: 1.85 }], solid: [it.x - ex, it.x + ex, it.z - ez, it.z + ez], wall: st ? '#e6dccb' : '#cdbfa6' }); }
  }
  if (!plan.seatsDone) {
    plan.seatsDone = true;
    for (const it of plan.items) if (it.k === 'store') addStorePorchSeat(W, it);
  }
  plan.calls = calls;
  (W._roadsideStats || (W._roadsideStats = {}))[zone.id] = { items: plan.items.length, pines: plan.pines.length, birches: plan.birches.length, bushes: plan.bushes.length, calls };
}

function planZone(W, zone, h) {
  const { onAnyRoad, inRiver, inSea, inClearing, heightAt } = h;
  const id = zone.id, island = ISLAND_IDS.has(id), farm = FARM_IDS.has(id);
  let sd = 0; for (const ch of id) sd = (sd * 31 + ch.charCodeAt(0)) | 0;
  const r = mulberry(8400 + Math.abs(sd) % 9000);
  const items = [], pines = [], birches = [], bushes = [], cols = [], taken = [];
  const col = W.col;
  const inTown = (x, z, pad) => Math.abs(x) < TOWN.x + pad && Math.abs(z) < TOWN.z + pad;
  const inZone = (x, z) => x > zone.x0 + 2 && x < zone.x1 - 2 && z > zone.z0 + 2 && z < zone.z1 - 2;
  const land = (x, z, pad) => island ? onIslandLand(x, z, -pad) : !inSea(x, z, pad);
  const flat = (x, z, rad) => { const y0 = heightAt(W, x, z); for (const [dx, dz] of [[rad, 0], [-rad, 0], [0, rad], [0, -rad]]) if (Math.abs(heightAt(W, x + dx, z + dz) - y0) > Math.max(.35, rad * .18)) return false; return true; };
  const free = (x, z, rad, roadPad) => {
    if (!inZone(x, z) || inTown(x, z, 6)) return false;
    if (onAnyRoad(W, x, z, roadPad)) return false;
    if (inRiver(x, z, rad + 3) || !land(x, z, rad + 1.5) || inClearing(x, z)) return false;
    for (const s of GAS_STATIONS) if (Math.hypot(x - s.x, z - s.z) < 26 + rad) return false;
    if (col.hit(x, z, rad)) return false;
    for (const t of taken) if (Math.hypot(t[0] - x, t[1] - z) < t[2] + rad) return false;
    return flat(x, z, Math.max(1, rad));
  };
  const take = (x, z, rad) => taken.push([x, z, rad]);
  const box = (x, z, ry, hw, hd, tag) => { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)); const ex = hw * c + hd * s, ez = hw * s + hd * c; cols.push([x - ex, x + ex, z - ez, z + ez, tag]); };
  const put = (k, x, z, ry, o = {}) => { items.push(Object.assign({ k, x, y: heightAt(W, x, z), z, ry }, o)); };

  // road pieces that touch this zone, clipped to it
  const segs = [];
  for (const rd of (W.wildRoads || [])) {
    const x0 = Math.max(rd.x0, zone.x0), x1 = Math.min(rd.x1, zone.x1), z0 = Math.max(rd.z0, zone.z0), z1 = Math.min(rd.z1, zone.z1);
    if (x1 - x0 < 4 || z1 - z0 < 4) continue;
    const alongX = (x1 - x0) >= (z1 - z0);
    const len = alongX ? x1 - x0 : z1 - z0; if (len < 30) continue;
    segs.push({ x0, x1, z0, z1, alongX, len, half: (alongX ? z1 - z0 : x1 - x0) / 2, dirt: !!rd.dirt, full: rd });
  }
  let storeDone = !(id === 'river' || id === 'ne' || id === 'wext' || id === 'heron'), standDone = !farm, shackN = 0;
  for (const sg of segs) {
    const cx = (sg.x0 + sg.x1) / 2, cz = (sg.z0 + sg.z1) / 2;
    // world point at distance t along the road, offset `off` from the centre line on side sd (+1 / -1)
    const at = (t, sd, off) => sg.alongX ? [sg.x0 + t, cz + sd * (sg.half + off)] : [cx + sd * (sg.half + off), sg.z0 + t];
    // facing: local +z towards the road
    const face = (sd) => sg.alongX ? (sd > 0 ? Math.PI : 0) : (sd > 0 ? -Math.PI / 2 : Math.PI / 2);
    // along-road heading (for signs that face oncoming traffic)
    const head = (dir) => sg.alongX ? (dir > 0 ? -Math.PI / 2 : Math.PI / 2) : (dir > 0 ? Math.PI : 0);
    // mile markers: a small green post each time the road crosses another 0.1 mile from the town centre
    if (!sg.dirt) { let prev = -1; for (let q = 4; q < sg.len - 4; q += 2) { const [mx, mz] = at(q, 1, 1.7); const tenth = Math.floor(Math.hypot(mx, mz) / 160.934); if (prev >= 0 && tenth !== prev) { const i = Math.max(tenth, prev); if (i >= 1 && i <= 16 && free(mx, mz, .35, .9)) { put('mile', mx, mz, head(tenth > prev ? 1 : -1), { i: i - 1 }); take(mx, mz, .8); box(mx, mz, 0, .12, .12, 'sign'); } } prev = tenth; } }
    let t = 10 + r() * 12, signT = 30 + r() * 60;
    while (t < sg.len - 10) {
      const sd = r() < .5 ? 1 : -1;
      if (t > signT) {
        signT = t + 110 + r() * 90;
        const k = (id === 'nw' || id === 'next' || id === 'ridge' || id === 'wext') && r() < .55 ? 'moose' : 'deer';
        const [sx, sz] = at(t, 1, 2.0);
        if (!island && free(sx, sz, .5, 1.2)) { put(k, sx, sz, head(1)); take(sx, sz, 1.2); box(sx, sz, 0, .15, .15, 'sign'); }
      }
      const roll = r();
      let placed = false;
      if (island || (shackN < 2 && (Math.abs(cx) > 700 || Math.abs(cz) > 680) && roll < .22)) {
        if (roll < .34) { const [x, z] = at(t, sd, 9 + r() * 4); const ry = face(sd); if (free(x, z, 4.4, 4.8)) { put('shack', x, z, ry); take(x, z, 4.8); box(x, z, ry, 3.6, 2.0, 'shack'); shackN++; placed = true;
            const [bx, bz] = at(t + 5.5, sd, 2.2); if (free(bx, bz, .9, 1.2)) { put('board', bx, bz, face(sd), { cell: CELL.lobster }); take(bx, bz, 1); box(bx, bz, 0, .9, .1, 'sign'); } } }
      }
      if (!placed && !storeDone && roll > .5 && roll < .62) {
        const [x, z] = at(t, sd, 12); const ry = face(sd);
        if (free(x, z, 7.5, 7.5)) { put('store', x, z, ry); take(x, z, 8.5); box(x, z, ry, 4.6, 3.6, 'store'); storeDone = true; placed = true; }
      }
      if (!placed && !standDone && roll > .62 && roll < .8) {
        const [x, z] = at(t, sd, 4.5); const ry = face(sd);
        if (free(x, z, 1.8, 2.2)) {
          put('stand', x, z, ry); take(x, z, 2.2); box(x, z, ry, 1.4, .7, 'stand'); standDone = true; placed = true;
          // a barren behind the stand
          for (let i = 0; i < 160; i++) { const [bx, bz] = at(t - 14 + r() * 28, sd, 8 + r() * 16); if (!free(bx, bz, .6, 2)) continue; bushes.push({ x: bx, y: heightAt(W, bx, bz), z: bz, ry: r() * 6.28, s: .5 + r() * .4, sy: .8 + r() * .9, c: r() < .45 ? '#a8402e' : r() < .5 ? '#6f8a3c' : '#8a5530' }); take(bx, bz, .4); }
        }
      }
      if (!placed) {
        const w = farm ? { wall: .3, mailbox: .2, woodpile: .1, berries: .2, board: .08, pine: .06, birch: .06 }
          : island ? { mailbox: .2, woodpile: .2, wall: .1, board: .1, pine: .2, birch: .2 }
          : { pine: .34, birch: .2, mailbox: .14, woodpile: .14, wall: .1, board: .08 };
        let u = r(), k = 'pine'; for (const key in w) { u -= w[key]; if (u <= 0) { k = key; break; } }
        if (k === 'mailbox') { const [x, z] = at(t, sd, 1.4); if (free(x, z, .3, .8)) { put('mailbox', x, z, face(sd)); take(x, z, .8); box(x, z, 0, .2, .2, 'prop');
            if (r() < .45) { const [wx, wz] = at(t + 2.2, sd, 7 + r() * 3); if (free(wx, wz, .9, 2)) { put('woodpile', wx, wz, face(sd) + (r() - .5) * .4); take(wx, wz, 1.2); box(wx, wz, face(sd), .75, .3, 'prop'); } } } }
        else if (k === 'woodpile') { const [x, z] = at(t, sd, 4 + r() * 5); const ry = face(sd) + (r() - .5) * .5; if (free(x, z, .9, 2)) { put('woodpile', x, z, ry); take(x, z, 1.3); box(x, z, ry, .75, .3, 'prop'); } }
        else if (k === 'wall') {
          const L = 8 + r() * 10, off = 4 + r() * 3; const [x, z] = at(t + L / 2, sd, off); const ry = sg.alongX ? 0 : Math.PI / 2;
          const ok = free(x, z, 1, 2) && (() => { for (let q = -L / 2; q <= L / 2; q += 2) { const px = sg.alongX ? x + q : x, pz = sg.alongX ? z : z + q; if (!free(px, pz, .5, 2)) return false; } return true; })();
          if (ok) { put('wall', x, z, ry, { L }); for (let q = -L / 2; q <= L / 2; q += 2) { const px = sg.alongX ? x + q : x, pz = sg.alongX ? z : z + q; take(px, pz, 1.1); } box(x, z, ry, L / 2 + .3, .35, 'wall'); t += L; }
        }
        else if (k === 'board') { const cells = farm ? [CELL.maple, CELL.berries, CELL.firewood] : island ? [CELL.bait, CELL.lobster] : [CELL.firewood, CELL.maple, CELL.bait]; const [x, z] = at(t, sd, 2.2); if (free(x, z, .9, 1.2)) { put('board', x, z, face(sd), { cell: cells[Math.floor(r() * cells.length)] }); take(x, z, 1.2); box(x, z, 0, .9, .15, 'sign'); } }
        else if (k === 'berries') { for (let i = 0; i < 40; i++) { const [bx, bz] = at(t - 10 + r() * 20, sd, 7 + r() * 12); if (!free(bx, bz, .6, 2)) continue; bushes.push({ x: bx, y: heightAt(W, bx, bz), z: bz, ry: r() * 6.28, s: .5 + r() * .4, sy: .8 + r() * .9, c: r() < .5 ? '#a8402e' : '#6f8a3c' }); take(bx, bz, .4); } }
        else if (k === 'pine' || k === 'birch') {
          const n = k === 'pine' ? 5 + Math.floor(r() * 7) : 3 + Math.floor(r() * 4); const list = k === 'pine' ? pines : birches;
          const [cx2, cz2] = at(t, sd, (k === 'pine' ? 12 : 9) + r() * 6);
          for (let i = 0; i < n; i++) { const a = r() * 6.28, d = r() * (k === 'pine' ? 7 : 4); const x = cx2 + Math.cos(a) * d, z = cz2 + Math.sin(a) * d;
            if (!free(x, z, .8, 4.5)) continue; const s = k === 'pine' ? .85 + r() * .6 : .8 + r() * .45;
            list.push({ x, y: heightAt(W, x, z) - .05, z, ry: r() * 6.28, s, sy: .9 + r() * .3, c: k === 'pine' ? new THREE.Color().setScalar(.82 + r() * .3).getStyle() : (r() < .3 ? '#ffe08a' : '#ffffff') });
            take(x, z, k === 'pine' ? 1.6 : 1.0); cols.push([x - .3, x + .3, z - .3, z + .3, 'tree']); }
        }
      }
      t += 14 + r() * 18;
    }
  }
  return { seed: 9100 + Math.abs(sd) % 5000, items, pines, birches, bushes, cols, colDone: false };
}
