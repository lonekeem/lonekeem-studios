// Meshy weapon models (optional GLB upgrades for the procedural weapons).
//
// public/models/weapons/<id>.glb is used only for ids listed in MESHY_WEAPONS (explicit manifest), so nothing is fetched
// until a weapon has actually been upgraded. Each GLB is loaded once, normalised (grip at origin, barrel / blade along +Z),
// and its geometry + materials are cached and SHARED by every copy (userData.shared = true), so clones are cheap and
// disposal of bots / players never frees the cache. Weapons not in the manifest, or whose GLB fails to load, keep the
// existing procedural mesh.
//
// The GLB should carry an empty node "muzzle" at the barrel tip (guns) and "leftGrip" at the fore-end (two-handed guns);
// see /workspace/meshy-atq/prep_weapon.py. Missing markers are added here from the procedural weapon's own marker positions.
//
// Cosmetics: the shop weapon skins (weaponSkins.js) and the reward / ranked finishes (__atqPaintWeapon) work on the GLB
// meshes like on the procedural ones. With the stock look (ws_std / wf_stock) the Meshy texture stays untouched.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { applyWeaponSkin, weaponSkinOn } from './weaponSkins.js';

// Weapon ids upgraded to Meshy GLBs. Empty until the first weapon is prepared. Valid ids: the 24 in WEAPON_ORDER plus
// 'grenade' (held) — 'fists' has no mesh.
export const MESHY_WEAPONS = [
  'pistol',
  'sniper',
];

const BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || './';
const TEMPLATES = new Map(); // id -> Promise<THREE.Group|null>
const READY = new Map();     // id -> template group (loaded)
const LIVE = new Map();      // id -> Set of weapon groups handed out by weaponMesh (and their clones)
let loader = null;

export function isMeshyWeapon(id) { return MESHY_WEAPONS.includes(id); }

function markShared(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    if (o.geometry) o.geometry.userData.shared = true;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) {
      if (!m) continue;
      m.userData.shared = true;
      for (const k in m) { const v = m[k]; if (v && v.isTexture) v.userData.shared = true; }
    }
  });
}

// Put the model in the weapon frame: grip at (0,0,0), barrel along +Z. prep_weapon.py already exports it that way;
// this only fixes a model that arrived along another axis (longest axis -> Z) and re-centres nothing else.
function normalise(scene) {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene); const size = box.getSize(new THREE.Vector3());
  if (size.z < size.x || size.z < size.y) {
    if (size.x >= size.y) scene.rotation.y = Math.PI / 2; else scene.rotation.x = -Math.PI / 2;
    scene.updateMatrixWorld(true);
  }
  if (scene.userData.__pistolId) {
    // v1.9.276: pistol.glb is modelled upside down and rolled ~26 deg (grip pointing up, slide underneath, muzzle
    // tilted). Roll it 180 deg about its barrel axis and pitch it level so the grip hangs DOWN, the slide / sights sit
    // on TOP and the muzzle points along +Z: the same local frame as the procedural revolver and handcannon.
    scene.rotateZ(Math.PI);
    scene.rotateX(0.45);
    scene.updateMatrixWorld(true);
  }
  return scene;
}

function loadTemplate(id) {
  if (TEMPLATES.has(id)) return TEMPLATES.get(id);
  loader = loader || new GLTFLoader();
  const p = loader.loadAsync(BASE + 'models/weapons/' + id + '.glb').then(g => {
    const t = new THREE.Group(); t.name = 'meshyWeapon:' + id;
    g.scene.userData.__pistolId = id === 'pistol';
    const scene = normalise(g.scene);
    // bake the scene transform into children so clones start from identity
    scene.updateMatrixWorld(true);
    const kids = scene.children.slice();
    for (const k of kids) { k.applyMatrix4(scene.matrixWorld); t.add(k); }
    markShared(t);
    READY.set(id, t);
    upgradeLive(id, t);
    return t;
  }).catch(e => { console.warn('[weapons] Meshy model failed, keeping procedural', id, e && e.message); return null; });
  TEMPLATES.set(id, p);
  return p;
}

function track(id, g) { let s = LIVE.get(id); if (!s) { s = new Set(); LIVE.set(id, s); } s.add(g); }

// A Group whose clones stay registered, so a GLB that finishes loading later still upgrades copies made earlier.
class WeaponGroup extends THREE.Group {
  clone(recursive) {
    const c = super.clone(recursive);
    if (this.userData.meshyId) { c.userData.meshyId = this.userData.meshyId; track(this.userData.meshyId, c); }
    return c;
  }
}

function proceduralMarkers(g) {
  const mz = g.getObjectByName('muzzle'); const lg = g.getObjectByName('leftGrip');
  return { muzzle: mz ? g.worldToLocal(mz.getWorldPosition(new THREE.Vector3())) : null, leftGrip: lg ? lg.position.clone() : null };
}

function install(g, tpl) {
  if (g.userData.meshyApplied) return;
  g.updateMatrixWorld(true);
  const marks = proceduralMarkers(g);
  // remember any cosmetic already painted on the procedural meshes so the GLB gets the same look
  const oldMeshes = []; g.traverse(o => { if (o.isMesh && !o.userData.meshy) oldMeshes.push(o); });
  let skinId = null, tinted = null;
  try { const sid = weaponSkinOn(g); if (sid && sid !== 'ws_std') skinId = sid; } catch (e) { /* cosmetic */ }
  for (const m of oldMeshes) {
    // a reward / ranked finish replaces the mesh material with its tinted working copy
    if (!tinted && m.userData && m.userData._rwMat && m.userData._rwMat.some(x => x && x === m.material)) tinted = { mesh: m };
  }
  for (const m of oldMeshes) { m.userData.proceduralHidden = m.visible; m.visible = false; }
  // the hidden procedural markers must not win getObjectByName('muzzle') over the GLB's own marker
  for (const nm of ['muzzle']) { const old = g.children.find(c => c.name === nm); if (old) { old.userData.proceduralName = nm; old.name = nm + '_procedural'; } }
  const copy = tpl.clone(true);
  copy.traverse(o => { o.userData.meshy = true; });
  // markers: keep the procedural positions when the GLB lacks them
  if (!copy.getObjectByName('muzzle') && marks.muzzle) { const mz = new THREE.Object3D(); mz.name = 'muzzle'; mz.position.copy(marks.muzzle); copy.add(mz); }
  g.add(copy);
  // leftGrip lives on the hold group (parent) and is placed by mountHeld; nothing to do here.
  g.userData.meshyApplied = true;
  try {
    if (tinted) {
      // carry the finish tint (colour / metal / roughness relative to the factory material) onto the GLB materials, keeping the Meshy texture
      const src = tinted.mesh; const work = src.material; const base = src.userData._rwBase && src.userData._rwBase[0];
      if (work && base && base.color) copy.traverse(o => {
        if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.color) return;
        const c = o.material.clone(); c.userData = Object.assign({}, c.userData);
        const ratio = new THREE.Color(work.color.r / Math.max(1e-3, base.color.r), work.color.g / Math.max(1e-3, base.color.g), work.color.b / Math.max(1e-3, base.color.b));
        c.color.multiply(ratio);
        if (work.metalness != null && base.metalness != null) c.metalness = Math.min(1, Math.max(0, c.metalness + (work.metalness - base.metalness)));
        if (work.roughness != null && base.roughness != null) c.roughness = Math.min(1, Math.max(0, c.roughness + (work.roughness - base.roughness)));
        o.material = c;
      });
    }
    if (skinId) applyWeaponSkin(g, skinId);
  } catch (e) { /* cosmetic */ }
}

function upgradeLive(id, tpl) {
  const s = LIVE.get(id); if (!s) return;
  for (const g of s) { try { install(g, tpl); } catch (e) { console.warn('[weapons] upgrade', id, e); } }
}

/** Wrap a procedural weapon group so it is swapped to the Meshy GLB when (and if) that GLB is available. */
export function upgradeWeaponMesh(id, group) {
  if (!group || !isMeshyWeapon(id)) return group;
  let g = group;
  if (!(g instanceof WeaponGroup)) {
    const w = new WeaponGroup(); w.name = g.name;
    // move children so callers that look inside the returned object still find muzzle etc.
    for (const c of g.children.slice()) w.add(c);
    w.position.copy(g.position); w.quaternion.copy(g.quaternion); w.scale.copy(g.scale);
    g = w;
  }
  g.userData.meshyId = id; track(id, g);
  if (READY.has(id)) install(g, READY.get(id)); else loadTemplate(id);
  return g;
}

/** Start loading every manifest weapon (optional warm-up). */
export function preloadMeshyWeapons() { return Promise.all(MESHY_WEAPONS.map(loadTemplate)); }

/** Free cached Meshy weapon templates (call only when leaving the game for good). */
export function disposeMeshyWeapons() {
  for (const t of READY.values()) t.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) { for (const k in m) { const v = m[k]; if (v && v.isTexture) v.dispose(); } m.dispose(); }
  });
  READY.clear(); TEMPLATES.clear(); LIVE.clear();
}
