// Prop Hunt arena ("Quiet Falls Film Studio") - a fenced 60 x 60 m abandoned film-set lot for the paint-to-hide mode. Lone Keem Studios.
//
// API
//   const A = buildPropHuntArena(scene, { origin = new THREE.Vector3(), quality = 'auto' } = {})
//     origin   world position of the arena centre (floor level). The arena spans origin +/- 30 m in x and z. Everything returned is in WORLD space.
//     quality  'auto' | 'high' | 'low'. 'auto' = 'high' (hero wall textures 512 px, the rest 256). 'low' = all 256 px and ~35 % fewer props.
//   A = {
//     group,          THREE.Group (already added to scene, positioned at origin)
//     colliders,      [{ min:Vector3, max:Vector3, x0,x1,z0,z1, top, h?, tag, gate?, active }]  axis-aligned boxes in world space.
//                     x0,x1,z0,z1 (+ tag, h) are EXACTLY the args of the town collision grid:  col.add(c.x0, c.x1, c.z0, c.z1, c.tag, true, c.h)
//                     (h is ONLY set on low climbable things (<= ~1.05 m crates/benches/steps, scaffold decks, stage); no h = a full-height wall that is always
//                     solid, exactly like map.js Colliders). top = real height above the floor for every collider; min/max are the same box in 3-D. registerArenaColliders(col, A) does the col.add loop for you and returns the handles.
//     propSpots,      [{ pos:Vector3, rotY, kind, size:[w,h,d], tint:'#rrggbb' }]  every disguisable prop. kinds: crate barrel cone trash mailbox bench
//                     hydrant tires light couch vending shelf dumpster barrier. pos is the base centre on the floor/stack top; rotY turns local +z.
//     hunterSpawn,    Vector3 inside the closed hunter cage (hunters wait here, face +z toward the gate => rotY 0)
//     hiderSpawns,    [Vector3 x12] open floor spread over the whole map, none inside a collider
//     hunterGate,     Object3D (the barred gate). openGate() slides it up (~0.6 s) and switches its collider off; closeGate() resets it for the next round
//     gateCollider,   the gate's entry in colliders (same object; .active flips false on openGate). If you registered it with col.add, also col.set(handle,false)
//     openGate(), closeGate(),
//     sampleColorAt(hit)  eyedropper. hit = a THREE.Raycaster intersection (needs .object and .uv for textured walls; .face/.instanceId for props).
//                     Returns a NEW THREE.Color (working/linear space, like material.color: .getHexString() gives the sRGB hex you see). Reads the pixel
//                     from the CPU-side canvas at the hit UV for the painted walls + floor, or the vertex colour x instance tint for props, else material.color.
//     bounds {min,max}, center, stats {drawCalls, triangles, props, colliders, textures},
//     dispose()       removes the group and frees every geometry / material / texture / canvas it made (idempotent)
//   }
// Memory rules: shared geometries + materials, InstancedMesh for walls (one per wall texture) and props (one per kind, vertex-coloured), NO lights,
// no per-frame work (only a 0.6 s gate slide). Textures keep their CPU canvas (userData.keepCpu) for the eyedropper, ~6 MB at 'high', ~2 MB at 'low'.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeArenaTextures } from './propHuntArenaTextures.js';

export const ARENA_HALF = 30;
const HALF = ARENA_HALF;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- vertex-coloured low-poly part helpers (everything is built with its base on y = 0) ----------
function paint(g, color) { g.deleteAttribute('uv'); const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3), P = g.attributes.position; for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; const w = (1 - (h - Math.floor(h)) * .16) * (y < .18 ? .78 + y * 1.2 : 1); a[i * 3] = c.r * w; a[i * 3 + 1] = c.g * w; a[i * 3 + 2] = c.b * w; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const B = (w, h, d, c, x = 0, y = 0, z = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); return paint(g.translate(x, y, z), c); };
const C = (rt, rb, h, c, x = 0, y = 0, z = 0, seg = 10, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(rt, rb, h, seg); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); return paint(g.translate(x, y, z), c); };
const S = (rad, c, x, y, z, sy = 1) => paint(new THREE.SphereGeometry(rad, 8, 6).scale(1, sy, 1).translate(x, y, z), c);
const Lt = (pts, c, seg = 16, x = 0, y = 0, z = 0) => paint(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg).translate(x, y, z), c);
const merge = parts => { const g = mergeGeometries(parts, false); for (const p of parts) p.dispose(); g.computeBoundingSphere(); return g; };
const BRIGHT = ['#e53935', '#1e88e5', '#fdd835', '#43a047', '#8e24aa', '#fb8c00', '#00acc1', '#ec407a', '#f5f5f5', '#6d4c41'];

/** Prop footprints (w, d, h) of the UNSCALED model; geometry builders. */
const KINDS = {
  crate: { f: [1, 1, 1], climb: true, geo: () => { const p = []; for (let i = 0; i < 5; i++) for (const s2 of [-1, 1]) { p.push(B(.96, .18, .035, i % 2 ? '#e8e0cf' : '#f4efe4', 0, .1 + i * .2, s2 * .465)); p.push(B(.035, .18, .9, i % 2 ? '#f4efe4' : '#e8e0cf', s2 * .465, .1 + i * .2, 0)); } p.push(B(.92, .9, .92, '#5b4a35', 0, .5, 0)); for (let i = 0; i < 5; i++) p.push(B(.96, .03, .18, i % 2 ? '#ece5d6' : '#f6f1e6', 0, .99, -.38 + i * .19)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(B(.08, 1.01, .08, '#d9cdb5', sx * .46, .5, sz * .46)); for (const s2 of [-1, 1]) { p.push(B(1.27, .07, .02, '#d9cdb5', 0, .5, s2 * .485, 0, Math.PI / 4)); p.push(B(.02, .07, 1.27, '#d9cdb5', s2 * .485, .5, 0, Math.PI / 4 * 0, 0)); } return merge(p); } },
  barrel: { f: [.9, .9, .95], climb: true, geo: () => merge([Lt([[0, 0], [.4, 0], [.42, .02], [.42, .2], [.445, .22], [.445, .25], [.42, .27], [.42, .69], [.445, .71], [.445, .74], [.42, .76], [.42, .93], [.43, .95], [.4, .95], [.39, .935], [0, .935]], '#fff', 20), C(.065, .065, .04, '#7a7a7a', .2, .955, .1, 8), C(.04, .04, .03, '#7a7a7a', -.22, .955, -.06, 8), B(.3, .2, .005, '#e9e2c9', 0, .5, .421)]) },
  cone: { f: [.5, .5, .7], climb: false, geo: () => merge([B(.48, .04, .48, '#1c1c1c', 0, .02, 0), Lt([[.2, .04], [.17, .2], [.168, .22], [.151, .3], [.147, .32], [.1, .52], [.096, .54], [.04, .69], [.03, .7], [0, .7]], '#ff5a14', 16), Lt([[.17, .2], [.152, .3], [.155, .3], [.173, .2]], '#f2f2f0', 16), Lt([[.1, .52], [.089, .58], [.092, .58], [.103, .52]], '#f2f2f0', 16)]) },
  trash: { f: [.8, .8, .95], climb: true, geo: () => merge([Lt([[0, 0], [.29, 0], [.3, .03], [.3, .18], [.315, .2], [.305, .22], [.315, .44], [.33, .46], [.32, .48], [.33, .7], [.345, .72], [.335, .74], [.345, .84], [.36, .86], [.36, .88], [0, .88]], '#fff', 18), Lt([[0, .97], [.12, .965], [.3, .91], [.375, .885], [.375, .87], [0, .87]], '#d8d8d8', 18), B(.18, .03, .04, '#2a2a2a', 0, .99, 0), B(.03, .05, .04, '#2a2a2a', -.08, .97, 0), B(.03, .05, .04, '#2a2a2a', .08, .97, 0), B(.05, .1, .03, '#444', .33, .76, 0), B(.05, .1, .03, '#444', -.33, .76, 0)]) },
  mailbox: { f: [.6, .65, 1.4], climb: false, geo: () => merge([C(.05, .05, .8, '#444', 0, .4, 0, 6), B(.55, .38, .66, '#2b5fb8', 0, 1.0, 0), C(.275, .275, .66, '#2b5fb8', 0, 1.19, 0, 12, Math.PI / 2, 0).rotateY(0), B(.57, .1, .68, '#f4f4f4', 0, .86, 0), B(.42, .06, .02, '#111', 0, 1.02, .34), B(.04, .26, .1, '#e53935', .3, 1.12, 0), B(.4, .3, .02, '#f4f4f4', 0, 1.22, .34)]) },
  bench: { f: [1.9, .6, .95], climb: true, geo: () => { const W = '#a8743c', D = '#2b2b33', p = []; for (let i = 0; i < 3; i++) p.push(B(1.8, .05, .14, W, 0, .45, -.14 + i * .16)); for (let i = 0; i < 3; i++) p.push(B(1.8, .12, .04, W, 0, .62 + i * .16, -.27)); for (const s of [-1, 1]) { p.push(B(.07, .46, .56, D, s * .82, .23, 0)); p.push(B(.07, .55, .05, D, s * .82, .72, -.27)); p.push(B(.07, .05, .5, D, s * .82, .62, 0)); } return merge(p); } },
  hydrant: { f: [.5, .5, .95], climb: true, geo: () => { const p = [Lt([[0, 0], [.21, 0], [.21, .07], [.16, .09], [.15, .12], [.15, .62], [.18, .64], [.18, .68], [.16, .7], [.16, .74], [.12, .82], [.06, .86], [0, .87]], '#d6281c', 14), C(.035, .045, .07, '#c9a13b', 0, .9, 0, 5), C(.06, .06, .44, '#c6c6c6', 0, .5, 0, 8, 0, Math.PI / 2), C(.085, .085, .12, '#d6281c', 0, .46, .19, 8, Math.PI / 2, 0), C(.07, .07, .02, '#c9a13b', 0, .46, .255, 6, Math.PI / 2, 0)]; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; p.push(C(.016, .016, .03, '#9b8a50', Math.cos(a) * .18, .085, Math.sin(a) * .18, 5)); } return merge(p); } },
  tires: { f: [.95, .95, .66], climb: true, geo: () => { const p = []; for (let i = 0; i < 3; i++) { const g = new THREE.TorusGeometry(.33, .12, 8, 18).rotateX(Math.PI / 2).scale(1, .85, 1).translate(i % 2 ? .03 : -.03, .1 + i * .2, 0); p.push(paint(g, '#1d1d1d')); p.push(C(.22, .22, .17, '#5b5f63', i % 2 ? .03 : -.03, .1 + i * .2, 0, 12)); } return merge(p); } },
  light: { f: [.9, .9, 2.35], climb: false, geo: () => { const p = [C(.03, .03, 1.7, '#333', 0, .85, 0, 6)]; for (const a of [0, Math.PI / 3, -Math.PI / 3]) p.push(B(.95, .05, .07, '#333', 0, .03, 0, a)); p.push(B(.58, .46, .36, '#2a2a2a', 0, 1.95, 0), B(.5, .4, .04, '#fff3a0', 0, 1.95, .2), B(.54, .02, .2, '#111', 0, 2.2, .28), B(.54, .02, .2, '#111', 0, 1.7, .28), B(.05, .5, .2, '#d71920', .3, 1.95, 0), B(.05, .5, .2, '#d71920', -.3, 1.95, 0)); return merge(p); } },
  couch: { f: [2.1, .95, .95], climb: true, geo: () => { const p = [B(2.0, .4, .9, '#e8e8e8', 0, .3, 0), B(2.0, .55, .22, '#d6d6d6', 0, .75, -.34), B(.22, .55, .9, '#cfcfcf', -.89, .5, 0), B(.22, .55, .9, '#cfcfcf', .89, .5, 0), B(.8, .14, .65, '#fff', -.4, .56, .08), B(.8, .14, .65, '#fff', .4, .56, .08)]; for (const sx of [-.9, .9]) for (const sz of [-.38, .38]) p.push(B(.08, .1, .08, '#2a2a2a', sx, .05, sz)); return merge(p); } },
  vending: { f: [1, .85, 1.95], climb: false, geo: () => { const p = [B(1, 1.9, .8, '#e53935', 0, .95, 0), B(.92, .2, .02, '#ffeb3b', 0, 1.74, .405), B(.64, 1.12, .02, '#9fe3ff', -.12, 1.0, .405)]; const cs = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#e040fb', '#ff6e40']; for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) p.push(B(.12, .2, .02, cs[(r * 3 + c) % cs.length], -.3 + c * .14, 1.4 - r * .21, .415)); p.push(B(.2, .8, .02, '#222', .36, 1.0, .405)); for (let i = 0; i < 6; i++) p.push(B(.07, .05, .02, cs[i], .36, 1.28 - i * .1, .415)); p.push(B(.7, .22, .02, '#111', -.08, .28, .405), B(.05, .12, .02, '#ddd', .36, .68, .415)); return merge(p); } },
  shelf: { f: [3.1, .85, 2.45], climb: false, geo: () => { const r = rng(77), p = []; for (const sx of [-1.5, 1.5]) for (const sz of [-.38, .38]) p.push(B(.06, 2.4, .06, '#5f7a99', sx, 1.2, sz)); for (const y of [.12, .78, 1.44, 2.1]) { p.push(B(3.0, .05, .8, '#8ba3bd', 0, y, 0)); let X = -1.42; while (X < 1.3) { const w = .35 + r() * .35, h = .22 + r() * .38, d = .4 + r() * .3; p.push(B(w, h, d, BRIGHT[(r() * BRIGHT.length) | 0], X + w / 2, y + .025 + h / 2, (r() - .5) * .1)); X += w + .04 + r() * .06; } } p.push(B(3.0, .05, .8, '#8ba3bd', 0, 2.42, 0)); return merge(p); } },
  chair: { f: [.6, .6, .92], climb: false, geo: () => { const W = '#3b2a1c', p = []; for (const sx of [-1, 1]) { p.push(B(.04, .9, .04, W, sx * .26, .45, -.24), B(.04, .48, .04, W, sx * .26, .24, .24), B(.04, .04, .52, W, sx * .26, .66, 0)); } p.push(B(.5, .04, .48, '#fff', 0, .46, 0), B(.52, .22, .02, '#fff', 0, .76, -.24), B(.5, .02, .02, W, 0, .2, .24), B(.5, .02, .02, W, 0, .2, -.24)); return merge(p); } },
  plant: { f: [.6, .6, 1.3], climb: false, geo: () => { const p = [Lt([[0, 0], [.17, 0], [.2, .02], [.24, .4], [.26, .42], [.26, .45], [.22, .45], [.22, .43], [0, .43]], '#b5653e', 14), C(.22, .22, .02, '#3a2a1e', 0, .42, 0, 12)]; const r = rng(31); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, h = .5 + r() * .45; const g = new THREE.ConeGeometry(.07, h, 5).translate(0, h / 2, 0).rotateZ(.25 + r() * .35).rotateY(a).translate(0, .43, 0); p.push(paint(g, r() < .5 ? '#3f7d3a' : '#2f6a33')); } return merge(p); } },
  toolbox: { f: [.6, .3, .35], climb: false, geo: () => merge([B(.56, .22, .28, '#fff', 0, .11, 0), B(.58, .07, .3, '#e6e6e6', 0, .255, 0), B(.3, .025, .03, '#222', 0, .33, 0), B(.03, .05, .03, '#222', -.14, .31, 0), B(.03, .05, .03, '#222', .14, .31, 0), B(.06, .04, .01, '#c0c0c0', -.18, .22, .151), B(.06, .04, .01, '#c0c0c0', .18, .22, .151)]) },
  extinguisher: { f: [.35, .35, .7], climb: false, geo: () => merge([Lt([[0, 0], [.1, 0], [.11, .02], [.11, .5], [.09, .56], [.04, .6], [0, .6]], '#c4161c', 14), C(.025, .03, .06, '#2a2a2a', 0, .63, 0, 6), B(.16, .02, .04, '#2a2a2a', .04, .67, 0), B(.12, .015, .03, '#2a2a2a', .03, .64, 0, 0, -.3), C(.012, .012, .3, '#111', .1, .45, .03, 5, 0, .5), B(.14, .12, .005, '#f2f2f2', 0, .3, .111)]) },
  suitcase: { f: [.5, .25, .75], climb: false, geo: () => merge([B(.46, .62, .22, '#fff', 0, .35, 0), B(.47, .02, .23, '#d0d0d0', 0, .36, 0), B(.04, .62, .23, '#e0e0e0', -.12, .35, 0), B(.04, .62, .23, '#e0e0e0', .12, .35, 0), B(.14, .025, .03, '#1a1a1a', 0, .7, 0), C(.025, .025, .02, '#1a1a1a', -.17, .03, .08, 6, Math.PI / 2), C(.025, .025, .02, '#1a1a1a', .17, .03, .08, 6, Math.PI / 2)]) },
  speaker: { f: [.55, .45, 1.0], climb: false, geo: () => merge([B(.52, .95, .42, '#1c1c1e', 0, .5, 0), C(.17, .17, .02, '#2e2e30', 0, .36, .21, 18, Math.PI / 2), C(.07, .07, .03, '#0e0e0e', 0, .36, .22, 12, Math.PI / 2), C(.08, .08, .02, '#2e2e30', 0, .76, .21, 14, Math.PI / 2), B(.5, .02, .4, '#3a3a3c', 0, .98, 0), B(.2, .03, .06, '#111', 0, .99, 0)]) },
  dumpster: { f: [2.5, 1.3, 1.3], climb: true, geo: () => merge([B(2.4, 1.0, 1.2, '#fff', 0, .7, 0), B(2.46, .12, 1.26, '#c6c6c6', 0, 1.2, 0), B(2.4, .08, .6, '#555', 0, 1.3, -.3), B(2.3, .12, .02, '#ffd400', 0, .9, .61), B(.12, .2, .12, '#222', -1.0, .1, .5), B(.12, .2, .12, '#222', 1.0, .1, .5), B(.12, .2, .12, '#222', -1.0, .1, -.5), B(.12, .2, .12, '#222', 1.0, .1, -.5)]) },
  barrier: { f: [2.5, .6, .85], climb: true, geo: () => { const p = [B(2.4, .3, .6, '#ececec', 0, .15, 0), B(2.4, .55, .3, '#ececec', 0, .57, 0)]; for (const x of [-.9, 0, .9]) { p.push(B(.3, .3, .62, '#d32f2f', x, .15, 0), B(.3, .55, .32, '#d32f2f', x, .57, 0)); } return merge(p); } },
};
/** Scaffold cell (2.4 x 1.2 x 2.4 m): 4 steel posts, a plank deck, diagonal braces, hazard fascia. Stacked 2 high = the two-level scaffolding. */
function scaffoldGeo() { const p = []; for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(C(.045, .045, 1.2, '#aab4bb', sx * 1.15, .6, sz * 1.15, 6)); p.push(B(2.4, .07, 2.4, '#c98c4a', 0, 1.165, 0)); for (let i = 0; i < 5; i++) p.push(B(2.4, .01, .02, '#8a5a2b', 0, 1.205, -1.0 + i * .5)); const a = Math.atan2(1.05, 2.3); for (const sz of [-1.15, 1.15]) p.push(B(2.57, .035, .035, '#9aa4ab', 0, .6, sz, 0, a)); for (const sx of [-1.15, 1.15]) p.push(B(2.57, .035, .035, '#9aa4ab', sx, .6, 0, Math.PI / 2, -a)); p.push(B(2.4, .1, .04, '#ffd400', 0, 1.08, 1.2), B(2.4, .1, .04, '#ffd400', 0, 1.08, -1.2), B(.04, .1, 2.4, '#ffd400', 1.2, 1.08, 0), B(.04, .1, 2.4, '#ffd400', -1.2, 1.08, 0)); return merge(p); }
function gateGeo() { const p = []; for (let i = 0; i <= 12; i++) p.push(C(.035, .035, 3.4, '#3a3d44', -1.44 + i * .24, 1.7, 0, 6)); for (const y of [.15, 1.2, 2.3, 3.3]) p.push(B(3.0, .12, .1, '#ffd400', 0, y, 0)); p.push(B(.12, 3.4, .12, '#d71920', -1.5, 1.7, 0), B(.12, 3.4, .12, '#d71920', 1.5, 1.7, 0)); return merge(p); }
const RECT_KINDS = new Set(['crate', 'bench', 'couch', 'vending', 'shelf', 'dumpster', 'barrier', 'mailbox']);

/** the exact geometry the arena uses for a disguisable prop kind (caller disposes); footprint [w, d, h] */
export function makePropGeo(kind) { return KINDS[kind] ? KINDS[kind].geo() : null; }
export const PROP_FOOT = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.f]));
export function makePropMaterial(tint) { return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, metalness: .08, color: tint || '#ffffff' }); }
export function buildPropHuntArena(scene, { origin = new THREE.Vector3(), quality = 'auto' } = {}) {
  const Q = quality === 'low' ? 'low' : 'high', LOW = Q === 'low'; const R = rng(1209);
  const T = makeArenaTextures(Q), tex = T.tex; const geos = [], mats = [], meshes = [];
  const group = new THREE.Group(); group.name = 'prophunt-arena'; group.position.copy(origin); const oy = origin.y;
  const colliders = [], propSpots = [], occ = []; // occ = local rects [x0,x1,z0,z1] used only to keep scatter from overlapping
  const addCol = (x0, x1, z0, z1, top, tag, extra) => { const c = Object.assign({ min: new THREE.Vector3(x0 + origin.x, oy, z0 + origin.z), max: new THREE.Vector3(x1 + origin.x, oy + top, z1 + origin.z), x0: x0 + origin.x, x1: x1 + origin.x, z0: z0 + origin.z, z1: z1 + origin.z, top, tag, active: true }, extra); if (c.h == null) delete c.h; colliders.push(c); occ.push([x0, x1, z0, z1]); return c; };
  const L = (c, o = {}) => { const m = new THREE.MeshLambertMaterial(Object.assign({ color: c }, o)); mats.push(m); return m; };
  const wallMats = {}; for (const k of ['posters', 'hazard', 'signs', 'graffiti', 'brick', 'green', 'mural', 'pop', 'container', 'curtain']) wallMats[k] = L(0xffffff, { map: tex[k] });
  const mBody = L(0xffffff), mVC = L(0xffffff, { vertexColors: true }); const mProp = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, metalness: .08 }); mats.push(mProp);
  const unit = new THREE.BoxGeometry(1, 1, 1), plane = new THREE.PlaneGeometry(1, 1); geos.push(unit, plane);
  const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);
  const mat4 = (x, y, z, ry, sx, sy, sz) => _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(_up, ry), _s.set(sx, sy, sz)).clone();

  // --- walls: dark concrete body (one InstancedMesh) + texture panels (one InstancedMesh per texture) ---
  const bodies = [], panels = {}; const NAME = { poster: 'posters', posters: 'posters' };
  const panel = (key, x, y, z, ry, w, h) => { key = NAME[key] || key; (panels[key] || (panels[key] = [])).push(mat4(x, y, z, ry, w, h, 1)); };
  const slab = (x0, x1, z0, z1, y0, y1, color) => bodies.push({ m: mat4((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, x1 - x0, y1 - y0, z1 - z0), c: new THREE.Color(color) });
  /** Axis-aligned wall on the centre line (x0,z0)-(x1,z1). A = texture(s) on the +z (or +x) face, B = on the -z (-x) face; a string tiles ~5 m panels, an array is one panel each. */
  function wall(x0, z0, x1, z1, { h = 3.6, th = .4, A = null, B: Bt = null, y0 = 0, color = '#3a3c48', tag = 'wall' } = {}) {
    const alongX = Math.abs(z1 - z0) < 1e-6, len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; const lo = alongX ? Math.min(x0, x1) : Math.min(z0, z1);
    const bx0 = alongX ? lo : cx - th / 2, bx1 = alongX ? lo + len : cx + th / 2, bz0 = alongX ? cz - th / 2 : lo, bz1 = alongX ? cz + th / 2 : lo + len;
    slab(bx0, bx1, bz0, bz1, y0, y0 + h, color); let col = null; if (y0 === 0 && tag) col = addCol(bx0, bx1, bz0, bz1, h, tag);
    for (const [face, side] of [[A, 1], [Bt, -1]]) { if (!face) continue; const n = Array.isArray(face) ? face.length : Math.max(1, Math.round(len / 5)), seg = len / n;
      for (let i = 0; i < n; i++) { const key = Array.isArray(face) ? face[i] : face, c = lo + (i + .5) * seg, off = th / 2 + .012;
        if (alongX) panel(key, c, y0 + h / 2, cz + side * off, side > 0 ? 0 : Math.PI, seg, h); else panel(key, cx + side * off, y0 + h / 2, c, side > 0 ? Math.PI / 2 : -Math.PI / 2, seg, h); } }
    return col; }

  // perimeter (inner faces exactly at +-30): panel order runs west->east / north->south
  wall(-HALF - .5, -HALF - .25, HALF + .5, -HALF - .25, { h: 6, th: .5, A: ['posters', 'graffiti', 'mural', 'pop', 'green', 'green', 'signs', 'brick', 'hazard', 'posters'], tag: 'fence' });
  wall(-HALF - .5, HALF + .25, HALF + .5, HALF + .25, { h: 6, th: .5, B: ['signs', 'graffiti', 'pop', 'curtain', 'curtain', 'curtain', 'curtain', 'mural', 'hazard', 'brick'], tag: 'fence' });
  wall(-HALF - .25, -HALF - .5, -HALF - .25, HALF + .5, { h: 6, th: .5, A: ['brick', 'posters', 'signs', 'graffiti', 'mural', 'hazard', 'pop', 'container', 'green', 'graffiti'], tag: 'fence' });
  wall(HALF + .25, -HALF - .5, HALF + .25, HALF + .5, { h: 6, th: .5, B: ['graffiti', 'hazard', 'posters', 'mural', 'pop', 'brick', 'signs', 'green', 'container', 'posters'], tag: 'fence' });

  // hunter cage: x -5..5, z -30..-22, roof at 4 m, barred gate (3 m) in the south face
  const GZ = -22, GW = 1.5;
  wall(-5, -30, -5, GZ, { h: 4, th: .4, A: 'green', B: 'signs' }); wall(5, -30, 5, GZ, { h: 4, th: .4, A: 'signs', B: 'green' });
  wall(-5.2, GZ, -GW, GZ, { h: 4, th: .4, A: 'hazard', B: 'green' }); wall(GW, GZ, 5.2, GZ, { h: 4, th: .4, A: 'hazard', B: 'green' });
  wall(-GW, GZ, GW, GZ, { h: .6, th: .4, y0: 3.4, A: 'hazard', B: 'green', tag: null }); slab(-5.2, 5.2, -30, GZ + .2, 4, 4.3, '#2a2c36');
  // film-set partitions + nooks
  wall(-24, -14, -9, -14, { h: 3.6, A: 'posters', B: 'brick' }); wall(9, -14, 24, -14, { h: 3.6, A: 'mural', B: 'graffiti' });
  wall(-16, -4, -16, 8, { h: 3.6, A: 'signs', B: 'pop' }); wall(-26, 8, -16, 8, { h: 3.6, A: 'hazard', B: 'green' });
  wall(16, -4, 16, 8, { h: 3.6, A: 'container', B: 'curtain' }); wall(16, 8, 26, 8, { h: 3.6, A: 'pop', B: 'mural' });
  wall(-24, 20, -8, 20, { h: 4.2, th: .3, A: 'pop', B: 'posters' }); wall(-8, 20, -8, 25, { h: 4.2, th: .3, A: 'graffiti', B: 'signs' });
  wall(6, -8, 14, -8, { h: 2.8, th: .3, A: 'graffiti', B: 'hazard' });
  // shipping containers
  const cont = (cx, cz, along, color) => { const l = 6, t = 2.4; if (along === 'x') wall(cx - l / 2, cz, cx + l / 2, cz, { h: 2.6, th: t, A: 'container', B: 'container', color, tag: 'container' }); else wall(cx, cz - l / 2, cx, cz + l / 2, { h: 2.6, th: t, A: 'container', B: 'container', color, tag: 'container' }); };
  cont(20, 15.8, 'x', '#2468b0'); cont(20, 19.4, 'x', '#d9731a'); cont(26.6, 25, 'z', '#b3261e');
  // stage riser (south, in front of the curtain) + steps
  slab(-12, 12, 26, 29.9, 0, .8, '#8a5a35'); addCol(-12, 12, 26, 29.9, .8, 'stage', { h: .8 }); slab(-3, 3, 24.6, 26, 0, .4, '#7a4d2c'); addCol(-3, 3, 24.6, 26, .4, 'stage', { h: .4 });

  // --- props ---
  const inst = {}; for (const k of Object.keys(KINDS)) inst[k] = []; inst.scaffold = [];
  const hunterZone = (x, z, r) => x > -6.4 - r && x < 6.4 + r && z < -21.4 + r; const spawnOcc = [];
  const hit = (x0, x1, z0, z1, m = .25) => { for (const o of occ) if (x0 < o[1] + m && x1 > o[0] - m && z0 < o[3] + m && z1 > o[2] - m) return true; for (const o of spawnOcc) if (x0 < o[1] && x1 > o[0] && z0 < o[3] && z1 > o[2]) return true; return false; };
  function place(kind, x, z, ry, o = {}) {
    const K = KINDS[kind], sx = o.sx || 1, sy = o.sy || 1, sz = o.sz || 1, y = o.y || 0; let w = K.f[0] * sx, d = K.f[1] * sz; const h = K.f[2] * sy; const rect = RECT_KINDS.has(kind); if (rect) { ry = Math.round(ry / (Math.PI / 2)) * (Math.PI / 2); if (Math.abs(Math.sin(ry)) > .5) [w, d] = [d, w]; } else { w = d = Math.max(w, d); }
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2; if (x0 < -HALF + .15 || x1 > HALF - .15 || z0 < -HALF + .15 || z1 > HALF - .15) return false; if (!o.force && (hit(x0, x1, z0, z1, kind === 'cone' ? .1 : .2) || hunterZone(x, z, Math.max(w, d) / 2))) return false;
    const color = o.color ? new THREE.Color(o.color) : new THREE.Color(0xffffff); inst[kind].push({ m: mat4(x, y, z, ry, sx, sy, sz), c: color });
    if (o.col !== false && kind !== 'cone') addCol(x0, x1, z0, z1, y + h, kind, { h: o.h !== undefined ? o.h : (K.climb && y + h <= 1.05 ? y + h : undefined) }); else occ.push([x0, x1, z0, z1]);
    { if (o.spot !== false) propSpots.push({ pos: new THREE.Vector3(x + origin.x, y + oy, z + origin.z), rotY: ry, kind, size: [w, h, d], tint: '#' + color.getHexString() }); }
    return true; }
  // hunter-cage interior (not hideable)
  place('bench', 0, -29.3, 0, { force: true, spot: false, color: '#8d6e63' }); place('light', -3.8, -23.2, 0, { force: true, spot: false });
  // scaffolding: tier 1 (3 x 2 cells, 1.2 m) + tier 2 (2 cells, 2.4 m) + crate steps; second smaller tower in the east
  const cell = (x, y, z) => inst.scaffold.push({ m: mat4(x, y, z, 0, 1, 1, 1), c: new THREE.Color(0xffffff) });
  for (const cx of [-2.4, 0, 2.4]) for (const cz of [-1.2, 1.2]) cell(cx, 0, cz); cell(0, 1.2, -1.2); cell(2.4, 1.2, -1.2);
  addCol(-3.6, 3.6, -2.4, 2.4, 1.2, 'scaffold', { h: 1.2 }); addCol(-1.2, 3.6, -2.4, 0, 2.4, 'scaffold', { h: 2.4 });
  const step = (x, z, y = 0, c = '#d9a066') => place('crate', x, z, 0, { y, sx: 1.2, sy: .6, sz: 1.2, color: c, force: true, spot: false, h: y + .6 }); // 0.6 m steps: ground -> .6 -> deck 1.2 -> 1.8 -> upper deck 2.4
  step(-4.2, .6); step(-4.2, -.6, 0, '#cf8f55'); step(0, .6, 1.2, '#e0a860');
  for (const [cx, cz] of [[20.8, -9.6], [23.2, -9.6], [20.8, -12], [23.2, -12]]) cell(cx, 0, cz); cell(23.2, 1.2, -12); addCol(19.6, 24.4, -13.2, -8.4, 1.2, 'scaffold', { h: 1.2 }); addCol(22, 24.4, -13.2, -10.8, 2.4, 'scaffold', { h: 2.4 });
  step(18.9, -9); step(21.4, -12, 1.2, '#e0a860');

  // spawns: fixed picks (validated against colliders in the unit check); keep scatter off them
  const HS = [[-24, -18], [-12, -18], [12, -18], [24, -18], [-26, -8], [26, -4], [-8, 8], [8, 5], [-22, 16], [-12, 16], [14, 24], [0, 14]];
  for (const [x, z] of HS) spawnOcc.push([x - 1, x + 1, z - 1, z + 1]);
  // anchors in the nooks / corners
  place('couch', -23, 5, 0, { color: '#e53935' }); place('shelf', -24.6, -3.2, 0, { color: '#fff' }); place('vending', -28.7, 1.5, Math.PI / 2, {}); place('couch', 22, 3.5, Math.PI, { color: '#00acc1' }); place('shelf', 22, -2.8, Math.PI, {}); place('vending', 28.9, 3, -Math.PI / 2, { color: '#fdd835' });
  place('dumpster', -26, 28, 0, { color: '#2e8b4a' }); place('dumpster', 26.5, 12, -Math.PI / 2, { color: '#1e88e5' }); place('dumpster', 12, -28, 0, { color: '#e53935' });
  place('mailbox', -8.5, -21, 0, { color: '#fff' }); place('hydrant', 8.4, -20.8, 0, { color: '#fff' }); place('hydrant', -10, 10, 0, {}); place('mailbox', 10, 10, 0, { color: '#e53935' });
  const stack = (x, z, ry = 0) => { const c1 = BRIGHT[(R() * BRIGHT.length) | 0], c2 = BRIGHT[(R() * BRIGHT.length) | 0]; if (place('crate', x, z, ry, { sx: 1.2, sy: 1.2, sz: 1.2, color: c1 })) { place('crate', x + .1, z - .05, ry + .3, { y: 1.2, sx: 1.2, sy: 1.2, sz: 1.2, color: c2, force: true, col: false, noclimb: 1 }); colliders[colliders.length - 1].max.y = oy + 2.4; colliders[colliders.length - 1].top = 2.4; } };
  const WOOD = ['#d9a066', '#d9a066', '#e53935', '#1e88e5', '#fdd835', '#43a047', '#fb8c00', '#8e24aa'];
  const mult = LOW ? .65 : 1; const N = n => Math.round(n * mult);
  for (let i = 0, t = 0; i < N(11) && t < 400; t++) { const x = (R() - .5) * 56, z = (R() - .5) * 56; const n0 = colliders.length; stack(x, z, (R() * 4 | 0) * Math.PI / 2); if (colliders.length > n0) i++; }
  const wallSpot = (kind, tries, tints) => { let ok = 0; for (let t = 0; t < tries * 8 && ok < tries; t++) { const side = (R() * 4) | 0, K = KINDS[kind], w = K.f[0], d = K.f[1]; let x, z, ry; const along = (R() - .5) * (2 * HALF - w - 2);
    if (side === 0) { x = along; z = -HALF + d / 2 + .05; ry = 0; } else if (side === 1) { x = along; z = HALF - d / 2 - .05; ry = Math.PI; } else if (side === 2) { x = -HALF + d / 2 + .05; z = along; ry = Math.PI / 2; } else { x = HALF - d / 2 - .05; z = along; ry = -Math.PI / 2; }
    if (place(kind, x, z, ry, { color: tints ? tints[(R() * tints.length) | 0] : undefined })) ok++; } };
  wallSpot('shelf', N(6)); wallSpot('vending', N(4), ['#ffffff', '#ffe082', '#80deea', '#ef9a9a']); wallSpot('couch', N(3), ['#e53935', '#00acc1', '#fdd835', '#8e24aa', '#43a047']); wallSpot('dumpster', 0);
  const scatter = (kind, count, tints, sc) => { let ok = 0; for (let t = 0; t < count * 25 && ok < count; t++) { const x = (R() - .5) * 57, z = (R() - .5) * 57; if (place(kind, x, z, R() * Math.PI * 2, { color: tints ? tints[(R() * tints.length) | 0] : undefined, sx: sc, sy: sc, sz: sc })) ok++; } };
  scatter('barrel', N(18), ['#2f5ea8', '#a33a2a', '#3f6b3a', '#c9a227', '#7b7f84', '#1d3f73']); scatter('crate', N(14), WOOD); scatter('cone', N(20)); scatter('trash', N(10), ['#8f979c', '#5f7d5a', '#6d747a', '#3d5a80']);
  scatter('mailbox', N(4), ['#ffffff', '#e53935']); scatter('bench', N(6), ['#ffffff', '#e53935', '#1e88e5', '#fdd835']); scatter('hydrant', N(4), ['#ffffff', '#fdd835', '#1e88e5']); scatter('tires', N(8)); scatter('light', N(6)); scatter('barrier', N(7), ['#ffffff', '#ffd54f', '#ef9a9a']); scatter('couch', N(1), ['#8e24aa', '#fb8c00']); scatter('chair', N(6), ['#f1ead8', '#2b2b2b', '#a33a2a']); scatter('plant', N(6)); scatter('toolbox', N(5), ['#c62828', '#1f4fa8', '#f2b705']); scatter('extinguisher', N(5)); scatter('suitcase', N(5), ['#2b2b2b', '#6b4a2b', '#1f4f8a', '#8a1f2b']); scatter('speaker', N(5));

  // gate (hunter cage door)
  const gGeo = gateGeo(); geos.push(gGeo); const gate = new THREE.Mesh(gGeo, mVC); gate.position.set(0, 0, GZ); gate.name = 'hunter-gate'; group.add(gate); meshes.push(gate);
  const gateCollider = addCol(-GW, GW, GZ - .2, GZ + .2, 3.6, 'gate', { gate: true }); // no h = full-height, never climbable

  // --- build the InstancedMeshes ---
  const mk = (geo, mat, list, name) => { if (!list.length) return null; const im = new THREE.InstancedMesh(geo, mat, list.length); im.name = name; for (let i = 0; i < list.length; i++) { const e = list[i]; im.setMatrixAt(i, e.m || e); if (e.c) im.setColorAt(i, e.c); } im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.computeBoundingBox && im.computeBoundingBox(); group.add(im); meshes.push(im); return im; };
  mk(unit, mBody, bodies, 'walls'); for (const k of Object.keys(panels)) mk(plane, wallMats[k], panels[k], 'panel-' + k);
  const propGeos = {}; for (const k of Object.keys(KINDS)) { if (!inst[k].length) continue; const g = KINDS[k].geo(); geos.push(g); propGeos[k] = g; mk(g, mProp, inst[k], 'prop-' + k); }
  { const g = scaffoldGeo(); geos.push(g); mk(g, mVC, inst.scaffold, 'scaffold'); }
  // floor, outer ground, banners
  const floorG = new THREE.PlaneGeometry(2 * HALF, 2 * HALF).rotateX(-Math.PI / 2); geos.push(floorG); const floor = new THREE.Mesh(floorG, L(0xffffff, { map: tex.floor })); floor.name = 'floor'; floor.position.y = .004; group.add(floor); meshes.push(floor);
  const outG = new THREE.PlaneGeometry(220, 220).rotateX(-Math.PI / 2); geos.push(outG); const out = new THREE.Mesh(outG, L(0x2a2c32)); out.position.y = -.03; out.name = 'ground'; group.add(out); meshes.push(out);
  const banG = new THREE.PlaneGeometry(14, 3.5); geos.push(banG); const banM = new THREE.MeshBasicMaterial({ map: tex.banner }); mats.push(banM);
  const b1 = new THREE.Mesh(banG, banM); b1.position.set(0, 5, -HALF + .03); const b2 = new THREE.Mesh(banG, banM); b2.position.set(-18, 4.5, HALF - .03); b2.rotation.y = Math.PI; group.add(b1, b2); meshes.push(b1, b2);

  // --- spawns ---
  const hunterSpawn = new THREE.Vector3(origin.x, oy, origin.z - 26.2); const hiderSpawns = HS.map(([x, z]) => new THREE.Vector3(origin.x + x, oy, origin.z + z));
  if (scene) scene.add(group);

  // --- gate animation (0.6 s, own rAF so the host needs no update hook) ---
  let raf = 0, gateOpen = false; const raf_ = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null; const caf_ = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null;
  function slide(to) { if (raf && caf_) caf_(raf); const from = gate.position.y, t0 = performance.now(); const step = () => { const k = Math.min(1, (performance.now() - t0) / 600); gate.position.y = from + (to - from) * k; if (k < 1 && raf_) raf = raf_(step); else { raf = 0; gate.visible = to < 1; } }; gate.visible = true; if (raf_) raf = raf_(step); else { gate.position.y = to; gate.visible = to < 1; } }
  function openGate() { if (gateOpen) return; gateOpen = true; gateCollider.active = false; slide(3.6); }
  function closeGate() { gateOpen = false; gateCollider.active = true; slide(0); }

  // --- eyedropper ---
  const _c = new THREE.Color(), _t = new THREE.Color();
  function sampleColorAt(h) {
    const out = new THREE.Color(1, 1, 1); if (!h || !h.object) return out; const o = h.object, mat = Array.isArray(o.material) ? o.material[(h.face && h.face.materialIndex) || 0] : o.material; if (!mat) return out;
    const map = mat.map, im = map && map.image;
    if (map && h.uv && im && typeof im.getContext === 'function' && im.width > 1) { let u = h.uv.x * map.repeat.x + map.offset.x, v = h.uv.y * map.repeat.y + map.offset.y; u -= Math.floor(u); v -= Math.floor(v); const px = Math.min(im.width - 1, Math.max(0, Math.floor(u * im.width))), py = Math.min(im.height - 1, Math.max(0, Math.floor((1 - v) * im.height)));
      try { const d = im.getContext('2d').getImageData(px, py, 1, 1).data; _t.setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace); out.multiply(_t); } catch (e) { /* tainted / dropped canvas: fall back to the base colour */ } }
    if (mat.color) out.multiply(mat.color);
    if (mat.vertexColors && h.face && o.geometry && o.geometry.attributes.color) { const ca = o.geometry.attributes.color; _c.setRGB(ca.getX(h.face.a), ca.getY(h.face.a), ca.getZ(h.face.a)); out.multiply(_c); }
    if (o.isInstancedMesh && o.instanceColor && h.instanceId != null) { _c.fromBufferAttribute(o.instanceColor, h.instanceId); out.multiply(_c); }
    return out; }

  // --- stats + dispose ---
  let tris = 0; for (const m of meshes) { const g = m.geometry, n = g.index ? g.index.count / 3 : g.attributes.position.count / 3; tris += n * (m.isInstancedMesh ? m.count : 1); }
  const stats = { drawCalls: meshes.length, triangles: Math.round(tris), props: propSpots.length, colliders: colliders.length, textures: Object.keys(tex).length };
  let dead = false;
  function dispose() { if (dead) return; dead = true; if (raf && caf_) caf_(raf); raf = 0; try { if (group.parent) group.parent.remove(group); } catch (e) { /* gl */ } for (const m of meshes) { try { m.dispose && m.dispose(); } catch (e) { /* gl */ } } for (const g of geos) { try { g.dispose(); } catch (e) { /* gl */ } } for (const m of mats) { try { m.dispose(); } catch (e) { /* gl */ } } T.dispose(); group.clear(); colliders.length = 0; propSpots.length = 0; }

  return { group, colliders, propSpots, hunterSpawn, hiderSpawns, hunterGate: gate, gateCollider, openGate, closeGate, sampleColorAt, bounds: { min: new THREE.Vector3(origin.x - HALF, oy, origin.z - HALF), max: new THREE.Vector3(origin.x + HALF, oy + 6, origin.z + HALF) }, center: origin.clone(), stats, dispose };
}

/** Convenience: register every arena collider in the town collision grid (src/mp/town/map.js Col). Returns the handles (gate handle last-known in .gate). */
export function registerArenaColliders(col, A) { const hs = []; let gate = null; for (const c of A.colliders) { const h = col.add(c.x0, c.x1, c.z0, c.z1, c.tag, c.active, c.h); hs.push(h); if (c.gate) gate = h; } hs.gate = gate; const og = A.openGate, cg = A.closeGate; A.openGate = () => { og(); if (gate) col.set(gate, false); }; A.closeGate = () => { cg(); if (gate) col.set(gate, true); }; return hs; }
