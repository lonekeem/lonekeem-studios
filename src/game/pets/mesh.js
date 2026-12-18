// Low-poly pets. One shared Box / Cylinder / Cone / Icosahedron / disc for every pet.
// Materials are shared by colour. No lights. No per-frame allocation. Name sprites are
// the only per-pet textures; they are static unless the name changes (keepCpu).
import * as THREE from 'three';
import { upgradePetRig } from './petModels.js'; // MESHY pets

let G = null;
const MATS = new Map();
let users = 0;

function geos() {
  if (G) return G;
  G = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 7),
    cone: new THREE.ConeGeometry(0.5, 1, 5),
    ico: new THREE.IcosahedronGeometry(0.5, 0),
    disc: new THREE.CircleGeometry(0.5, 14),
    sph: new THREE.SphereGeometry(0.5, 10, 8),
  };
  G.disc.rotateX(-Math.PI / 2);
  return G;
}

function mat(color, extra) {
  const key = color + (extra ? '|' + extra.kind + (extra.op != null ? extra.op : '') + (extra.em || '') : '');
  let m = MATS.get(key);
  if (m) return m;
  if (extra && extra.kind === 'basic') {
    m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: extra.op != null ? extra.op : 1, depthWrite: false });
  } else {
    const o = { color, flatShading: true };
    if (extra && extra.em) { o.emissive = extra.em; o.emissiveIntensity = extra.ei != null ? extra.ei : 0.35; }
    m = new THREE.MeshLambertMaterial(o);
  }
  m.userData.petShared = 1;
  MATS.set(key, m);
  return m;
}

function part(parent, geo, material, x, y, z, sx, sy, sz, rx, ry, rz) {
  const o = new THREE.Mesh(geo, material);
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  if (rx || ry || rz) o.rotation.set(rx || 0, ry || 0, rz || 0);
  o.castShadow = false;
  o.receiveShadow = false;
  o.raycast = () => {};
  parent.add(o);
  return o;
}

function leg(parent, g, upper, lower, paw, x, z, ph) {
  const hip = new THREE.Group();
  hip.position.set(x, 0.28, z);
  parent.add(hip);
  part(hip, g.cyl, upper, 0, -0.08, 0, 0.09, 0.16, 0.09);
  const knee = new THREE.Group();
  knee.position.set(0, -0.16, 0);
  hip.add(knee);
  part(knee, g.cyl, lower, 0, -0.06, 0, 0.07, 0.14, 0.07);
  part(knee, g.box, paw, 0, -0.13, 0.03, 0.09, 0.04, 0.12);
  hip.userData.ph = ph;
  return hip;
}

function noHit(root) {
  root.traverse(o => { if (o.isMesh || o.isSprite) o.raycast = () => {}; });
}

function quad(kind) {
  const g = geos();
  const root = new THREE.Group();
  root.name = 'pet-' + kind;
  root.userData.pet = true;
  const sc = new THREE.Group();
  root.add(sc);
  const bob = new THREE.Group();
  sc.add(bob);
  const C = {
    dog: { coat: '#d9a15a', dark: '#1c1612', belly: '#f0d0a0', leg: '#c4843c', paw: '#3a2a1c', nose: '#111', eye: '#c9a24a', em: '#3a2a10', saddle: 1, ear: 'up', tail: 'bush', sc: 1.18, collar: '#c0392b' },
    cat: { coat: '#e0a15a', dark: '#c47a32', belly: '#f6e2c4', leg: '#e0a15a', paw: '#f3d2b0', nose: '#e07080', eye: '#7dcc4a', em: '#143008', ear: 'point', tail: 'long', sc: 0.72, collar: '#f2f2f2' },
    husky: { coat: '#8b93a0', dark: '#3e4650', belly: '#f4f1ea', leg: '#f4f1ea', paw: '#d9d5cc', nose: '#222', eye: '#3ec0ff', em: '#062030', ear: 'up', tail: 'curl', sc: 0.98, collar: '#2f7fe0', mask: 1 },
    raccoon: { coat: '#7a7168', dark: '#1a1a1a', belly: '#e4d5c0', leg: '#6a6158', paw: '#2a2420', nose: '#111', eye: '#e8d080', em: '#2a2208', ear: 'round', tail: 'ring', sc: 0.78, mask: 1 },
    pig: { coat: '#f0a0a8', dark: '#e07080', belly: '#f6c4c8', leg: '#e89098', paw: '#d07078', nose: '#e07080', eye: '#3a2428', em: '#100808', ear: 'flop', tail: 'curl2', sc: 0.9 },
  }[kind];
  sc.scale.setScalar(C.sc);
  part(bob, g.disc, mat('#000', { kind: 'basic', op: 0.28 }), 0, 0.02, 0.05, 0.55, 1, 0.85);
  const coat = mat(C.coat), dark = mat(C.dark), belly = mat(C.belly), legM = mat(C.leg), paw = mat(C.paw);
  const body = part(bob, kind === 'pig' ? g.ico : g.box, coat, 0, 0.4, 0.05, kind === 'pig' ? 0.62 : 0.32, kind === 'pig' ? 0.5 : 0.26, kind === 'pig' ? 0.72 : 0.62);
  part(bob, g.box, belly, 0, 0.3, 0.06, kind === 'pig' ? 0.4 : 0.24, 0.08, kind === 'pig' ? 0.46 : 0.48);
  if (C.saddle) part(bob, g.box, dark, 0, 0.52, 0.02, 0.3, 0.08, 0.4);
  const head = new THREE.Group();
  head.position.set(0, kind === 'pig' ? 0.52 : 0.58, kind === 'pig' ? 0.28 : 0.36);
  bob.add(head);
  part(head, g.box, coat, 0, 0, 0, kind === 'pig' ? 0.36 : 0.24, kind === 'pig' ? 0.32 : 0.22, kind === 'pig' ? 0.3 : 0.24);
  if (kind === 'pig') part(head, g.cyl, mat(C.nose), 0, -0.02, 0.16, 0.16, 0.12, 0.14, Math.PI / 2, 0, 0);
  else part(head, g.box, kind === 'husky' ? belly : (kind === 'dog' ? dark : coat), 0, -0.04, 0.16, 0.12, 0.1, 0.14);
  part(head, g.box, mat(C.nose), 0, -0.02, kind === 'pig' ? 0.24 : 0.24, 0.06, 0.05, 0.04);
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.08, 0.08);
  head.add(jaw);
  if (kind !== 'pig') part(jaw, g.box, kind === 'dog' ? dark : coat, 0, 0, 0.06, 0.1, 0.04, 0.1);
  const eye = mat(C.eye, { em: C.em, ei: 0.45 });
  part(head, g.box, eye, -0.07, 0.03, 0.12, 0.045, 0.045, 0.02);
  part(head, g.box, eye, 0.07, 0.03, 0.12, 0.045, 0.045, 0.02);
  if (C.mask && kind === 'raccoon') part(head, g.box, dark, 0, 0.02, 0.11, 0.26, 0.08, 0.04);
  if (C.mask && kind === 'husky') part(head, g.box, belly, 0, -0.02, 0.1, 0.2, 0.08, 0.06);
  const ears = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group();
    head.add(e);
    if (C.ear === 'up' || C.ear === 'point') {
      e.position.set(s * 0.08, 0.12, -0.02);
      part(e, g.cone, C.ear === 'point' ? coat : mat(kind === 'husky' ? '#5c6570' : '#2a211a'), 0, 0.08, 0, C.ear === 'point' ? 0.07 : 0.08, C.ear === 'point' ? 0.16 : 0.14, 0.05);
    } else if (C.ear === 'flop') {
      e.position.set(s * 0.16, 0.08, 0);
      part(e, g.box, mat('#f6b0b6'), s * 0.04, -0.06, 0, 0.08, 0.12, 0.04);
    } else {
      e.position.set(s * 0.1, 0.1, -0.02);
      part(e, g.ico, coat, 0, 0.04, 0, 0.1, 0.08, 0.06);
    }
    ears.push(e);
  }
  if (C.collar) part(bob, g.box, mat(C.collar), 0, 0.48, 0.28, 0.18, 0.045, 0.16);
  const legs = [
    leg(bob, g, coat, legM, paw, 0.1, 0.22, 0),
    leg(bob, g, coat, legM, paw, -0.1, 0.22, Math.PI),
    leg(bob, g, coat, legM, paw, 0.1, -0.16, Math.PI),
    leg(bob, g, coat, legM, paw, -0.1, -0.16, 0),
  ];
  const tail = new THREE.Group();
  tail.position.set(0, 0.46, -0.24);
  bob.add(tail);
  if (C.tail === 'bush') {
    part(tail, g.cyl, dark, 0, 0.12, -0.04, 0.08, 0.22, 0.08);
    part(tail, g.ico, coat, 0, 0.26, -0.02, 0.16, 0.16, 0.16);
  } else if (C.tail === 'curl') {
    tail.rotation.x = -1.2;
    part(tail, g.cyl, coat, 0, 0.12, 0, 0.08, 0.22, 0.08);
    part(tail, g.ico, belly, 0, 0.24, -0.04, 0.12, 0.12, 0.12);
  } else if (C.tail === 'long') {
    part(tail, g.cyl, coat, 0, 0.16, -0.08, 0.035, 0.36, 0.035);
  } else if (C.tail === 'ring') {
    part(tail, g.cyl, coat, 0, 0.1, -0.06, 0.07, 0.16, 0.07);
    part(tail, g.cyl, dark, 0, 0.2, -0.1, 0.075, 0.08, 0.075);
    part(tail, g.cyl, coat, 0, 0.28, -0.12, 0.06, 0.08, 0.06);
    part(tail, g.cyl, dark, 0, 0.34, -0.12, 0.045, 0.06, 0.045);
  } else {
    part(tail, g.cyl, mat('#f6b0b6'), 0.04, 0.06, -0.02, 0.04, 0.1, 0.04, 0, 0, 0.8);
  }
  noHit(root);
  const rig = { root, bob, head, jaw, ears, legs, tail, body, kind, sc: C.sc };
  rig.tick = (dt, mode) => animQuad(rig, dt, mode);
  rig.dispose = release;
  return rig;
}

function animQuad(rig, dt, mode) {
  rig._t = (rig._t || 0) + dt;
  const t = rig._t;
  const walk = mode === 'walk' || mode === 'fetch';
  const bark = mode === 'bark';
  const hop = rig.kind === 'bunny';
  for (let i = 0; i < rig.legs.length; i++) {
    const hip = rig.legs[i];
    const ph = (hip.userData.ph || 0);
    hip.rotation.x = hop ? (walk ? Math.sin(t * 9 + ph) * 0.7 : 0) : Math.sin(t * (walk ? 11 : 2) + ph) * (walk ? 0.55 : 0.06) * (i < 2 ? 1 : 1);
    const knee = hip.children[1];
    if (knee) knee.rotation.x = Math.max(0, Math.sin(t * (walk ? 11 : 2) + ph)) * (walk ? 0.4 : 0);
  }
  rig.bob.position.y = hop ? (walk ? Math.abs(Math.sin(t * 9)) * 0.15 : Math.max(0, Math.sin(t * 0.9)) * 0.012) : Math.sin(t * (walk ? 11 : 2.2)) * (walk ? 0.025 : 0.012);
  rig.bob.rotation.x = hop && walk ? Math.cos(t * 9) * 0.12 : walk ? 0.04 : Math.sin(t * 1.4) * 0.02;
  const wag = rig.kind === 'cat' ? 2.2 : rig.kind === 'pig' ? 3 : rig.kind === 'panda' ? 2 : rig.kind === 'goat' ? 5 : rig.kind === 'fox' ? 4 : 6;
  rig.tail.rotation.y = Math.sin(t * wag) * (rig.kind === 'cat' ? 0.55 : 0.35);
  rig.tail.rotation.z = rig.kind === 'pig' ? Math.sin(t * 4) * 0.4 : 0;
  if (rig.kind === 'cat') rig.tail.rotation.x = -0.9 + Math.sin(t * 2) * 0.15;
  rig.head.rotation.x = bark ? -0.35 : (rig.kind === 'pig' ? Math.sin(t * 3) * 0.08 : Math.sin(t * 1.3) * 0.05);
  rig.head.rotation.y = bark ? 0 : Math.sin(t * 0.7) * 0.12;
  rig.jaw.rotation.x = bark ? 0.45 : (rig.kind === 'dog' ? Math.max(0, Math.sin(t * 4)) * 0.06 : 0);
  if (rig.ears[0]) {
    const twitch = (rig.kind === 'cat' || rig.kind === 'bunny' || rig.kind === 'fox') && Math.sin(t * 0.9) > 0.92 ? 0.3 : 0;
    rig.ears[0].rotation.z = twitch;
    rig.ears[1].rotation.z = -twitch * 0.5;
  }
}

function crow() {
  const g = geos();
  const root = new THREE.Group();
  root.name = 'pet-crow';
  root.userData.pet = true;
  const bob = new THREE.Group();
  root.add(bob);
  const black = mat('#1c1e22'), beak = mat('#e2a020'), eye = mat('#f2e27a', { em: '#f2e27a', ei: 0.6 });
  part(bob, g.disc, mat('#000', { kind: 'basic', op: 0.22 }), 0, 0.02, 0, 0.28, 1, 0.28);
  part(bob, g.ico, black, 0, 0.22, 0, 0.28, 0.22, 0.4);
  const head = new THREE.Group();
  head.position.set(0, 0.32, 0.16);
  bob.add(head);
  part(head, g.ico, black, 0, 0, 0, 0.16, 0.14, 0.16);
  part(head, g.cone, beak, 0, -0.02, 0.12, 0.06, 0.14, 0.06, Math.PI / 2, 0, 0);
  part(head, g.box, eye, -0.05, 0.03, 0.06, 0.03, 0.03, 0.02);
  part(head, g.box, eye, 0.05, 0.03, 0.06, 0.03, 0.03, 0.02);
  const wingL = new THREE.Group(); wingL.position.set(-0.1, 0.24, 0); bob.add(wingL);
  const wingR = new THREE.Group(); wingR.position.set(0.1, 0.24, 0); bob.add(wingR);
  part(wingL, g.box, black, -0.16, 0, 0, 0.32, 0.035, 0.18);
  part(wingR, g.box, black, 0.16, 0, 0, 0.32, 0.035, 0.18);
  const tail = new THREE.Group(); tail.position.set(0, 0.22, -0.16); bob.add(tail);
  part(tail, g.box, black, 0, 0, -0.1, 0.16, 0.02, 0.18);
  noHit(root);
  const rig = { root, bob, head, wingL, wingR, tail, kind: 'crow', sc: 1 };
  rig.tick = (dt, mode) => {
    rig._t = (rig._t || 0) + dt;
    const t = rig._t;
    const fly = mode === 'fly';
    const perch = mode === 'perch' || mode === 'idle';
    const flap = fly ? Math.sin(t * 18) : 0;
    rig.wingL.rotation.z = fly ? 0.35 + flap * 0.7 : 0.15;
    rig.wingR.rotation.z = fly ? -0.35 - flap * 0.7 : -0.15;
    rig.bob.position.y = (fly ? 0.08 : 0) + Math.sin(t * (fly ? 18 : 2)) * (fly ? 0.03 : 0.012);
    rig.bob.rotation.x = fly ? -0.25 : Math.sin(t * 2.4) * 0.05;
    rig.head.rotation.x = perch ? (Math.sin(t * 2.2) > 0.85 ? 0.45 : 0) : Math.sin(t * 3) * 0.1;
    rig.tail.rotation.x = Math.sin(t * 4) * 0.15;
  };
  rig.dispose = release;
  return rig;
}


// ---- More pets: fox, goat, bunny, panda (four legs) + turtle + parrot. Same shared geometry and
// materials as the others, no lights, nothing allocated per frame. Facing +Z, feet on y = 0.
const CR = {
  fox: { sc: 0.82, coat: '#e0732a', dark: '#2b1c14', cream: '#f7eddc', lk: [1.1, 1, 1.1] },
  goat: { sc: 0.92, coat: '#e9e3d6', dark: '#8d7a62', cream: '#f6f1e6' },
  bunny: { sc: 0.78, coat: '#f2eee6', dark: '#d9d2c4', cream: '#fbf8f2', dy: -0.12, lk: [0.9, 0.55, 0.9] },
  panda: { sc: 0.86, coat: '#f4f3ef', dark: '#1c1c1f', cream: '#ffffff', dy: -0.07, lk: [1.5, 0.7, 1.5] },
};

function critter(kind) {
  const g = geos();
  const C = CR[kind];
  const root = new THREE.Group();
  root.name = 'pet-' + kind;
  root.userData.pet = true;
  const sc = new THREE.Group();
  root.add(sc);
  const bob = new THREE.Group();
  sc.add(bob);
  sc.scale.setScalar(C.sc);
  const top = new THREE.Group();
  top.position.y = C.dy || 0;
  bob.add(top);
  part(bob, g.disc, mat('#000', { kind: 'basic', op: 0.28 }), 0, 0.02, 0.05, 0.55, 1, 0.85);
  const coat = mat(C.coat), dark = mat(C.dark), cream = mat(C.cream);
  const black = mat('#1a1214');
  const pink = mat('#f2a0a8');
  const white = mat('#ffffff', { em: '#ffffff', ei: 0.5 });
  const head = new THREE.Group();
  const jaw = new THREE.Group();
  const tail = new THREE.Group();
  const ears = [];
  let legUp = coat, legLow = coat, legPaw = coat;
  if (kind === 'fox') {
    legUp = coat; legLow = dark; legPaw = dark;
    part(top, g.ico, coat, 0, 0.4, 0.04, 0.34, 0.3, 0.7);
    part(top, g.ico, cream, 0, 0.33, 0.1, 0.24, 0.16, 0.5);
    part(top, g.ico, cream, 0, 0.4, 0.34, 0.22, 0.24, 0.12);
    head.position.set(0, 0.56, 0.36);
    part(head, g.ico, coat, 0, 0, 0, 0.26, 0.22, 0.24);
    part(head, g.ico, cream, -0.1, -0.04, 0.05, 0.1, 0.1, 0.14, 0, 0, 0.5);
    part(head, g.ico, cream, 0.1, -0.04, 0.05, 0.1, 0.1, 0.14, 0, 0, -0.5);
    part(head, g.cone, coat, 0, -0.03, 0.17, 0.13, 0.2, 0.1, Math.PI / 2, 0, 0);
    part(head, g.box, black, 0, -0.01, 0.275, 0.05, 0.04, 0.04);
    part(head, g.box, black, -0.065, 0.035, 0.115, 0.04, 0.05, 0.03);
    part(head, g.box, black, 0.065, 0.035, 0.115, 0.04, 0.05, 0.03);
    part(head, g.box, white, -0.058, 0.045, 0.13, 0.014, 0.014, 0.01);
    part(head, g.box, white, 0.072, 0.045, 0.13, 0.014, 0.014, 0.01);
    for (const s of [-1, 1]) {
      const e = new THREE.Group();
      e.position.set(s * 0.085, 0.12, -0.02);
      head.add(e);
      part(e, g.cone, coat, 0, 0.1, 0, 0.11, 0.24, 0.05);
      part(e, g.cone, dark, 0, 0.09, 0.02, 0.06, 0.17, 0.03);
      ears.push(e);
    }
    tail.position.set(0, 0.44, -0.28);
    tail.rotation.x = -0.35;
    part(tail, g.ico, coat, 0, 0.02, -0.18, 0.2, 0.2, 0.46);
    part(tail, g.ico, cream, 0, 0.02, -0.4, 0.17, 0.17, 0.2);
  } else if (kind === 'goat') {
    legUp = coat; legLow = mat('#cfc7b6'); legPaw = mat('#3a3128');
    part(top, g.box, coat, 0, 0.43, 0.04, 0.3, 0.3, 0.62);
    part(top, g.box, mat('#b3a186'), 0, 0.585, 0.0, 0.31, 0.04, 0.4);
    part(top, g.box, cream, 0, 0.3, 0.06, 0.24, 0.08, 0.46);
    part(top, g.box, coat, 0, 0.55, 0.34, 0.2, 0.26, 0.2, 0.5, 0, 0);
    head.position.set(0, 0.66, 0.42);
    part(head, g.box, coat, 0, 0, 0, 0.2, 0.2, 0.22);
    part(head, g.box, cream, 0, -0.06, 0.14, 0.14, 0.12, 0.12);
    part(head, g.box, pink, 0, -0.05, 0.205, 0.08, 0.05, 0.03);
    part(head, g.box, mat('#e8c040', { em: '#5a4410', ei: 0.4 }), -0.07, 0.03, 0.1, 0.045, 0.045, 0.02);
    part(head, g.box, mat('#e8c040', { em: '#5a4410', ei: 0.4 }), 0.07, 0.03, 0.1, 0.045, 0.045, 0.02);
    part(head, g.box, black, -0.07, 0.03, 0.112, 0.03, 0.012, 0.01);
    part(head, g.box, black, 0.07, 0.03, 0.112, 0.03, 0.012, 0.01);
    part(head, g.cone, mat('#d9d2c2'), 0, -0.17, 0.12, 0.06, 0.13, 0.05, 0.15, 0, 0);
    for (const s of [-1, 1]) {
      const e = new THREE.Group();
      e.position.set(s * 0.11, 0.05, -0.04);
      head.add(e);
      part(e, g.box, coat, s * 0.06, -0.01, 0, 0.14, 0.035, 0.08, 0, 0, s * -0.35);
      ears.push(e);
      const horn = mat('#c9bb9c');
      part(head, g.cone, horn, s * 0.06, 0.15, -0.05, 0.085, 0.2, 0.085, -0.55, 0, s * -0.15);
      part(head, g.cone, horn, s * 0.065, 0.26, -0.17, 0.055, 0.14, 0.055, -1.1, 0, s * -0.1);
    }
    tail.position.set(0, 0.55, -0.27);
    part(tail, g.cone, coat, 0, 0.06, -0.02, 0.07, 0.14, 0.06, -0.4, 0, 0);
  } else if (kind === 'bunny') {
    legUp = coat; legLow = coat; legPaw = cream;
    part(top, g.ico, coat, 0, 0.3, 0.02, 0.36, 0.34, 0.5);
    part(top, g.ico, cream, 0, 0.24, 0.08, 0.26, 0.2, 0.34);
    part(top, g.ico, coat, -0.14, 0.26, -0.1, 0.18, 0.24, 0.3);
    part(top, g.ico, coat, 0.14, 0.26, -0.1, 0.18, 0.24, 0.3);
    head.position.set(0, 0.44, 0.27);
    part(head, g.sph, coat, 0, 0, 0, 0.27, 0.24, 0.27);
    part(head, g.ico, cream, 0, -0.045, 0.11, 0.13, 0.1, 0.1);
    part(head, g.box, pink, 0, -0.01, 0.16, 0.04, 0.03, 0.02);
    part(head, g.box, pink, -0.1, -0.04, 0.09, 0.05, 0.035, 0.02);
    part(head, g.box, pink, 0.1, -0.04, 0.09, 0.05, 0.035, 0.02);
    part(head, g.sph, black, -0.075, 0.03, 0.105, 0.055, 0.065, 0.04);
    part(head, g.sph, black, 0.075, 0.03, 0.105, 0.055, 0.065, 0.04);
    part(head, g.box, white, -0.07, 0.045, 0.125, 0.016, 0.016, 0.01);
    part(head, g.box, white, 0.08, 0.045, 0.125, 0.016, 0.016, 0.01);
    for (const s of [-1, 1]) {
      const e = new THREE.Group();
      e.position.set(s * 0.065, 0.1, -0.03);
      head.add(e);
      const lean = new THREE.Group();
      lean.rotation.z = s * -0.18;
      lean.rotation.x = -0.1;
      e.add(lean);
      part(lean, g.box, coat, 0, 0.15, 0, 0.075, 0.3, 0.045);
      part(lean, g.box, pink, 0, 0.15, 0.015, 0.04, 0.23, 0.02);
      ears.push(e);
    }
    tail.position.set(0, 0.33, -0.27);
    part(tail, g.sph, cream, 0, 0, -0.02, 0.15, 0.15, 0.15);
  } else {
    legUp = dark; legLow = dark; legPaw = dark;
    part(top, g.sph, coat, 0, 0.4, 0.0, 0.54, 0.48, 0.62);
    part(top, g.sph, dark, 0, 0.42, 0.2, 0.55, 0.3, 0.2);
    head.position.set(0, 0.58, 0.31);
    part(head, g.sph, coat, 0, 0, 0, 0.42, 0.36, 0.34);
    part(head, g.sph, dark, -0.17, 0.15, -0.02, 0.13, 0.13, 0.07);
    part(head, g.sph, dark, 0.17, 0.15, -0.02, 0.13, 0.13, 0.07);
    part(head, g.sph, dark, -0.08, 0.025, 0.135, 0.1, 0.12, 0.05, 0, 0, 0.45);
    part(head, g.sph, dark, 0.08, 0.025, 0.135, 0.1, 0.12, 0.05, 0, 0, -0.45);
    part(head, g.box, white, -0.08, 0.035, 0.162, 0.03, 0.03, 0.012);
    part(head, g.box, white, 0.08, 0.035, 0.162, 0.03, 0.03, 0.012);
    part(head, g.sph, cream, 0, -0.06, 0.14, 0.14, 0.1, 0.1);
    part(head, g.box, black, 0, -0.025, 0.188, 0.06, 0.04, 0.03);
    ears.push(new THREE.Group(), new THREE.Group());
    tail.position.set(0, 0.42, -0.32);
    part(tail, g.sph, cream, 0, 0, -0.02, 0.11, 0.11, 0.11);
  }
  top.add(head);
  head.add(jaw);
  for (const e of ears) if (!e.parent) head.add(e);
  top.add(tail);
  const legs = kind === 'bunny'
    ? [leg(bob, g, legUp, legLow, legPaw, 0.09, 0.15, 0), leg(bob, g, legUp, legLow, legPaw, -0.09, 0.15, 0), leg(bob, g, legUp, legLow, legPaw, 0.12, -0.13, 0.6), leg(bob, g, legUp, legLow, legPaw, -0.12, -0.13, 0.6)]
    : [leg(bob, g, legUp, legLow, legPaw, 0.1, 0.22, 0), leg(bob, g, legUp, legLow, legPaw, -0.1, 0.22, Math.PI), leg(bob, g, legUp, legLow, legPaw, 0.1, -0.16, Math.PI), leg(bob, g, legUp, legLow, legPaw, -0.1, -0.16, 0)];
  if (C.lk) for (const h of legs) { h.scale.set(C.lk[0], C.lk[1], C.lk[2]); h.position.y = 0.31 * C.lk[1]; }
  noHit(root);
  const rig = { root, bob, head, jaw, ears, legs, tail, kind, sc: C.sc };
  rig.tick = (dt, mode) => animQuad(rig, dt, mode);
  rig.dispose = release;
  return rig;
}

function turtle() {
  const g = geos();
  const root = new THREE.Group();
  root.name = 'pet-turtle';
  root.userData.pet = true;
  const sc = new THREE.Group();
  root.add(sc);
  sc.scale.setScalar(1.05);
  const bob = new THREE.Group();
  sc.add(bob);
  part(bob, g.disc, mat('#000', { kind: 'basic', op: 0.26 }), 0, 0.02, 0, 0.5, 1, 0.62);
  const skin = mat('#8cb55a'), shell = mat('#4c8a3c'), rim = mat('#2f5e28'), plate = mat('#6ba84e'), belly = mat('#e0d196');
  part(bob, g.box, belly, 0, 0.11, 0, 0.34, 0.07, 0.44);
  part(bob, g.sph, shell, 0, 0.17, 0, 0.44, 0.34, 0.56);
  part(bob, g.box, rim, 0, 0.145, 0, 0.42, 0.04, 0.52);
  part(bob, g.ico, plate, 0, 0.325, 0, 0.17, 0.07, 0.2);
  part(bob, g.ico, plate, -0.115, 0.28, 0.12, 0.13, 0.07, 0.15, 0, 0, 0.5);
  part(bob, g.ico, plate, 0.115, 0.28, 0.12, 0.13, 0.07, 0.15, 0, 0, -0.5);
  part(bob, g.ico, plate, -0.12, 0.27, -0.1, 0.13, 0.07, 0.15, 0, 0, 0.55);
  part(bob, g.ico, plate, 0.12, 0.27, -0.1, 0.13, 0.07, 0.15, 0, 0, -0.55);
  part(bob, g.ico, plate, 0, 0.26, -0.22, 0.14, 0.07, 0.1, -0.5, 0, 0);
  const head = new THREE.Group();
  head.position.set(0, 0.16, 0.3);
  bob.add(head);
  part(head, g.cyl, skin, 0, 0, -0.04, 0.09, 0.1, 0.14, Math.PI / 2, 0, 0);
  part(head, g.sph, skin, 0, 0.02, 0.07, 0.17, 0.15, 0.2);
  part(head, g.sph, black1(), -0.05, 0.05, 0.14, 0.05, 0.06, 0.04);
  part(head, g.sph, black1(), 0.05, 0.05, 0.14, 0.05, 0.06, 0.04);
  part(head, g.box, mat('#ffffff', { em: '#ffffff', ei: 0.5 }), -0.045, 0.065, 0.16, 0.015, 0.015, 0.01);
  part(head, g.box, mat('#ffffff', { em: '#ffffff', ei: 0.5 }), 0.055, 0.065, 0.16, 0.015, 0.015, 0.01);
  part(head, g.box, mat('#f2a0a8'), -0.075, 0.0, 0.14, 0.04, 0.03, 0.02);
  part(head, g.box, mat('#f2a0a8'), 0.075, 0.0, 0.14, 0.04, 0.03, 0.02);
  const jaw = new THREE.Group();
  head.add(jaw);
  const legs = [];
  const spots = [[0.19, 0.16, 0], [-0.19, 0.16, Math.PI], [0.19, -0.16, Math.PI], [-0.19, -0.16, 0]];
  for (const s of spots) {
    const hip = new THREE.Group();
    hip.position.set(s[0], 0.1, s[1]);
    bob.add(hip);
    part(hip, g.cyl, skin, 0, -0.04, 0, 0.11, 0.1, 0.11);
    part(hip, g.box, skin, 0, -0.085, 0.025, 0.12, 0.035, 0.15);
    hip.userData.ph = s[2];
    legs.push(hip);
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0.12, -0.3);
  bob.add(tail);
  part(tail, g.cone, skin, 0, 0, -0.04, 0.07, 0.12, 0.06, -Math.PI / 2, 0, 0);
  noHit(root);
  const rig = { root, bob, head, jaw, ears: [], legs, tail, kind: 'turtle', sc: 1.05 };
  rig.tick = (dt, mode) => {
    rig._t = (rig._t || 0) + dt;
    const t = rig._t;
    const walk = mode === 'walk' || mode === 'fetch';
    for (let i = 0; i < 4; i++) {
      const hip = legs[i];
      hip.rotation.x = Math.sin(t * (walk ? 9 : 1.2) + (hip.userData.ph || 0)) * (walk ? 0.5 : 0.04);
    }
    bob.position.y = Math.abs(Math.sin(t * (walk ? 4.5 : 1.2))) * (walk ? 0.022 : 0.004);
    bob.rotation.z = walk ? Math.sin(t * 4.5) * 0.05 : 0;
    head.position.z = 0.3 + (walk ? 0.03 : Math.sin(t * 0.8) * 0.012);
    head.rotation.x = walk ? -0.08 : Math.sin(t * 0.8) * 0.08;
    tail.rotation.y = Math.sin(t * 3) * 0.3;
  };
  rig.dispose = release;
  return rig;
}
function black1() { return mat('#1a1214'); }

function parrot() {
  const g = geos();
  const root = new THREE.Group();
  root.name = 'pet-parrot';
  root.userData.pet = true;
  const sc = new THREE.Group();
  sc.scale.setScalar(0.68);
  root.add(sc);
  const bob = new THREE.Group();
  sc.add(bob);
  const red = mat('#d8262a'), blue = mat('#2f6fd8'), gold = mat('#f2c230'), ivory = mat('#efe6cf'), face = mat('#f6f1e6'), dk = mat('#1a1214');
  part(bob, g.disc, mat('#000', { kind: 'basic', op: 0.22 }), 0, 0.02, 0, 0.26, 1, 0.26);
  const body = part(bob, g.sph, red, 0, 0.24, 0, 0.22, 0.34, 0.24);
  body.rotation.x = 0.25;
  part(bob, g.sph, mat('#ee5a3c'), 0, 0.22, 0.045, 0.16, 0.24, 0.12);
  const head = new THREE.Group();
  head.position.set(0, 0.43, 0.04);
  bob.add(head);
  part(head, g.sph, red, 0, 0, 0, 0.18, 0.17, 0.18);
  part(head, g.ico, face, 0, -0.01, 0.065, 0.13, 0.1, 0.06);
  part(head, g.sph, dk, -0.05, 0.01, 0.1, 0.035, 0.04, 0.025);
  part(head, g.sph, dk, 0.05, 0.01, 0.1, 0.035, 0.04, 0.025);
  part(head, g.box, mat('#ffffff', { em: '#ffffff', ei: 0.5 }), -0.047, 0.022, 0.113, 0.011, 0.011, 0.008);
  part(head, g.box, mat('#ffffff', { em: '#ffffff', ei: 0.5 }), 0.053, 0.022, 0.113, 0.011, 0.011, 0.008);
  part(head, g.cone, ivory, 0, -0.035, 0.1, 0.085, 0.12, 0.085, Math.PI / 2 + 0.7, 0, 0);
  part(head, g.box, dk, 0, -0.075, 0.1, 0.05, 0.02, 0.05);
  const wingL = new THREE.Group(); wingL.position.set(-0.085, 0.33, -0.01); bob.add(wingL);
  const wingR = new THREE.Group(); wingR.position.set(0.085, 0.33, -0.01); bob.add(wingR);
  part(wingL, g.box, blue, -0.12, 0, 0, 0.24, 0.035, 0.15);
  part(wingR, g.box, blue, 0.12, 0, 0, 0.24, 0.035, 0.15);
  part(wingL, g.box, gold, -0.08, 0.02, 0.0, 0.12, 0.012, 0.1);
  part(wingR, g.box, gold, 0.08, 0.02, 0.0, 0.12, 0.012, 0.1);
  const tail = new THREE.Group(); tail.position.set(0, 0.14, -0.1); bob.add(tail);
  part(tail, g.box, red, 0, -0.1, -0.115, 0.08, 0.025, 0.3, -0.7, 0, 0);
  part(tail, g.box, blue, 0, -0.235, -0.28, 0.06, 0.025, 0.14, -0.7, 0, 0);
  noHit(root);
  const rig = { root, bob, head, wingL, wingR, tail, kind: 'parrot', sc: 1 };
  rig.tick = (dt, mode) => {
    rig._t = (rig._t || 0) + dt;
    const t = rig._t;
    const fly = mode === 'fly';
    const flap = fly ? Math.sin(t * 16) : 0;
    rig.wingL.rotation.z = fly ? 0.1 + flap * 0.75 : 1.38;
    rig.wingR.rotation.z = fly ? -0.1 - flap * 0.75 : -1.38;
    rig.bob.position.y = (fly ? 0.08 : 0) + Math.sin(t * (fly ? 16 : 2)) * (fly ? 0.03 : 0.01);
    rig.bob.rotation.x = fly ? -0.3 : Math.sin(t * 2.1) * 0.03;
    rig.head.rotation.z = fly ? 0 : Math.sin(t * 1.3) * 0.18;
    rig.head.rotation.x = fly ? 0.1 : (Math.sin(t * 2.6) > 0.9 ? 0.3 : 0);
    rig.tail.rotation.x = fly ? 0.3 + Math.sin(t * 8) * 0.1 : Math.sin(t * 2) * 0.06;
  };
  rig.dispose = release;
  return rig;
}

function release() {
  users = Math.max(0, users - 1);
  if (users === 0) freePetAssets();
}

/** Drop shared GPU buffers once nothing is using them. Safe to call twice. */
export function freePetAssets() {
  if (users > 0) return;
  if (G) { for (const k in G) { try { G[k].dispose(); } catch (e) { /* geo */ } } G = null; }
  for (const m of MATS.values()) { try { m.dispose(); } catch (e) { /* mat */ } }
  MATS.clear();
}

export function makePet(mesh) {
  users++;
  if (mesh === 'dog' || mesh === 'cat') return upgradePetRig(quad(mesh), mesh); // MESHY pets: swap in pt_dog / pt_cat when loaded
  if (mesh === 'crow') return crow();
  if (mesh === 'parrot') return parrot();
  if (mesh === 'turtle') return turtle();
  if (CR[mesh]) return critter(mesh);
  return quad(mesh || 'dog');
}

/** Small name sprite above a remote pet. Redraws only when the name changes. */
export function makeNameSprite(text) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const tex = new THREE.CanvasTexture(c);
  tex.userData.keepCpu = true;
  const material = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const s = new THREE.Sprite(material);
  s.scale.set(0.72, 0.18, 1);
  s.position.y = 0.95;
  s.raycast = () => {};
  s.userData.paint = (name) => {
    const g = c.getContext('2d');
    g.clearRect(0, 0, 256, 64);
    g.font = '700 32px system-ui,sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(0,0,0,.75)';
    g.strokeText(name, 128, 34);
    g.fillStyle = '#f4f7f2';
    g.fillText(name, 128, 34);
    tex.needsUpdate = true;
  };
  s.userData.paint(text || '');
  s.userData.drop = () => { try { tex.dispose(); material.dispose(); } catch (e) { /* gl */ } };
  return s;
}
