// Team Deathmatch map kit - shared builders for the four original TDM maps (Ghost Block, Crossfire Mall, Dockyard, Overgrown Station). Lone Keem Studios.
//
// Every map is built with createKit(): all geometry goes into a handful of MERGED meshes, one per material ("bucket"), so a whole map is ~15-25 draw calls.
// Geometry is vertex-coloured (tints + fake ground AO) and textured with world-space UVs (no stretching). Canvas textures are generated once and never
// redrawn (no keepCpu, so the town's dropCpuTextures may free the canvases). NO lights are created - the host's hemisphere + directional light do it all.
// Colliders follow the town collision grid (src/mp/town/map.js Colliders):  col.add(c.x0, c.x1, c.z0, c.z1, c.tag, true, c.h)
//   no h  = full-height wall, always solid (walls, fences, tall vehicles, poles)
//   h     = top height of something you can stand on (steps <= .3 apart walk up, <= 1.75 m mantle/vault, taller = wall from below but walkable on top)
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeTdmTextures, makeSignAtlas } from './textures.js';

export const TDM_HALF = 32;
/** Same rise/run K.stairs uses, so a landing can be placed on the last step. */
export function stairRun(y1, rise = .24, run = .42) { const n = Math.ceil(y1 / rise); return { n, rise: y1 / n, run, len: n * run }; }
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const TILE = { asphalt: 7, concrete: 3, plaster: 3, brick: 2.4, siding: 2.4, roof: 2.6, grass: 5, dirt: 4, metal: 2.6, tile: 2.4, wood: 2.2, chain: 1.6, water: 9 };
const FACE_UV = new Set(['window', 'sign']);

/** Gable prism (ridge along local x at height rise, eaves at z = +-d/2, y = 0), non-indexed with flat normals and face UVs. */
function prismGeo(w, d, rise) { const a = w / 2, b = d / 2; const P = [
  [-a, 0, -b], [-a, 0, b], [-a, rise, 0], [a, 0, b], [a, 0, -b], [a, rise, 0], // gable ends
  [-a, 0, b], [a, 0, b], [a, rise, 0], [-a, 0, b], [a, rise, 0], [-a, rise, 0], // +z slope
  [a, 0, -b], [-a, 0, -b], [-a, rise, 0], [a, 0, -b], [-a, rise, 0], [a, rise, 0]]; // -z slope
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length * 2).fill(0), 2)); g.computeVertexNormals(); return g; }

/**
 * createKit(scene, { origin, quality, seed, signs })
 *   quality 'low' => K.LOW true (maps skip decoration), 256 px textures. 'auto' / 'high' => full detail.
 *   signs   [{ text, sub, bg, fg, ... }] up to 8 - this map's sign atlas (original names only).
 */
export function createKit(scene, { origin = new THREE.Vector3(), quality = 'auto', seed = 1, signs = [], half = TDM_HALF, name = 'tdm-map' } = {}) {
  const LOW = quality === 'low'; const R = rng(seed); const ox = origin.x, oy = origin.y, oz = origin.z;
  const buckets = new Map(); let layer = null; const layerBounds = {}; const colliders = [];
  const group = new THREE.Group(); group.name = name; group.position.copy(origin);
  const K = { LOW, R, half, origin, group, colliders };
  const atlas = signs.length ? makeSignAtlas(signs, LOW ? 'low' : 'high') : null;

  // ---------- geometry ----------
  function put(mat, g, color, { ao = true, uv = null } = {}) {
    if (g.index) { const n = g.toNonIndexed(); g.dispose(); g = n; }
    const pos = g.attributes.position, nor = g.attributes.normal, n = pos.count;
    if (!FACE_UV.has(mat) && !uv) { const t = TILE[mat] || 2, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
        if (Math.abs(ny) > .7) { a[i * 2] = x / t; a[i * 2 + 1] = z / t; } else { const l = Math.hypot(nx, nz) || 1; a[i * 2] = (x * -nz / l + z * nx / l) / t; a[i * 2 + 1] = y / t; } } g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); }
    else if (uv) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, uv[0] + a.getX(i) * (uv[2] - uv[0]), uv[1] + a.getY(i) * (uv[3] - uv[1])); }
    const c = new THREE.Color(color), col = new Float32Array(n * 3); let y0 = Infinity, y1 = -Infinity; for (let i = 0; i < n; i++) { const y = pos.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const doAO = ao && y0 < .2 && y1 - y0 > .5;
    for (let i = 0; i < n; i++) { let k = 1; if (doAO) { const y = pos.getY(i); k = y < y0 + .06 ? .55 : y < y0 + 1 ? .8 + .2 * (y - y0) : 1; } col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const key = layer == null ? mat : mat + '#' + layer; (buckets.get(key) || buckets.set(key, { mat, layer, list: [] }).get(key)).list.push(g); return g; }
  K.put = put;
  /** box: centre (cx, cz), bottom y0, size w (x) h d (z); ry turns it, rx/rz tilt it about its own centre */
  K.box = (mat, cx, y0, cz, w, h, d, color, ry = 0, rx = 0, rz = 0, o) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(cx, y0 + h / 2, cz); return put(mat, g, color, o); };
  K.bx = (mat, x0, x1, y0, y1, z0, z1, color, o) => K.box(mat, (x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, color, 0, 0, 0, o);
  K.cyl = (mat, r0, r1, h, cx, y0, cz, color, seg = 10, o) => put(mat, new THREE.CylinderGeometry(r0, r1, h, seg).translate(cx, y0 + h / 2, cz), color, o);
  /** horizontal cylinder along local x (then ry), centred at (cx, cy, cz) */
  K.cylH = (mat, r, len, cx, cy, cz, color, ry = 0, seg = 10, o) => put(mat, new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2).rotateY(ry).translate(cx, cy, cz), color, o);
  K.ball = (mat, r, cx, cy, cz, color, sx = 1, sy = 1, sz = 1, o) => put(mat, new THREE.IcosahedronGeometry(r, 1).scale(sx, sy, sz).translate(cx, cy, cz), color, o);
  K.cone = (mat, r, h, cx, y0, cz, color, seg = 7, o) => put(mat, new THREE.ConeGeometry(r, h, seg).translate(cx, y0 + h / 2, cz), color, o);
  K.prism = (mat, cx, y0, cz, w, d, rise, color, ry = 0) => { const g = prismGeo(w, d, rise); if (ry) g.rotateY(ry); g.translate(cx, y0, cz); return put(mat, g, color, { ao: false }); };
  /** sign: atlas cell i on a plane facing local +z (turned by ry), centred at (cx, cy, cz); dark backing board behind it */
  K.sign = (i, cx, cy, cz, w, h, ry = 0, tint = '#ffffff', back = '#2a2a2e') => { if (!atlas) return; const g = new THREE.PlaneGeometry(w, h); g.rotateY(ry); g.translate(cx + Math.sin(ry) * .06, cy, cz + Math.cos(ry) * .06); put('sign', g, tint, { ao: false, uv: atlas.cell(i) }); K.box('vc', cx, cy - h / 2 - .05, cz, w + .16, h + .1, .1, back, ry, 0, 0, { ao: false }); };
  /** window pane (face UV) on a wall: protrudes both faces of a wall of thickness th; axis 'x' = wall runs along x */
  K.win = (cx, cy, cz, w, h, axis, th = .26, frame = '#ece6da', lit = '#ffffff') => { const W = axis === 'x' ? w : th + .06, D = axis === 'x' ? th + .06 : w; K.box('window', cx, cy - h / 2, cz, W, h, D, lit, 0, 0, 0, { ao: false });
    const fw = axis === 'x' ? w + .2 : th + .1, fd = axis === 'x' ? th + .1 : w + .2; K.box('vc', cx, cy - h / 2 - .1, cz, fw, .1, fd, frame, 0, 0, 0, { ao: false }); K.box('vc', cx, cy + h / 2, cz, fw, .08, fd, frame, 0, 0, 0, { ao: false }); };
  K.layer = (id, x0, x1, z0, z1) => { layer = id; if (id != null) layerBounds[id] = { x0: x0 + ox, x1: x1 + ox, z0: z0 + oz, z1: z1 + oz }; };

  // ---------- colliders (local in, world out) ----------
  function addCol(x0, x1, z0, z1, top, tag, h) { const c = { min: new THREE.Vector3(x0 + ox, oy, z0 + oz), max: new THREE.Vector3(x1 + ox, oy + top, z1 + oz), x0: x0 + ox, x1: x1 + ox, z0: z0 + oz, z1: z1 + oz, top, tag, active: true }; if (h != null) c.h = h; colliders.push(c); return c; }
  K.wall = (x0, x1, z0, z1, top = 3, tag = 'wall') => addCol(Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1), top, tag);
  K.climb = (x0, x1, z0, z1, top, tag = 'low') => addCol(Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1), top, tag, top);
  /** rotated footprint (len along local x, wid along z) as a chain of small boxes, so a turned car does not block a big empty square */
  K.colR = (cx, cz, len, wid, ry, top, tag = 'prop', climb = true) => { const ca = Math.cos(ry), sa = Math.sin(ry); const n = Math.max(1, Math.round(len / Math.max(.8, wid * .9))), sl = len / n;
    for (let i = 0; i < n; i++) { const u = -len / 2 + sl * (i + .5), x = cx + ca * u, z = cz - sa * u; const hx = (Math.abs(ca) * sl + Math.abs(sa) * wid) / 2, hz = (Math.abs(sa) * sl + Math.abs(ca) * wid) / 2; const s = Math.abs(ca * sa) > .05 ? .92 : 1;
      addCol(x - hx * s, x + hx * s, z - hz * s, z + hz * s, top, tag, climb ? top : undefined); } };

  // ---------- composite props (vertex coloured unless noted) ----------
  const dark = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
  K.dark = dark;
  K.wheel = (cx, cy, cz, ry, r = .34, w = .24) => { K.cylH('vc', r, w, cx, cy, cz, '#1b1b1d', ry + Math.PI / 2, 10); K.cylH('vc', r * .55, w + .02, cx, cy, cz, '#77787c', ry + Math.PI / 2, 8); };
  /** car, length along local x. o: { burnt, rust, overgrown, col } */
  K.car = (x, z, ry, color = '#7a8a99', o = {}) => { const c = o.burnt ? '#3b322c' : color, ca = Math.cos(ry), sa = Math.sin(ry), at = (u, w) => [x + ca * u + sa * w, z - sa * u + ca * w];
    K.box('vc', x, .28, z, 4.2, .62, 1.8, c, ry); const [hx, hz] = at(-.25, 0); K.box('vc', hx, .9, hz, 2.2, .5, 1.62, o.burnt ? '#141414' : '#26303a', ry); K.box('vc', hx, 1.4, hz, 2.0, .07, 1.56, c, ry);
    for (const s of [-1, 1]) for (const u of [-1.35, 1.35]) { const [wx, wz] = at(u, s * .82); if (!(o.burnt && u > 0 && s > 0)) K.wheel(wx, .34, wz, ry); }
    { const [fx, fz] = at(2.11, 0); K.box('vc', fx, .45, fz, .04, .18, 1.5, o.burnt ? '#222' : '#e8e2c8', ry); const [bx, bz] = at(-2.11, 0); K.box('vc', bx, .5, bz, .04, .14, 1.5, o.burnt ? '#222' : '#8a1c1c', ry); }
    if (o.rust || o.burnt) for (let i = 0; i < 3; i++) { const [px, pz] = at((R() - .5) * 3, (R() < .5 ? -1 : 1) * .91); K.box('vc', px, .35 + R() * .3, pz, .5 + R() * .6, .2 + R() * .2, .03, '#5b3a22', ry); }
    if (o.overgrown) { for (let i = 0; i < 4; i++) { const [px, pz] = at((R() - .5) * 3.4, (R() - .5) * 1.4); K.ball('vc', .35 + R() * .3, px, .95 + R() * .45, pz, R() < .5 ? '#4f6b2f' : '#3d5a28', 1.2, .6, 1.1); } }
    if (o.col !== false) K.colR(x, z, 4.3, 1.9, ry, 1.25, 'car', true); };
  K.bus = (x, z, ry, o = {}) => { const c = o.burnt ? '#40342b' : (o.color || '#d39a1c'), ca = Math.cos(ry), sa = Math.sin(ry), at = (u, w) => [x + ca * u + sa * w, z - sa * u + ca * w];
    K.box('vc', x, .45, z, 11, 1.25, 2.5, c, ry); K.box('vc', x, 1.7, z, 11, .75, 2.54, o.burnt ? '#121212' : '#202a33', ry); K.box('vc', x, 2.45, z, 11, .45, 2.5, c, ry); K.box('vc', x, 2.9, z, 10.6, .08, 2.3, o.burnt ? '#2c2622' : '#e8e3d6', ry);
    K.box('vc', x, 1.05, z, 11.04, .08, 2.56, '#1a1a1a', ry); K.box('vc', x, 1.45, z, 11.04, .06, 2.56, '#1a1a1a', ry);
    for (let i = -4; i <= 4; i++) { const [px, pz] = at(i * 1.18, 0); K.box('vc', px, 1.7, pz, .1, .75, 2.58, c, ry); }
    for (const s of [-1, 1]) for (const u of [-3.6, 3.4]) { const [wx, wz] = at(u, s * 1.1); K.wheel(wx, .48, wz, ry, .48, .32); }
    { const [fx, fz] = at(5.52, 0); K.box('vc', fx, .7, fz, .06, .3, 2.2, '#222', ry); }
    if (o.burnt || o.rust) for (let i = 0; i < 6; i++) { const [px, pz] = at((R() - .5) * 9.5, (R() < .5 ? -1 : 1) * 1.26); K.box('vc', px, .5 + R() * .8, pz, .6 + R(), .3 + R() * .4, .04, '#4a2e1c', ry); }
    if (o.col !== false) K.colR(x, z, 11.1, 2.6, ry, 2.95, 'bus', true); };
  /** box truck: cab at +x, cargo box behind */
  K.truck = (x, z, ry, color = '#c9c4b8', o = {}) => { const ca = Math.cos(ry), sa = Math.sin(ry), at = (u, w) => [x + ca * u + sa * w, z - sa * u + ca * w]; const cab = o.cab || '#2f5d8a';
    { const [px, pz] = at(-1.0, 0); K.box('metal', px, .75, pz, 5.0, 2.65, 2.4, color, ry); K.box('vc', px, .55, pz, 5.1, .22, 2.3, '#2a2a2a', ry); if (o.text != null) K.sign(o.text, ...(() => { const [sx, sz] = at(-1.0, 1.215); return [sx, 2.1, sz]; })(), 3.2, 1.2, ry, '#ffffff'); }
    { const [px, pz] = at(2.6, 0); K.box('vc', px, .55, pz, 2.1, 1.25, 2.3, cab, ry); K.box('vc', px - ca * .15, 1.8, pz + sa * .15, 1.7, .7, 2.2, '#1f2830', ry); K.box('vc', px - ca * .2, 2.48, pz + sa * .2, 1.6, .1, 2.2, cab, ry); }
    for (const s of [-1, 1]) for (const u of [-2.6, -1.4, 2.9]) { const [wx, wz] = at(u, s * 1.05); K.wheel(wx, .45, wz, ry, .45, .3); }
    if (o.col !== false) { K.colR(...at(-1.0, 0), 5.1, 2.45, ry, 3.4, 'truck', true); K.colR(...at(2.6, 0), 2.2, 2.35, ry, 2.55, 'truck', true); } };
  K.barrier = (x, z, ry, color = '#c9c6bd', stripe = '#c62828') => { K.box('vc', x, 0, z, 2, .3, .62, color, ry); K.box('vc', x, .3, z, 2, .55, .3, color, ry); const ca = Math.cos(ry), sa = Math.sin(ry); K.box('vc', x, .62, z, 2.02, .12, .32, stripe, ry, 0, 0, { ao: false }); K.colR(x, z, 2.05, .66, ry, .88, 'barrier', true); };
  K.crate = (x, z, s = 1.1, ry = 0, y0 = 0, color = '#b48a58', col = true) => { K.box('wood', x, y0, z, s, s, s, color, ry); for (const e of [-1, 1]) { const ca = Math.cos(ry), sa = Math.sin(ry); K.box('vc', x + ca * e * s * .47, y0 + .02, z - sa * e * s * .47, .1, s - .04, s + .02, dark(color, .55), ry); } if (col) K.colR(x, z, s, s, ry, y0 + s, 'crate', true); };
  K.barrel = (x, z, color = '#2f6a3a', y0 = 0, col = true) => { K.cyl('vc', .36, .36, .92, x, y0, z, color, 12); for (const y of [.22, .68]) K.cyl('vc', .375, .375, .06, x, y0 + y, z, dark(color, .7), 12, { ao: false }); K.cyl('vc', .33, .33, .02, x, y0 + .92, z, dark(color, .8), 12, { ao: false }); if (col) K.climb(x - .37, x + .37, z - .37, z + .37, y0 + .94, 'barrel'); };
  K.tires = (x, z, n = 3) => { for (let i = 0; i < n; i++) K.cyl('vc', .44, .44, .22, x + (R() - .5) * .08, i * .22, z + (R() - .5) * .08, '#1c1c1c', 12, { ao: false }); K.climb(x - .45, x + .45, z - .45, z + .45, n * .22, 'tires'); };
  K.pallets = (x, z, n = 4, ry = 0) => { for (let i = 0; i < n; i++) { K.box('wood', x, i * .15, z, 1.2, .12, 1.0, '#a07a50', ry + (R() - .5) * .1, 0, 0, { ao: false }); } K.colR(x, z, 1.25, 1.05, ry, n * .15, 'pallets', true); };
  K.dumpster = (x, z, ry, color = '#2e6b45') => { K.box('metal', x, .15, z, 2.3, 1.15, 1.25, color, ry); K.box('vc', x, 1.3, z, 2.36, .08, 1.3, dark(color, .7), ry, .12); K.box('vc', x, 0, z, 2.1, .15, 1.0, '#222', ry); K.colR(x, z, 2.4, 1.35, ry, 1.4, 'dumpster', true); };
  /** street lamp: head glows (MeshBasic, readable at night). dir = which way the arm points (ry) */
  K.lamp = (x, z, ry = 0, h = 5.6, on = true) => { K.cyl('vc', .07, .1, h, x, 0, z, '#3d4247', 8); const ca = Math.cos(ry), sa = Math.sin(ry); K.box('vc', x + ca * .6, h - .1, z - sa * .6, 1.3, .08, .08, '#3d4247', ry, 0, 0, { ao: false }); K.box('vc', x + ca * 1.2, h - .25, z - sa * 1.2, .55, .18, .3, '#2b2f33', ry, 0, 0, { ao: false }); if (on) K.box('glow', x + ca * 1.2, h - .3, z - sa * 1.2, .45, .05, .22, '#ffe2a6', ry, 0, 0, { ao: false }); K.wall(x - .15, x + .15, z - .15, z + .15, h, 'pole'); };
  K.pole = (x, z, h = 8) => { K.cyl('vc', .12, .15, h, x, 0, z, '#5a4632', 7); K.box('vc', x, h - .8, z, 2.0, .12, .12, '#4d3b2a', 0, 0, 0, { ao: false }); for (const s of [-.8, 0, .8]) K.cyl('vc', .05, .05, .16, x + s, h - .68, z, '#d8d2c0', 6, { ao: false }); K.wall(x - .17, x + .17, z - .17, z + .17, h, 'pole'); };
  K.tree = (x, z, s = 1, kind = 'leafy') => { const trunk = kind === 'pine' ? '#4a3626' : '#5a4330'; K.cyl('vc', .16 * s, .26 * s, (kind === 'dead' ? 4.5 : 2.6) * s, x, 0, z, trunk, 7);
    if (kind === 'dead') { for (let i = 0; i < 4; i++) { const a = R() * 6.28, L = (1.2 + R()) * s; K.box('vc', x + Math.cos(a) * L * .4, (2.6 + R() * 1.4) * s, z + Math.sin(a) * L * .4, .09 * s, L, .09 * s, trunk, -a, 0, .8, { ao: false }); } }
    else if (kind === 'pine') { for (let i = 0; i < 3; i++) K.cone('vc', (1.9 - i * .5) * s, 2.2 * s, x, (1.6 + i * 1.25) * s, z, i % 2 ? '#2f4a2c' : '#36522f', 8, { ao: false }); }
    else { const greens = ['#4a6a2e', '#56763a', '#3f5e29', '#61803f']; for (let i = 0; i < 4; i++) K.ball('vc', (1.0 + R() * .6) * s, x + (R() - .5) * 1.4 * s, (2.8 + R() * 1.3) * s, z + (R() - .5) * 1.4 * s, greens[i], 1, .85, 1, { ao: false }); }
    const t = .3 * s; K.wall(x - t, x + t, z - t, z + t, 4 * s, 'tree'); };
  K.bush = (x, z, s = 1, col = true) => { const g = ['#45632c', '#3b5726', '#527236']; for (let i = 0; i < 3; i++) K.ball('vc', (.5 + R() * .3) * s, x + (R() - .5) * .9 * s, (.35 + R() * .2) * s, z + (R() - .5) * .9 * s, g[i], 1.2, .8, 1.2, { ao: false }); if (col) K.climb(x - .7 * s, x + .7 * s, z - .7 * s, z + .7 * s, .9 * s, 'bush'); };
  K.weeds = (x, z, n = 6, r = 1.2) => { if (LOW) n = Math.ceil(n / 2); for (let i = 0; i < n; i++) K.cone('vc', .12 + R() * .12, .35 + R() * .5, x + (R() - .5) * r * 2, 0, z + (R() - .5) * r * 2, R() < .5 ? '#5f7a34' : '#7a8a3c', 5, { ao: false }); };
  K.rubble = (x, z, r = 1.2, n = 7, color = '#8c8780') => { for (let i = 0; i < n; i++) { const s = .15 + R() * .35; K.box('vc', x + (R() - .5) * r * 2, -s * .3, z + (R() - .5) * r * 2, s * 1.4, s, s, dark(color, .7 + R() * .4), R() * 3, R() * .5, R() * .5, { ao: false }); } };
  /** wooden picket fence on an axis-aligned line, vaultable (h 1.05) */
  K.picket = (x0, z0, x1, z1, color = '#e4ded0') => { const ax = Math.abs(z1 - z0) < 1e-6, L = ax ? Math.abs(x1 - x0) : Math.abs(z1 - z0), lo = ax ? Math.min(x0, x1) : Math.min(z0, z1); const n = Math.max(2, Math.round(L / (LOW ? .28 : .17)));
    for (let i = 0; i < n; i++) { const t = lo + (i + .5) * L / n, tilt = (R() - .5) * .08; if (ax) K.box('vc', t, 0, z0, .09, .95 + (i % 2) * .05, .04, color, 0, 0, tilt, { ao: false }); else K.box('vc', x0, 0, t, .04, .95 + (i % 2) * .05, .09, color, 0, tilt, 0, { ao: false }); }
    for (const y of [.25, .75]) { if (ax) K.box('vc', lo + L / 2, y, z0 - .04, L, .08, .04, dark(color, .8), 0, 0, 0, { ao: false }); else K.box('vc', x0 - .04, y, lo + L / 2, .04, .08, L, dark(color, .8), 0, 0, 0, { ao: false }); }
    if (ax) K.climb(lo, lo + L, z0 - .12, z0 + .12, 1.05, 'fence'); else K.climb(x0 - .12, x0 + .12, lo, lo + L, 1.05, 'fence'); };
  /** chain-link fence (alpha-tested mesh), always solid */
  K.chain = (x0, z0, x1, z1, h = 2.6, top = true) => { const ax = Math.abs(z1 - z0) < 1e-6, L = ax ? Math.abs(x1 - x0) : Math.abs(z1 - z0), lo = ax ? Math.min(x0, x1) : Math.min(z0, z1); const n = Math.max(1, Math.round(L / 3));
    for (let i = 0; i <= n; i++) { const t = lo + i * L / n; K.cyl('vc', .045, .045, h + .1, ax ? t : x0, 0, ax ? z0 : t, '#8c9196', 6); }
    if (ax) { K.bx('chain', lo, lo + L, 0, h, z0 - .01, z0 + .01, '#c8ccd0', { ao: false }); K.cylH('vc', .04, L, lo + L / 2, h, z0, '#8c9196', 0, 6); } else { K.bx('chain', x0 - .01, x0 + .01, 0, h, lo, lo + L, '#c8ccd0', { ao: false }); K.cylH('vc', .04, L, x0, h, lo + L / 2, '#8c9196', Math.PI / 2, 6); }
    if (top && !LOW) for (let i = 0; i < n; i++) { const t = lo + (i + .5) * L / n; if (ax) K.cylH('vc', .02, L / n, t, h + .25, z0, '#6d7277', 0, 4); else K.cylH('vc', .02, L / n, x0, h + .25, t, '#6d7277', Math.PI / 2, 4); }
    if (ax) K.wall(lo, lo + L, z0 - .1, z0 + .1, h, 'fence'); else K.wall(x0 - .1, x0 + .1, lo, lo + L, h, 'fence'); };
  /** straight staircase. dir 'n' (+z) 's' 'e' (+x) 'w' = the way you walk UP. (x, z) = centre of the bottom edge. Each step is a solid block with h = its top. Returns the top-edge point. */
  K.stairs = (x, z, dir, width, y1, mat = 'concrete', color = '#a9a49b', o = {}) => { const rise = o.rise || .24, run = o.run || .42, n = Math.ceil(y1 / rise), r = y1 / n; const dx = dir === 'e' ? 1 : dir === 'w' ? -1 : 0, dz = dir === 'n' ? 1 : dir === 's' ? -1 : 0;
    for (let i = 0; i < n; i++) { const top = (i + 1) * r, c0 = i * run, c1 = (i + 1) * run; const ax = dx !== 0; const a = ax ? x + dx * c0 : z + dz * c0, b = ax ? x + dx * c1 : z + dz * c1; const lo = Math.min(a, b), hi = Math.max(a, b);
      if (ax) { K.bx(mat, lo, hi, 0, top, z - width / 2, z + width / 2, i % 2 ? color : dark(color, .93)); K.climb(lo, hi, z - width / 2, z + width / 2, top, 'stairs'); } else { K.bx(mat, x - width / 2, x + width / 2, 0, top, lo, hi, i % 2 ? color : dark(color, .93)); K.climb(x - width / 2, x + width / 2, lo, hi, top, 'stairs'); } }
    const L = n * run; if (o.rail !== false && !LOW) for (const s of [-1, 1]) { const ang = Math.atan2(y1, L), len = Math.hypot(L, y1); const mx = x + dx * L / 2 + (dz !== 0 ? s * width / 2 : 0), mz = z + dz * L / 2 + (dx !== 0 ? s * width / 2 : 0);
      if (dx !== 0) K.box('vc', mx, y1 / 2 + .9 - .03, mz, len, .06, .06, '#5d6166', 0, 0, ang * dx, { ao: false }); else K.box('vc', mx, y1 / 2 + .9 - .03, mz, .06, .06, len, '#5d6166', 0, -ang * dz, 0, { ao: false }); }
    return { x: x + dx * L, z: z + dz * L, len: L }; };
  /** shipping container (6.06 x 2.6 x 2.44), long side along x unless ry = PI/2. o.col: false = caller adds the collider */
  K.container = (x, y0, z, ry, color, o = {}) => { const W = 6.06, H = 2.6, D = 2.44; K.box('metal', x, y0, z, W, H, D, color, ry, 0, 0, { ao: y0 < .1 }); const ca = Math.cos(ry), sa = Math.sin(ry);
    for (const e of [-1, 1]) { const ex = x + ca * e * (W / 2 + .01), ez = z - sa * e * (W / 2 + .01); K.box('vc', ex, y0 + .02, ez, .06, H - .04, D + .04, dark(color, .62), ry, 0, 0, { ao: false }); if (e > 0 && !LOW) for (const w of [-.5, .5]) K.box('vc', ex + ca * .04 + sa * w, y0 + .1, ez - sa * .04 + ca * w, .05, H - .2, .05, '#9a9a9a', ry, 0, 0, { ao: false }); }
    K.box('vc', x, y0 + H - .06, z, W + .02, .08, D + .04, dark(color, .7), ry, 0, 0, { ao: false });
    if (o.col !== false) { const ax = Math.abs(Math.sin(ry)) < .5; const hx = ax ? W / 2 : D / 2, hz = ax ? D / 2 : W / 2; K.climb(x - hx, x + hx, z - hz, z + hz, y0 + H, 'container'); } };
  /** military tent (solid) */
  K.tent = (x, z, ry, w = 5, d = 3.6, color = '#59613f') => { K.box('vc', x, 0, z, w, 1.3, d, color, ry); K.prism('vc', x, 1.3, z, w + .2, d + .3, 1.4, dark(color, 1.08), ry); const ca = Math.cos(ry), sa = Math.sin(ry); K.box('vc', x + sa * (d / 2 + .02), 0, z + ca * (d / 2 + .02), 1.2, 1.9, .05, dark(color, .5), ry, 0, 0, { ao: false }); K.colR(x, z, w, d, ry, 2.7, 'tent', false); };
  /** sandbag wall along a straight line, vaultable */
  K.sandbags = (x0, z0, x1, z1, rows = 3) => { const L = Math.hypot(x1 - x0, z1 - z0), ry = -Math.atan2(z1 - z0, x1 - x0), ca = Math.cos(ry), sa = Math.sin(ry), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, n = Math.max(1, Math.round(L / .62));
    for (let r = 0; r < rows; r++) for (let i = 0; i < n - (r % 2); i++) { const u = -L / 2 + (i + .5 + (r % 2) * .5) * L / n; const k = .85 + R() * .25; K.box('vc', cx + ca * u, r * .27, cz - sa * u, L / n - .03, .26, .48 - r * .04, dark('#a39470', k), ry + (R() - .5) * .08, 0, (R() - .5) * .06, { ao: r === 0 }); }
    K.colR(cx, cz, L, .55, ry, rows * .27 + .02, 'sandbags', true); };
  /** wall slab (axis aligned) with an optional collider */
  K.slab = (mat, x0, x1, z0, z1, y0, y1, color, tag = 'wall') => { K.bx(mat, x0, x1, y0, y1, z0, z1, color); if (tag && y0 <= .01) K.wall(x0, x1, z0, z1, y1, tag); };
  /**
   * Axis-aligned wall with door gaps. axis 'x' = the wall runs along x at z = fixed; axis 'z' = runs along z at x = fixed.
   * gaps: [{ at, w }] openings along the run. The opening is walkable; a header from 2.25 m up is visual only (no collider).
   */
  K.wallRun = (axis, fixed, a0, a1, y1, gaps, mat, color, tag = 'wall') => {
    const th = .26, head = 2.25, lo = Math.min(a0, a1), hi = Math.max(a0, a1);
    const opens = (gaps || []).map(g => ({ a: g.at - (g.w || 1.4) / 2, b: g.at + (g.w || 1.4) / 2 })).filter(g => g.b > lo && g.a < hi).sort((p, q) => p.a - q.a);
    const spans = []; let t = lo;
    for (const g of opens) { const ga = Math.max(lo, g.a), gb = Math.min(hi, g.b); if (ga > t + .02) spans.push([t, ga, true]); spans.push([ga, gb, false]); t = gb; }
    if (hi > t + .02) spans.push([t, hi, true]);
    const trim = '#efe9dc';
    for (const [a, b, solid] of spans) {
      const y0 = solid ? 0 : head;
      if (axis === 'x') {
        K.bx(mat, a, b, y0, y1, fixed - th / 2, fixed + th / 2, color);
        if (solid) K.wall(a, b, fixed - th / 2, fixed + th / 2, y1, tag);
        else { K.bx('vc', a - .07, a + .02, 0, head + .06, fixed - th / 2 - .03, fixed + th / 2 + .03, trim); K.bx('vc', b - .02, b + .07, 0, head + .06, fixed - th / 2 - .03, fixed + th / 2 + .03, trim); }
      } else {
        K.bx(mat, fixed - th / 2, fixed + th / 2, y0, y1, a, b, color);
        if (solid) K.wall(fixed - th / 2, fixed + th / 2, a, b, y1, tag);
        else { K.bx('vc', fixed - th / 2 - .03, fixed + th / 2 + .03, 0, head + .06, a - .07, a + .02, trim); K.bx('vc', fixed - th / 2 - .03, fixed + th / 2 + .03, 0, head + .06, b - .02, b + .07, trim); }
      }
    }
  };

  /**
   * K.house(o): enterable two-storey house shell (ground floor walkable; upper storey is the facade - the town grid is 2-D, so no stacked floors).
   *   o = { x0,x1,z0,z1, fh=2.9, floors=2, mat='siding', tint, trim, roof='#6e5f58', doors:[{side:'n'|'s'|'e'|'w', at, w}], wins:[{side, at, w}] (ground floor),
   *         split:{ axis:'x'|'z', at, door:[a,b] } interior wall, layer:id }  The ceiling + roof go in their own mesh (layer) so the host can hide it while you are inside.
   */
  K.house = (o) => { const { x0, x1, z0, z1 } = o, fh = o.fh || 2.9, floors = o.floors || 2, H = fh * floors, th = .26, mat = o.mat || 'siding', tint = o.tint || '#e8e0d0', trim = o.trim || '#efe9dc';
    K.bx('concrete', x0 - .35, x1 + .35, 0, .16, z0 - .35, z1 + .35, '#8f8a82'); K.climb(x0 - .35, x1 + .35, z0 - .35, z1 + .35, .16, 'found');
    K.bx('wood', x0 + th / 2, x1 - th / 2, .16, .2, z0 + th / 2, z1 - th / 2, '#9c7a55');
    const sides = { s: { ax: 'x', c: z0, lo: x0, hi: x1 }, n: { ax: 'x', c: z1, lo: x0, hi: x1 }, w: { ax: 'z', c: x0, lo: z0, hi: z1 }, e: { ax: 'z', c: x1, lo: z0, hi: z1 } };
    for (const [sd, S] of Object.entries(sides)) { const ops = [...(o.doors || []).filter(d => d.side === sd).map(d => ({ a: d.at - (d.w || 1.3) / 2, b: d.at + (d.w || 1.3) / 2, door: 1 }))].sort((p, q) => p.a - q.a);
      let t = S.lo; const seg = (a, b, y0, y1, col) => { if (b - a < .01) return; if (S.ax === 'x') { K.bx(mat, a, b, y0, y1, S.c - th / 2, S.c + th / 2, tint); if (col) K.wall(a, b, S.c - th / 2, S.c + th / 2, H, 'house'); } else { K.bx(mat, S.c - th / 2, S.c + th / 2, y0, y1, a, b, tint); if (col) K.wall(S.c - th / 2, S.c + th / 2, a, b, H, 'house'); } };
      for (const p of ops) { seg(t, p.a, 0, H, true); seg(p.a, p.b, 2.3, H, false); const m = (p.a + p.b) / 2, w = p.b - p.a; // door frame
        if (S.ax === 'x') { K.bx('vc', p.a - .08, p.a, 0, 2.38, S.c - th / 2 - .04, S.c + th / 2 + .04, trim); K.bx('vc', p.b, p.b + .08, 0, 2.38, S.c - th / 2 - .04, S.c + th / 2 + .04, trim); K.bx('vc', p.a - .08, p.b + .08, 2.3, 2.4, S.c - th / 2 - .04, S.c + th / 2 + .04, trim); }
        else { K.bx('vc', S.c - th / 2 - .04, S.c + th / 2 + .04, 0, 2.38, p.a - .08, p.a, trim); K.bx('vc', S.c - th / 2 - .04, S.c + th / 2 + .04, 0, 2.38, p.b, p.b + .08, trim); K.bx('vc', S.c - th / 2 - .04, S.c + th / 2 + .04, 2.3, 2.4, p.a - .08, p.b + .08, trim); }
        t = p.b; }
      seg(t, S.hi, 0, H, true);
      // windows: ground floor list + an upper row every ~2.7 m that avoids the doors' columns
      for (const w of (o.wins || []).filter(q => q.side === sd)) { if (S.ax === 'x') K.win(w.at, 1.65, S.c, w.w || 1.2, 1.25, 'x', th, trim); else K.win(S.c, 1.65, w.at, w.w || 1.2, 1.25, 'z', th, trim); }
      if (floors > 1) { const L = S.hi - S.lo, n = Math.max(1, Math.floor(L / 2.7)); for (let i = 0; i < n; i++) { const at = S.lo + (i + .5) * L / n; if (S.ax === 'x') K.win(at, fh + 1.45, S.c, 1.1, 1.3, 'x', th, trim); else K.win(S.c, fh + 1.45, at, 1.1, 1.3, 'z', th, trim); } }
      // floor band + corner boards
      if (S.ax === 'x') K.bx('vc', S.lo - .02, S.hi + .02, fh - .05, fh + .1, S.c - th / 2 - .04, S.c + th / 2 + .04, trim, { ao: false }); else K.bx('vc', S.c - th / 2 - .04, S.c + th / 2 + .04, fh - .05, fh + .1, S.lo - .02, S.hi + .02, trim, { ao: false }); }
    for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) K.bx('vc', cx - .18, cx + .18, 0, H, cz - .18, cz + .18, trim);
    if (o.split) { const s = o.split; const [a, b] = s.door; if (s.axis === 'x') { // wall along x at z = s.at
        K.bx('plaster', x0 + th / 2, a, .2, fh, s.at - .08, s.at + .08, '#d8d0c0'); K.wall(x0 + th / 2, a, s.at - .08, s.at + .08, fh, 'inner'); K.bx('plaster', b, x1 - th / 2, .2, fh, s.at - .08, s.at + .08, '#d8d0c0'); K.wall(b, x1 - th / 2, s.at - .08, s.at + .08, fh, 'inner'); K.bx('plaster', a, b, 2.25, fh, s.at - .08, s.at + .08, '#d8d0c0'); }
      else { K.bx('plaster', s.at - .08, s.at + .08, .2, fh, z0 + th / 2, a, '#d8d0c0'); K.wall(s.at - .08, s.at + .08, z0 + th / 2, a, fh, 'inner'); K.bx('plaster', s.at - .08, s.at + .08, .2, fh, b, z1 - th / 2, '#d8d0c0'); K.wall(s.at - .08, s.at + .08, b, z1 - th / 2, fh, 'inner'); K.bx('plaster', s.at - .08, s.at + .08, 2.25, fh, a, b, '#d8d0c0'); } }
    // inner wall faces: a plaster skin so the interior reads as a room (thin boxes just inside the shell)
    K.bx('plaster', x0 + th / 2, x0 + th / 2 + .02, .2, fh, z0 + th / 2, z1 - th / 2, '#d9d1c1', { ao: false }); K.bx('plaster', x1 - th / 2 - .02, x1 - th / 2, .2, fh, z0 + th / 2, z1 - th / 2, '#d9d1c1', { ao: false });
    K.bx('plaster', x0 + th / 2, x1 - th / 2, .2, fh, z0 + th / 2, z0 + th / 2 + .02, '#d9d1c1', { ao: false }); K.bx('plaster', x0 + th / 2, x1 - th / 2, .2, fh, z1 - th / 2 - .02, z1 - th / 2, '#d9d1c1', { ao: false });
    // ceiling + roof in the house's own layer
    const prev = layer; K.layer(o.layer != null ? o.layer : 'house' + colliders.length, x0, x1, z0, z1);
    K.bx('roof', x0, x1, fh - .02, fh + .1, z0, z1, '#9a9086', { ao: false }); if (floors > 1) K.bx('roof', x0, x1, H - .02, H + .08, z0, z1, '#9a9086', { ao: false });
    const alongX = (x1 - x0) >= (z1 - z0), w = alongX ? x1 - x0 : z1 - z0, d = alongX ? z1 - z0 : x1 - x0, rise = Math.min(2.4, d * .32), ry = alongX ? 0 : Math.PI / 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    K.prism('roof', cx, H, cz, w - .02, d - .02, rise, tint, ry); const ov = .45, k = rise / (d / 2), sl = Math.hypot(d / 2 + ov, rise + ov * k), ang = Math.atan2(rise, d / 2);
    for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(w + .7, .14, sl); g.rotateX(s * ang); g.translate(0, H + (rise - ov * k) / 2 + .08, s * (d / 2 + ov) / 2); if (ry) g.rotateY(ry); g.translate(cx, 0, cz); put('roof', g, o.roof || '#6e5f58', { ao: false }); }
    if (!LOW && o.chimney !== false) K.bx('brick', cx + (alongX ? w * .28 : 0) - .4, cx + (alongX ? w * .28 : 0) + .4, H, H + rise + .9, cz + (alongX ? 0 : w * .28) - .4, cz + (alongX ? 0 : w * .28) + .4, '#c8b6a6', { ao: false });
    layer = prev; };

  /** perimeter boundary: invisible-safe solid colliders exactly on +-half (maps draw their own visible edge) */
  K.bounds = (h = 8) => { const H = half; K.wall(-H - 1, H + 1, -H - 1, -H, h, 'edge'); K.wall(-H - 1, H + 1, H, H + 1, h, 'edge'); K.wall(-H - 1, -H, -H, H, h, 'edge'); K.wall(H, H + 1, -H, H, h, 'edge'); };
  /** distant skyline blocks (window texture + plaster) outside the play area so the horizon is not empty */
  K.skyline = (rMin = 44, rMax = 70, n = 22, palette = ['#7d756c', '#6b6f73', '#8a7a6a', '#5f6468']) => { if (LOW) n = Math.ceil(n * .6); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + R() * .2, r = rMin + R() * (rMax - rMin), x = Math.cos(a) * r, z = Math.sin(a) * r, w = 8 + R() * 10, d = 8 + R() * 8, h = 8 + R() * 16, ry = -a + Math.PI / 2;
    K.box('plaster', x, 0, z, w, h, d, palette[i % palette.length], ry); if (R() < .45) K.box('vc', x, h, z, w * .3, 1.4, d * .3, '#4c4f52', ry, 0, 0, { ao: false }); if (R() < .3) { K.box('vc', x, h - .4, z, w + .3, .5, d + .3, '#3f3a35', ry, 0, 0, { ao: false }); } } };

  // ---------- finish: merge buckets -> meshes, materials, stats, dispose ----------
  K.finish = (extra = {}) => {
    const used = new Set([...buckets.values()].map(b => b.mat)); const texNames = new Set([...used].filter(m => m !== 'vc' && m !== 'glow' && m !== 'sign'));
    const tex = makeTdmTextures(LOW ? 'low' : 'high', texNames); const mats = {}, meshes = [], geos = [], layers = {};
    const matFor = (m) => { if (mats[m]) return mats[m]; let M;
      if (m === 'glow') M = new THREE.MeshBasicMaterial({ vertexColors: true });
      else if (m === 'sign') M = new THREE.MeshBasicMaterial({ map: atlas.tex, vertexColors: true });
      else { const p = { vertexColors: true }; if (tex[m]) p.map = tex[m]; if (m === 'window') { p.emissive = new THREE.Color('#ffd7a0'); p.emissiveMap = tex[m]; p.emissiveIntensity = .3; } if (m === 'chain') { p.alphaTest = .45; p.side = THREE.DoubleSide; } if (m === 'water') { p.emissive = new THREE.Color('#0b1d24'); } M = new THREE.MeshLambertMaterial(p); }
      M.name = 'tdm-' + m; return (mats[m] = M); };
    const ORDER = ['vc', 'asphalt', 'concrete', 'grass', 'dirt', 'tile', 'wood', 'brick', 'siding', 'plaster', 'metal', 'roof', 'window', 'glow', 'sign', 'water', 'chain'];
    const keys = [...buckets.keys()].sort((a, b) => (ORDER.indexOf(buckets.get(a).mat) - ORDER.indexOf(buckets.get(b).mat)) || (a < b ? -1 : 1));
    for (const k of keys) { const b = buckets.get(k); const g = mergeGeometries(b.list, false); for (const p of b.list) p.dispose(); b.list.length = 0; if (!g) continue; g.computeBoundingSphere(); g.computeBoundingBox(); geos.push(g);
      const mesh = new THREE.Mesh(g, matFor(b.mat)); mesh.name = name + ':' + k; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); if (b.mat === 'chain' || b.mat === 'water') mesh.renderOrder = 1; group.add(mesh); meshes.push(mesh); if (b.layer != null) (layers[b.layer] || (layers[b.layer] = [])).push(mesh); }
    if (scene) scene.add(group); group.updateMatrixWorld(true);
    let tris = 0; for (const m of meshes) tris += m.geometry.attributes.position.count / 3;
    const texCount = Object.keys(tex).length + (atlas ? 1 : 0);
    const interiors = Object.entries(layers).map(([id, ms]) => ({ id, ...layerBounds[id], meshes: ms }));
    /** hide the ceiling + roof of the building the point (world x, z) is inside - call with the local player's position each frame (cheap: a few rect tests) */
    const updateRoofs = (x, z) => { for (const it of interiors) { const inside = x > it.x0 - .1 && x < it.x1 + .1 && z > it.z0 - .1 && z < it.z1 + .1; for (const m of it.meshes) if (m.visible === inside) m.visible = !inside; } };
    const toLocal = c => ({ x0: +(c.x0 - ox).toFixed(2), x1: +(c.x1 - ox).toFixed(2), z0: +(c.z0 - oz).toFixed(2), z1: +(c.z1 - oz).toFixed(2), kind: c.h == null ? 'wall' : c.h > 1.75 ? 'high' : 'low' });
    const minimap = { size: half * 2, half, rects: colliders.filter(c => c.tag !== 'edge' && (c.x1 - c.x0) * (c.z1 - c.z0) > .3).map(toLocal), lanes: extra.lanes || null, water: extra.water || null };
    const V = ([x, z, y = 0]) => new THREE.Vector3(x + ox, oy + y, z + oz);
    const stats = { drawCalls: meshes.length, triangles: Math.round(tris), colliders: colliders.length, textures: texCount, materials: Object.keys(mats).length, quality: LOW ? 'low' : 'high' };
    let dead = false;
    function dispose() { if (dead) return; dead = true; try { if (group.parent) group.parent.remove(group); } catch (e) { /* gl */ } for (const g of geos) { try { g.dispose(); } catch (e) { /* gl */ } } for (const m of Object.values(mats)) { try { m.dispose(); } catch (e) { /* gl */ } }
      for (const t of [...Object.values(tex), ...(atlas ? [atlas.tex] : [])]) { try { const im = t.image; t.dispose(); if (im && im.width) { im.width = 1; im.height = 1; } } catch (e) { /* gl */ } } group.clear(); colliders.length = 0; interiors.length = 0; }
    return { group, colliders, bounds: { min: new THREE.Vector3(ox - half, oy, oz - half), max: new THREE.Vector3(ox + half, oy + 12, oz + half) }, center: origin.clone(), half,
      spawnsRed: (extra.spawnsRed || []).map(V), spawnsBlue: (extra.spawnsBlue || []).map(V), spawnYawRed: 0, spawnYawBlue: Math.PI, zombieSpawns: (extra.zombieSpawns || []).map(V),
      minimap, interiors, updateRoofs, stats, dispose, meta: extra.meta || null };
  };
  return K;
}

/** register every map collider in the town collision grid (src/mp/town/map.js Colliders). Same contract as propHuntArena's registerArenaColliders. */
export function registerTdmColliders(col, A) { const hs = []; for (const c of A.colliders) hs.push(col.add(c.x0, c.x1, c.z0, c.z1, c.tag, c.active !== false, c.h)); return hs; }
