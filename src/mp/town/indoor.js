// Indoor look for enterable buildings: ceiling-aware camera, wall-occlusion cutaway
// (full discard of the wall slab between camera and player — no dither speckles),
// and warm room lights that stay readable at night. Phone budget: 2 point lights + 1 ambient, only while you are inside.
import * as THREE from 'three';

const U = {
  uCutOn: { value: 0 },
  uCutA0: { value: new THREE.Vector3(0, -20, 0) },
  uCutA1: { value: new THREE.Vector3(0, -20, 0) },
  uCutB0: { value: new THREE.Vector3(0, -20, 0) },
  uCutB1: { value: new THREE.Vector3(0, -20, 0) },
  // AQG-93: up to 3 oriented doorway holes (centre.xyz + yaw, half sizes) so closed shells show an open doorway when you are near
  uHoleN: { value: 0 },
  uHoleC: { value: [new THREE.Vector4(0, -50, 0, 0), new THREE.Vector4(0, -50, 0, 0), new THREE.Vector4(0, -50, 0, 0)] },
  uHoleS: { value: [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0)] },
};

function injectCut(sh) {
  if (sh.vertexShader.includes('vCutW')) return;
  if (sh.vertexShader.includes('vWinP')) {
    sh.vertexShader = sh.vertexShader.replace('varying vec3 vWinP;', 'varying vec3 vWinP; varying vec3 vCutW;')
      .replace('vWinP = (modelMatrix * wp).xyz;', 'vWinP = (modelMatrix * wp).xyz; vCutW = vWinP;');
  } else {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCutW;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 wp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  wp = instanceMatrix * wp;
#endif
  vCutW = (modelMatrix * wp).xyz; }`);
  }
  Object.assign(sh.uniforms, U);
  // Full discard (no hash dither) so a faded wall never sprinkles black/white dots on the bed, floor or player.
  // Skip the depth/shadow pass so cutaway cannot write noisy shadows onto the mattress.
  const fragHook = `#include <clipping_planes_fragment>
#ifndef DEPTH_PACKING
if (uCutOn > 0.0) {
  vec3 p = vCutW;
  float inA = step(uCutA0.x, p.x) * step(p.x, uCutA1.x) * step(uCutA0.y, p.y) * step(p.y, uCutA1.y) * step(uCutA0.z, p.z) * step(p.z, uCutA1.z);
  float inB = step(uCutB0.x, p.x) * step(p.x, uCutB1.x) * step(uCutB0.y, p.y) * step(p.y, uCutB1.y) * step(uCutB0.z, p.z) * step(p.z, uCutB1.z);
  if (max(inA, inB) * uCutOn > 0.01) discard;
}
if (uHoleN > 0.5) {
  for (int i = 0; i < 3; i++) {
    if (float(i) >= uHoleN) break;
    vec3 d = vCutW - uHoleC[i].xyz; float cs = cos(uHoleC[i].w), sn = sin(uHoleC[i].w);
    float lx = d.x * cs - d.z * sn, lz = d.x * sn + d.z * cs;
    if (abs(lx) < uHoleS[i].x && abs(d.y) < uHoleS[i].y && abs(lz) < uHoleS[i].z) discard;
  }
}
#endif
`;
  if (sh.fragmentShader.includes('#include <clipping_planes_fragment>')) {
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCutOn; uniform vec3 uCutA0, uCutA1, uCutB0, uCutB1; uniform float uHoleN; uniform vec4 uHoleC[3]; uniform vec3 uHoleS[3]; varying vec3 vCutW;')
      .replace('#include <clipping_planes_fragment>', fragHook);
  }
}

/** AQG-93: patch one material (idempotent) so cutaway walls and doorway holes discard it. */
export function patchMat(mat) {
  if (!mat || !mat.isMaterial || mat.userData.atqCut) return mat;
  mat.userData.atqCut = 1;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); injectCut(sh); };
  const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : null;
  mat.customProgramCacheKey = () => ((prevKey && prevKey()) || '') + 'atqCut3';
  mat.needsUpdate = true;
  return mat;
}
/** Patch every material on an object tree (exteriors built with their own materials). */
export function patchTree(obj) { if (obj) obj.traverse(o => { if (!o.isMesh || o.isSkinnedMesh) return; if (Array.isArray(o.material)) o.material.forEach(patchMat); else patchMat(o.material); }); }

export function patchCutaway(M) {
  if (!M) return;
  // AQG-93: every static material, so doorway holes also clear painted doors, metal knobs and trims on closed facades
  for (const k of ['siding', 'plaster', 'trim', 'brick', 'glass', 'roofmat', 'concrete', 'paint', 'metal', 'dark', 'plank', 'rust', 'fabric']) patchMat(M[k]);
}
/** holes: [{ x, y, z, th, hx, hy, hz }] (max 3) */
export function setHoles(list) {
  const L = (list || []).slice(0, 3); U.uHoleN.value = L.length;
  L.forEach((h, i) => { U.uHoleC.value[i].set(h.x, h.y, h.z, h.th || 0); U.uHoleS.value[i].set(h.hx, h.hy, h.hz); });
}

function setBox(u0, u1, b) {
  if (b) { u0.value.set(b.x0, b.y0, b.z0); u1.value.set(b.x1, b.y1, b.z1); }
  else { u0.value.set(0, -20, 0); u1.value.set(0, -20, 0); }
}

export function setCutaway(boxes, amount = 1) {
  const list = (boxes || []).filter(Boolean).slice(0, 2);
  U.uCutOn.value = list.length ? amount : 0;
  setBox(U.uCutA0, U.uCutA1, list[0]);
  setBox(U.uCutB0, U.uCutB1, list[1]);
}

/** 2D segment vs AABB (XZ). True if the camera sits in the wall or the arm crosses it. */
function segHits(ax, az, bx, bz, x0, x1, z0, z1) {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dz = bz - az;
  const clip = (p, q) => {
    if (Math.abs(p) < 1e-8) return q >= 0;
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
    else { if (r < t0) return false; if (r < t1) t1 = r; }
    return true;
  };
  return clip(-dx, ax - x0) && clip(dx, x1 - ax) && clip(-dz, az - z0) && clip(dz, z1 - az);
}

/** Walls of `bd` that the camera-to-player arm actually crosses (or that contain the camera). Ceiling stays solid. */
export function occludingWalls(bd, cam, px, pz) {
  if (!bd || !bd.rect) return [];
  const r = bd.rect, T = .24, y0 = .08, y1 = (bd.Hh || 2.8) - .16; // wall thickness ~0.22; leave the ceiling uncut
  const walls = [
    { x0: r.x0 - T, x1: r.x0 + T, z0: r.z0 - T, z1: r.z1 + T, y0, y1 },
    { x0: r.x1 - T, x1: r.x1 + T, z0: r.z0 - T, z1: r.z1 + T, y0, y1 },
    { x0: r.x0 - T, x1: r.x1 + T, z0: r.z0 - T, z1: r.z0 + T, y0, y1 },
    { x0: r.x0 - T, x1: r.x1 + T, z0: r.z1 - T, z1: r.z1 + T, y0, y1 },
  ];
  const cx = cam.x, cz = cam.z;
  return walls.filter(w => segHits(cx, cz, px, pz, w.x0, w.x1, w.z0, w.z1));
}

export function makeRoomLights(scene) {
  const pts = [0, 1].map(() => { const L = new THREE.PointLight('#ffd4a8', 0, 10, 1.1); L.castShadow = false; scene.add(L); return L; });
  const amb = new THREE.AmbientLight('#ffdfc4', 0); scene.add(amb);
  return { pts, amb };
}

export function updateRoomLights(L, inb, nightK = 0) {
  if (!L) return;
  if (!inb) { L.pts.forEach(p => { p.intensity = 0; }); L.amb.intensity = 0; return; }
  const pos = (inb.lampPos && inb.lampPos.length) ? inb.lampPos : [[(inb.rect.x0 + inb.rect.x1) / 2, Math.min(2.35, (inb.Hh || 2.8) - .4), (inb.rect.z0 + inb.rect.z1) / 2]];
  const span = Math.hypot(inb.rect.x1 - inb.rect.x0, inb.rect.z1 - inb.rect.z0);
  const night = Math.max(0, Math.min(1, nightK));
  L.pts.forEach((p, i) => {
    const s = pos[i] || pos[0];
    p.position.set(s[0], s[1], s[2]);
    p.distance = Math.max(8, span * .7);
    p.intensity = (i < pos.length ? 1 : 0) * (9 + 10 * night);
  });
  L.amb.intensity = 0.48 + 0.32 * night; // lamps carry the room at night so windows still read as dark
}

export const INDOOR_CAM = { minDist: 1.55, height: 1.78, dist: 2.2 };
