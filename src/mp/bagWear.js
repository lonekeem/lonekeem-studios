// Shop bag as a separate back accessory. Never edits the character's body, face or outfit meshes.
// Modular avatars remount the existing dress() bag slot. Story Keem (and any Char) gets a bound mesh on the spine.
import * as THREE from 'three';
import { BAG_STYLES, bagFitKey } from '../game/bags.js';

// Per-character attach. Tune from up-close back/side proofs so nothing clips or floats.
export const BAG_FIT = {
  keem_story: { bone: 'DEF-spine.001', pos: [0, 0.03, -0.11], rot: [0.08, 0, 0], scale: 0.72 },
  mp_m1: { bone: 'Spine02', pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 },
  mp_f1: { bone: 'Spine02', pos: [0, 0.01, 0.008], rot: [0.04, 0, 0], scale: 0.92 },
};

function mats(c, c2) {
  const a = new THREE.MeshStandardMaterial({ color: c || '#2e3a2a', roughness: .88, metalness: 0 });
  const b = new THREE.MeshStandardMaterial({ color: c2 || '#3a4632', roughness: .86, metalness: 0 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1a1a1c', roughness: .7, metalness: .15 });
  return { a, b, dark };
}
function box(mat, w, h, d, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
}
function cyl(mat, r, l, x, y, z, rx, ry, rz, parent) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 10), mat);
  m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); m.castShadow = true; parent.add(m); return m;
}

/** Cartoon bag meshes (no logos). Local space: +Y up, −Z out the back, matching Char spine attach. */
export function makeCharBagMesh(spec) {
  const style = (spec && (spec.style || spec.id)) || 'pack';
  const sid = (BAG_STYLES.find(s => s.id === style || s.catalog === style) || BAG_STYLES[0]).id;
  const { a, b, dark } = mats(spec && spec.c, spec && spec.c2);
  const g = new THREE.Group(); g.name = 'shopBag';
  if (sid === 'duffel') {
    cyl(a, 0.09, 0.42, 0, 0, -0.08, 0, 0, Math.PI / 2, g);
    cyl(b, 0.092, 0.08, -0.17, 0, -0.08, 0, 0, Math.PI / 2, g);
    cyl(b, 0.092, 0.08, 0.17, 0, -0.08, 0, 0, Math.PI / 2, g);
    // top handles
    const mkH = (s) => { const t = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 10, Math.PI), b); t.position.set(s * 0.06, 0.08, -0.08); t.rotation.set(0, 0, s > 0 ? -0.4 : 0.4); t.castShadow = true; g.add(t); };
    mkH(-1); mkH(1);
  } else if (sid === 'tactical') {
    box(a, 0.32, 0.38, 0.14, 0, 0.02, -0.08, g);
    box(b, 0.24, 0.12, 0.06, 0, 0.06, -0.16, g);
    box(b, 0.10, 0.16, 0.08, -0.18, 0.0, -0.08, g);
    box(b, 0.10, 0.16, 0.08, 0.18, 0.0, -0.08, g);
    for (const y of [0.12, 0.04, -0.04]) box(dark, 0.28, 0.012, 0.02, 0, y, -0.155, g);
    box(b, 0.30, 0.03, 0.15, 0, 0.22, -0.08, g);
    for (const s of [-1, 1]) box(dark, 0.04, 0.34, 0.03, s * 0.11, 0.02, 0.0, g);
  } else if (sid === 'hiking') {
    box(a, 0.30, 0.48, 0.16, 0, 0.04, -0.09, g);
    box(b, 0.26, 0.10, 0.17, 0, 0.26, -0.09, g);
    box(b, 0.22, 0.14, 0.08, 0, 0.0, -0.18, g);
    cyl(b, 0.055, 0.30, 0, -0.24, -0.09, 0, 0, Math.PI / 2, g);
    for (const s of [-1, 1]) box(dark, 0.035, 0.42, 0.03, s * 0.10, 0.04, 0.0, g);
  } else {
    // backpack
    box(a, 0.28, 0.38, 0.13, 0, 0.02, -0.08, g);
    box(b, 0.22, 0.14, 0.07, 0, -0.02, -0.155, g);
    box(b, 0.26, 0.03, 0.14, 0, 0.20, -0.08, g);
    for (const s of [-1, 1]) box(dark, 0.035, 0.34, 0.03, s * 0.09, 0.02, 0.0, g);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function clearCharBag(av) {
  const old = av._shopBag;
  if (old && old.parent) old.parent.remove(old);
  if (old) old.traverse(o => { if (o.isMesh) { try { o.geometry.dispose(); } catch (e) { /* ignore */ } } });
  av._shopBag = null;
}

function attachCharBag(av, spec, key) {
  clearCharBag(av);
  if (!spec) return;
  const fit = BAG_FIT[key] || BAG_FIT.keem_story;
  const mesh = makeCharBagMesh(spec);
  mesh.position.set(fit.pos[0], fit.pos[1], fit.pos[2]);
  mesh.rotation.set(fit.rot[0], fit.rot[1], fit.rot[2]);
  mesh.scale.setScalar(fit.scale);
  const bone = fit.bone || 'DEF-spine.001';
  if (typeof av.attach === 'function') av.attach(bone, mesh);
  else if (av.root) av.root.add(mesh);
  av._shopBag = mesh;
}

function applyAvatarBagFit(av, key) {
  const fit = BAG_FIT[key] || BAG_FIT.mp_m1;
  const parts = av.acc && av.acc.bag;
  if (!parts || !parts.length) return;
  // dress() builds bags in bind pose already; only apply the small per-base nudge once
  if (av._shopBagFit === key) return;
  av._shopBagFit = key;
  const s = fit.scale == null ? 1 : fit.scale;
  for (const m of parts) {
    m.position.x += fit.pos[0]; m.position.y += fit.pos[1]; m.position.z += fit.pos[2];
    m.rotation.x += fit.rot[0]; m.rotation.y += fit.rot[1]; m.rotation.z += fit.rot[2];
    if (s !== 1) m.scale.multiplyScalar(s);
  }
}

/** Attach or refresh the shop bag on a Char or Avatar. Safe to call again. */
export async function applyBackBag(av, look, save) {
  if (!av) return;
  const spec = (look && look.acc && look.acc.bag) || null;
  const key = bagFitKey(look, av);
  const isAvatar = !!(av.tpl && av.skin);
  if (isAvatar) {
    try {
      const { wearBag } = await import('./dress.js');
      wearBag(av, spec);
      if (spec) applyAvatarBagFit(av, key);
    } catch (e) { console.warn('wearBag', e); }
    return;
  }
  attachCharBag(av, spec, key);
}

if (typeof window !== 'undefined') window.__atqBags = { applyBackBag, makeCharBagMesh, BAG_FIT };
