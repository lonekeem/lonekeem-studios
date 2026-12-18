// Meshy 7.5 stylized pet models for the German Shepherd (pt_dog) and the Cat (pt_cat).
// public/models/pets/pt_dog.glb + pt_cat.glb: ~4.8k triangles each, 512x512 WebP textures, paws on Y = 0,
// centred on X = 0 / Z = 0, nose toward +Z (the pets' forward axis).
//
// iPhone rules: one shared geometry + one shared material per model (userData.shared = true), every pet is a
// light clone of those, nothing is allocated per frame. The file is only fetched when a dog / cat pet is
// actually made. Until it arrives (or if it fails) the pet keeps its procedural low-poly body.
// The models are a single static mesh, so they move with a lively whole-body walk / run: bounce, side sway,
// pitch, a little yaw, a lean into turns, idle breathing, and a head-up bark.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const FILES = { dog: 'models/pets/pt_dog.glb', cat: 'models/pets/pt_cat.glb' };
const BASE = (typeof window !== 'undefined' && window.__MP_BASE) || (import.meta.env && import.meta.env.BASE_URL) || './';

const CACHE = new Map();   // kind -> { geo, mat } | null (failed)
const PENDING = new Map(); // kind -> Promise
const WAITERS = new Map(); // kind -> Set(fn)
let SHADOW = null;         // shared blob shadow { geo, mat }
let refs = 0;              // live model rigs (freed at 0)
let epoch = 0;             // bumps when assets are freed, so a late download is dropped

function shadow() {
  if (SHADOW) return SHADOW;
  const geo = new THREE.CircleGeometry(0.5, 14);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false });
  geo.userData.shared = true; mat.userData.shared = true;
  SHADOW = { geo, mat };
  return SHADOW;
}

/** Starts (once) loading a pet model. Resolves with { geo, mat } or null. */
export function loadPetModel(kind) {
  if (!FILES[kind]) return Promise.resolve(null);
  if (CACHE.has(kind)) return Promise.resolve(CACHE.get(kind));
  if (PENDING.has(kind)) return PENDING.get(kind);
  const my = epoch;
  const p = new GLTFLoader().loadAsync(BASE + FILES[kind]).then(g => {
    let mesh = null;
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => { if (!mesh && o.isMesh) mesh = o; });
    if (!mesh) throw new Error('no mesh');
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    geo.userData.shared = true;
    const src = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    // Lambert like the procedural pets (same lighting response), textured.
    const mat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: src.map || null,
      normalMap: src.normalMap || null,
    });
    if (src.normalScale && mat.normalScale) mat.normalScale.copy(src.normalScale);
    for (const t of [mat.map, mat.normalMap]) if (t) { t.userData.shared = true; t.colorSpace = t === mat.map ? THREE.SRGBColorSpace : THREE.NoColorSpace; }
    mat.userData.shared = true;
    // the downloaded scene is no longer needed: free its own GPU copies
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      if (o.geometry) o.geometry.dispose();
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (!m) continue;
        for (const k in m) { const v = m[k]; if (v && v.isTexture && v !== mat.map && v !== mat.normalMap) { try { v.dispose(); } catch (e) { /* tex */ } } }
        try { m.dispose(); } catch (e) { /* mat */ }
      }
    });
    if (my !== epoch && refs === 0) { // everyone left before it arrived
      geo.dispose(); mat.dispose();
      for (const t of [mat.map, mat.normalMap]) if (t) t.dispose();
      return null;
    }
    const entry = { geo, mat };
    CACHE.set(kind, entry);
    const ws = WAITERS.get(kind);
    if (ws) { WAITERS.delete(kind); for (const fn of ws) { try { fn(entry); } catch (e) { /* waiter */ } } }
    return entry;
  }).catch(err => {
    console.warn('[pets] model', kind, err && err.message);
    CACHE.set(kind, null); // stay procedural
    WAITERS.delete(kind);
    return null;
  }).finally(() => { PENDING.delete(kind); });
  PENDING.set(kind, p);
  return p;
}

export function petModelReady(kind) { return CACHE.get(kind) || null; }

/** Calls fn(kind) once a model finishes loading (shop previews use this to redraw). */
export function onPetModelLoaded(fn) {
  const h = (kind) => () => fn(kind);
  const hs = {};
  for (const k in FILES) { hs[k] = h(k); if (!WAITERS.has(k)) WAITERS.set(k, new Set()); WAITERS.get(k).add(hs[k]); }
  return () => { for (const k in hs) { const s = WAITERS.get(k); if (s) s.delete(hs[k]); } };
}

function wrapA(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

/**
 * Wraps a procedural dog / cat rig so it swaps to the Meshy model when that is ready.
 * Keeps the same rig shape: { root, tick(dt, mode), dispose() }.
 */
export function upgradePetRig(rig, kind) {
  if (!FILES[kind]) return rig;
  refs++;
  let dead = false, model = null, bob = null, shadowMesh = null;
  let t = Math.random() * 3, lastRy = null, lean = 0, runK = 0, px = null, pz = null, spd = 0;
  const procTick = rig.tick;
  const procDispose = rig.dispose;
  const root = rig.root;

  function attach(entry) {
    if (dead || model || !entry) return;
    model = new THREE.Group();
    model.name = 'pet-model-' + kind;
    bob = new THREE.Group();
    model.add(bob);
    const S = shadow();
    shadowMesh = new THREE.Mesh(S.geo, S.mat);
    const wide = kind === 'dog' ? 0.62 : 0.46, lng = kind === 'dog' ? 1.0 : 0.62;
    shadowMesh.scale.set(wide, 1, lng);
    shadowMesh.position.y = 0.015;
    shadowMesh.renderOrder = 1;
    shadowMesh.raycast = () => {};
    model.add(shadowMesh);
    const m = new THREE.Mesh(entry.geo, entry.mat);
    m.castShadow = false; m.receiveShadow = false;
    m.raycast = () => {};
    bob.add(m);
    root.add(model);
    for (const c of root.children) if (c !== model && !(c.isSprite)) c.visible = false;
    root.userData.meshyPet = kind;
  }

  function tick(dt, mode) {
    if (!model) { procTick(dt, mode); return; }
    dt = Math.min(0.05, dt || 0);
    t += dt;
    const walk = mode === 'walk' || mode === 'fetch';
    const bark = mode === 'bark';
    // real ground speed (root is moved by the actor before tick) tells walk from run
    const x = root.position.x, z = root.position.z;
    if (px != null && dt > 0) { const v = Math.hypot(x - px, z - pz) / dt; spd += (Math.min(v, 9) - spd) * Math.min(1, dt * 8); }
    px = x; pz = z;
    const run = walk ? Math.min(1, Math.max(0, (spd - 3.2) / 2.6)) : 0;
    runK += (run - runK) * Math.min(1, dt * 6);
    // turning: lean into the turn
    const ry = root.rotation.y;
    let rate = 0;
    if (lastRy != null && dt > 0) rate = wrapA(ry - lastRy) / dt;
    lastRy = ry;
    const wantLean = Math.max(-0.22, Math.min(0.22, -rate * 0.07));
    lean += (wantLean - lean) * Math.min(1, dt * 8);

    const f = walk ? 10 + runK * 5 : 2.2;           // stride frequency
    const amp = walk ? 0.035 + runK * 0.035 : 0.008; // bounce height
    const ph = t * f;
    bob.position.y = walk ? Math.abs(Math.sin(ph)) * amp : Math.sin(t * 2.2) * 0.008;
    bob.position.z = walk ? Math.sin(ph) * 0.012 * (1 + runK) : 0;
    // pitch: nose dips / rises with each stride; bark lifts the head; run leans forward a touch
    bob.rotation.x = bark ? -0.28 + Math.sin(t * 22) * 0.06 : walk ? Math.sin(ph * 2 + 0.6) * (0.035 + runK * 0.04) + runK * 0.06 : Math.sin(t * 1.4) * 0.015;
    // sway side to side + lean into turns
    bob.rotation.z = (walk ? Math.sin(ph) * (0.05 + runK * 0.03) : Math.sin(t * 1.1) * 0.012) + lean;
    // yaw: hips swing a little while walking, idle look-around
    bob.rotation.y = walk ? Math.sin(ph) * 0.04 : bark ? 0 : Math.sin(t * 0.7) * 0.05;
    // squash on landing keeps it cartoony
    const sq = walk ? 1 - Math.max(0, -Math.cos(ph * 2)) * 0.025 : 1;
    bob.scale.set(1 + (1 - sq) * 0.6, sq, 1 + (1 - sq) * 0.6);
    if (shadowMesh) { const k = 1 - bob.position.y * 1.2; shadowMesh.scale.y = 1; shadowMesh.material.opacity = 0.28; shadowMesh.scale.x = (kind === 'dog' ? 0.62 : 0.46) * k; }
  }

  function dispose() {
    if (dead) return;
    dead = true;
    if (model) { try { root.remove(model); } catch (e) { /* root */ } model = null; }
    refs = Math.max(0, refs - 1);
    // Shared GPU data is kept while nothing is alive (a shop preview creates + disposes rigs back to back,
    // and switching pets would otherwise re-download). It is freed on exit via freePetModels().
    try { procDispose(); } catch (e) { /* procedural */ }
  }

  rig.tick = tick;
  rig.dispose = dispose;
  rig.modelKind = kind;

  const have = CACHE.get(kind);
  if (have) attach(have);
  else if (have === undefined) loadPetModel(kind).then(e => attach(e));
  return rig;
}

/** Frees the shared model GPU data once no Meshy pet is alive. Safe to call twice. */
export function freePetModels() {
  if (refs > 0) return;
  epoch++;
  for (const e of CACHE.values()) {
    if (!e) continue;
    try { e.geo.dispose(); } catch (x) { /* geo */ }
    for (const t of [e.mat.map, e.mat.normalMap]) if (t) { try { t.dispose(); } catch (x) { /* tex */ } }
    try { e.mat.dispose(); } catch (x) { /* mat */ }
  }
  CACHE.clear();
  if (SHADOW) { try { SHADOW.geo.dispose(); SHADOW.mat.dispose(); } catch (x) { /* shadow */ } SHADOW = null; }
}

export function petModelStats() {
  return { refs, loaded: [...CACHE.entries()].map(([k, v]) => k + ':' + (v ? 'ok' : 'failed')) };
}
