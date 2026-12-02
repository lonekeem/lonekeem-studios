// AQG-98: keep trees, bushes and their trunk colliders out of buildings.
// Since v1.9.176 every barn/house/shed is enterable, and tree scatter never looked at building footprints, so a pine
// could grow through the middle of a barn floor. Every instanced tree set is tracked here; any instance whose trunk
// sits inside (or within ~1.5 m + its canopy of) a building footprint, or inside a keep-out rect (the family farm yard),
// is scaled to zero and its trunk collider is switched off. New buildings registered later (streamed zones) cull the
// trees already placed around them, so the order zones build in does not matter.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const off = () => { try { return /[?&]treefix=0\b/.test(location.search); } catch (e) { return false; } };

const inR = (r, x, z, m) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;

/** true when a trunk at (x, z) with clearance m would sit in or against a building / keep-out area */
export function treeBlocked(W, x, z, m = 1.5) {
  if (!W) return false;
  for (const L of [W.shells, W.buildings]) if (L) for (const b of L) { const r = b && b.rect; if (!r || b.tower) continue; if (inR(r, x, z, m)) return true; }
  if (W.keepOut) for (const k of W.keepOut) if (inR(k, x, z, k.pad != null ? k.pad : m)) return true;
  if (W.wildRoads) for (const r of W.wildRoads) if (inR(r, x, z, 1.5)) return true; // trunk on / beside a road
  return false;
}

function killCol(W, x, z) {
  const col = W && W.col; if (!col || !col.g) return; const C = col.cell;
  for (let i = Math.floor((x - 1) / C); i <= Math.floor((x + 1) / C); i++) for (let j = Math.floor((z - 1) / C); j <= Math.floor((z + 1) / C); j++) {
    const L = col.g.get(col.key(i, j)); if (!L) continue;
    for (const c of L) if (c.active && c.tag === 'tree' && Math.abs((c.x0 + c.x1) / 2 - x) < .45 && Math.abs((c.z0 + c.z1) / 2 - z) < .45) col.set(c, false);
  }
}

function cullIM(W, im, rect) {
  if (!im || !im.isInstancedMesh) return 0; const k = im.userData.treeK || 2.2; let n = 0;
  for (let i = 0; i < im.count; i++) {
    im.getMatrixAt(i, _m); _m.decompose(_p, _q, _s); if (_s.x < 1e-4) continue;
    const m = Math.max(1.5, k * _s.x);
    if (rect ? inR(rect, _p.x, _p.z, m) : treeBlocked(W, _p.x, _p.z, m)) { im.setMatrixAt(i, ZERO); killCol(W, _p.x, _p.z); n++; }
  }
  if (n) { im.instanceMatrix.needsUpdate = true; try { im.computeBoundingSphere(); } catch (e) { /* bs */ } W._treesCulled = (W._treesCulled || 0) + n; }
  return n;
}

/** register an instanced tree/bush set (k = canopy radius per unit scale) and cull it right away */
export function trackTrees(W, im, k = 2.2) {
  if (!W || !im) return 0;
  im.userData.treeK = k; (W._treeIMs || (W._treeIMs = [])).push(im);
  return off() ? 0 : cullIM(W, im, null);
}

/** a building / keep-out rect appeared: cull tracked trees around it (drops sets whose zone was unloaded) */
export function cullTreesRect(W, rect) {
  if (!W || !W._treeIMs || !rect || off()) return 0; let n = 0; const keep = [];
  for (const im of W._treeIMs) {
    if (!im.parent) continue; keep.push(im);
    const bs = im.boundingSphere; if (bs && (bs.center.x + bs.radius < rect.x0 - 6 || bs.center.x - bs.radius > rect.x1 + 6 || bs.center.z + bs.radius < rect.z0 - 6 || bs.center.z - bs.radius > rect.z1 + 6)) continue;
    n += cullIM(W, im, rect);
  }
  W._treeIMs = keep; return n;
}

/** full pass (debug / after the town finalizes) */
export function cullAllTrees(W) { if (!W || !W._treeIMs || off()) return 0; let n = 0; W._treeIMs = W._treeIMs.filter(im => im.parent); for (const im of W._treeIMs) n += cullIM(W, im, null); return n; }

/** debug: instances still standing inside any building footprint (0 = fixed) */
export function treesInBuildings(W) {
  const out = []; for (const im of (W && W._treeIMs) || []) { if (!im.parent) continue; for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, _m); _m.decompose(_p, _q, _s); if (_s.x < 1e-4) continue; for (const b of (W.buildings || [])) { const r = b.rect; if (r && !b.tower && inR(r, _p.x, _p.z, .3)) { out.push({ id: b.id, x: +_p.x.toFixed(1), z: +_p.z.toFixed(1) }); break; } } } }
  return out;
}
