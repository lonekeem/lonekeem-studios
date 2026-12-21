// Long hair that hangs down the back covers the backpack area. The bag is built against the back / shirt,
// so on those styles the hair shell cuts through the pack and straps and only broken pieces show.
// Fix: slide only the BACK part of the bag (pack body, back of the straps) backward until it sits on top of the hair.
// Front strap runs (chest) are untouched, and the body itself is never changed.
import * as THREE from 'three';

const _v = new THREE.Vector3();


export function fitBagOverHair(av) {
  if (!av || !av.acc) return;
  const bags = (av.acc.bag || []).filter(m => m && m.geometry);
  if (!bags.length) return;
  const hairs = [];
  const root = av.root || (bags[0].parent);
  if (!root) return;
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh || !o.visible) return; // avatar root may still be hidden while dressing
    const mats = [].concat(o.material);
    if (o.renderOrder === 2 && o.geometry.attributes.aH && !bags.includes(o)) hairs.push(o); // hair extras carry the streak colour attribute
  });
  // bag back extent (world)
  let bagBack = Infinity, y0 = Infinity, y1 = -Infinity;
  for (const m of bags) {
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i); if (m.applyBoneTransform) m.applyBoneTransform(i, _v); _v.applyMatrix4(m.matrixWorld);
      bagBack = Math.min(bagBack, _v.z); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y);
    }
  }
  // hair back extent across the middle of the back, within the bag's height band
  let hairBack = Infinity;
  for (const h of hairs) {
    const p = h.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i); if (h.isSkinnedMesh && h.applyBoneTransform) h.applyBoneTransform(i, _v); _v.applyMatrix4(h.matrixWorld);
      if (_v.y > y0 - 0.02 && _v.y < y1 + 0.02 && Math.abs(_v.x) < 0.15) hairBack = Math.min(hairBack, _v.z);
    }
  }
  if (!isFinite(hairBack) || !isFinite(bagBack)) return;
  // Hair hanging over the back is a thick shell: its outer back can sit almost level with the pack while its
  // front face still cuts through the pack / straps, so clear it by a fixed margin as well.
  const overlap = bagBack - hairBack; // > 0 when hair reaches behind the bag's back
  if (overlap < -0.03) return; // hair stays well in front of the bag back: nothing hangs over it
  const d = Math.min(Math.max(overlap + 0.05, 0.045), 0.10);
  for (const m of bags) {
    const p = m.geometry.attributes.position;
    // bind space: -z is back. Shift vertices behind zt fully, blend over 5 cm toward the sides/front.
    const zt = -0.02;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      if (z < zt) { const t = Math.min(1, (zt - z) / 0.06); p.setZ(i, z - d * t); }
    }
    p.needsUpdate = true;
    m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere();
  }
}
