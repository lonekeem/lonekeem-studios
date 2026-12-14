// Phone-safe seasonal models (lathe + bevelled boxes, vertex-coloured, procedural grain instead of image textures). Lone Keem Studios.
// Every builder returns ONE merged BufferGeometry whose base sits on y = 0 (colour attribute 'color', no uv), exactly like the KINDS builders in
// src/mp/town/propHuntArena.js, so the same InstancedMesh + vertexColors material renders them. Used by seasonTown.js (town / arena decorations)
// and seasonProps.js (extra Prop Hunt hider props). Pure geometry: no scene, no materials, nothing to dispose except the geometries you ask for.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const _c = new THREE.Color();
/** flat colour for the whole geometry; grain (0..1) darkens / lightens each vertex by a position hash = wood grain / speckle without a texture. */
export function paint(g, color, grain = 0, seed = 1) {
  if (g.attributes.uv) g.deleteAttribute('uv'); if (g.index) g = g.toNonIndexed(); g.computeVertexNormals();
  const n = g.attributes.position.count, P = g.attributes.position, a = new Float32Array(n * 3); _c.set(color);
  for (let i = 0; i < n; i++) { const k = 1 + (grain ? (hash3(Math.round(P.getX(i) * 9) + seed, Math.round(P.getY(i) * 9), Math.round(P.getZ(i) * 9)) - .5) * grain : 0); a[i * 3] = _c.r * k; a[i * 3 + 1] = _c.g * k; a[i * 3 + 2] = _c.b * k; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
/** colour by a function of the vertex (x, y, z) -> css colour / THREE.Color (bands, stripes, ridges) */
export function paintFn(g, fn) {
  if (g.attributes.uv) g.deleteAttribute('uv'); if (g.index) g = g.toNonIndexed(); g.computeVertexNormals();
  const n = g.attributes.position.count, P = g.attributes.position, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { _c.set(fn(P.getX(i), P.getY(i), P.getZ(i), i)); a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
export const Bx = (w, h, d, c, x = 0, y = 0, z = 0, ry = 0, gr = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); return paint(g.translate(x, y, z), c, gr); };
/** bevelled box: a box with chamfered corners, width/height/depth w,h,d, bevel b (cheap: a box plus 3 slightly smaller overlapping boxes) */
export const Bev = (w, h, d, c, x = 0, y = 0, z = 0, b = .04, gr = 0) => merge([Bx(w, h - 2 * b, d - 2 * b, c, x, y, z, 0, gr), Bx(w - 2 * b, h, d - 2 * b, c, x, y, z, 0, gr), Bx(w - 2 * b, h - 2 * b, d, c, x, y, z, 0, gr)]);
export const Cy = (rt, rb, h, c, x = 0, y = 0, z = 0, seg = 10, gr = 0, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(rt, rb, h, seg); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); return paint(g.translate(x, y, z), c, gr); };
export const Sp = (r, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 10, gr = 0) => paint(new THREE.SphereGeometry(r, seg, Math.max(4, seg * .7 | 0)).scale(sx, sy, sz).translate(x, y, z), c, gr);
export const Co = (r, h, c, x = 0, y = 0, z = 0, seg = 10, gr = 0, rx = 0, rz = 0) => { const g = new THREE.ConeGeometry(r, h, seg); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); return paint(g.translate(x, y, z), c, gr); };
/** lathe: profile = [[radius, y], ...] from the bottom up */
export const Lathe = (profile, c, seg = 14, x = 0, y = 0, z = 0, gr = 0) => paint(new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), seg).translate(x, y, z), c, gr);
export function merge(parts) { const g = mergeGeometries(parts.map(p => (p.index ? p.toNonIndexed() : p)), false); for (const p of parts) p.dispose(); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
const SNOW = '#f4f8ff', GREEN = '#1f6f3a', DKG = '#154a28';

// ---------------- Christmas / winter ----------------
export function giftBox(box = '#d32f2f', ribbon = '#ffd54a', s = 1) {
  const p = [Bev(.7, .55, .7, box, 0, .275, 0, .035, .08), Bev(.76, .13, .76, box, 0, .6, 0, .03, .06), Bx(.1, .56, .72, ribbon, 0, .28, 0), Bx(.72, .56, .1, ribbon, 0, .28, 0), Bx(.1, .14, .78, ribbon, 0, .6, 0), Bx(.78, .14, .1, ribbon, 0, .6, 0)];
  for (const sg of [-1, 1]) p.push(Sp(.12, ribbon, sg * .1, .75, 0, 1.15, .75, .7, 8)); p.push(Sp(.06, ribbon, 0, .72, 0, 1, 1, 1, 6));
  const g = merge(p); g.scale(s, s, s); return g;
}
export function snowman(s = 1) {
  const p = [Sp(.5, SNOW, 0, .42, 0, 1, .9, 1, 12, .06), Sp(.38, SNOW, 0, 1.05, 0, 1, .95, 1, 12, .05), Sp(.28, SNOW, 0, 1.55, 0, 1, 1, 1, 12, .05),
    Cy(.2, .2, .03, '#222', 0, 1.78, 0, 12), Cy(.13, .15, .26, '#222', 0, 1.93, 0, 12), Cy(.155, .155, .05, '#b3262e', 0, 1.82, 0, 12), Co(.035, .22, '#ff7a1a', 0, 1.55, .29, 6, 0, Math.PI / 2),
    Sp(.03, '#111', -.09, 1.62, .25, 1, 1, 1, 5), Sp(.03, '#111', .09, 1.62, .25, 1, 1, 1, 5), Sp(.035, '#111', 0, 1.1, .37, 1, 1, 1, 5), Sp(.035, '#111', 0, .9, .38, 1, 1, 1, 5), Sp(.035, '#111', 0, .7, .47, 1, 1, 1, 5),
    paint(new THREE.TorusGeometry(.3, .06, 6, 14).rotateX(Math.PI / 2).translate(0, 1.32, 0), '#c62828'), Bx(.1, .3, .05, '#c62828', .16, 1.2, .24, 0, 0, -.2),
    Cy(.025, .025, .7, '#5a3a1e', -.62, 1.15, 0, 5, .2, 0, .9), Cy(.025, .025, .7, '#5a3a1e', .62, 1.15, 0, 5, .2, 0, -.9)];
  const g = merge(p); g.scale(s, s, s); return g;
}
/** Christmas tree (h = height in metres). Solid part; the star + lights are the separate treeGlow(). */
export function xmasTree(h = 1, baubles = true) {
  const p = [Cy(.06 * h, .09 * h, .35 * h, '#5a3a1e', 0, .17 * h, 0, 7, .25)]; const tiers = 4;
  for (let i = 0; i < tiers; i++) { const k = i / (tiers - 1), r = (.62 - k * .4) * h, th = (.46 - k * .08) * h, y = (.28 + k * .5) * h; p.push(Co(r, th, i % 2 ? GREEN : DKG, 0, y + th / 2, 0, 10, .22)); p.push(Cy(.0, r * .9, th * .12, SNOW, 0, y + th * .94, 0, 10, .1)); }
  if (baubles) { const R = rng(11); const cols = ['#e53935', '#ffd54a', '#4aa3ff', '#ffffff', '#ff7ab8']; for (let i = 0; i < 18; i++) { const k = R(), y = (.32 + k * .62) * h, r = (.58 - k * .5) * h * .86, a = R() * 6.28; p.push(Sp(.045 * h + .02, cols[(R() * cols.length) | 0], Math.cos(a) * r, y, Math.sin(a) * r, 1, 1, 1, 6)); } }
  return merge(p);
}
/** emissive part of the tree: star on top + a spiral of small bulbs (instanceColor-free: vertex coloured, for a MeshBasicMaterial) */
export function treeGlow(h = 1) {
  const p = [], R = rng(5), cols = ['#ff4040', '#ffe27a', '#6ad0ff', '#ffffff', '#ff8ad0'];
  const star = []; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, r = i % 2 ? .07 * h : .17 * h; star.push(new THREE.Vector2(Math.cos(a + 1.5708) * r, Math.sin(a + 1.5708) * r)); }
  const sg = new THREE.ShapeGeometry(new THREE.Shape(star)); sg.translate(0, .98 * h + .08, 0); const sg2 = sg.clone().rotateY(Math.PI / 2); p.push(paint(sg, '#ffe27a'), paint(sg2, '#ffe27a'));
  for (let i = 0; i < 34; i++) { const k = i / 33, y = (.3 + k * .66) * h, r = (.6 - k * .5) * h * .95, a = k * 6.283 * 5; p.push(Sp(.035 * h + .015, cols[i % cols.length], Math.cos(a) * r, y, Math.sin(a) * r, 1, 1, 1, 5)); }
  return merge(p);
}
export function candyCane(h = 1) {
  const pts = []; for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector3(0, i / 8 * .8, 0)); for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI; pts.push(new THREE.Vector3(.18 - Math.cos(a) * .18, .8 + Math.sin(a) * .18, 0)); }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .045, 7, false); const n = g.attributes.position.count; const cols = new Float32Array(n * 3); const u = g.attributes.uv; const A = new THREE.Color('#ffffff'), Bc = new THREE.Color('#d32f2f');
  for (let i = 0; i < n; i++) { const c = Math.floor(u.getX(i) * 18 + u.getY(i) * 1.5) % 2 ? A : Bc; cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b; }
  g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); g.scale(h, h, h); g.computeBoundingSphere(); return g;
}
export function snowMound(s = 1) { return merge([Sp(.6 * s, SNOW, 0, 0, 0, 1, .38, 1, 8, .05), Sp(.38 * s, '#ffffff', .35 * s, 0, .2 * s, 1, .4, 1, 7, .04)]); }
export function wreath(leaf = GREEN, bow = '#d32f2f') {
  const R = rng(3), p = [paint(new THREE.TorusGeometry(.36, .1, 6, 14).translate(0, 0, 0), leaf, .35, 4)]; for (let i = 0; i < 9; i++) { const a = R() * 6.28; p.push(Sp(.05, i % 3 ? '#e53935' : '#fff', Math.cos(a) * .36, Math.sin(a) * .36, .08, 1, 1, 1, 5)); }
  p.push(Sp(.07, bow, 0, -.36, .1, 1, 1, 1, 6), Sp(.09, bow, -.1, -.4, .1, 1.3, .7, .7, 6), Sp(.09, bow, .1, -.4, .1, 1.3, .7, .7, 6), Bx(.05, .2, .03, bow, -.06, -.5, .1, 0, 0, .3), Bx(.05, .2, .03, bow, .06, -.5, .1, 0, 0, -.3));
  return merge(p);
}
export const bulbGeo = (r = .085) => { const g = new THREE.IcosahedronGeometry(r, 0); g.deleteAttribute('uv'); return g; };

// ---------------- Halloween / fall ----------------
/** pumpkin with ridged lathe body; colour per ridge; face = false for harvest pumpkins. h = height */
export function pumpkin(color = '#e8731a', h = .7, seed = 3) {
  const body = new THREE.SphereGeometry(.5, 20, 14); const P = body.attributes.position; const R = rng(seed);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x), ridge = 1 + Math.cos(a * 9) * .06 * Math.sqrt(Math.max(0, 1 - (y * 2) * (y * 2))); P.setXYZ(i, x * ridge, y * .78, z * ridge); }
  body.translate(0, .39, 0); const base = new THREE.Color(color), dark = base.clone().multiplyScalar(.7);
  const bp = paintFn(body, (x, y, z) => { const a = Math.atan2(z, x), t = (Math.cos(a * 9) + 1) / 2; return base.clone().lerp(dark, 1 - t); });
  const p = [bp, Cy(.035, .06, .2, '#4a5a22', 0, .84, 0, 6, .2, 0, .1), Bx(.05, .12, .05, '#3a4a1c', .05, .93, 0, 0, 0, -.5)];
  const g = merge(p); const k = h / .9; g.scale(k, k, k); return g;
}
/** the glowing carved face for a jack-o-lantern (flat shapes just in front of the pumpkin, MeshBasicMaterial) */
export function jackFace(h = .7) {
  const tri = (x, y, w, hh, up = 1) => { const s = new THREE.Shape(); s.moveTo(x - w, y - hh * up); s.lineTo(x + w, y - hh * up); s.lineTo(x, y + hh * up); const g = new THREE.ShapeGeometry(s); g.translate(0, 0, .5); return paint(g, '#ffcf3a'); };
  const mouth = new THREE.Shape(); mouth.moveTo(-.26, .47); mouth.lineTo(-.18, .3); mouth.lineTo(-.1, .4); mouth.lineTo(0, .27); mouth.lineTo(.1, .4); mouth.lineTo(.18, .3); mouth.lineTo(.26, .47); mouth.quadraticCurveTo(0, .62, -.26, .47);
  const mg = new THREE.ShapeGeometry(mouth); mg.translate(0, -.02, .485); const p = [tri(-.17, .56, .08, .08), tri(.17, .56, .08, .08), paint(mg, '#ffcf3a'), tri(0, .5, .035, .04, -1)];
  const g = merge(p); const k = h / .9; g.scale(k, k, k); return g;
}
export function tombstone(w = .8, h = 1.05, seed = 2) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: .16, bevelEnabled: true, bevelSize: .04, bevelThickness: .035, bevelSegments: 1, curveSegments: 6 }); g.translate(0, 0, -.08);
  const R = rng(seed); const stone = paintFn(g, (x, y, z) => { const m = hash3(Math.round(x * 14), Math.round(y * 14), seed) , base = new THREE.Color('#8e939b').multiplyScalar(.85 + m * .3); if (y < .22) base.lerp(new THREE.Color('#4f6b3a'), .55); return base; });
  const p = [stone, Bx(.1, .34, .02, '#3d4046', 0, h * .62, .125), Bx(.3, .09, .02, '#3d4046', 0, h * .7, .125), Bx(w * 1.15, .1, .5, '#6f747c', 0, .05, 0, 0, .15), Sp(.14, '#4f6b3a', -w * .45, .06, .2, 1, .5, 1, 6)];
  return merge(p);
}
export function cauldron(s = 1) {
  const p = [Lathe([[0, .24], [.28, .24], [.46, .38], [.56, .6], [.52, .86], [.46, .9], [.42, .84], [.46, .6], [.4, .42], [0, .34]], '#2b2d33', 18, 0, 0, 0, .1), Lathe([[.5, .86], [.58, .88], [.58, .94], [.5, .93]], '#17181c', 18)];
  for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + .5; p.push(Cy(.05, .035, .3, '#1c1d21', Math.cos(a) * .3, .15, Math.sin(a) * .3, 6, 0, 0, 0)); }
  p.push(Cy(.43, .43, .02, '#6cff3a', 0, .8, 0, 16)); // glowing brew (bright vertex colour)
  const g = merge(p); g.scale(s, s, s); return g;
}
export function hayBale(s = 1) { const p = [Bev(1.1, .6, .6, '#d8b85a', 0, .3, 0, .05, .3)]; for (const z of [-.12, .12]) p.push(Bx(1.12, .06, .02, '#6b4f1f', 0, .3, z * 1.3 + (z > 0 ? .15 : -.15))); for (const x of [-.25, .25]) p.push(Bx(.03, .62, .62, '#6b4f1f', x, .3, 0)); const g = merge(p); g.scale(s, s, s); return g; }
export function cornStalk(s = 1) { const p = [Cy(.04, .06, 1.9, '#8a9a3a', 0, .95, 0, 6, .3)]; const R = rng(8); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, y = .5 + R() * 1.1; p.push(Co(.07, .9, i % 2 ? '#a6b04a' : '#8a9a3a', Math.cos(a) * .22, y, Math.sin(a) * .22, 4, .2, Math.sin(a) * .9, -Math.cos(a) * .9)); } p.push(Cy(.07, .06, .4, '#e8c24a', .08, 1.15, 0, 6, .25)); const g = merge(p); g.scale(s, s, s); return g; }
export function leafPile(s = 1) { const R = rng(9), p = []; const cols = ['#d9541e', '#f2a22c', '#a63d12', '#c78a1e']; for (let i = 0; i < 5; i++) p.push(Sp(.34 * s, cols[i % 4], (R() - .5) * .6 * s, 0, (R() - .5) * .6 * s, 1, .3, 1, 6, .25)); return merge(p); }
export function autumnWreath() { return wreath('#b5651d', '#7a2e0e'); }

// ---------------- Valentine / spring / summer ----------------
export function heartGeo(size = 1, depth = .1, color = '#ff4d79') {
  const s = new THREE.Shape(); s.moveTo(0, -.5); s.bezierCurveTo(-.9, .05, -.5, .65, 0, .3); s.bezierCurveTo(.5, .65, .9, .05, 0, -.5);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 1, curveSegments: 8 }); g.translate(0, 0, -depth / 2); g.scale(size, size, size); return paint(g, color, .06);
}
export function heartBalloon(color = '#ff4d79', s = 1) { const p = [heartGeo(.62, .22, color).translate(0, 1.3, 0), Cy(.006, .006, 1.0, '#e8e8e8', 0, .5, 0, 3), Bx(.08, .05, .08, '#e8e8e8', 0, 1.0, 0)]; const g = merge(p); g.scale(s, s, s); return g; }
export function roseBush(s = 1) { const R = rng(6), p = [Sp(.5, '#2c6a2f', 0, .4, 0, 1.1, .8, 1.1, 8, .2)]; for (let i = 0; i < 9; i++) { const a = R() * 6.28, k = .3 + R() * .22; p.push(Sp(.07, i % 3 ? '#d81b60' : '#ff6f9a', Math.cos(a) * k, .35 + R() * .4, Math.sin(a) * k, 1, 1, 1, 6)); } const g = merge(p); g.scale(s, s, s); return g; }
export function egg(c1 = '#c9a7ff', c2 = '#ffe36e', s = 1) {
  const prof = []; for (let i = 0; i <= 12; i++) { const t = i / 12, y = t * .9, r = Math.sin(t * Math.PI) * (.34 + (1 - t) * .12) * (t < .02 ? 0 : 1); prof.push([Math.max(.0001, r), y]); } const g = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), 14);
  const pg = paintFn(g, (x, y, z) => { const band = Math.floor(y * 8) % 2, z2 = Math.abs(Math.sin(Math.atan2(z, x) * 6)) > .8 && y > .45 && y < .6; return z2 ? '#ffffff' : (band ? c1 : c2); }); pg.scale(s, s, s); return pg;
}
export function flowerPatch(petal = '#ffb3d1', s = 1) { const R = rng(4), p = [Sp(.45, '#4f9a45', 0, .1, 0, 1, .3, 1, 7, .2)]; for (let i = 0; i < 7; i++) { const a = R() * 6.28, d = R() * .3, x = Math.cos(a) * d, z = Math.sin(a) * d, y = .18 + R() * .18; p.push(Cy(.012, .012, y, '#3a7d33', x, y / 2, z, 4), Sp(.07, i % 2 ? petal : '#fff3a0', x, y + .03, z, 1, .55, 1, 7), Sp(.03, '#f5c518', x, y + .07, z, 1, 1, 1, 5)); } const g = merge(p); g.scale(s, s, s); return g; }
export function sunflower(s = 1) { const p = [Cy(.03, .04, 1.1, '#4f8a2e', 0, .55, 0, 5), Cy(.2, .2, .06, '#4a2f12', 0, 1.1, .02, 10, .3, Math.PI / 2)]; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; p.push(Co(.06, .22, '#ffc20e', Math.cos(a) * .25, 1.1 + Math.sin(a) * .25, 0, 4, 0, 0, a - Math.PI / 2)); } p.push(Bx(.18, .04, .02, '#3f7a28', .1, .5, 0, 0, 0, .5)); const g = merge(p); g.scale(s, s, s); g.rotateX(0); return g; }
export function beachBall(r = .3) { const g = new THREE.SphereGeometry(r, 14, 10).translate(0, r, 0); const cs = ['#e53935', '#ffffff', '#2f6fe0', '#ffd54a', '#ffffff', '#43a047']; return paintFn(g, (x, y, z) => cs[Math.floor(((Math.atan2(z, x) + Math.PI) / 6.2832) * 6) % 6]); }
export function umbrella(s = 1) { const p = [Cy(.025, .025, 2.0, '#d9d9d9', 0, 1, 0, 6)]; const cone = new THREE.ConeGeometry(1.05, .5, 12, 1, true).translate(0, 2.05, 0); p.push(paintFn(cone, (x, y, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / 6.2832) * 12) % 2 ? '#ffffff' : '#e53935'))); const g = merge(p); g.scale(s, s, s); return g; }
export function cooler(s = 1) { const p = [Bev(.8, .46, .5, '#d32f2f', 0, .23, 0, .03, .1), Bev(.84, .1, .54, '#f4f4f4', 0, .5, 0, .025), Bx(.3, .04, .06, '#999', 0, .57, 0), Bx(.82, .08, .02, '#f4f4f4', 0, .33, .26)]; const g = merge(p); g.scale(s, s, s); return g; }
/** flag on a pole (usa-style colours): pole 2.6 m, flag 1.0 x .6 */
export function flagPole() { const p = [Cy(.03, .045, 2.8, '#cfd3d8', 0, 1.4, 0, 6), Sp(.06, '#ffd54a', 0, 2.82, 0, 1, 1, 1, 6)]; const f = new THREE.PlaneGeometry(1, .6, 8, 1).translate(.5, 2.25, 0); const P = f.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(P.getX(i) * 7) * .06); p.push(paintFn(f, (x, y) => (x < .4 && y > 2.25 ? '#2f4aa0' : (Math.floor((y - 1.95) / .0462) % 2 ? '#ffffff' : '#d32f2f'))), paintFn(f.clone().rotateY(Math.PI).translate(0, 0, 0.002), () => '#d32f2f')); return merge(p); }
