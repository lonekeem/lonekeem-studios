// Low-poly pets. One shared Box / Cylinder / Cone / Icosahedron / disc for every pet.
// Materials are shared by colour. No lights. No per-frame allocation. Name sprites are
// the only per-pet textures; they are static unless the name changes (keepCpu).
import * as THREE from 'three';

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
  for (let i = 0; i < rig.legs.length; i++) {
    const hip = rig.legs[i];
    const ph = (hip.userData.ph || 0);
    hip.rotation.x = Math.sin(t * (walk ? 11 : 2) + ph) * (walk ? 0.55 : 0.06) * (i < 2 ? 1 : 1);
    const knee = hip.children[1];
    if (knee) knee.rotation.x = Math.max(0, Math.sin(t * (walk ? 11 : 2) + ph)) * (walk ? 0.4 : 0);
  }
  rig.bob.position.y = Math.sin(t * (walk ? 11 : 2.2)) * (walk ? 0.025 : 0.012);
  rig.bob.rotation.x = walk ? 0.04 : Math.sin(t * 1.4) * 0.02;
  const wag = rig.kind === 'cat' ? 2.2 : rig.kind === 'pig' ? 3 : 6;
  rig.tail.rotation.y = Math.sin(t * wag) * (rig.kind === 'cat' ? 0.55 : 0.35);
  rig.tail.rotation.z = rig.kind === 'pig' ? Math.sin(t * 4) * 0.4 : 0;
  if (rig.kind === 'cat') rig.tail.rotation.x = -0.9 + Math.sin(t * 2) * 0.15;
  rig.head.rotation.x = bark ? -0.35 : (rig.kind === 'pig' ? Math.sin(t * 3) * 0.08 : Math.sin(t * 1.3) * 0.05);
  rig.head.rotation.y = bark ? 0 : Math.sin(t * 0.7) * 0.12;
  rig.jaw.rotation.x = bark ? 0.45 : (rig.kind === 'dog' ? Math.max(0, Math.sin(t * 4)) * 0.06 : 0);
  if (rig.ears[0]) {
    const twitch = rig.kind === 'cat' && Math.sin(t * 0.9) > 0.92 ? 0.3 : 0;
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
  if (mesh === 'crow') return crow();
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
