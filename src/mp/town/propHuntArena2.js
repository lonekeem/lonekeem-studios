// Prop Hunt arena #2 ("Quiet Falls Toys") - a fenced 60 x 60 m abandoned big-box toy store after closing, for the paint-to-hide mode. Lone Keem Studios.
// Realistic look: worn tile floor + wear decal, acoustic ceiling grid with fluorescent fixtures (unlit emissive, some dead), steel gondola shelving with product boxes and price tags,
// checkout lanes with conveyor belts, ball pit, plush bins, train table, dollhouse, play fort, rocket display, brick stacks, pallets of cartons, shopping carts.
//
// API (identical shape to src/mp/town/propHuntArena.js so the game can swap maps):
//   const A = buildToyStoreArena(scene, { origin = new THREE.Vector3(), quality = 'auto' } = {})
//     origin   world position of the arena centre (floor level). The arena spans origin +/- 30 m in x and z. Everything returned is in WORLD space.
//     quality  'auto' | 'high' | 'low'. 'auto' = 'high'. 'low' = every texture 256 px and ~30 % fewer props / plush / balls.
//   A = { group, colliders, propSpots, hunterSpawn, hiderSpawns (x12), hunterGate, gateCollider, openGate(), closeGate(), sampleColorAt(hit), bounds, center, stats, dispose(),
//         ceiling }   // + ceiling: the ceiling mesh (single sided, invisible from above). Set A.ceiling.visible = false if a camera ever needs to look down through it.
//   colliders [{ min, max, x0,x1,z0,z1, top, h?, tag, gate?, active }] - same format as arena 1: col.add(c.x0,c.x1,c.z0,c.z1,c.tag,true,c.h). h is ONLY set on low climbable things
//     (<= ~1.05 m: counters, tables, bins, pit rim, steps, single cartons...); no h = a full-height wall that is always solid. registerArenaColliders (re-exported) works as is.
//   propSpots [{ pos, rotY, kind, size:[w,h,d], tint }] disguisable props. kinds = exactly the game's PROPS: crate barrel cone trash mailbox bench hydrant tires. size = real footprint/height of the model.
//   sampleColorAt(hit): eyedropper (CPU canvas pixel at the hit UV for walls / shelf faces / floor, vertex colour x detail texture x instance tint for props). Returns a NEW THREE.Color (linear, like material.color).
//   stats { drawCalls, triangles, props, colliders, textures, textureMB }
// Memory rules: shared geometries + materials, InstancedMesh for walls / shelves / props, NO lights, no per-frame work (only a 0.6 s gate slide), textures keepCpu.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeToyStoreTextures } from './propHuntArena2Textures.js';
export { registerArenaColliders } from './propHuntArena.js';

export const ARENA2_HALF = 30;
export const ARENA2_META = { id: 'toystore', name: 'Toy Store', emoji: '🧸' };
const HALF = ARENA2_HALF, CEIL = 4.6;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- vertex-coloured part helpers. paint() gives every vertex a colour (with a soft floor-contact darkening) and triplanar UVs for the shared grime/grain detail texture ----------
let OX = 0, OY = 0, OZ = 0; const at = (x = 0, y = 0, z = 0) => { OX = x; OY = y; OZ = z; };
function paint(g, color, flat) { const n = g.attributes.position.count, p = g.attributes.position, nr = g.attributes.normal, c = new THREE.Color(color), a = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(nr.getX(i)), ay = Math.abs(nr.getY(i)), az = Math.abs(nr.getZ(i)); let u, v; if (ax > ay && ax > az) { u = z; v = y; } else if (ay > az) { u = x; v = z; } else { u = x; v = y; } uv[i * 2] = u * 1.4; uv[i * 2 + 1] = v * 1.4;
    const k = flat ? 1 : .78 + .22 * Math.min(1, Math.max(0, y / .9)); a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const B = (w, h, d, c, x = 0, y = 0, z = 0, ry = 0, rz = 0, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); return paint(g.translate(x + OX, y + OY, z + OZ), c); };
const C = (rt, rb, h, c, x = 0, y = 0, z = 0, seg = 12, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(rt, rb, h, seg); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); return paint(g.translate(x + OX, y + OY, z + OZ), c); };
const S = (rad, c, x, y, z, sy = 1, sx = 1, sz = 1) => paint(new THREE.SphereGeometry(rad, 7, 5).scale(sx, sy, sz).translate(x + OX, y + OY, z + OZ), c);
const merge = parts => { const g = mergeGeometries(parts, false); for (const p of parts) p.dispose(); g.computeBoundingSphere(); return g; };

// ---------- hideable prop models (same 8 kinds as PROPS in propHunt.js). Body parts are light so the per-instance tint colours them; metal / rubber / trim are fixed colours ----------
const wr = rng(555);
const KINDS = {
  crate: { f: [.95, .95, .9], climb: true, geo: () => { const p = [B(.86, .8, .86, '#6b4d30', 0, .45, 0)]; const W = ['#f0f0f0', '#e2e2e2', '#d6d6d6', '#ececec']; for (let i = 0; i < 5; i++) { const y = .11 + i * .17; for (const s of [-1, 1]) { p.push(B(.95, .15, .035, W[(wr() * 4) | 0], 0, y + .05, s * .465)); p.push(B(.035, .15, .95, W[(wr() * 4) | 0], s * .465, y + .05, 0)); } }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(B(.09, .9, .09, '#c9c9c9', sx * .43, .45, sz * .43)); for (let i = 0; i < 4; i++) p.push(B(.95, .03, .2, W[i], 0, .905, -.38 + i * .253)); for (const s of [-1, 1]) p.push(B(.95, .1, .12, '#cfcfcf', 0, .05, s * .4)); p.push(B(.5, .004, .3, '#222', 0, .9, 0)); return merge(p); } },
  barrel: { f: [.8, .8, .95], climb: true, geo: () => { const p = [C(.37, .37, .9, '#e8e8e8', 0, .47, 0, 16), C(.4, .4, .05, '#a9afb5', 0, .12, 0, 16), C(.4, .4, .05, '#a9afb5', 0, .47, 0, 16), C(.4, .4, .05, '#a9afb5', 0, .8, 0, 16), C(.395, .395, .035, '#a9afb5', 0, .02, 0, 16), C(.395, .395, .04, '#b8bdc2', 0, .93, 0, 16), C(.34, .34, .02, '#d4d4d4', 0, .945, 0, 16), C(.045, .045, .04, '#6b6f73', .14, .96, .1, 8), C(.035, .035, .03, '#8c9094', -.16, .96, -.08, 8), B(.3, .012, .012, '#777', 0, .96, -.2)]; return merge(p); } },
  cone: { f: [.5, .5, .72], climb: false, geo: () => merge([B(.5, .04, .5, '#1c1c1c', 0, .02, 0), C(.04, .19, .66, '#ff7a22', 0, .37, 0, 14), C(.115, .145, .12, '#f2f2f2', 0, .45, 0, 14), C(.07, .09, .06, '#f2f2f2', 0, .6, 0, 14), C(.045, .045, .03, '#ff7a22', 0, .705, 0, 10)]) },
  trash: { f: [.78, .78, .95], climb: true, geo: () => merge([C(.35, .31, .86, '#e8e8e8', 0, .43, 0, 16), C(.375, .375, .06, '#a6abb0', 0, .89, 0, 16), C(.3, .3, .02, '#80858a', 0, .925, 0, 16), B(.2, .03, .04, '#222', 0, .94, 0), C(.36, .36, .03, '#c7c7c7', 0, .55, 0, 16), C(.34, .34, .03, '#c7c7c7', 0, .24, 0, 16), C(.04, .04, .14, '#555', .33, .75, 0, 6, 0, 0)]) },
  mailbox: { f: [.6, .65, 1.3], climb: false, geo: () => merge([C(.05, .05, .78, '#444', 0, .39, 0, 8), B(.5, .12, .55, '#d8d8d8', 0, .84, 0), B(.55, .4, .62, '#e6e6e6', 0, 1.04, 0), C(.275, .275, .62, '#e6e6e6', 0, 1.24, 0, 14, Math.PI / 2, 0), B(.4, .05, .01, '#111', 0, 1.1, .32), B(.36, .2, .01, '#f4f4f0', 0, 1.2, .315), B(.04, .26, .09, '#c62828', .31, 1.13, 0), B(.3, .02, .3, '#555', 0, .64, 0)]) },
  bench: { f: [1.8, .55, .85], climb: true, geo: () => { const p = []; for (let i = 0; i < 4; i++) p.push(B(1.8, .035, .11, ['#f0f0f0', '#e4e4e4', '#ececec', '#dcdcdc'][i], 0, .44, -.19 + i * .126)); for (let i = 0; i < 3; i++) p.push(B(1.8, .1, .03, ['#ececec', '#e0e0e0', '#f0f0f0'][i], 0, .6 + i * .12, -.26, 0, 0, -.12)); for (const s of [-1, 1]) { p.push(B(.05, .44, .5, '#2f3236', s * .82, .22, 0), B(.05, .6, .04, '#2f3236', s * .82, .62, -.25), B(.06, .05, .52, '#2f3236', s * .82, .44, 0)); } p.push(B(1.6, .03, .03, '#2f3236', 0, .12, 0)); return merge(p); } },
  hydrant: { f: [.5, .5, .85], climb: true, geo: () => merge([C(.14, .16, .56, '#f2f2f2', 0, .4, 0, 14), C(.2, .2, .08, '#f2f2f2', 0, .06, 0, 14), C(.17, .17, .05, '#e6e6e6', 0, .7, 0, 14), S(.15, '#f2f2f2', 0, .74, 0, .75), C(.04, .04, .06, '#c9a227', 0, .87, 0, 8), C(.06, .06, .44, '#cfcfcf', 0, .52, 0, 10, 0, Math.PI / 2), C(.08, .08, .08, '#c9a227', .24, .52, 0, 10, 0, Math.PI / 2), C(.08, .08, .08, '#c9a227', -.24, .52, 0, 10, 0, Math.PI / 2), C(.09, .09, .09, '#c9a227', 0, .44, .17, 10, Math.PI / 2, 0), B(.02, .02, .2, '#555', .22, .46, .08)]) },
  tires: { f: [.9, .9, .78], climb: true, geo: () => { const p = []; for (let i = 0; i < 3; i++) { const g = new THREE.TorusGeometry(.31, .13, 9, 20).rotateX(Math.PI / 2); g.scale(1, .95, 1); p.push(paint(g.translate(OX + (i % 2 ? .02 : -.02), OY + .125 + i * .25, OZ), '#2a2a2c')); p.push(C(.19, .19, .03, '#505357', (i % 2 ? .02 : -.02), .08 + i * .25, 0, 12)); } return merge(p); } },
};
const RECT_KINDS = new Set(['crate', 'bench']);
const TINTS = { crate: ['#d2a672', '#c49a64', '#b98a52', '#e0bd8a'], barrel: ['#3a6ea5', '#3a6ea5', '#2f7a55', '#a63a32', '#7d8890', '#c99a2e'], cone: ['#ffffff'], trash: ['#4a7d5a', '#59636b', '#2f4f7a', '#3a3a3c', '#6f7a68'], mailbox: ['#2f5fa8', '#2f5fa8', '#a23a34'], bench: ['#9a6b3a', '#7d5a38', '#b08050'], hydrant: ['#c0281f', '#c0281f', '#d8b21e'], tires: ['#ffffff'] };

// ---------- scenery models ----------
function railsGeo() { const p = []; for (let l = 0; l < 5; l++) { const y = 2.1 - (72 + 82 * (l + 1) - 7) / 512 * 2.1; for (const s of [-1, 1]) p.push(B(3.0, .05, .05, '#b9bfc4', 0, y, s * .47)); }
  p.push(B(3.06, .05, .96, '#a9afb5', 0, 2.125, 0)); for (const s of [-1, 1]) p.push(B(.07, 2.1, .96, '#6f767d', s * 1.515, 1.05, 0)); for (const s of [-1, 1]) p.push(B(3.0, .12, .02, '#25282b', 0, .06, s * .46)); return merge(p); }
function bearGeo() { const c = '#e9dcc4', d = '#cdbb9a', p = [S(.17, c, 0, .2, 0, 1.1), S(.125, c, 0, .44, .02), S(.05, c, -.09, .54, .01), S(.05, c, .09, .54, .01), S(.025, d, -.09, .54, .045), S(.025, d, .09, .54, .045), S(.06, d, 0, .42, .12, .8), S(.014, '#2a2420', 0, .445, .175), S(.012, '#15110e', -.045, .47, .135), S(.012, '#15110e', .045, .47, .135), S(.06, c, -.2, .22, .06, 1.2), S(.06, c, .2, .22, .06, 1.2), S(.075, c, -.1, .06, .1, .9), S(.075, c, .1, .06, .1, .9), S(.09, d, 0, .2, .13, 1, .9)]; return merge(p); }
function bunnyGeo() { const c = '#efeae2', d = '#e2b8b8', p = [S(.15, c, 0, .17, 0, 1.15), S(.105, c, 0, .38, .03), S(.034, c, -.05, .58, .01, 4.2), S(.034, c, .05, .58, .01, 4.2), S(.016, d, -.05, .58, .035, 3.8), S(.016, d, .05, .58, .035, 3.8), S(.015, '#c98a8a', 0, .385, .13), S(.01, '#1b1816', -.04, .41, .115), S(.01, '#1b1816', .04, .41, .115), S(.05, c, -.15, .17, .06, 1.2), S(.05, c, .15, .17, .06, 1.2), S(.065, c, -.09, .05, .09, .8), S(.065, c, .09, .05, .09, .8), S(.045, '#fff', 0, .12, -.14)]; return merge(p); }
function binGeo() { const p = [B(1.4, .06, .8, '#2b4a78', 0, .03, 0), B(1.4, .9, .05, '#2f5a94', 0, .45, .375), B(1.4, .9, .05, '#2f5a94', 0, .45, -.375), B(.05, .9, .8, '#2f5a94', .675, .45, 0), B(.05, .9, .8, '#2f5a94', -.675, .45, 0), B(1.42, .05, .84, '#c8ccd0', 0, .91, 0), B(1.0, .22, .02, '#f4efe0', 0, .72, .405), B(.9, .12, .02, '#d32f2f', 0, .72, .415)];
  const cols = ['#c0392b', '#2980b9', '#27ae60', '#f1c40f', '#8e44ad', '#e67e22', '#d98ca8', '#9aa7ad']; const r = rng(9); for (let i = 0; i < 16; i++) p.push(S(.13 + r() * .06, cols[(r() * cols.length) | 0], -.55 + r() * 1.1, .6 + r() * .22, -.25 + r() * .5, .85)); return merge(p); }
function brickGeo() { const p = [B(1.2, .6, .6, '#f0f0f0', 0, .3, 0)]; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) p.push(C(.12, .12, .1, '#f0f0f0', -.45 + i * .3, .65, -.15 + j * .3, 12)); return merge(p); }
function cartGeo() { const p = [B(.55, .04, .95, '#9aa0a5', 0, .22, .0), B(.04, .04, .95, '#9aa0a5', -.25, .15, 0), B(.04, .04, .95, '#9aa0a5', .25, .15, 0)]; for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(C(.035, .035, .07, '#222', sx * .24, .035, sz * .4, 8, 0, Math.PI / 2));
  for (const y of [.44, .62, .8]) { p.push(B(.64, .018, .018, '#b7bcc1', 0, y, .5), B(.5, .018, .018, '#b7bcc1', 0, y - .1, -.5)); for (const s of [-1, 1]) p.push(B(.018, .018, 1.0, '#b7bcc1', s * .31, y, 0)); } for (let i = 0; i < 9; i++) { const z = -.46 + i * .115; for (const s of [-1, 1]) p.push(B(.014, .6, .014, '#b7bcc1', s * .31, .56, z)); } for (let i = 0; i < 5; i++) p.push(B(.5, .014, .014, '#b7bcc1', 0, .23 + 0, -.4 + i * .2));
  p.push(B(.6, .03, .035, '#c0281f', 0, .98, -.52), B(.03, .26, .03, '#9aa0a5', -.29, .86, -.5), B(.03, .26, .03, '#9aa0a5', .29, .86, -.5), B(.5, .02, .02, '#1f4f9a', 0, .46, .5)); return merge(p); }
function palletGeo() { const p = []; for (const x of [-.5, 0, .5]) p.push(B(.1, .09, 1.0, '#a07a4c', x, .045, 0)); for (let i = 0; i < 5; i++) p.push(B(1.2, .02, .16, '#b48a56', 0, .1, -.42 + i * .21)); for (let i = 0; i < 3; i++) p.push(B(1.2, .02, .1, '#a07a4c', 0, 0.01, -.45 + i * .45)); return merge(p); }
function checkoutGeo() { const p = [B(1.0, .74, 2.4, '#efe3c4', 0, .37, -.3), B(.66, .04, 2.3, '#1d1f21', -.1, .76, -.3), B(.04, .07, 2.4, '#c4c9cd', -.45, .78, -.3), B(.04, .07, 2.4, '#c4c9cd', .25, .78, -.3), B(.5, .95, 1.0, '#ecdfc0', .78, .475, .95), B(.5, .05, 1.0, '#8f8f88', .78, .97, .95), B(.34, .24, .03, '#0e1218', .78, 1.22, .75, 0, 0, -.25), B(.03, .24, .03, '#444', .78, 1.04, .8), B(.2, .05, .16, '#34383d', .78, 1.0, 1.1), B(.12, .04, .1, '#222', .78, 1.0, 1.35), B(.5, .04, .5, '#bfc4c8', .0, .5, 1.45), B(.04, .7, .04, '#bfc4c8', -.2, .26, 1.3), B(.04, .7, .04, '#bfc4c8', .2, .26, 1.3), B(.05, 2.5, .05, '#c9cdd0', -.35, 1.25, -1.45), B(.5, .32, .06, '#c62828', -.35, 2.5, -1.45), B(.5, .5, .5, '#bdb6a2', -.7, .25, -1.2), B(.18, .3, .12, '#c93a3a', -.7, .65, -1.2), B(.18, .3, .12, '#2f6bb0', -.52, .65, -1.2), B(.18, .3, .12, '#e0b030', -.88, .65, -1.2)];
  for (let i = 0; i < 4; i++) p.push(B(.2, .12 + (i % 2) * .08, .14, ['#c0392b', '#e9e1cd', '#2b6cb0', '#d4a72c'][i], -.28 + i * .2, .82 + (i % 2) * .04, 1.5 - .0, 0)); return merge(p); }
function gateGeo() { const p = []; for (let i = 0; i <= 12; i++) p.push(C(.03, .03, 3.4, '#33363c', -1.44 + i * .24, 1.7, 0, 8)); for (const y of [.15, 1.2, 2.3, 3.3]) p.push(B(3.0, .1, .08, '#4a4d54', 0, y, 0)); p.push(B(.12, 3.4, .12, '#9a2a24', -1.5, 1.7, 0), B(.12, 3.4, .12, '#9a2a24', 1.5, 1.7, 0), B(.5, .3, .04, '#e7e4d8', 0, 3.0, .05)); return merge(p); }

export function buildToyStoreArena(scene, { origin = new THREE.Vector3(), quality = 'auto' } = {}) {
  const Q = quality === 'low' ? 'low' : 'high', LOW = Q === 'low'; const R = rng(8675);
  const T = makeToyStoreTextures(Q), tex = T.tex; const geos = [], mats = [], meshes = [];
  const group = new THREE.Group(); group.name = 'prophunt-arena2'; group.position.copy(origin); const oy = origin.y;
  const colliders = [], propSpots = [], occ = [];
  const addCol = (x0, x1, z0, z1, top, tag, extra) => { const c = Object.assign({ min: new THREE.Vector3(x0 + origin.x, oy, z0 + origin.z), max: new THREE.Vector3(x1 + origin.x, oy + top, z1 + origin.z), x0: x0 + origin.x, x1: x1 + origin.x, z0: z0 + origin.z, z1: z1 + origin.z, top, tag, active: true }, extra); if (c.h == null) delete c.h; colliders.push(c); occ.push([x0, x1, z0, z1]); return c; };
  const L = (c, o = {}) => { const m = new THREE.MeshLambertMaterial(Object.assign({ color: c }, o)); mats.push(m); return m; };
  const FACE = ['wallPaint', 'wallToys', 'wallMural', 'wallPoster', 'cinder', 'storefront', 'shelfBoxes', 'shelfDolls', 'shelfGames', 'shelfEmpty', 'dollhouse']; const faceMats = {}; for (const k of FACE) faceMats[k] = L(0xffffff, { map: tex[k] });
  const mBody = L(0xffffff, { map: tex.detail }), mVC = L(0xffffff, { vertexColors: true, map: tex.detail }), mCarton = L(0xffffff, { map: tex.cartons }), mBall = L(0xffffff);
  const unit = new THREE.BoxGeometry(1, 1, 1), plane = new THREE.PlaneGeometry(1, 1); geos.push(unit, plane);
  const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
  const mat4 = (x, y, z, ry, sx, sy, sz, rx = 0, rz = 0) => _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)).clone();

  // --- walls: concrete body (one InstancedMesh, per-instance colour) + textured panels (one InstancedMesh per texture) ---
  const bodies = [], panels = {};
  const panel = (key, x, y, z, ry, w, h) => { (panels[key] || (panels[key] = [])).push(mat4(x, y, z, ry, w, h, 1)); };
  const slab = (x0, x1, z0, z1, y0, y1, color) => bodies.push({ m: mat4((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, x1 - x0, y1 - y0, z1 - z0), c: new THREE.Color(color) });
  function wall(x0, z0, x1, z1, { h = CEIL, th = .4, A = null, B: Bt = null, y0 = 0, color = '#8d8f93', tag = 'wall' } = {}) {
    const alongX = Math.abs(z1 - z0) < 1e-6, len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; const lo = alongX ? Math.min(x0, x1) : Math.min(z0, z1);
    const bx0 = alongX ? lo : cx - th / 2, bx1 = alongX ? lo + len : cx + th / 2, bz0 = alongX ? cz - th / 2 : lo, bz1 = alongX ? cz + th / 2 : lo + len;
    slab(bx0, bx1, bz0, bz1, y0, y0 + h, color); let col = null; if (y0 === 0 && tag) col = addCol(bx0, bx1, bz0, bz1, h, tag);
    for (const [face, side] of [[A, 1], [Bt, -1]]) { if (!face) continue; const n = Array.isArray(face) ? face.length : Math.max(1, Math.round(len / 5)), seg = len / n;
      for (let i = 0; i < n; i++) { const key = Array.isArray(face) ? face[i] : face, c = lo + (i + .5) * seg, off = th / 2 + .012;
        if (alongX) panel(key, c, y0 + h / 2, cz + side * off, side > 0 ? 0 : Math.PI, seg, h); else panel(key, cx + side * off, y0 + h / 2, c, side > 0 ? Math.PI / 2 : -Math.PI / 2, seg, h); } }
    return col; }
  const WALLS = ['wallPaint', 'wallToys', 'wallMural', 'wallPoster', 'cinder'];
  wall(-HALF - .5, -HALF - .25, HALF + .5, -HALF - .25, { th: .5, A: ['wallPaint', 'wallToys', 'wallMural', 'wallPoster', 'wallPaint', 'cinder', 'cinder', 'wallPoster', 'wallPaint', 'wallToys', 'wallMural', 'wallPaint'], tag: 'fence' });
  wall(-HALF - .5, HALF + .25, HALF + .5, HALF + .25, { th: .5, B: 'storefront', tag: 'fence' });
  wall(-HALF - .25, -HALF - .5, -HALF - .25, HALF + .5, { th: .5, A: ['cinder', 'wallPoster', 'wallPaint', 'wallToys', 'wallMural', 'wallPaint', 'wallPoster', 'wallToys', 'wallPaint', 'wallMural', 'wallToys', 'wallPaint'], tag: 'fence' });
  wall(HALF + .25, -HALF - .5, HALF + .25, HALF + .5, { th: .5, B: ['wallMural', 'wallPaint', 'wallToys', 'wallPoster', 'wallPaint', 'wallMural', 'wallToys', 'wallPaint', 'wallPoster', 'wallPaint', 'wallToys', 'cinder'], tag: 'fence' });
  // caged stockroom = hunter cage: x -5..5, z -30..-22, roof 4 m, barred gate in the south face
  const GZ = -22, GW = 1.5;
  wall(-5, -30, -5, GZ, { h: 4, th: .4, A: 'cinder', B: 'cinder' }); wall(5, -30, 5, GZ, { h: 4, th: .4, A: 'cinder', B: 'cinder' });
  wall(-5.2, GZ, -GW, GZ, { h: 4, th: .4, A: 'cinder', B: 'wallToys' }); wall(GW, GZ, 5.2, GZ, { h: 4, th: .4, A: 'cinder', B: 'wallToys' });
  wall(-GW, GZ, GW, GZ, { h: .6, th: .4, y0: 3.4, A: 'cinder', B: 'cinder', tag: null }); slab(-5.2, 5.2, -30, GZ + .2, 4, 4.25, '#4a4c52');
  // receiving rooms (west / east), door gaps toward the outer walls
  wall(-24, -22, -12, -22, { A: 'cinder', B: 'cinder' }); wall(-12, -30, -12, -22, { A: 'cinder', B: 'cinder' }); wall(12, -22, 24, -22, { A: 'cinder', B: 'cinder' }); wall(12, -30, 12, -22, { A: 'cinder', B: 'cinder' });
  // customer-service / layaway nook (SW) and a fitting-room style partition (SE)
  wall(-30, 20, -22, 20, { h: 3, th: .3, A: 'wallPaint', B: 'wallPoster' }); wall(22, 12, 30, 12, { h: 3, th: .3, A: 'wallMural', B: 'wallPaint' });

  // --- gondola shelving: rows of 3 m double-sided units, textured product faces (both sides) ---
  const trim = [], shelfFaces = ['shelfBoxes', 'shelfDolls', 'shelfGames', 'shelfBoxes', 'shelfDolls', 'shelfGames', 'shelfEmpty'];
  const rows = [[-27, -17, [2]], [-27, -13, [4]], [-27, -9, [1]], [9, -17, [3]], [9, -13, [1]], [9, -9, [4]]]; let uc = 0;
  for (const [x0, z, omit] of rows) for (let i = 0; i < 6; i++) { if (omit.includes(i)) continue; const cx = x0 + 1.5 + 3 * i; uc++;
    slab(cx - 1.5, cx + 1.5, z - .45, z + .45, 0, 2.1, '#6f767d'); addCol(cx - 1.5, cx + 1.5, z - .45, z + .45, 2.1, 'shelf'); trim.push({ m: mat4(cx, 0, z, 0, 1, 1, 1), c: new THREE.Color(0xffffff) });
    panel(shelfFaces[(uc * 3 + ((z + 30) | 0)) % shelfFaces.length], cx, 1.05, z + .462, 0, 3, 2.1); panel(shelfFaces[(uc * 5 + 2) % shelfFaces.length], cx, 1.05, z - .462, Math.PI, 3, 2.1); }

  // --- unique decor: merged into ONE static mesh (vertex coloured) ---
  const decor = [];
  at(-23, 0, 1); // ball pit pen (x -27..-19, z -3..5): padded rim + foam floor; the balls are instanced below
  { const cx = -23, cz = 1; at(0, 0, 0); decor.push(B(8, .08, 8, '#35506f', cx, .04, cz)); for (const [w, d, x, z] of [[8.4, .35, cx, cz - 4.1], [8.4, .35, cx, cz + 4.1], [.35, 8, cx - 4.1, cz], [.35, 8, cx + 4.1, cz]]) { decor.push(B(w, .5, d, '#2b5ca0', x, .25, z), B(w + .05, .06, d + .05, '#1d3d6b', x, .52, z)); } addCol(-27.2, -18.8, -3.2, 5.2, .52, 'pit', { h: .52 }); }
  // train table (x -4..4, z -3..1.6): green felt top, static oval track with ties + rails, little train, trees and houses
  { at(0, 0, 0); const cx = 0, cz = -.7; decor.push(B(8, .08, 4.6, '#4f7f3c', cx, .78, cz), B(8.1, .12, 4.7, '#8a6a44', cx, .7, cz)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) decor.push(B(.14, .66, .14, '#6b4d30', cx + sx * 3.85, .33, cz + sz * 2.2)); addCol(-4.05, 4.05, -3.05, 1.65, .82, 'table', { h: .82 });
    const N = 40; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, X = cx + Math.cos(a) * 3.0, Z = cz + Math.sin(a) * 1.55; const ang = -Math.atan2(Math.cos(a) * 1.55, -Math.sin(a) * 3.0); decor.push(B(.34, .02, .06, '#4b3a2a', X, .835, Z, ang)); }
    for (const rr of [-.1, .1]) for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, a2 = (i + 1) / 48 * Math.PI * 2, X = cx + Math.cos(a) * (3.0 + rr), Z = cz + Math.sin(a) * (1.55 + rr * .52), X2 = cx + Math.cos(a2) * (3.0 + rr), Z2 = cz + Math.sin(a2) * (1.55 + rr * .52); const len = Math.hypot(X2 - X, Z2 - Z); decor.push(B(len + .01, .02, .02, '#9ea3a8', (X + X2) / 2, .86, (Z + Z2) / 2, -Math.atan2(Z2 - Z, X2 - X))); }
    for (let k = 0; k < 6; k++) { const a = -.5 - k * .13, X = cx + Math.cos(a) * 3.0, Z = cz + Math.sin(a) * 1.55, ang = -Math.atan2(Math.cos(a) * 1.55, -Math.sin(a) * 3.0); decor.push(B(.24, k ? .09 : .14, .1, k ? ['#b53a2e', '#2f6bb0', '#d9b030', '#4a8f4a', '#8a8a8a'][k % 5] : '#222', X, .91 + (k ? 0 : .02), Z, ang)); }
    for (const [tx, tz] of [[-2, -1.8], [-.6, 1.0], [1.2, -2.1], [3.1, .9], [-3.3, .2]]) { decor.push(C(.02, .02, .14, '#5a3d22', cx + tx * .9, .89, cz + tz * .8, 6), S(.1, '#2f6a35', cx + tx * .9, 1.03, cz + tz * .8, 1.3)); } for (const [hx, hz, hc] of [[-1.6, .6, '#c9b48a'], [.4, -1.5, '#b66a58'], [2, 1.0, '#8aa4b8']]) { decor.push(B(.34, .22, .26, hc, cx + hx, .93, cz + hz), B(.38, .05, .3, '#5a3a30', cx + hx, 1.06, cz + hz)); } }
  // dollhouse display (cutaway rooms texture on the front) + platform
  { at(0, 0, 0); const cx = 22, cz = -2.2; decor.push(B(5.2, 2.4, 1.5, '#8c6a4a', cx, 1.2, cz), B(5.5, .3, 3.2, '#d9d2c2', cx, .15, cz + .85));
    for (const s of [-1, 1]) decor.push(B(2.9, .16, 1.9, '#7a3a30', cx + s * 1.35, 2.72 - .0, cz, 0, s * -.52)); decor.push(B(.4, .9, .4, '#7b6152', cx + 1.2, 2.95, cz - .2));
    addCol(cx - 2.6, cx + 2.6, cz - .75, cz + .75, 2.4, 'wall'); addCol(cx - 2.75, cx + 2.75, cz + .75, cz + 2.45, .3, 'stage', { h: .3 }); panel('dollhouse', cx, 1.2, cz + .762, 0, 5.2, 2.4); }
  // rocket display (x 12, z 2): base ring + tall nose-coned rocket
  { at(0, 0, 0); const cx = 12, cz = 2; decor.push(C(1.3, 1.3, .3, '#b9bcc0', cx, .15, cz, 16), C(.4, .45, 2.1, '#e6e6e6', cx, 1.35, cz, 14), C(.01, .4, .9, '#c62828', cx, 3.35, cz, 14), C(.41, .41, .22, '#c62828', cx, .9, cz, 14), C(.46, .46, .14, '#1f4f9a', cx, 2.0, cz, 14), C(.15, .15, .03, '#4a5a70', cx, 1.55, cz + .4, 12, Math.PI / 2, 0));
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; decor.push(B(.06, .9, .7, '#c62828', cx + Math.cos(a) * .55, .75, cz + Math.sin(a) * .55, -a)); } addCol(cx - 1.3, cx + 1.3, cz - 1.3, cz + 1.3, .3, 'stage', { h: .3 }); addCol(cx - .45, cx + .45, cz - .45, cz + .45, 3.6, 'prop'); }
  // castle play fort (x 18..28, z 8..14): 0.5 m + 1.0 m tiers, turrets, steps
  { at(0, 0, 0); decor.push(B(5, .5, 4, '#b5483a', 23, .25, 10), B(3.4, .5, 2.4, '#c9a24a', 23.8, .75, 9.0), B(5.1, .06, 4.1, '#8c3a2e', 23, .5, 10), B(3.5, .06, 2.5, '#9c7a30', 23.8, 1.0, 9.0), B(1.2, .25, 1.6, '#cfcfc8', 20.2, .125, 10.6)); for (const [x, z] of [[20.1, 11.7], [25.9, 11.7]]) decor.push(C(.55, .6, 2.6, '#eadfc4', x, 1.3, z, 14), C(.1, .62, .7, '#a23a30', x, 2.95, z, 14), B(.06, .5, .06, '#555', x, 3.5, z));
    for (let i = 0; i < 6; i++) decor.push(B(.4, .3, .5, '#c9c3b4', 21.9 + i * .66, 2.2, 7.9)); decor.push(B(4.4, 1.4, .3, '#c9c3b4', 24.2, 1.7, 7.95));
    addCol(20.5, 25.5, 8, 12, .5, 'stage', { h: .5 }); addCol(22.1, 25.5, 7.8, 10.2, 1.0, 'stage', { h: 1.0 }); addCol(19.6, 20.8, 9.8, 11.4, .25, 'stage', { h: .25 }); addCol(19.5, 20.7, 11.1, 12.3, 2.6, 'prop'); addCol(25.3, 26.5, 11.1, 12.3, 2.6, 'prop'); }
  // plush corner: low mound + bins; customer-service desk; hanging sign rods are added after the sign planes
  { at(0, 0, 0); const cx = -22, cz = 14.5; decor.push(B(4.4, .5, 3.4, '#5b6c8c', cx, .25, cz), B(4.5, .05, 3.5, '#43526e', cx, .52, cz)); addCol(cx - 2.2, cx + 2.2, cz - 1.7, cz + 1.7, .55, 'stage', { h: .55 });
    decor.push(B(7, 1.0, .9, '#c9c2ad', -24.5, .5, 24.8), B(7.1, .06, 1.0, '#6b5b45', -24.5, 1.02, 24.8), B(2.4, .08, .5, '#4a4f55', -24.5, 1.15, 24.6)); addCol(-28, -21, 24.35, 25.25, 1.05, 'counter', { h: 1.0 });
    decor.push(B(4, 1.0, 1.0, '#c9c2ad', 24, .5, 18.5), B(4.1, .06, 1.1, '#6b5b45', 24, 1.02, 18.5)); addCol(22, 26, 18, 19, 1.05, 'counter', { h: 1.0 }); }
  // floor-standing steel pallet racking in both receiving rooms
  for (const side of [-1, 1]) { at(0, 0, 0); const cx = side * 21; for (const x of [-4.4, 0, 4.4]) for (const z of [-.5, .5]) decor.push(B(.08, 3.4, .08, '#d8641a', cx + x, 1.7, -29.2 + z * 1.0)); for (const y of [.5, 1.6, 2.7]) { decor.push(B(9, .1, 1.3, '#2a56a5', cx, y, -29.2)); } addCol(cx - 4.5, cx + 4.5, -29.85, -28.55, 3.4, 'shelf'); }
  // hanging aisle signs (planes with atlas UVs, one draw call) + their rods in the decor mesh
  const signG = []; const sign = (cell, x, y, z, ry = 0, w = 2.2) => { for (const back of [0, 1]) { const g = new THREE.PlaneGeometry(w, w * .5); const u0 = (cell % 2) / 2, v1 = 1 - ((cell / 2) | 0) / 4, uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * .5, v1 - .25 + uv.getY(i) * .25); g.rotateY(ry + back * Math.PI).translate(x, y, z + (back ? -.012 : 0)); signG.push(g); } at(0, 0, 0); for (const s of [-.8, .8]) decor.push(B(.025, CEIL - y, .025, '#555a60', x + Math.cos(ry) * s * w / 2, (CEIL + y) / 2, z - Math.sin(ry) * s * w / 2)); };
  for (const [c, x, z, ry] of [[0, -22.5, -15, 0], [1, -22.5, -11, 0], [2, 22.5, -15, 0], [3, 22.5, -11, 0], [4, -4.5, -8, 0], [5, -22, 9, 0], [7, 4.5, -8, 0], [6, -12, 20, 0], [6, -6, 20, 0], [6, 0, 20, 0], [6, 6, 20, 0], [6, 12, 20, 0]]) sign(c, x, 3.6, z, ry);
  const decorG = merge(decor); geos.push(decorG);

  // --- instance lists ---
  const inst = {}; for (const k of Object.keys(KINDS)) inst[k] = []; for (const k of ['bear', 'bunny', 'bin', 'brick', 'cart', 'pallet', 'carton', 'checkout', 'ball']) inst[k] = [];
  const hunterZone = (x, z, r) => x > -6.4 - r && x < 6.4 + r && z < -21.4 + r; const spawnOcc = [];
  const hit = (x0, x1, z0, z1, m = .25) => { for (const o of occ) if (x0 < o[1] + m && x1 > o[0] - m && z0 < o[3] + m && z1 > o[2] - m) return true; for (const o of spawnOcc) if (x0 < o[1] && x1 > o[0] && z0 < o[3] && z1 > o[2]) return true; return false; };
  function place(kind, x, z, ry, o = {}) {
    const K = KINDS[kind]; let w = K.f[0], d = K.f[1]; const h = K.f[2], y = o.y || 0; const rect = RECT_KINDS.has(kind); if (rect) { ry = Math.round(ry / (Math.PI / 2)) * (Math.PI / 2); if (Math.abs(Math.sin(ry)) > .5) [w, d] = [d, w]; } else { w = d = Math.max(w, d); }
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2; if (x0 < -HALF + .15 || x1 > HALF - .15 || z0 < -HALF + .15 || z1 > HALF - .15) return false; if (!o.force && (hit(x0, x1, z0, z1, kind === 'cone' ? .1 : .25) || hunterZone(x, z, Math.max(w, d) / 2))) return false;
    const tl = TINTS[kind], color = new THREE.Color(o.color || tl[(R() * tl.length) | 0]); inst[kind].push({ m: mat4(x, y, z, ry, 1, 1, 1), c: color });
    if (kind !== 'cone') addCol(x0, x1, z0, z1, y + h, kind, { h: K.climb && y + h <= 1.05 ? y + h : undefined }); else occ.push([x0, x1, z0, z1]);
    if (o.spot !== false) propSpots.push({ pos: new THREE.Vector3(x + origin.x, y + oy, z + origin.z), rotY: ry, kind, size: [w, h, d], tint: '#' + color.getHexString() });
    return true; }
  place('bench', 0, -29.3, 0, { force: true, spot: false, color: '#9a6b3a' });
  // cage stock
  inst.pallet.push({ m: mat4(-3.6, 0, -28.6, .2, 1, 1, 1), c: new THREE.Color(0xffffff) }, { m: mat4(3.6, 0, -28.4, -.1, 1, 1, 1), c: new THREE.Color(0xffffff) });
  const CB = (x, y, z, w, h, d, ry, g = .8 + R() * .2) => inst.carton.push({ m: mat4(x, y, z, ry, w, h, d), c: new THREE.Color(g, g * .97, g * .93) });
  function cartons(x, z, nx, nz, layers, ry = 0, spot = true) { const w = .56, d = .42, h = .38, wx = nx * w, wz = nz * d, c = Math.cos(ry), s = Math.sin(ry);
    inst.pallet.push({ m: mat4(x, 0, z, ry, nx * w / 1.2, 1, nz * d / 1.0), c: new THREE.Color(0xffffff) }); for (let l = 0; l < layers; l++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const lx = (i - (nx - 1) / 2) * w, lz = (j - (nz - 1) / 2) * d; CB(x + lx * c + lz * s, .12 + h / 2 + l * h, z - lx * s + lz * c, w * .98, h * .98, d * .98, ry + (R() - .5) * .05); }
    const top = .12 + layers * h, ex = Math.abs(wx * c) + Math.abs(wz * s), ez = Math.abs(wx * s) + Math.abs(wz * c); addCol(x - ex / 2, x + ex / 2, z - ez / 2, z + ez / 2, top, 'crate', { h: top <= 1.05 ? top : undefined }); }
  cartons(-3.9, -27.3, 2, 2, 2, 0); cartons(3.9, -27.5, 2, 2, 3, .1); cartons(-9, -27.5, 3, 2, 3, 0); cartons(-15, -26, 2, 3, 2, 0); cartons(-19, -26.5, 3, 2, 4, 0); cartons(9, -27.5, 3, 2, 3, 0); cartons(15, -25.5, 2, 3, 3, 0); cartons(20, -26, 3, 2, 2, 0.1);
  // plush: piles on the mound + bins + a few seated around the floor (some facing the wall)
  const PL = ['#ffffff', '#e8b8b8', '#b98a5e', '#8e8e96', '#e8d9a8', '#a8c4d4', '#7a5a3a', '#d8a0c0']; const nB = LOW ? 22 : 34, nR = LOW ? 16 : 24;
  for (let i = 0; i < nB + nR; i++) { const bear = i < nB, a = R() * 6.28, rr = Math.sqrt(R()) * 1.9, x = -22 + Math.cos(a) * rr * 1.05, z = 14.5 + Math.sin(a) * rr * .8, y = .55 + (R() < .35 ? .18 : 0); inst[bear ? 'bear' : 'bunny'].push({ m: mat4(x, y, z, R() * 6.28, .95 + R() * .3, .95 + R() * .3, .95 + R() * .3, (R() - .5) * .9, (R() - .5) * .9), c: new THREE.Color(PL[(R() * PL.length) | 0]) }); }
  for (let i = 0; i < (LOW ? 6 : 10); i++) { const x = -27.5 + R() * 55, z = -5 + R() * 28; const bear = R() < .6; if (hit(x - .3, x + .3, z - .3, z + .3, .15) || hunterZone(x, z, .3) || z < -6 && Math.abs(z + 13) < 6) continue; inst[bear ? 'bear' : 'bunny'].push({ m: mat4(x, 0, z, R() < .4 ? 0 : R() * 6.28, 1.1, 1.1, 1.1), c: new THREE.Color(PL[(R() * PL.length) | 0]) }); occ.push([x - .25, x + .25, z - .25, z + .25]); }
  for (const [x, z, ry] of [[-26.3, 10.2, 0], [-24, 10.2, 0], [-26.3, 19, Math.PI], [-18.2, 13, Math.PI / 2], [-18.2, 16.5, Math.PI / 2], [6.5, 5, 0], [-6.5, 14, 0], [0, 12, Math.PI / 2], [-9, 24, 0], [9.5, 19, 0]]) { const sw = Math.abs(Math.sin(ry)) > .5; inst.bin.push({ m: mat4(x, 0, z, ry, 1, 1, 1), c: new THREE.Color(0xffffff) }); addCol(sw ? x - .4 : x - .7, sw ? x + .4 : x + .7, sw ? z - .7 : z - .4, sw ? z + .7 : z + .4, .93, 'crate', { h: .93 }); }
  // ball pit balls
  { const BC = ['#b53a32', '#2f6bb0', '#3f8f4a', '#d6a62a', '#e0832a', '#7a4a9a', '#e8e4d8']; const nBall = LOW ? 380 : 700; for (let i = 0; i < nBall; i++) { const x = -26.7 + R() * 7.4, z = -2.7 + R() * 7.4, y = .3 + R() * .17; inst.ball.push({ m: mat4(x, y, z, 0, .085, .085, .085), c: new THREE.Color(BC[(R() * BC.length) | 0]) }); } }
  // bricks stack (x 9..13, z 12..14) + loose bricks
  { const BC = ['#b53a32', '#2f6bb0', '#d6a62a', '#3f8f4a', '#e8e4d8']; const put = (x, y, z, ry, c) => inst.brick.push({ m: mat4(x, y, z, ry, 1, 1, 1), c: new THREE.Color(c) }); put(10.2, 0, 12.6, 0, BC[0]); put(11.4, 0, 12.6, 0, BC[1]); put(12.6, 0, 12.6, 0, BC[2]); put(11.0, 0, 13.35, 0, BC[3]); put(12.2, 0, 13.35, 0, BC[0]); put(10.8, .6, 12.6, 0, BC[4]); put(12.0, .6, 12.6, 0, BC[1]);
    addCol(9.6, 13.2, 12.3, 12.9, .6, 'crate', { h: .6 }); addCol(10.4, 12.8, 13.05, 13.65, .6, 'crate', { h: .6 }); addCol(10.2, 12.6, 12.3, 12.9, 1.2, 'crate'); for (const [x, z, ry] of [[15.3, 14.8, .6], [8.6, 15.8, 1.9], [16.2, 12.3, 0]]) { put(x, 0, z, ry, BC[(R() * 5) | 0]); addCol(x - .5, x + .5, z - .5, z + .5, .6, 'crate', { h: .6 }); } }
  // checkout lanes + shopping carts
  for (const x of [-12, -6, 0, 6, 12]) { inst.checkout.push({ m: mat4(x, 0, 23.5, 0, 1, 1, 1), c: new THREE.Color(0xffffff) }); addCol(x - .9, x + .95, 21.3, 25.5, .95, 'counter', { h: .95 }); }
  for (const [x, z, ry, tip] of [[-14, 19, .3, 0], [-3, 18, 2.1, 0], [5, 17, -.4, 0], [16, 22, 1.2, 0], [-18, 21, 0, 0], [3.5, 12, 1.7, 0], [-9, 4, 2.6, 1], [24, 24, .4, 0]].slice(0, LOW ? 5 : 8)) { inst.cart.push({ m: mat4(x, tip ? .3 : 0, z, ry, 1, 1, 1, 0, tip ? 1.2 : 0), c: new THREE.Color(0xffffff) }); const r = .55; if (!tip) addCol(x - r, x + r, z - r, z + r, .9, 'crate', { h: .9 }); else addCol(x - .6, x + .6, z - .6, z + .6, .9, 'crate', { h: .9 }); }
  // spawns first (keeps scatter off them)
  const HS = [[-22, -19.5], [-12, -19.5], [12, -19.5], [22, -19.5], [-20, -15], [20, -11], [-14, -6.5], [14, -6.5], [0, -14], [-7, 6], [7, 9], [-10, 17]];
  for (const [x, z] of HS) spawnOcc.push([x - 1, x + 1, z - 1, z + 1]);
  // --- hideable props: realistic store fittings ---
  const mult = LOW ? .7 : 1, N = n => Math.round(n * mult);
  const scatter = (kind, count, region) => { let ok = 0; for (let t = 0; t < count * 40 && ok < count; t++) { const [a, b, c, d] = region || [-28, 28, -28, 28]; if (place(kind, a + R() * (b - a), c + R() * (d - c), R() * Math.PI * 2)) ok++; } };
  const wallHug = (kind, count) => { const K = KINDS[kind]; let ok = 0; for (let t = 0; t < count * 40 && ok < count; t++) { const side = (R() * 4) | 0, along = (R() - .5) * 54, d = K.f[1] / 2 + .05; let x, z, ry; if (side === 0) { x = along; z = -HALF + d; ry = 0; } else if (side === 1) { x = along; z = HALF - d; ry = Math.PI; } else if (side === 2) { x = -HALF + d; z = along; ry = Math.PI / 2; } else { x = HALF - d; z = along; ry = -Math.PI / 2; } if (place(kind, x, z, ry)) ok++; } };
  wallHug('bench', N(3)); wallHug('hydrant', N(3)); wallHug('trash', N(4)); wallHug('barrel', N(4)); wallHug('crate', N(3)); wallHug('mailbox', N(2));
  scatter('barrel', N(10)); scatter('crate', N(13)); scatter('cone', N(18)); scatter('trash', N(8)); scatter('mailbox', N(2), [-14, 14, 10, 28]); scatter('bench', N(3), [-14, 14, -6, 20]); scatter('hydrant', N(1)); scatter('tires', N(9));
  // gate
  const gGeo = gateGeo(); geos.push(gGeo); const gate = new THREE.Mesh(gGeo, mVC); gate.position.set(0, 0, GZ); gate.name = 'hunter-gate'; group.add(gate); meshes.push(gate);
  const gateCollider = addCol(-GW, GW, GZ - .2, GZ + .2, 3.6, 'gate', { gate: true });

  // --- build the meshes ---
  const mk = (geo, mat, list, name) => { if (!list.length) return null; const im = new THREE.InstancedMesh(geo, mat, list.length); im.name = name; for (let i = 0; i < list.length; i++) { const e = list[i]; im.setMatrixAt(i, e.m || e); if (e.c) im.setColorAt(i, e.c); } im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.computeBoundingBox && im.computeBoundingBox(); group.add(im); meshes.push(im); return im; };
  mk(unit, mBody, bodies, 'walls'); for (const k of Object.keys(panels)) mk(plane, faceMats[k], panels[k], 'panel-' + k);
  for (const k of Object.keys(KINDS)) { if (!inst[k].length) continue; const g = KINDS[k].geo(); geos.push(g); mk(g, mVC, inst[k], 'prop-' + k); }
  const MODEL = { bear: bearGeo, bunny: bunnyGeo, bin: binGeo, brick: brickGeo, cart: cartGeo, pallet: palletGeo, checkout: checkoutGeo }; for (const k of Object.keys(MODEL)) { at(0, 0, 0); const g = MODEL[k](); geos.push(g); mk(g, mVC, inst[k], 'deco-' + k); }
  at(0, 0, 0); { const g = railsGeo(); geos.push(g); mk(g, mVC, trim, 'gondola-trim'); }
  mk(unit, mCarton, inst.carton, 'cartons');
  { const bg = new THREE.SphereGeometry(1, 6, 4); geos.push(bg); mk(bg, mBall, inst.ball, 'ball-pit'); }
  { const dm = new THREE.Mesh(decorG, mVC); dm.name = 'decor'; group.add(dm); meshes.push(dm); }
  if (signG.length) { const sg = mergeGeometries(signG, false); for (const g of signG) g.dispose(); geos.push(sg); const sm = new THREE.Mesh(sg, L(0xffffff, { map: tex.signs })); sm.name = 'aisle-signs'; group.add(sm); meshes.push(sm); }
  // floor + wear decal (not raycastable: eyedropper reads floor + decal together), ceiling (faces down only), fluorescent fixtures, shop sign, ground
  const floorG = new THREE.PlaneGeometry(2 * HALF, 2 * HALF).rotateX(-Math.PI / 2); geos.push(floorG); const floor = new THREE.Mesh(floorG, L(0xffffff, { map: tex.floor })); floor.name = 'floor'; floor.position.y = .004; group.add(floor); meshes.push(floor);
  const decal = new THREE.Mesh(floorG, L(0xffffff, { map: tex.floorDecal, transparent: true, depthWrite: false })); decal.name = 'floor-decal'; decal.position.y = .007; decal.raycast = () => { }; decal.renderOrder = 1; group.add(decal); meshes.push(decal);
  const ceilG = new THREE.PlaneGeometry(2 * HALF + 1, 2 * HALF + 1).rotateX(Math.PI / 2); geos.push(ceilG); const ceiling = new THREE.Mesh(ceilG, new THREE.MeshBasicMaterial({ map: tex.ceiling, color: 0xb8b8b0 })); mats.push(ceiling.material); ceiling.name = 'ceiling'; ceiling.position.y = CEIL; group.add(ceiling); meshes.push(ceiling);
  { const fl = []; for (let x = -27; x <= 27; x += 6) for (let z = -27; z <= 27; z += 6) { if (R() < .06) continue; const dead = R() < .22; fl.push({ m: mat4(x, CEIL - .05, z, 0, 1, 1, 1), c: dead ? new THREE.Color('#3a3a3a') : new THREE.Color(R() < .3 ? '#ffe9b8' : '#ffffff') }); }
    at(0, 0, 0); const g = mergeGeometries([paint(new THREE.BoxGeometry(1.3, .06, .34), '#6a6d70', true), paint(new THREE.BoxGeometry(1.15, .03, .09).translate(0, -.04, -.08), '#fffbe6', true), paint(new THREE.BoxGeometry(1.15, .03, .09).translate(0, -.04, .08), '#fffbe6', true)], false); g.computeBoundingSphere(); geos.push(g); const fm = new THREE.MeshBasicMaterial({ vertexColors: true }); mats.push(fm); mk(g, fm, fl, 'fluorescents'); }
  const outG = new THREE.PlaneGeometry(220, 220).rotateX(-Math.PI / 2); geos.push(outG); const out = new THREE.Mesh(outG, L(0x2a2c32)); out.position.y = -.03; out.name = 'ground'; group.add(out); meshes.push(out);
  const banG = new THREE.PlaneGeometry(12, 3); geos.push(banG); const banM = new THREE.MeshBasicMaterial({ map: tex.banner, color: 0xd8d8d8 }); mats.push(banM); const b1 = new THREE.Mesh(banG, banM); b1.position.set(0, 3.6, HALF - .03); b1.rotation.y = Math.PI; b1.name = 'shop-sign'; group.add(b1); meshes.push(b1);

  const hunterSpawn = new THREE.Vector3(origin.x, oy, origin.z - 26.2); const hiderSpawns = HS.map(([x, z]) => new THREE.Vector3(origin.x + x, oy, origin.z + z));
  if (scene) scene.add(group);

  let raf = 0, gateOpen = false; const raf_ = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null; const caf_ = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null;
  function slide(to) { if (raf && caf_) caf_(raf); const from = gate.position.y, t0 = performance.now(); const step = () => { const k = Math.min(1, (performance.now() - t0) / 600); gate.position.y = from + (to - from) * k; if (k < 1 && raf_) raf = raf_(step); else { raf = 0; gate.visible = to < 1; } }; gate.visible = true; if (raf_) raf = raf_(step); else { gate.position.y = to; gate.visible = to < 1; } }
  function openGate() { if (gateOpen) return; gateOpen = true; gateCollider.active = false; slide(3.6); }
  function closeGate() { gateOpen = false; gateCollider.active = true; slide(0); }

  const _c = new THREE.Color(), _t = new THREE.Color();
  const pix = (map, u, v) => { const im = map.image; u = u * map.repeat.x + map.offset.x; v = v * map.repeat.y + map.offset.y; u -= Math.floor(u); v -= Math.floor(v); const px = Math.min(im.width - 1, Math.max(0, Math.floor(u * im.width))), py = Math.min(im.height - 1, Math.max(0, Math.floor((1 - v) * im.height))); const d = im.getContext('2d').getImageData(px, py, 1, 1).data; return d; };
  function sampleColorAt(h) {
    const out = new THREE.Color(1, 1, 1); if (!h || !h.object) return out; const o = h.object, mat = Array.isArray(o.material) ? o.material[(h.face && h.face.materialIndex) || 0] : o.material; if (!mat) return out;
    const map = mat.map, im = map && map.image;
    if (map && h.uv && im && typeof im.getContext === 'function' && im.width > 1) { try { const d = pix(map, h.uv.x, h.uv.y); _t.setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace);
      if (o.name === 'floor' && h.point) { const lx = h.point.x - origin.x, lz = h.point.z - origin.z, dd = pix(tex.floorDecal, (lx + HALF) / (2 * HALF), 1 - (lz + HALF) / (2 * HALF)), a = dd[3] / 255; if (a > 0) { _c.setRGB(dd[0] / 255, dd[1] / 255, dd[2] / 255, THREE.SRGBColorSpace); _t.lerp(_c, a); } }
      out.multiply(_t); } catch (e) { /* tainted / dropped canvas: fall back to the base colour */ } }
    if (mat.color) out.multiply(mat.color);
    if (mat.vertexColors && h.face && o.geometry && o.geometry.attributes.color) { const ca = o.geometry.attributes.color; _c.setRGB(ca.getX(h.face.a), ca.getY(h.face.a), ca.getZ(h.face.a)); out.multiply(_c); }
    if (o.isInstancedMesh && o.instanceColor && h.instanceId != null) { _c.fromBufferAttribute(o.instanceColor, h.instanceId); out.multiply(_c); }
    return out; }

  let tris = 0; for (const m of meshes) { const g = m.geometry, n = g.index ? g.index.count / 3 : g.attributes.position.count / 3; tris += n * (m.isInstancedMesh ? m.count : 1); }
  const stats = { drawCalls: meshes.length, triangles: Math.round(tris), props: propSpots.length, colliders: colliders.length, textures: Object.keys(tex).length, textureMB: Math.round(T.bytes / 1048576 * 10) / 10 };
  let dead = false;
  function dispose() { if (dead) return; dead = true; if (raf && caf_) caf_(raf); raf = 0; try { if (group.parent) group.parent.remove(group); } catch (e) { /* gl */ } for (const m of meshes) { try { m.dispose && m.dispose(); } catch (e) { /* gl */ } } for (const g of geos) { try { g.dispose(); } catch (e) { /* gl */ } } for (const m of mats) { try { m.dispose(); } catch (e) { /* gl */ } } T.dispose(); group.clear(); colliders.length = 0; propSpots.length = 0; }
  return { group, colliders, propSpots, hunterSpawn, hiderSpawns, hunterGate: gate, gateCollider, openGate, closeGate, sampleColorAt, ceiling, bounds: { min: new THREE.Vector3(origin.x - HALF, oy, origin.z - HALF), max: new THREE.Vector3(origin.x + HALF, oy + CEIL, origin.z + HALF) }, center: origin.clone(), stats, dispose };
}
