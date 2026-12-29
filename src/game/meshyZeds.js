// Meshy zombie variants: Runner (torn hoodie), Tank (construction-vest brute), Crawler (hospital gown).
// Extra looks mixed in with the existing zombies. Each GLB is loaded once; every zombie is a SkeletonUtils clone that
// shares the template geometry / materials / textures (userData.shared), driven by the game's own skeleton through attachRig,
// so walk / jog / punch / hit / death all keep working.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { attachRig } from './avatar.js';

const TARGET_H = { runner: 1.78, tank: 2.35, crawler: 1.74 };
export const MESHY = {
  runner: { file: 'runner.glb', scale: 1.0 },
  tank: { file: 'tank.glb', scale: 1.3 },
  crawler: { file: 'crawler.glb', scale: 0.96 },
};
// spawn shares (of plain walkers / runners): tank is rare
export const MESHY_RATE = { tank: 0.05, runner: 0.13, crawler: 0.11 };
export const MESHY_TANK_CAP = 2;

const RENAME = { mixamorigHips: 'Hips', mixamorigSpine: 'Spine02', mixamorigSpine1: 'Spine01', mixamorigSpine2: 'Spine', mixamorigNeck: 'neck', mixamorigHead: 'Head' };
const T = {}; let _load = null; const _waiting = [];

function markShared(root) {
  root.traverse(o => {
    if (o.geometry) { o.geometry.userData = o.geometry.userData || {}; o.geometry.userData.shared = true; }
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) {
      m.userData = m.userData || {}; m.userData.shared = true;
      for (const k in m) { const v = m[k]; if (v && v.isTexture) { v.userData = v.userData || {}; v.userData.shared = true; } }
    }
  });
}
function prep(scene) {
  scene.traverse(o => {
    if (!o.isBone) return;
    if (RENAME[o.name]) o.name = RENAME[o.name];
    else if (o.name.startsWith('mixamorig')) o.name = o.name.slice(9);
  });
  markShared(scene);
  return scene;
}
export function loadMeshyZeds(base = './') {
  if (_load) return _load;
  const L = new GLTFLoader();
  _load = Promise.all(Object.keys(MESHY).map(k => L.loadAsync(base + 'models/zombies/' + MESHY[k].file).then(g => { T[k] = prep(g.scene); }).catch(e => { console.warn('meshy zed', k, e); })))
    .then(() => { const w = _waiting.splice(0); for (const f of w) { try { f(); } catch (e) { /* late apply */ } } return T; });
  return _load;
}
export const meshyReady = (k) => !!T[k];

function hash(n) { n = (n | 0) >>> 0; n = Math.imul(n ^ (n >>> 16), 0x7feb352d); n = Math.imul(n ^ (n >>> 15), 0x846ca68b); n ^= n >>> 16; return (n >>> 0) / 4294967296; }

/** Deterministic variant from the synced look seed, so every multiplayer client shows the same type. null = keep the existing zombie. */
export function pickMeshy(seed, kind, o = {}) {
  if (o.meshy !== undefined) return o.meshy;
  if (o.boss || o.raider) return null;
  if (kind !== 'walker' && kind !== 'runner') return null; // tanks, spitters, brutes, night runners, bosses keep their looks
  const r = hash((seed | 0) * 2654435761 + 0x9e37);
  if (r < MESHY_RATE.tank) return 'tank';
  if (r < MESHY_RATE.tank + MESHY_RATE.runner) return 'runner';
  if (r < MESHY_RATE.tank + MESHY_RATE.runner + MESHY_RATE.crawler) return 'crawler';
  return null;
}

function dropOldSkin(c) {
  if (c.skinRoot && c.skinRoot.parent) c.skinRoot.parent.remove(c.skinRoot);
  // cartoon hands / held bits live on the old skin's bones; they leave with it
  c.skin = null; c.skinRoot = null; c._pairs = null; c.syncSkin = null; c.hands = null;
}

/** Put the Meshy body on zombie `c` and apply the type's stats. `alive` = list used for the tank cap. */
export function applyMeshy(c, type, alive) {
  if (!c || !type || !MESHY[type] || c.boss || c.raider) return false;
  if (!T[type]) { // not loaded yet: remember and apply as soon as it arrives
    c._meshyWant = type;
    _waiting.push(() => { if (c._meshyWant === type && !c._meshyGone) applyMeshy(c, type, alive); });
    return false;
  }
  if (type === 'tank' && Array.isArray(alive)) {
    let n = 0; for (const z of alive) if (z !== c && z.meshy === 'tank' && !z.dead) n++;
    if (n >= MESHY_TANK_CAP) { c._meshyWant = null; return false; }
  }
  c._meshyWant = null;
  try {
    dropOldSkin(c);
    const obj = attachRig(c, T[type], { noHands: true, rough: .9, meterRig: true });
    if (!obj) return false;
    obj.traverse(o => { if (o.isMesh || o.isSkinnedMesh) { o.castShadow = false; } });
    markShared(obj);
    const base = c.scale || 1;
    const k = MESHY[type].scale / (type === 'tank' ? Math.min(1.15, Math.max(.9, base)) * 0 + 1 : 1);
    // size each type to a target standing height in metres (the hip fit alone varies with each rig's bind pose)
    try {
      obj.updateMatrixWorld(true);
      let top = 0; const v = new THREE.Vector3();
      obj.traverse(o => { if (o.isSkinnedMesh) { const n = o.geometry.attributes.position.count; for (let i = 0; i < n; i += 5) { o.getVertexPosition(i, v); o.localToWorld(v); c.root.worldToLocal(v); if (v.y > top) top = v.y; } } });
      const want = TARGET_H[type] * (type === 'tank' ? 1 : Math.min(1.08, Math.max(.92, base)));
      if (top > .3) { const f = want / top; obj.scale.multiplyScalar(f); obj.position.y *= f; }
    } catch (e) { obj.scale.multiplyScalar(MESHY[type].scale); }
    void k;
    c.skinFloor = obj.position.y;
    c.meshy = type;
    if (type === 'runner') {
      c.runner = true; c.tank = false;
      c.speed = Math.max(c.speed || 0, 3.3) * (c.kind === 'runner' ? 1.05 : 1);
      if (c.kind !== 'runner') c.speed = 3.2 + hash((c.look && c.look.seed) || 1) * .6;
      c.meshyDmg = .8;
      if (!c.dead && !c.eat) c.play('Jog_Fwd_Loop', { speed: 1.15, force: true });
    } else if (type === 'tank') {
      c.tank = true; c.runner = false;
      c.speed = .8 + hash(((c.look && c.look.seed) || 1) + 7) * .2;
      const hp = Math.round((c.maxHp || c.hp || 70) * 3);
      const ratio = c.maxHp ? Math.min(1, c.hp / c.maxHp) : 1;
      c.maxHp = hp; c.hp = Math.max(1, Math.round(hp * ratio)); if (c.hp0 != null) c.hp0 = hp;
      c.meshyDmg = 1.8;
      c.scale = Math.max(c.scale || 1, 1.3);
      if (!c.dead && !c.eat) c.play('Walk_Loop', { speed: .5, force: true });
    } else if (type === 'crawler') {
      c.runner = false; c.tank = false;
      c.speed = 1.9 + hash(((c.look && c.look.seed) || 1) + 3) * .4;
      const hp = Math.max(12, Math.round((c.maxHp || c.hp || 70) * .6));
      const ratio = c.maxHp ? Math.min(1, c.hp / c.maxHp) : 1;
      c.maxHp = hp; c.hp = Math.max(1, Math.round(hp * ratio)); if (c.hp0 != null) c.hp0 = hp;
      c.meshyDmg = .85;
      c.aggro = Math.min(c.aggro || 30, 16); // quieter / sneakier: notices you later
      c.meshyQuiet = .6;
    }
    try { c.mixer.update(0); } catch (e) { /* pose */ }
    return true;
  } catch (e) { console.warn('meshy apply', e); return false; }
}

/** Crawler crouch: called after the mannequin pose (zBones), before the skin sync copies it. */
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
function b0(c, a, b) { return c.bones[a] || c.bones[b]; }
function rot(b, x, y = 0, z = 0) { if (!b) return; _e.set(x, y, z); _q.setFromEuler(_e); b.quaternion.multiply(_q); }
export function poseMeshy(c) {
  if (!c || c.meshy !== 'crawler' || c.dead || c._deadHeld || !c.bones) return;
  // hunched forward over bent knees-free legs: low, sneaky silhouette; the game's own walk / hit / death clips still drive it
  rot(b0(c, 'DEF-spine001', 'DEF-spine.001'), .38);
  rot(b0(c, 'DEF-spine002', 'DEF-spine.002'), .22);
    rot(c.bones['DEF-neck'], -.3);
}

export function disposeMeshyZeds() {
  for (const k of Object.keys(T)) {
    const root = T[k];
    root.traverse(o => {
      if (o.geometry) { try { o.geometry.dispose(); } catch (e) { /* */ } }
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) { for (const kk in m) { const v = m[kk]; if (v && v.isTexture) { try { v.dispose(); } catch (e) { /* */ } } } try { m.dispose(); } catch (e) { /* */ } }
    });
    delete T[k];
  }
  _load = null;
}
