// Shop bag as a separate back accessory. Never edits the character's body, face or outfit meshes.
// Modular avatars remount the dress() bag slot. Story Keem (and any Char) gets a bound mesh on the spine.
// Meshes come from bagMesh.js: shared rounded cartoon geometry, one copy per style.
import { bagFitKey } from '../game/bags.js';
import { makeBagGroup } from './bagMesh.js';

// Per-character attach. Tune from up-close back/side/3-4 proofs so nothing clips or floats.
export const BAG_FIT = {
  keem_story: { bone: 'DEF-spine.001', pos: [0, 0.02, -0.055], rot: [0.12, 0, 0], scale: 0.80 },
  mp_m1: { bone: 'Spine02', pos: [0, 0.01, 0.010], rot: [0.05, 0, 0], scale: 1 },
  mp_f1: { bone: 'Spine02', pos: [0, 0.016, 0.014], rot: [0.06, 0, 0], scale: 0.90 },
};

function clearCharBag(av) {
  const old = av._shopBag;
  if (old && old.parent) old.parent.remove(old);
  if (old) old.traverse(o => {
    if (!o.isMesh) return;
    // Shared style geos must not be disposed — every bag reuses them.
    if (o.userData && o.userData.sharedGeo) return;
    try { o.geometry && o.geometry.dispose(); } catch (e) { /* ignore */ }
  });
  av._shopBag = null;
}

function attachCharBag(av, spec, key) {
  clearCharBag(av);
  if (!spec) return;
  const fit = BAG_FIT[key] || BAG_FIT.keem_story;
  const mesh = makeBagGroup(spec);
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

export { makeBagGroup as makeCharBagMesh };

if (typeof window !== 'undefined') window.__atqBags = { applyBackBag, makeCharBagMesh: makeBagGroup, BAG_FIT };
