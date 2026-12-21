// Cartoon hands + a single per-item hold table (story, online, NPCs, store items).
// Original low-poly procedural hands (© Lone Keem Studios): palm, thumb and four fingers,
// with baked grip poses so fingers curl around a handle. Phone-friendly: one merged mesh per hand.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _v = new THREE.Vector3(), _mm = new THREE.Matrix4();
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();

function sampleColor(tex, uvs) {
  try {
    const im = tex.image; const w = im.width, h = im.height, c = document.createElement('canvas');
    c.width = w > 2048 ? 1024 : w; c.height = h > 2048 ? 1024 : h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, c.width, c.height);
    const col = [];
    for (const [u, v] of uvs) {
      const px = x.getImageData(Math.min(c.width - 1, Math.max(0, Math.round(u * c.width))), Math.min(c.height - 1, Math.max(0, Math.round((tex.flipY ? 1 - v : v) * c.height))), 1, 1).data;
      col.push([px[0], px[1], px[2]]);
    }
    col.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
    const m = col[Math.floor(col.length / 2)] || [150, 110, 90];
    return new THREE.Color().setRGB(m[0] / 255, m[1] / 255, m[2] / 255, THREE.SRGBColorSpace);
  } catch (e) { return new THREE.Color('#9a7058'); }
}

const HANDS = new WeakMap();
// Cut the generated hand blobs off a skinned mesh and return per-side sizing so a cartoon hand can sit on the wrist.
export function processHands(skin) {
  const g0 = skin.geometry; if (HANDS.has(g0)) return HANDS.get(g0);
  const sk = skin.skeleton, si = g0.attributes.skinIndex, sw = g0.attributes.skinWeight, pos = g0.attributes.position, uv = g0.attributes.uv, n = pos.count;
  const out = { geo: g0, hands: {} }; const sides = ['Left', 'Right']; const W = {};
  const idxOf = {}; sides.forEach(sd => { idxOf[sd] = sk.bones.findIndex(b => b.name === sd + 'Hand'); W[sd] = new Float32Array(n); });
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const b = si.getComponent(i, k); sides.forEach(sd => { if (b === idxOf[sd]) W[sd][i] += sw.getComponent(i, k); }); }
  const ix = g0.index; if (!ix) { HANDS.set(g0, out); return out; }
  const keep = []; const TH = .5;
  for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2); let del = false; for (const sd of sides) { const wa = W[sd][a], wb = W[sd][b], wc = W[sd][c]; const hi = (wa > .35 ? 1 : 0) + (wb > .35 ? 1 : 0) + (wc > .35 ? 1 : 0); if (hi >= 2 || wa > .65 || wb > .65 || wc > .65) del = true; } if (!del) keep.push(a, b, c); }
  g0.setIndex(keep); out.geo = g0;
  for (const sd of sides) {
    const bi = idxOf[sd]; if (bi < 0) continue; _mm.multiplyMatrices(sk.boneInverses[bi], skin.bindMatrix);
    const pts = [], uvs = []; for (let i = 0; i < n; i++) if (W[sd][i] > TH) { pts.push(_v.fromBufferAttribute(pos, i).applyMatrix4(_mm).clone()); if (uv) uvs.push([uv.getX(i), uv.getY(i)]); }
    if (pts.length < 10) continue; const c = new THREE.Vector3(); pts.forEach(p => c.add(p)); c.divideScalar(pts.length); const a = c.clone().normalize();
    let L = 0; pts.forEach(p => { L = Math.max(L, p.dot(a)); });
    let r0 = 0, rM = 0; pts.forEach(p => { const pr = p.dot(a), pp = p.clone().addScaledVector(a, -pr).length(); if (pr < .3 * L) r0 = Math.max(r0, pp); rM = Math.max(rM, pp); });
    const near = []; for (let i = 0; i < n; i++) if (W[sd][i] <= TH) { const p = _v.fromBufferAttribute(pos, i).applyMatrix4(_mm); const pr = p.dot(a); if (pr > -.45 * L && pr < .12 * L) { const pp = p.clone().addScaledVector(a, -pr); if (pp.length() < rM * 1.5) near.push(pp); } }
    let rf = r0 * .8, cf = new THREE.Vector3(); if (near.length > 8) { near.forEach(p => cf.add(p)); cf.divideScalar(near.length); const ds = near.map(p => p.distanceTo(cf)).sort((x, y) => x - y); rf = ds[Math.floor(ds.length * .8)]; } else cf.set(0, 0, 0);
    out.hands[sd] = { rf, cf, axis: a, L, r0, rM, color: sampleColor(skin.material.map, uvs), centroid: c };
  }
  HANDS.set(g0, out); return out;
}

// ---------- unit-space rig (Y = fingers, X = thumb, Z = palm / what you hold) ----------
const GEO = {
  sph: new THREE.SphereGeometry(1, 12, 10),
  cyl: new THREE.CylinderGeometry(0.92, 1.0, 1, 10),
  cone: new THREE.ConeGeometry(1, 1, 8),
};
const TMP_MAT = new THREE.MeshBasicMaterial();

function addMesh(parent, geo, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, TMP_MAT); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); parent.add(m); return m;
}
function joint(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

// One sleek rounded finger: 3 phalanges with exact-matched joint spheres (zero bulging balls).
function makeFinger(parent, x, y, z, lens, rad, claw) {
  const j1 = joint(parent, x, y, z);
  addMesh(j1, GEO.sph, 0, 0, 0, rad, rad, rad);
  addMesh(j1, GEO.cyl, 0, lens[0] * .5, 0, rad, lens[0], rad);
  const j2 = joint(j1, 0, lens[0], 0);
  addMesh(j2, GEO.sph, 0, 0, 0, rad * .90, rad * .90, rad * .90);
  addMesh(j2, GEO.cyl, 0, lens[1] * .5, 0, rad * .90, lens[1], rad * .90);
  const j3 = joint(j2, 0, lens[1], 0);
  addMesh(j3, GEO.sph, 0, 0, 0, rad * .78, rad * .78, rad * .78);
  addMesh(j3, GEO.cyl, 0, lens[2] * .5, 0, rad * .78, lens[2], rad * .78);
  addMesh(j3, GEO.sph, 0, lens[2], 0, rad * .70, rad * .70, rad * .70);
  if (claw) addMesh(j3, GEO.cone, 0, lens[2] + .035, 0, rad * .55, .07, rad * .55);
  return [j1, j2, j3];
}

function makeUnitHand(claw, isLeft = false) {
  const root = new THREE.Group();
  const sx = isLeft ? -1 : 1; // thumb is +X on Right hand, -X on Left hand (both palms face +Z inward with det=+1)
  // Smooth tapered wrist sleeve extending slightly into forearm so there is zero wrist seam or gap
  addMesh(root, GEO.cyl, 0, -.05, 0, .148, .22, .118);
  addMesh(root, GEO.sph, 0, .06, 0, .142, .12, .105);
  // Sleeker sculpted palm + subtle knuckle ridge
  addMesh(root, GEO.sph, 0, .27, .01, .185, .215, .074);
  addMesh(root, GEO.sph, 0, .45, .012, .175, .056, .058);
  // index .. pinky (slimmer ~25% for natural proportions)
  const xs = [.118 * sx, .041 * sx, -.036 * sx, -.112 * sx];
  const lens = claw
    ? [[.15, .115, .09], [.16, .125, .098], [.15, .115, .09], [.12, .092, .075]]
    : [[.145, .112, .086], [.155, .120, .092], [.145, .112, .086], [.118, .090, .072]];
  const rads = [.029, .031, .029, .025];
  const fingers = xs.map((x, i) => makeFinger(root, x, .47, .012, lens[i], rads[i], claw));
  // Sleeker opposing thumb on thumb side (sx)
  const th = joint(root, .155 * sx, .23, .038); th.rotation.set(0.28, 0, -0.78 * sx);
  addMesh(th, GEO.sph, 0, 0, 0, .035, .035, .035);
  addMesh(th, GEO.cyl, 0, .072, 0, .035, .145, .035);
  const th2 = joint(th, 0, .145, 0); th2.rotation.set(0.28, 0, 0);
  addMesh(th2, GEO.sph, 0, 0, 0, .031, .031, .031);
  addMesh(th2, GEO.cyl, 0, .055, 0, .030, .110, .030);
  addMesh(th2, GEO.sph, 0, .110, 0, .027, .027, .027);
  if (claw) addMesh(th2, GEO.cone, 0, .135, 0, .024, .048, .024);
  root.userData.fingers = fingers; root.userData.thumb = [th, th2]; root.userData.sx = sx;
  return root;
}

// pose name -> curl radians per joint [index..pinky][j1,j2,j3] + thumb [j1x, j1z, j2x]
const POSES = {
  open:   { f: [[0.06, 0.06, 0.05], [0.08, 0.07, 0.06], [0.10, 0.08, 0.07], [0.12, 0.09, 0.08]], t: [0.20, -0.82, 0.22] },
  relax:  { f: [[.24, .20, .16], [.28, .22, .18], [.32, .25, .20], [.36, .28, .22]], t: [0.30, -0.70, 0.35] },
  fist:   { f: [[1.22, 1.42, 1.05], [1.26, 1.45, 1.08], [1.28, 1.46, 1.08], [1.22, 1.38, 1.00]], t: [0.78, -0.32, 0.92] },
  grip:   { f: [[1.05, 1.25, .95], [1.08, 1.28, .98], [1.10, 1.30, .98], [1.05, 1.22, .92]], t: [0.74, -0.30, 0.85] },
  // Natural curved trigger-pulling index hook (not a stiff straight stick!) + middle/ring/pinky wrapped around grip
  pistol: { f: [[.72, .85, .58], [1.08, 1.28, .98], [1.10, 1.30, .98], [1.05, 1.22, .92]], t: [0.72, -0.28, 0.80] },
  claw:   { f: [[.45, .7, .55], [.5, .75, .6], [.48, .72, .55], [.42, .65, .5]], t: [0.35, -0.55, 0.55] },
};

function applyPose(root, pose) {
  const P = POSES[pose] || POSES.relax;
  const fs = root.userData.fingers, th = root.userData.thumb, sx = root.userData.sx || 1;
  fs.forEach((js, i) => { const c = P.f[i]; js[0].rotation.x = c[0]; js[1].rotation.x = c[1]; js[2].rotation.x = c[2]; });
  th[0].rotation.set(P.t[0], 0, P.t[1] * sx); th[1].rotation.set(P.t[2], 0, 0);
}

const BAKED = {};
function bakePose(pose, claw, isLeft = false) {
  const key = (isLeft ? 'L:' : 'R:') + (claw ? 'c:' : '') + pose;
  if (BAKED[key]) return BAKED[key];
  const rig = makeUnitHand(!!claw, !!isLeft);
  applyPose(rig, pose);
  rig.updateMatrixWorld(true);
  const geos = [];
  rig.traverse(o => { if (o.isMesh) { const ng = o.geometry.clone(); ng.applyMatrix4(o.matrixWorld); geos.push(ng); } });
  const merged = mergeGeometries(geos, false);
  merged.computeVertexNormals();
  BAKED[key] = merged;
  geos.forEach(g => { if (g !== merged) g.dispose(); });
  return merged;
}

export function buildCartoonHand(info, thumbDir, mat, opt = {}) {
  const grp = new THREE.Group(); const { axis: a, L } = info;
  const isLeft = !!opt.isLeft;
  const u = thumbDir.clone().addScaledVector(a, -thumbDir.dot(a));
  if (u.lengthSq() < 1e-8) u.set(1, 0, 0).addScaledVector(a, -a.x); u.normalize();
  // Right hand: X = +thumbDir, Z = X x Y (inward palm). Left hand: X = -thumbDir, Z = X x Y (inward palm, det = +1).
  const X = isLeft ? u.clone().negate() : u;
  const Y = a.clone();
  const Z = new THREE.Vector3().crossVectors(X, Y).normalize();
  grp.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  const claw = !!opt.claw; const pose = opt.pose || (claw ? 'claw' : 'relax');
  const mesh = new THREE.Mesh(bakePose(pose, claw, isLeft), mat);
  mesh.scale.setScalar(L); mesh.castShadow = true; mesh.name = 'handMesh'; grp.add(mesh);
  // close the cut at the real forearm
  if (info.cf) {
    const cfl = info.cf.clone().addScaledVector(a, -info.cf.dot(a));
    mesh.position.add(cfl.applyQuaternion(grp.quaternion.clone().invert()));
  }
  // grip dummy sits inside the hollow curled-finger pocket (front of palm Z~0.095, curled fingers Z~0.22 -> center Z=0.165)
  const grip = new THREE.Object3D(); grip.name = 'grip';
  grip.position.set(0, 0.39, 0.145);
  mesh.add(grip);
  grp.userData = { pose, claw, L, isLeft };
  for (const [k, v] of Object.entries({ grip, mesh, mat, setPose(p) { if (p === grp.userData.pose) return; mesh.geometry = bakePose(p, claw, isLeft); grp.userData.pose = p; } })) Object.defineProperty(grp.userData, k, { value: v, enumerable: false, writable: true, configurable: true });
  return grp;
}

export function tintHands(owner, color) {
  const c = color.isColor ? color : new THREE.Color(color);
  const hands = owner.hands || {};
  for (const sd of ['Left', 'Right']) {
    const h = hands[sd]; if (!h) continue;
    const mat = (h.userData && h.userData.mat) || (h.children[0] && h.children[0].material);
    if (mat) { mat.color.copy(c); if (mat.emissive) mat.emissive.copy(c); }
  }
}

// Attach cartoon hands to a Char or Avatar (cuts the generated hand triangles once).
export function applyCartoonHands(owner, opt = {}) {
  const skin = opt.skin || owner.skin; if (!skin || !skin.skeleton) return null;
  const B = opt.bones || {};
  if (!Object.keys(B).length) skin.skeleton.bones.forEach(b => { B[b.name] = b; });
  const existingR = B.RightHand && B.RightHand.getObjectByName('RightCartoonHand');
  const existingL = B.LeftHand && B.LeftHand.getObjectByName('LeftCartoonHand');
  if (existingR || existingL) {
    owner.hands = { Left: existingL, Right: existingR };
    if (opt.handColor) tintHands(owner, opt.handColor);
    return owner.hands;
  }
  const H = processHands(skin); skin.geometry = H.geo;
  const hands = {};
  const claw = !!opt.claw;
  ['Left', 'Right'].forEach(sd => {
    const hi = H.hands[sd]; const hb = B[sd + 'Hand']; if (!hi || !hb) return;
    const hc = opt.handColor ? new THREE.Color(opt.handColor) : (hi.color ? hi.color.clone().multiplyScalar(.86) : new THREE.Color('#9a7058'));
    const mat = new THREE.MeshStandardMaterial({ color: hc, roughness: opt.glove ? .8 : .62, metalness: 0, emissive: hc, emissiveIntensity: opt.lift || 0 });
    const ib = skin.skeleton.bones.indexOf(hb);
    _m.copy(skin.skeleton.boneInverses[ib]).invert().decompose(_p, _q, _s);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(_q.clone().invert());
    const hand = buildCartoonHand(hi, fwd, mat, { claw, isLeft: sd === 'Left', pose: opt.pose || (claw ? 'claw' : 'relax') });
    hand.name = sd + 'CartoonHand'; hb.add(hand); hands[sd] = hand;
  });
  owner.hands = hands;
  owner.handMats = { Left: hands.Left && hands.Left.userData.mat, Right: hands.Right && hands.Right.userData.mat };
  return hands;
}

// ---------- hold table ----------
// Transforms are in the GAME right-hand bone frame (the same space `attachSkin` uses).
// item space: grip at origin, barrel / shaft along +Z.
// A hanging idle hand has +Y down-and-forward and +Z forward-and-up. Rx(-PI/2)
// maps item +Z onto hand +Y, so a blade, bat or pistol hangs down by the hip.
// Rx(+PI/2) pointed the shaft up the back (what Keem saw on the follow camera).
// Two-hand guns use a low-ready arm pose whose hand +Y points down and +Z points
// forward, so Rx(-0.80) aims the barrel forward and about 35 deg down. The
// chainsaw uses a slightly steeper Rx(-0.95). Aimed fire still orients the
// gun with lookAt in updateAimPose, so this rot only shows while idle.
// `along` slides the handle through the palm (metres) after the palm snap.
const PI = Math.PI;
const MELEE = { kind: 'melee', pose: 'grip', hands: 1, bonePos: [0, 0.02, 0.05], boneRot: [-PI / 2, 0, 0], along: 0.10 };
const BLADE = { kind: 'melee', pose: 'grip', hands: 1, bonePos: [0, 0.02, 0.04], boneRot: [-PI / 2, 0, 0], along: 0.05 };
const PISTOL = { kind: 'pistol', pose: 'pistol', hands: 1, bonePos: [0, 0.06, -0.01], boneRot: [-PI / 2, 0, PI] };
const GUN2 = { kind: 'gun', pose: 'pistol', hands: 2, bonePos: [0, 0.08, 0.02], boneRot: [-0.80, 0, 0], left: [0, 0, 0.28] };
const ITEM = { kind: 'item', pose: 'grip', hands: 1, bonePos: [0, 0.02, 0.05], boneRot: [-PI / 2, 0, 0], along: 0.04 };

export const HOLDS = {
  default: { kind: 'gun', pose: 'grip', hands: 1, bonePos: [0, 0.08, 0.02], boneRot: [-0.80, 0, 0] },
  fists: { kind: 'empty', pose: 'fist', hands: 0, hide: true, bonePos: [0, 0, 0], boneRot: [0, 0, 0] },
  pan: { ...MELEE, along: 0.03 },
  bat: { ...MELEE, along: 0.02 },
  crowbar: { ...MELEE, along: 0.03 },
  machete: { ...BLADE, along: 0.01 },
  axe: { ...MELEE, along: 0.03 },
  tomahawk: { ...MELEE, along: 0.02 },
  katana: { ...BLADE, along: 0.02 },
  longsword: { ...BLADE, along: 0.03 },
  chainsaw: { ...MELEE, hands: 2, along: 0.18, bonePos: [0, 0.02, 0.04], boneRot: [-0.95, 0, 0], left: [0.02, 0.02, 0.16] }, // off hand ~12 cm ahead of the right hand on the saw's front (measured in-game); the old [0,.05,.22] sat on the bar and dragged the left hand down and in so it looked tucked
  hammer: { ...MELEE, along: 0.08 },
  plank: { ...ITEM, along: 0.12 },
  pistol: { ...PISTOL },
  revolver: { ...PISTOL },
  handcannon: { ...PISTOL },
  smg: { ...GUN2, left: [0, 0, 0.18] },
  shotgun: { ...GUN2, left: [0, 0, 0.32] },
  rifle: { ...GUN2, left: [0, 0, 0.30] },
  sniper: { ...GUN2, left: [0, 0, 0.36] },
  saw: { ...GUN2, left: [0, 0, 0.34] },
  lever: { ...GUN2, left: [0, 0, 0.30] },
  auto12: { ...GUN2, left: [0, 0, 0.26] },
  harpoon: { ...GUN2, left: [0, 0, 0.36] },
  minigun: { ...GUN2, left: [0, 0, 0.22] },
  crossbow: { ...GUN2, left: [0, 0, 0.22] },
  flamer: { ...GUN2, left: [0, 0, 0.28] },
  launcher: { ...GUN2, left: [0, 0, 0.24] },
  flashlight: { ...ITEM, along: 0.05 },
  medkit: { kind: 'item', pose: 'grip', hands: 1, bonePos: [0, 0.03, 0.04], boneRot: [-PI / 2, 0, 0] }, // AQG-142 held first-aid case (handle in the palm, case below the fist)
  grenade: { kind: 'item', pose: 'grip', hands: 1, bonePos: [0, 0.04, 0.03], boneRot: [-PI / 2, 0, 0] },
};

export function getHold(id) { return HOLDS[id] || HOLDS.default; }
// New store / loot items can register a hold (or inherit a preset via `base: 'melee'|'pistol'|'gun'`).
export function registerHold(id, spec = {}) {
  const base = typeof spec.base === 'string' ? (HOLDS[spec.base] || ({ melee: MELEE, blade: BLADE, pistol: PISTOL, gun: GUN2, item: ITEM }[spec.base])) : null;
  HOLDS[id] = Object.assign({}, base || HOLDS.default, spec, { base: undefined });
  return HOLDS[id];
}

export function applyHoldTransform(group, id) {
  const h = getHold(id);
  group.visible = !h.hide;
  const pos = h.bonePos || (h.kind === 'melee' || h.kind === 'item' ? [0, 0.02, 0.05] : [0, 0.08, 0.02]);
  const rot = h.boneRot || [-Math.PI / 2, 0, 0];
  group.position.set(...pos);
  group.rotation.set(...rot);
  group.scale.set(1, 1, 1);
  group.userData.holdId = id;
  let lg = group.getObjectByName('leftGrip');
  if (h.hands === 2) {
    if (!lg) { lg = new THREE.Object3D(); lg.name = 'leftGrip'; group.add(lg); }
    lg.position.set(...(h.left || [0, 0, 0.28]));
  } else if (lg) lg.parent.remove(lg);
  return h;
}

// Attach (via attachSkin so meter-scale models match the avatar) then snap the grip into the cartoon palm.
export function mountHeld(ch, group, id, side = 'Right') {
  if (!ch || !group) return false;
  // if a previous revision parented this group to the cartoon grip, detach and reset scale
  if (group.parent && group.parent.name === 'grip') { group.parent.remove(group); group.scale.set(1, 1, 1); }
  const boneName = side === 'Right' ? 'DEF-hand.R' : 'DEF-hand.L';
  if (!group.parent) {
    if (ch.attach) ch.attach(boneName, group);
    else { const b = ch.bone && ch.bone(boneName); if (b) b.add(group); }
  }
  const hold = applyHoldTransform(group, id);
  // v1.9.276: one-handed guns (pistol / revolver / handcannon). The shared pistol hold carries a 180 deg
  // roll that was added for the Meshy rigs; on Classic / story rigs it left the gun upside down (grip sticking up),
  // and on every rig the barrel pointed straight up or down instead of forward. Re-orient per rig so the slide /
  // barrel stays on top, the grip stays down in the fist and the muzzle points forward.
  if (hold.kind === 'pistol') {
    if (ch.isMeshy) group.rotateX(Math.PI / 2);
    else { group.rotateX(Math.PI / 2); group.rotateZ(Math.PI); }
  }
  const hand = ch.hands && ch.hands[side];
  if (hand && hand.userData && hand.userData.setPose) {
    const emptyPose = hand.userData.claw ? 'claw' : (hold.pose || 'fist');
    hand.userData.setPose(hold.hide ? emptyPose : (hold.pose || 'grip'));
  }
  const other = side === 'Right' ? 'Left' : 'Right';
  if (ch.hands && ch.hands[other] && ch.hands[other].userData.setPose) {
    if (hold.hands === 2) ch.hands[other].userData.setPose(hold.leftPose || 'grip');
    else if (!ch._keepOtherPose) ch.hands[other].userData.setPose(ch.hands[other].userData.claw ? 'claw' : 'relax');
  }
  // snap item origin to the cartoon palm (or real Meshy palm dummy), then slide along the handle
  const grip = (hand && hand.userData && hand.userData.grip) || (ch.meshyGrip && ch.meshyGrip[side]);
  if (grip && !hold.hide && group.parent) {
    try {
      if (ch.root && ch.root.updateMatrixWorld) ch.root.updateMatrixWorld(true);
      const gp = new THREE.Vector3(), ip = new THREE.Vector3(), bp = new THREE.Vector3();
      grip.getWorldPosition(gp); group.getWorldPosition(ip);
      const hb = (side === 'Right' ? (ch.hands && ch.hands.Right) : (ch.hands && ch.hands.Left)) || grip.parent;
      if (hb && hb.getWorldPosition) hb.getWorldPosition(bp);
      // only snap when the palm dummy really sits in the hand (not a scaled-space miss)
      // Palm dummy is parented to the cartoon hand; allow a generous reach so a
      // cm-scaled avatar hand still snaps (the old 0.22 m cutoff often missed).
      const close = !hb || gp.distanceTo(bp) < 0.65;
      if (close) {
        const par = group.parent; par.updateWorldMatrix(true, false);
        group.position.add(par.worldToLocal(gp.clone()).sub(par.worldToLocal(ip.clone())));
      }
      if (hold.along) group.translateZ(hold.along);
      if (hold.kind === 'pistol') group.translateY(0.055);
      else if (hold.kind === 'gun') { group.translateY(0.06); group.translateZ(0.03); }
    } catch (e) { /* keep bone-space offset */ }
  }
  ch._holdId = id; ch._hold = hold;
  ch._leftGrip = (hold.hands === 2 && side === 'Right') ? group.getObjectByName('leftGrip') : null;
  return !!group.parent;
}

// v1.9.172: long guns in the two-hand low-ready. The cartoon avatar's arm reaches only ~0.38 m, but the rifle forend sat ~0.64 m from the left
// shoulder (even the grip was 0.43 m away), so the off-hand floated ~26 cm short of the gun. While NOT aiming, angle the barrel a little across
// the body (port-arms style, pivoting on the right-hand grip) until the forend point is inside the left arm's reach, then the IK below lands
// the hand on it. Aiming / firing / reloading clips keep their own aim orientation (skipped). The gun's own orientation is restored first
// every frame, so nothing accumulates.
const _bv = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const _bq = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
const BRACE_SKIP = /Pistol_Aim|Pistol_Shoot|Pistol_Reload|Death|Driving|Sitting|Swim|Roll|Emote_|Hit_/;
export function braceLongGun(ch, target, bones) {
  if (!ch || !target || !bones) return;
  const g = target.parent; if (!g || !g.parent) return; const ud = g.userData;
  if (ud._braceQ && ud._braceM && g.quaternion.equals(ud._braceM)) g.quaternion.copy(ud._braceQ); // undo last frame's brace
  const hold = ch._hold || getHold(ch._holdId); if (!hold || hold.kind !== 'gun' || hold.hands !== 2) return;
  if (typeof window !== 'undefined' && window.__noBrace) return; // A/B proof toggle
  if (BRACE_SKIP.test(ch.curName || '') || ch._holdStyle !== 'low' || !ch._holdPosed) return;
  const up = bones.LeftArm, mid = bones.LeftForeArm, end = bones.LeftHand, rs = bones.RightArm; if (!up || !mid || !end || !rs) return;
  const [sh, el, hd, rsh, grip, tmp] = _bv;
  g.updateWorldMatrix(true, false); up.getWorldPosition(sh); mid.getWorldPosition(el); end.getWorldPosition(hd); rs.getWorldPosition(rsh); g.getWorldPosition(grip);
  const reach = (sh.distanceTo(el) + el.distanceTo(hd)) * .93; if (!(reach > .05)) return;
  const [qw, qd, qp] = _bq; g.getWorldQuaternion(qw);
  const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(qw); // barrel (+Z of the weapon frame)
  const tl = target.position, ws = g.getWorldScale(tmp).x || 1; const s = Math.hypot(tl.x, tl.y, tl.z) * ws; if (s < .05) return;
  const fx = rsh.z - sh.z, fz = -(rsh.x - sh.x), fl = Math.hypot(fx, fz) || 1; // body forward = up x (L -> R shoulder)
  const aimPt = new THREE.Vector3(sh.x + fx / fl * .24, sh.y - .2, sh.z + fz / fl * .24); // in front of the left chest, a bit low
  const toA = aimPt.sub(grip).normalize(); const nd = new THREE.Vector3(); let ok = false;
  for (let t = 0; t <= 1.001; t += .1) { nd.copy(dir).multiplyScalar(1 - t).addScaledVector(toA, t).normalize(); tmp.copy(grip).addScaledVector(nd, s); if (tmp.distanceTo(sh) <= reach) { ok = true; break; } }
  if (!ok) nd.copy(toA);
  const ang = dir.angleTo(nd); if (ang < .01) return; if (ang > 1.1) { const k = 1.1 / ang; nd.multiplyScalar(k).addScaledVector(dir, 1 - k).normalize(); }
  qd.setFromUnitVectors(dir, nd); qw.premultiply(qd); g.parent.getWorldQuaternion(qp); qp.invert().multiply(qw);
  ud._braceQ = (ud._braceQ || new THREE.Quaternion()).copy(g.quaternion); g.quaternion.copy(qp); ud._braceM = (ud._braceM || new THREE.Quaternion()).copy(g.quaternion); g.updateMatrixWorld(true);
}

// Simple 2-bone IK so the off-hand can rest on a rifle forend / longsword hilt. Called after animation retarget.
export function reachLeftHand(ch, target, bones) {
  if (!ch || !target || !bones) return;
  const upper = bones.LeftArm, mid = bones.LeftForeArm, end = (ch.hands && ch.hands.Left && ch.hands.Left.userData && ch.hands.Left.userData.grip) || bones.LeftHand;
  if (!upper || !mid || !end) return;
  const t = new THREE.Vector3(), ee = new THREE.Vector3(), bp = new THREE.Vector3();
  target.getWorldPosition(t);
  end.getWorldPosition(ee);
  if (ee.distanceTo(t) > 1.15) return; // don't stretch across the map if the anim is a death / sit
  const q = new THREE.Quaternion(), pw = new THREE.Quaternion(), bw = new THREE.Quaternion();
  for (let i = 0; i < 6; i++) {
    for (const b of [mid, upper]) {
      end.getWorldPosition(ee); b.getWorldPosition(bp);
      const toE = ee.sub(bp); if (toE.lengthSq() < 1e-8) continue; toE.normalize();
      const toT = t.clone().sub(bp); if (toT.lengthSq() < 1e-8) continue; toT.normalize();
      q.setFromUnitVectors(toE, toT);
      if (b.parent) b.parent.getWorldQuaternion(pw); else pw.identity();
      b.getWorldQuaternion(bw); bw.premultiply(q);
      b.quaternion.copy(pw.clone().invert().multiply(bw));
      b.updateMatrixWorld(true);
    }
  }
}

export function giveHammer(dad, alsoPlank = true) {
  if (!dad) return;
  // lazy import avoided: caller may pass buildWeapon via opt, or we build a minimal hammer if gear isn't loaded
  const build = (typeof window !== 'undefined' && window.__atqBuildWeapon) || null;
  if (!dad._hammer) {
    const hg = new THREE.Group();
    const mesh = build ? build('hammer') : null;
    if (mesh) hg.add(mesh);
    else { const h = new THREE.Group(); const wood = new THREE.Mesh(new THREE.CylinderGeometry(.015, .013, .26, 8), new THREE.MeshStandardMaterial({ color: '#6b4527' })); wood.rotation.x = Math.PI / 2; wood.position.z = .12; h.add(wood); const head = new THREE.Mesh(new THREE.BoxGeometry(.05, .05, .12), new THREE.MeshStandardMaterial({ color: '#8a9098', metalness: .6, roughness: .4 })); head.position.z = .30; h.add(head); hg.add(h); }
    mountHeld(dad, hg, 'hammer'); dad._hammer = hg;
  }
  dad._hammer.visible = true;
  if (dad.gunM) dad.gunM.visible = false;
  if (alsoPlank) {
    if (!dad._plank) {
      const pg = new THREE.Group();
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.018, 0.62), new THREE.MeshStandardMaterial({ color: '#7a6244', roughness: 1 }));
      m.castShadow = true; pg.add(m); mountHeld(dad, pg, 'plank', 'Left'); dad._plank = pg;
    }
    dad._plank.visible = true;
  } else if (dad._plank) dad._plank.visible = false;
}

if (typeof window !== 'undefined') {
  window.__atqMountHeld = mountHeld;
  window.__atqGetHold = getHold;
  window.__atqRegisterHold = registerHold;
  window.__atqGiveHammer = giveHammer;
}
