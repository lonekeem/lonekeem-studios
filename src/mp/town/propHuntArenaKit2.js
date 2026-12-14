// Shared kit for the Call-of-Duty-style Prop Hunt stages 7-10 (military base, subway, motel, mall). Lone Keem Studios, original art, no external images.
//
// createStage(scene, { origin, quality }, CFG, layout) returns EXACTLY the same shape as buildPropHuntArena() in propHuntArena.js:
//   { group, colliders, propSpots, hunterSpawn, hiderSpawns, hunterGate, gateCollider, openGate(), closeGate(), sampleColorAt(hit), bounds, center, stats, dispose() }
// plus { info } (the stage's STAGE_INFO). Colliders use the same convention as the studio arena: x0,x1,z0,z1 (+tag, h) are the args of the town grid
// col.add(); h is set ONLY on things you can stand on (crates, steps, decks, platforms) and is the standing height; no h = full-height wall.
// Raised floors (decks, platforms, walkways) are colliders with h = their height. Stairs are stacked steps (<= 0.42 m rise each).
//
// Look: MeshStandardMaterial (PBR) everywhere it matters, world-space UVs so procedural grime / rust / dirt textures keep the same texel size
// on every surface, bevelled (RoundedBox) / lathe geometry, baked contact darkening in the vertex colours, decal + sign atlases (one draw call each),
// emissive (unlit) lamp panels and additive light pools for mood. The stage adds NO lights of any kind (the town's fixed hemi + sun set lights it),
// so building / disposing a stage mid-game never changes the light count (no shader recompiles, no PointLights added or removed).
//
// Phone memory rules: one shared geometry per prop kind + one InstancedMesh per kind, static decor merged per material, every material shared,
// 'low' = 256 px textures, 1-segment bevels, ~35 % fewer scattered props, fewer cylinder segments. Textures keep their CPU canvas
// (userData.keepCpu = true) because sampleColorAt (the paint eyedropper) reads pixels back; dispose() frees every geometry, material, texture and canvas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const pick = (r, a) => a[(r() * a.length) | 0];
const PI = Math.PI;

// =====================================================================================================================
// geometry parts (all non-indexed with position / normal / color; UVs are added in world space after merging)
// =====================================================================================================================
let SEG = 2, CSEG = 1; // bevel segments + cylinder segment scale; set by createStage / makeStageProps (synchronous builds only)
let RMIN = .12; // parts thinner than this get a plain box (a bevel there is sub-pixel on a phone)
export function setDetail(low) { SEG = 1; RMIN = low ? .3 : .16; CSEG = low ? .62 : 1; }
const _c = new THREE.Color();
function prep(g, color) {
  if (g.index) { const n = g.toNonIndexed(); g.dispose(); g = n; }
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count, a = new Float32Array(n * 3); _c.set(color);
  for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const xf = (g, x, y, z, ry = 0, rx = 0, rz = 0) => { if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); return g.translate(x, y, z); };
const cs = n => Math.max(5, Math.round(n * CSEG));
/** Part builders. Positions are part CENTRES (y included), sizes in metres. */
export const P = {
  box: (w, h, d, c, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => prep(xf(new THREE.BoxGeometry(w, h, d), x, y, z, ry, rx, rz), c),
  rbox: (w, h, d, c, x = 0, y = 0, z = 0, ry = 0, rad = .035, rx = 0, rz = 0) => { const r = Math.min(rad, w / 2 - .002, h / 2 - .002, d / 2 - .002); return prep(xf(r > .004 && Math.min(w, h, d) >= RMIN ? new RoundedBoxGeometry(w, h, d, SEG, r) : new THREE.BoxGeometry(w, h, d), x, y, z, ry, rx, rz), c); },
  cyl: (rt, rb, h, c, x = 0, y = 0, z = 0, seg = 12, rx = 0, rz = 0, ry = 0) => prep(xf(new THREE.CylinderGeometry(rt, rb, h, cs(seg)), x, y, z, ry, rx, rz), c),
  lathe: (pts, c, x = 0, y = 0, z = 0, seg = 14) => prep(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), cs(seg)).translate(x, y, z), c),
  sph: (r, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => prep(new THREE.SphereGeometry(r, cs(10), Math.max(4, Math.round(7 * CSEG))).scale(sx, sy, sz).translate(x, y, z), c),
  tor: (R, t, c, x = 0, y = 0, z = 0, rx = PI / 2, ry = 0, seg = 16, arc = PI * 2) => prep(xf(new THREE.TorusGeometry(R, t, Math.max(4, Math.round(6 * CSEG)), cs(seg), arc), x, y, z, ry, rx, 0), c),
  cap: (r, l, c, x = 0, y = 0, z = 0, rx = 0, rz = 0, ry = 0) => prep(xf(new THREE.CapsuleGeometry(r, l, 2, cs(9)), x, y, z, ry, rx, rz), c),
  /** a prism from a 2-D outline (x,y) extruded along z by depth d (gable roofs, ramps, tent ends) */
  prism: (pts, d, c, x = 0, y = 0, z = 0, ry = 0) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return prep(xf(g, x, y, z, ry), c); },
};
/** world/local-space UVs: project each vertex on the plane of its dominant normal axis (s = repeats per metre) */
export function worldUV(g, s = 1, ox = 0, oz = 0) {
  const p = g.attributes.position, n = g.attributes.normal, c = p.count, uv = new Float32Array(c * 2);
  for (let i = 0; i < c; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let u, v; const X = p.getX(i) + ox, Y = p.getY(i), Z = p.getZ(i) + oz;
    if (ay >= ax && ay >= az) { u = X; v = Z; } else if (ax >= az) { u = Z; v = Y; } else { u = X; v = Y; } uv[i * 2] = u * s; uv[i * 2 + 1] = v * s; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
/** baked contact shadow: darken vertices near y0 (k = strength, hh = fade height) */
function bakeAO(g, k = .42, hh = .5, y0 = 0) { if (!k) return g; const p = g.attributes.position, c = g.attributes.color; for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / hh)), f = 1 - k * (1 - t * t * (3 - 2 * t)); c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f); } return g; }
export function mergeParts(parts, { uv = 1.6, ao = .42, aoH = .45 } = {}) { const list = parts.flat().filter(Boolean); const g = mergeGeometries(list, false); for (const q of list) q.dispose(); worldUV(g, uv); bakeAO(g, ao, aoH); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }

// =====================================================================================================================
// procedural textures (512-unit design space, drawn at 512 px 'high' / 256 px 'low'), all tile seamlessly
// =====================================================================================================================
const FONT = '"Arial Black", Impact, "Helvetica Neue", system-ui, sans-serif';
export function text(x, s, X, Y, px, fill, stroke, lw = 0, w = '900', font = FONT) { x.font = w + ' ' + px + 'px ' + font; x.textAlign = 'center'; x.textBaseline = 'middle'; if (stroke) { x.lineWidth = lw || px / 7; x.strokeStyle = stroke; x.lineJoin = 'round'; x.strokeText(s, X, Y); } x.fillStyle = fill; x.fillText(s, X, Y); }
export function poly(x, pts, fill, stroke, lw = 4) { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.lineWidth = lw; x.strokeStyle = stroke; x.stroke(); } }
const wrap9 = (cx, cy, rad, fn, W = 512, H = 512) => { for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) { const X = cx + dx, Y = cy + dy; if (X + rad < 0 || X - rad > W || Y + rad < 0 || Y - rad > H) continue; fn(X, Y); } };
export function blots(x, r, n, cols, rmin, rmax) { for (let i = 0; i < n; i++) { const cx = r() * 512, cy = r() * 512, rad = rmin + r() * (rmax - rmin), c = pick(r, cols), sy = .5 + r() * .9; wrap9(cx, cy, rad, (X, Y) => { x.save(); x.translate(X, Y); x.scale(1, sy); const g = x.createRadialGradient(0, 0, 0, 0, 0, rad); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(-rad, -rad, rad * 2, rad * 2); x.restore(); }); } }
export function speckle(x, r, n, cols, s = 2) { for (let i = 0; i < n; i++) { x.fillStyle = pick(r, cols); x.fillRect(r() * 512, r() * 512, s * (.5 + r()), s * (.5 + r())); } }
export function streaks(x, r, n, col, maxL = 300) { for (let i = 0; i < n; i++) { const X = r() * 512, Y0 = r() * 512, L = 40 + r() * maxL, w = 2 + r() * 9; const g = x.createLinearGradient(0, Y0, 0, Y0 + L); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(X, Y0, w, L); if (Y0 + L > 512) x.fillRect(X, Y0 - 512, w, L); } }
export function cracks(x, r, n, col = 'rgba(20,18,16,.55)', lw = 1.6) { x.strokeStyle = col; x.lineCap = 'round'; for (let i = 0; i < n; i++) { let X = 30 + r() * 452, Y = 30 + r() * 452, a = r() * PI * 2; x.lineWidth = lw * (.6 + r()); x.beginPath(); x.moveTo(X, Y); const seg = 6 + (r() * 14 | 0); for (let k = 0; k < seg; k++) { a += (r() - .5) * 1.1; X += Math.cos(a) * (6 + r() * 12); Y += Math.sin(a) * (6 + r() * 12); X = Math.max(2, Math.min(510, X)); Y = Math.max(2, Math.min(510, Y)); x.lineTo(X, Y); if (r() < .15) { x.moveTo(X, Y); } } x.stroke(); } }
function grain(x, r, a = .06) { speckle(x, r, 2600, ['rgba(0,0,0,' + a + ')', 'rgba(255,255,255,' + a * .8 + ')'], 2); }
/** cast / poured concrete: blotchy, stained, cracked; o.ties = form-tie holes, o.seams = panel seams */
export const drawConcrete = (o = {}) => (x, r) => { x.fillStyle = o.base || '#8b8a85'; x.fillRect(0, 0, 512, 512); blots(x, r, 40, ['rgba(255,255,255,.07)', 'rgba(0,0,0,.08)', 'rgba(90,70,50,.08)'], 30, 140); grain(x, r, .07); streaks(x, r, o.streaks ?? 26, 'rgba(40,34,28,.16)'); cracks(x, r, o.cracks ?? 7);
  if (o.seams) { x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(0, 0, 512, 3); x.fillRect(0, 0, 3, 512); x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(0, 3, 512, 2); }
  if (o.ties) { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const X = 128 + i * 256, Y = 128 + j * 256; x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.arc(X, Y, 6, 0, 7); x.fill(); x.fillStyle = 'rgba(70,40,20,.25)'; x.fillRect(X - 2, Y + 4, 4, 30 + r() * 30); } }
  if (o.lines) o.lines(x, r); blots(x, r, 12, ['rgba(30,26,20,.14)'], 20, 70); };
/** glazed subway tiles (stacked bond) with a coloured band, chipped / missing tiles, grime that gets heavier toward the bottom */
export const drawTiles = (o = {}) => (x, r) => { const tw = o.tw || 64, th = o.th || 32, G = o.grout || '#3f3d38'; x.fillStyle = G; x.fillRect(0, 0, 512, 512);
  for (let Y = 0; Y < 512; Y += th) for (let X = 0; X < 512; X += tw) { const band = o.band && Y >= o.band[0] && Y < o.band[1]; const base = band ? o.bandColor : (o.color || '#d9d6c8'); x.fillStyle = base; x.fillRect(X + 2, Y + 2, tw - 4, th - 4); const v = (r() - .5) * .12; x.fillStyle = v > 0 ? 'rgba(255,255,255,' + v + ')' : 'rgba(0,0,0,' + (-v) + ')'; x.fillRect(X + 2, Y + 2, tw - 4, th - 4);
    x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(X + 3, Y + 3, tw - 6, 2); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(X + 3, Y + th - 5, tw - 6, 2); if (r() < .025) { x.fillStyle = '#4a4740'; x.fillRect(X + 2, Y + 2, tw - 4, th - 4); speckle(x, () => r(), 0, ['#000']); } else if (r() < .05) { x.fillStyle = 'rgba(60,55,48,.7)'; poly(x, [[X + 2, Y + 2], [X + tw * .4, Y + 2], [X + 2, Y + th * .7]], 'rgba(70,64,56,.85)'); } }
  const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(40,32,22,' + (o.dirt ?? .28) + ')'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); blots(x, r, 16, ['rgba(60,50,30,.16)', 'rgba(0,0,0,.12)'], 30, 120); streaks(x, r, 18, 'rgba(70,55,30,.18)', 220); };
/** corrugated / ribbed sheet metal with rust runs */
export const drawCorrugated = (o = {}) => (x, r) => { x.fillStyle = o.base || '#7d8478'; x.fillRect(0, 0, 512, 512); const p = o.period || 32; for (let X = 0; X < 512; X += p) { const g = x.createLinearGradient(X, 0, X + p, 0); g.addColorStop(0, 'rgba(0,0,0,.28)'); g.addColorStop(.35, 'rgba(255,255,255,.14)'); g.addColorStop(.6, 'rgba(255,255,255,.04)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); x.fillStyle = g; x.fillRect(X, 0, p, 512); }
  blots(x, r, 26, ['rgba(120,60,20,.22)', 'rgba(150,80,30,.18)', 'rgba(0,0,0,.12)'], 20, 90); streaks(x, r, 40, 'rgba(110,50,15,.32)', 260); grain(x, r, .05); for (let Y = 0; Y < 512; Y += 128) { x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, Y, 512, 2); for (let X = p / 2; X < 512; X += p) { x.fillStyle = 'rgba(40,30,20,.55)'; x.beginPath(); x.arc(X, Y + 8, 2.2, 0, 7); x.fill(); } } };
/** light, almost-white dirt / scuff layer multiplied over every vertex-coloured prop (keeps the prop colours readable) */
export const drawGrime = (o = {}) => (x, r) => { x.fillStyle = o.base || '#efede7'; x.fillRect(0, 0, 512, 512); blots(x, r, 44, ['rgba(80,60,40,.10)', 'rgba(0,0,0,.08)', 'rgba(120,70,30,.10)'], 20, 110); speckle(x, r, 2200, ['rgba(0,0,0,.08)', 'rgba(255,255,255,.12)', 'rgba(90,60,30,.08)'], 2);
  x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 1; for (let i = 0; i < 60; i++) { const X = r() * 512, Y = r() * 512, a = r() * PI; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(a) * (8 + r() * 30), Y + Math.sin(a) * (8 + r() * 30)); x.stroke(); } streaks(x, r, 14, 'rgba(70,50,30,.12)', 160); };
export const drawAsphalt = (o = {}) => (x, r) => { x.fillStyle = o.base || '#3b3c3e'; x.fillRect(0, 0, 512, 512); speckle(x, r, 5000, ['#2c2d2f', '#4a4b4e', '#55565a', '#333436'], 2.4); blots(x, r, 30, ['rgba(0,0,0,.16)', 'rgba(255,255,255,.05)', 'rgba(60,50,30,.10)'], 30, 130); cracks(x, r, o.cracks ?? 10, 'rgba(10,10,10,.6)', 2); if (o.lines) o.lines(x, r); };
export const drawGravel = (o = {}) => (x, r) => { x.fillStyle = o.base || '#4f4a43'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 2600; i++) { const X = r() * 512, Y = r() * 512, s = 2 + r() * 5, v = 50 + r() * 70 | 0; x.fillStyle = 'rgb(' + v + ',' + (v - 4) + ',' + (v - 10) + ')'; x.beginPath(); x.ellipse(X, Y, s, s * (.6 + r() * .4), r() * 3, 0, 7); x.fill(); } blots(x, r, 22, ['rgba(20,14,8,.25)', 'rgba(90,60,30,.15)'], 30, 110); };
export const drawPlanks = (o = {}) => (x, r) => { const w = o.w || 64; for (let X = 0; X < 512; X += w) { x.fillStyle = 'hsl(' + (o.h ?? 28) + ',' + (o.s ?? 32) + '%,' + ((o.l ?? 36) + (r() - .5) * 10) + '%)'; x.fillRect(X, 0, w, 512); x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 1.2; for (let k = 0; k < 7; k++) { const gx = X + 4 + r() * (w - 8); x.beginPath(); x.moveTo(gx, 0); x.bezierCurveTo(gx + (r() - .5) * 10, 170, gx + (r() - .5) * 10, 340, gx, 512); x.stroke(); } x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(X, 0, 2, 512); const j = r() * 512; x.fillRect(X, j, w, 2); x.fillStyle = 'rgba(30,20,10,.6)'; x.beginPath(); x.arc(X + w / 2, j + 10, 2, 0, 7); x.arc(X + w / 2, j - 10, 2, 0, 7); x.fill(); } blots(x, r, 22, ['rgba(0,0,0,.14)', 'rgba(255,240,200,.06)'], 30, 120); grain(x, r, .05); };
export const drawCarpet = (o = {}) => (x, r) => { x.fillStyle = o.base || '#5a2430'; x.fillRect(0, 0, 512, 512); const c2 = o.c2 || '#2f6a66', c3 = o.c3 || '#c9a24a'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const X = i * 128 + 64, Y = j * 128 + 64; poly(x, [[X, Y - 50], [X + 50, Y], [X, Y + 50], [X - 50, Y]], null, c2, 7); poly(x, [[X, Y - 22], [X + 22, Y], [X, Y + 22], [X - 22, Y]], c3); } speckle(x, r, 6000, ['rgba(0,0,0,.14)', 'rgba(255,255,255,.06)'], 1.6); blots(x, r, 18, ['rgba(40,25,10,.28)', 'rgba(0,0,0,.22)'], 20, 90); };
export const drawTerrazzo = (o = {}) => (x, r) => { x.fillStyle = o.base || '#cfc7b6'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 1400; i++) { x.fillStyle = pick(r, ['#8e8576', '#e9e3d6', '#6f6658', '#b3a28a', '#a14f3c', '#46505a']); x.beginPath(); x.ellipse(r() * 512, r() * 512, 1.5 + r() * 4, 1 + r() * 3, r() * 3, 0, 7); x.fill(); } x.fillStyle = o.line || 'rgba(70,60,50,.55)'; for (let i = 0; i < 2; i++) { x.fillRect(i * 256, 0, 3, 512); x.fillRect(0, i * 256, 512, 3); } blots(x, r, 24, ['rgba(60,45,30,.12)', 'rgba(0,0,0,.08)', 'rgba(255,255,255,.08)'], 30, 140); streaks(x, r, 6, 'rgba(50,40,30,.1)', 120); };
export const drawBrick = (o = {}) => (x, r) => { x.fillStyle = o.mortar || '#8c857a'; x.fillRect(0, 0, 512, 512); const rh = 512 / 24; for (let row = 0; row < 24; row++) for (let c = -1; c < 9; c++) { const X = c * 64 + (row % 2 ? 32 : 0), Y = row * rh; x.fillStyle = 'hsl(' + ((o.h ?? 12) + r() * 10) + ',' + (30 + r() * 20) + '%,' + ((o.l ?? 32) + r() * 12) + '%)'; x.fillRect(X + 2, Y + 2, 60, rh - 3); } grain(x, r, .08); blots(x, r, 26, ['rgba(0,0,0,.14)', 'rgba(255,255,255,.08)', 'rgba(60,70,50,.14)'], 30, 120); streaks(x, r, 18, 'rgba(30,25,20,.2)', 220); };
export const drawStucco = (o = {}) => (x, r) => { x.fillStyle = o.base || '#c9b79a'; x.fillRect(0, 0, 512, 512); speckle(x, r, 7000, ['rgba(0,0,0,.07)', 'rgba(255,255,255,.1)'], 2); blots(x, r, 36, ['rgba(80,60,30,.13)', 'rgba(0,0,0,.09)', 'rgba(255,255,255,.08)'], 30, 140); streaks(x, r, 30, 'rgba(60,45,25,.2)', 260); cracks(x, r, 6, 'rgba(50,40,30,.45)', 1.3); if (o.band) { x.fillStyle = o.band; x.fillRect(0, 440, 512, 72); blots(x, r, 8, ['rgba(0,0,0,.18)'], 20, 60); } };
export const drawPlate = (o = {}) => (x, r) => { x.fillStyle = o.base || '#6b6e70'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { const X = i * 32 + (j % 2 ? 16 : 0) + 8, Y = j * 32 + 8; x.save(); x.translate(X, Y); x.rotate(j % 2 ? .8 : -.8); x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(-9, -2, 18, 4); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(-9, 2, 18, 1.5); x.restore(); } blots(x, r, 24, ['rgba(110,55,20,.25)', 'rgba(0,0,0,.18)'], 20, 90); grain(x, r, .05); };
/** radial light-pool gradient for the additive floor glows */
const drawGlow = (x) => { const g = x.createRadialGradient(256, 256, 0, 256, 256, 256); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); };

/** atlas of n x n cells; each cell fn draws in a (S x S) box with S = 512 / n */
export const drawAtlas = (cells, n = 4) => (x, r) => { const S = 512 / n; cells.forEach((fn, i) => { if (!fn) return; x.save(); x.translate((i % n) * S, ((i / n) | 0) * S); x.beginPath(); x.rect(0, 0, S, S); x.clip(); fn(x, r, S); x.restore(); }); };
export function atlasUV(i, n = 4) { const c = i % n, ro = (i / n) | 0, e = .004; return [c / n + e, 1 - (ro + 1) / n + e, (c + 1) / n - e, 1 - ro / n - e]; }
/** shared decal atlas (4 x 4): 0 oil, 1 crack web, 2 rust bloom, 3 puddle, 4 tag A, 5 tag B, 6 boot prints, 7 litter, 8 bullet holes, 9 burn, 10 dark smear,
 *  11 hazard chevrons, 12 arrow stencil, 13 manhole, 14 leaves + dust, 15 drain grate */
export const DECALS = { oil: 0, crack: 1, rust: 2, puddle: 3, tagA: 4, tagB: 5, boots: 6, litter: 7, holes: 8, burn: 9, smear: 10, chevron: 11, arrow: 12, manhole: 13, leaves: 14, drain: 15 };
const blob = (x, r, cx, cy, rad, col, n = 9) => { x.fillStyle = col; x.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * PI * 2, rr = rad * (.65 + r() * .45); i ? x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : x.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.closePath(); x.fill(); };
const rad = (x, cx, cy, R, c0, c1 = 'rgba(0,0,0,0)') => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, R); g.addColorStop(0, c0); g.addColorStop(1, c1); x.fillStyle = g; x.fillRect(cx - R, cy - R, R * 2, R * 2); };
export const decalCells = [
  (x, r, S) => { rad(x, S / 2, S / 2, S * .48, 'rgba(10,8,6,.75)'); for (let i = 0; i < 5; i++) blob(x, r, S * (.3 + r() * .4), S * (.3 + r() * .4), S * (.06 + r() * .1), 'rgba(5,5,5,.45)'); rad(x, S * .45, S * .45, S * .12, 'rgba(90,60,120,.25)'); },
  (x, r, S) => { x.strokeStyle = 'rgba(15,12,10,.8)'; x.lineCap = 'round'; for (let i = 0; i < 7; i++) { let X = S / 2, Y = S / 2, a = i / 7 * PI * 2 + r() * .4; x.lineWidth = 2.2; x.beginPath(); x.moveTo(X, Y); for (let k = 0; k < 7; k++) { a += (r() - .5) * .8; X += Math.cos(a) * S * .06; Y += Math.sin(a) * S * .06; x.lineTo(X, Y); x.lineWidth = Math.max(.6, 2.2 - k * .3); } x.stroke(); } },
  (x, r, S) => { rad(x, S / 2, S / 2, S * .46, 'rgba(120,52,14,.7)'); for (let i = 0; i < 30; i++) { x.fillStyle = 'rgba(' + (90 + r() * 70 | 0) + ',40,10,.6)'; x.beginPath(); x.arc(S * (.2 + r() * .6), S * (.2 + r() * .6), 1 + r() * 4, 0, 7); x.fill(); } },
  (x, r, S) => { blob(x, r, S / 2, S / 2, S * .44, 'rgba(25,30,34,.7)', 14); blob(x, r, S * .46, S * .48, S * .3, 'rgba(70,85,95,.45)', 12); x.fillStyle = 'rgba(220,235,255,.25)'; x.fillRect(S * .3, S * .38, S * .25, 3); },
  (x, r, S) => { x.save(); x.translate(S / 2, S / 2); x.rotate(-.15); text(x, 'KEEM', 0, 0, S * .3, '#e8e8e8', '#151515', S * .06); x.restore(); x.fillStyle = 'rgba(230,230,230,.8)'; for (let i = 0; i < 6; i++) x.fillRect(S * (.2 + r() * .6), S * .6, 2, S * (.08 + r() * .2)); },
  (x, r, S) => { x.save(); x.translate(S / 2, S / 2); x.rotate(.1); text(x, 'LKS', 0, -S * .05, S * .34, '#d83a2a', '#101010', S * .05); text(x, 'RUN', 0, S * .26, S * .18, '#f2c230', '#101010', S * .03); x.restore(); },
  (x, r, S) => { x.fillStyle = 'rgba(30,22,14,.55)'; for (let i = 0; i < 6; i++) { const X = S * (.3 + (i % 2) * .25), Y = S * (.9 - i * .14); x.save(); x.translate(X, Y); x.rotate(.1); x.beginPath(); x.ellipse(0, 0, S * .045, S * .07, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(0, S * .09, S * .04, S * .03, 0, 0, 7); x.fill(); x.restore(); } },
  (x, r, S) => { for (let i = 0; i < 9; i++) { x.save(); x.translate(S * (.15 + r() * .7), S * (.15 + r() * .7)); x.rotate(r() * 3); x.fillStyle = pick(r, ['rgba(230,225,210,.9)', 'rgba(200,190,170,.9)', 'rgba(180,60,50,.85)', 'rgba(60,90,160,.85)']); x.fillRect(-S * .07, -S * .05, S * .14, S * .1); x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(-S * .05, -S * .02, S * .1, 1.5); x.restore(); } },
  (x, r, S) => { for (let i = 0; i < 7; i++) { const X = S * (.15 + r() * .7), Y = S * (.15 + r() * .7); rad(x, X, Y, S * .07, 'rgba(0,0,0,.5)'); x.fillStyle = '#0d0d0d'; x.beginPath(); x.arc(X, Y, S * .022, 0, 7); x.fill(); x.strokeStyle = 'rgba(200,200,200,.35)'; x.lineWidth = 1; x.beginPath(); x.arc(X, Y, S * .035, 0, 7); x.stroke(); } },
  (x, r, S) => { rad(x, S / 2, S / 2, S * .48, 'rgba(8,6,4,.85)'); rad(x, S / 2, S / 2, S * .2, 'rgba(0,0,0,.6)'); for (let i = 0; i < 12; i++) blob(x, r, S * (.2 + r() * .6), S * (.2 + r() * .6), S * .03, 'rgba(60,50,40,.5)', 6); },
  (x, r, S) => { x.fillStyle = 'rgba(70,14,10,.6)'; x.save(); x.translate(S / 2, S / 2); x.rotate(.6); x.beginPath(); x.ellipse(0, 0, S * .4, S * .1, 0, 0, 7); x.fill(); x.restore(); for (let i = 0; i < 9; i++) blob(x, r, S * (.2 + r() * .6), S * (.3 + r() * .4), S * .025, 'rgba(60,10,8,.6)', 6); },
  (x, r, S) => { x.fillStyle = 'rgba(232,180,30,.85)'; for (let i = 0; i < 3; i++) poly(x, [[S * .15 + i * S * .25, S * .2], [S * .3 + i * S * .25, S * .5], [S * .15 + i * S * .25, S * .8], [S * .27 + i * S * .25, S * .8], [S * .42 + i * S * .25, S * .5], [S * .27 + i * S * .25, S * .2]], 'rgba(232,180,30,.85)'); x.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 40; i++) x.fillRect(r() * S, r() * S, 3, 3); },
  (x, r, S) => { poly(x, [[S * .4, S * .9], [S * .6, S * .9], [S * .6, S * .45], [S * .78, S * .45], [S * .5, S * .1], [S * .22, S * .45], [S * .4, S * .45]], 'rgba(235,235,225,.8)'); x.fillStyle = 'rgba(0,0,0,.3)'; for (let i = 0; i < 50; i++) x.fillRect(r() * S, r() * S, 3, 3); },
  (x, r, S) => { x.fillStyle = '#2a2a2a'; x.beginPath(); x.arc(S / 2, S / 2, S * .44, 0, 7); x.fill(); x.strokeStyle = '#555'; x.lineWidth = 3; x.beginPath(); x.arc(S / 2, S / 2, S * .4, 0, 7); x.stroke(); x.strokeStyle = '#444'; x.lineWidth = 2; for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(S * .2, S / 2 + i * S * .09); x.lineTo(S * .8, S / 2 + i * S * .09); x.stroke(); } rad(x, S / 2, S / 2, S * .45, 'rgba(120,60,20,.0)', 'rgba(120,60,20,.0)'); x.fillStyle = 'rgba(130,70,30,.35)'; x.beginPath(); x.arc(S * .4, S * .6, S * .15, 0, 7); x.fill(); },
  (x, r, S) => { rad(x, S / 2, S / 2, S * .45, 'rgba(60,50,35,.35)'); for (let i = 0; i < 14; i++) { x.save(); x.translate(S * (.15 + r() * .7), S * (.15 + r() * .7)); x.rotate(r() * 6); x.fillStyle = pick(r, ['rgba(120,80,30,.85)', 'rgba(90,60,25,.85)', 'rgba(140,100,40,.8)']); x.beginPath(); x.ellipse(0, 0, S * .05, S * .025, 0, 0, 7); x.fill(); x.restore(); } },
  (x, r, S) => { x.fillStyle = '#1d1d1d'; x.fillRect(S * .1, S * .25, S * .8, S * .5); x.fillStyle = '#3a3a3a'; for (let i = 0; i < 9; i++) x.fillRect(S * .14 + i * S * .08, S * .29, S * .04, S * .42); rad(x, S / 2, S / 2, S * .5, 'rgba(70,40,15,.25)'); },
];
/** helpers for sign atlases: a framed sign with 1-2 lines of text */
export function signCell(lines, bg, fg, { border = null, px = .26, glow = false, sub = null } = {}) { return (x, r, S) => { x.fillStyle = bg; x.fillRect(0, 0, S, S); if (border) { x.strokeStyle = border; x.lineWidth = S * .05; x.strokeRect(S * .05, S * .05, S * .9, S * .9); } const L = lines.length; lines.forEach((t, i) => { const fs = S * px * Math.min(1, 6 / Math.max(4, t.length)); if (glow) { x.shadowColor = fg; x.shadowBlur = S * .08; } text(x, t, S / 2, S / 2 + (i - (L - 1) / 2) * fs * 1.15, fs, fg); x.shadowBlur = 0; }); if (sub) text(x, sub, S / 2, S * .86, S * .09, fg); blots(x, r, 0, ['#000'], 1, 2); x.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 30; i++) x.fillRect(r() * S, r() * S, 2, 2); }; }

/** -> { tex: { key: CanvasTexture }, dispose() }. defs[key] = { draw(x, r), hero?: true (512 at 'high'), w?, h?, clamp?, color?: false (data, not sRGB) } */
export function makeTextures(defs, quality, seed = 4242) {
  const tex = {}; let s = seed;
  for (const [name, d] of Object.entries(defs)) {
    const S = d.size || ((quality === 'low' || !d.hero) ? 256 : 512); const cv = document.createElement('canvas'); cv.width = S; cv.height = S; const x = cv.getContext('2d', { willReadFrequently: true }); x.scale(S / 512, S / 512);
    d.draw(x, rng(s += 7919));
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = quality === 'low' ? 1 : 4; t.userData.keepCpu = true; t.userData.arena = name; if (!d.clamp) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } tex[name] = t;
  }
  return { tex, dispose() { for (const t of Object.values(tex)) { try { const im = t.image; t.dispose(); if (im && im.width) { im.width = 1; im.height = 1; } } catch (e) { /* gl */ } } } };
}

// =====================================================================================================================
// shared prop kinds (f = [w, d, h] footprint of the UNSCALED model; geo() builds parts with the base on y = 0, front facing +z)
// =====================================================================================================================
const ribbedDrum = (c, rr = .3, h = .88) => [P.lathe([[0, 0], [rr - .01, 0], [rr, .02], [rr, h * .3], [rr + .015, h * .32], [rr, h * .34], [rr, h * .66], [rr + .015, h * .68], [rr, h * .7], [rr, h - .02], [rr - .01, h], [0, h]], c, 0, 0, 0, 16), P.cyl(.04, .04, .025, '#3a3a3a', rr * .5, h + .01, .1, 8), P.cyl(.025, .025, .02, '#3a3a3a', -rr * .5, h + .01, -.08, 6)];
export const KIT_KINDS = {
  crate: { f: [1.1, 1.1, 1.0], climb: true, geo: () => { const W = '#a07a4c', D = '#7b5a35', p = [P.rbox(1.0, .92, 1.0, W, 0, .5, 0, 0, .03)]; for (const s of [-1, 1]) { p.push(P.rbox(1.06, .12, .12, D, 0, .08, s * .47), P.rbox(1.06, .12, .12, D, 0, .92, s * .47), P.rbox(.12, .12, 1.06, D, s * .47, .08, 0), P.rbox(.12, .12, 1.06, D, s * .47, .92, 0)); for (const t of [-1, 1]) p.push(P.rbox(.12, .9, .12, D, s * .47, .5, t * .47)); } p.push(P.box(1.25, .08, .1, D, 0, .5, .505, 0, 0, .72), P.box(1.25, .08, .1, D, 0, .5, -.505, 0, 0, -.72)); return p; } },
  barrel: { f: [.66, .66, .9], climb: true, geo: () => ribbedDrum('#ffffff') },
  trash: { f: [.62, .62, .98], climb: true, geo: () => [P.lathe([[0, 0], [.25, 0], [.27, .04], [.3, .86], [.31, .9], [.29, .92], [0, .92]], '#ffffff', 0, 0, 0, 14), P.lathe([[0, .9], [.32, .9], [.33, .93], [.22, .98], [0, .99]], '#d9d9d9', 0, 0, 0, 14), P.tor(.3, .015, '#9a9a9a', 0, .45, 0), P.box(.14, .04, .05, '#2a2a2a', 0, 1.0, 0)] },
  bench: { f: [1.9, .62, .85], climb: true, geo: () => { const W = '#9b6a3a', M = '#2c2e31', p = []; for (let i = 0; i < 4; i++) p.push(P.rbox(1.8, .045, .12, W, 0, .46, -.2 + i * .13, 0, .015)); for (let i = 0; i < 3; i++) p.push(P.rbox(1.8, .1, .035, W, 0, .6 + i * .12, -.29, 0, .012, -.18)); for (const s of [-1, 1]) { p.push(P.rbox(.06, .44, .06, M, s * .78, .22, .2), P.rbox(.06, .44, .06, M, s * .78, .22, -.22), P.rbox(.06, .05, .5, M, s * .78, .42, 0), P.rbox(.05, .45, .05, M, s * .78, .66, -.29, 0, .01, -.18), P.rbox(.06, .05, .46, M, s * .78, .62, -.02)); } return p; } },
  vending: { f: [1.0, .85, 1.95], climb: false, mat: 'metal', geo: () => { const p = [P.rbox(1.0, 1.9, .8, '#c62828', 0, .96, 0, 0, .04), P.rbox(.96, .08, .82, '#1d1d1d', 0, .04, 0), P.box(.62, 1.15, .02, '#202428', -.13, 1.12, .405), P.box(.22, .5, .02, '#1a1a1a', .35, 1.3, .405), P.box(.6, .2, .06, '#141414', -.13, .3, .41), P.box(.06, .2, .04, '#bdbdbd', .35, .9, .42)]; const CS = ['#e53935', '#ffd740', '#69f0ae', '#40c4ff', '#ff6e40', '#ffffff']; for (let rw = 0; rw < 5; rw++) for (let c = 0; c < 5; c++) p.push(P.cyl(.035, .035, .13, CS[(rw * 2 + c) % 6], -.37 + c * .12, .7 + rw * .21, .33, 8)); return p; },
    glow: () => [P.box(.56, .14, .02, '#ffe9b0', -.13, 1.78, .412), P.box(.58, 1.1, .01, '#9fd8ff', -.13, 1.12, .3), P.box(.14, .08, .02, '#7dff9a', .35, 1.45, .415)] },
  cone: { f: [.46, .46, .72], climb: false, nocol: true, geo: () => [P.rbox(.46, .045, .46, '#1c1c1c', 0, .023, 0, 0, .02), P.lathe([[.17, .04], [.03, .72], [0, .72]], '#ff5a14', 0, 0, 0, 14), P.lathe([[.115, .3], [.085, .45]], '#f3f3f3', 0, 0, 0, 14), P.cyl(.112, .087, .14, '#f4f4f4', 0, .37, 0, 14)] },
  tires: { f: [.9, .9, .62], climb: true, geo: () => { const p = []; for (let i = 0; i < 3; i++) p.push(P.tor(.32, .12, '#1b1b1c', (i % 2 ? .03 : -.03), .1 + i * .205, 0, PI / 2, 0, 18)); p.push(P.cyl(.2, .2, .03, '#4a4a4a', 0, .2, 0, 12)); return p; } },
  suitcase: { f: [.55, .3, .74], climb: false, geo: () => [P.rbox(.5, .62, .24, '#ffffff', 0, .34, 0, 0, .05), P.rbox(.52, .04, .25, '#2b2b2b', 0, .34, 0, 0, .015), P.box(.16, .05, .04, '#1d1d1d', 0, .69, 0), P.cyl(.012, .012, .07, '#9a9a9a', -.06, .67, 0, 6), P.cyl(.012, .012, .07, '#9a9a9a', .06, .67, 0, 6), P.cyl(.03, .03, .03, '#111', -.19, .025, .08, 8, 0, PI / 2), P.cyl(.03, .03, .03, '#111', .19, .025, .08, 8, 0, PI / 2)] },
  plant: { f: [.7, .7, 1.4], climb: false, geo: () => { const p = [P.lathe([[0, 0], [.2, 0], [.28, .45], [.3, .47], [.28, .49], [0, .49]], '#6e4a34', 0, 0, 0, 14), P.cyl(.25, .25, .02, '#3a2a1c', 0, .47, 0, 12)]; const r = rng(31); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2, l = .45 + r() * .4; p.push(P.box(.09, l, .02, i % 2 ? '#3f6b2f' : '#567f37', Math.cos(a) * .12, .5 + l / 2 * .9, Math.sin(a) * .12, -a, Math.sin(a) * .5, -Math.cos(a) * .5)); } p.push(P.sph(.16, '#4d7a34', 0, .75, 0, 1, 1.3, 1)); return p; } },
  lamp: { f: [.5, .5, 1.62], climb: false, geo: () => [P.cyl(.18, .2, .04, '#2a2a2a', 0, .02, 0, 14), P.cyl(.016, .016, 1.3, '#3a3a3a', 0, .67, 0, 6), P.lathe([[.1, 1.3], [.21, 1.58], [.2, 1.59], [.09, 1.31]], '#e8dcc0', 0, 0, 0, 16)], glow: () => [P.cyl(.07, .1, .12, '#fff1c8', 0, 1.36, 0, 10)] },
};

// =====================================================================================================================
// the stage builder
// =====================================================================================================================
function gateGeo(w) { const p = []; const n = Math.round(w / .24); for (let i = 0; i <= n; i++) p.push(P.cyl(.032, .032, 3.4, '#3a3d44', -w / 2 + i * (w / n), 1.7, 0, 6)); for (const y of [.15, 1.2, 2.3, 3.3]) p.push(P.rbox(w, .12, .1, '#e0b000', 0, y, 0, 0, .02)); p.push(P.rbox(.14, 3.45, .14, '#b71c1c', -w / 2, 1.72, 0, 0, .03), P.rbox(.14, 3.45, .14, '#b71c1c', w / 2, 1.72, 0, 0, .03)); return mergeParts(p, { uv: 2, ao: .2 }); }

/**
 * CFG = { info, half, height, seed, textures: { key: def }  (MUST include grime, decals, signs, glow is added automatically), kinds: { name: kind },
 *         surfaces: { key: { rough, metal, color, uv } }  (material per surface texture), cage: { wallKey, trimKey }, ground: '#hex' }
 * layout(K) builds the stage with the K helpers below and returns { spawns: [[x,z],...] } (preferred hider spawns, local coords).
 */
export function createStage(scene, { origin = new THREE.Vector3(), quality = 'auto' } = {}, CFG, layout) {
  const Q = quality === 'low' ? 'low' : 'high', LOW = Q === 'low'; setDetail(LOW);
  const HALF = CFG.half, R = rng(CFG.seed || 1);
  const T = makeTextures(Object.assign({ glow: { draw: drawGlow, size: 64, clamp: true } }, CFG.textures), Q, (CFG.seed || 1) * 31); const tex = T.tex;
  const geos = [], mats = [], meshes = [];
  const group = new THREE.Group(); group.name = 'prophunt-' + CFG.info.id; group.position.copy(origin); const oy = origin.y;
  const colliders = [], propSpots = [], occ = [], floors = [], spawnOcc = [];
  const addCol = (x0, x1, z0, z1, top, tag, extra) => { const c = Object.assign({ min: new THREE.Vector3(x0 + origin.x, oy, z0 + origin.z), max: new THREE.Vector3(x1 + origin.x, oy + top, z1 + origin.z), x0: x0 + origin.x, x1: x1 + origin.x, z0: z0 + origin.z, z1: z1 + origin.z, top, tag, active: true }, extra); if (c.h == null) delete c.h; colliders.push(c); occ.push([x0, x1, z0, z1]); return c; };
  // ---- materials (shared, created once per build) ----
  const STD = (o) => { const m = new THREE.MeshStandardMaterial(o); mats.push(m); return m; };
  const surfMat = {}; const surf = key => { if (surfMat[key]) return surfMat[key]; const s = (CFG.surfaces && CFG.surfaces[key]) || {}; const gl = s.glow ?? .07; return (surfMat[key] = STD({ map: tex[key] || null, color: s.color || 0xffffff, vertexColors: true, roughness: s.rough ?? .88, metalness: s.metal ?? .05, emissive: gl && tex[key] ? 0xffffff : 0x000000, emissiveMap: gl && tex[key] ? tex[key] : null, emissiveIntensity: gl })); }; // glow = self-lit fraction of the texture (keeps unlit undersides readable without any light)
  const mProp = STD({ map: tex.grime, vertexColors: true, roughness: .8, metalness: .04, emissive: 0xffffff, emissiveMap: tex.grime, emissiveIntensity: .06 });
  const mMetal = STD({ map: tex.grime, vertexColors: true, roughness: .48, metalness: .6 });
  const mGlass = STD({ color: '#9fb7c4', transparent: true, opacity: .32, roughness: .08, metalness: .5, depthWrite: false });
  const mGlow = new THREE.MeshBasicMaterial({ vertexColors: true }); mats.push(mGlow);
  const mWater = STD({ color: '#2f6f78', roughness: .15, metalness: .3, emissive: '#0b2a2e', emissiveIntensity: .45, transparent: true, opacity: .9 });
  const mDecal = STD({ map: tex.decals, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: .9, metalness: 0 });
  const mSign = STD({ map: tex.signs, roughness: .7, metalness: .1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const mNeon = new THREE.MeshBasicMaterial({ map: tex.signs, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); mats.push(mNeon);
  const mPool = new THREE.MeshBasicMaterial({ map: tex.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: false, toneMapped: false, fog: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); mats.push(mPool);
  const MATS = { prop: mProp, metal: mMetal, glow: mGlow, glass: mGlass, water: mWater };
  // ---- buckets ----
  const surfParts = {}; const staticParts = { prop: [], metal: [], glow: [], glass: [], water: [] }; const quads = { decal: [], sign: [], neon: [] }; const pools = [];
  const inst = {}; const kinds = CFG.kinds; for (const k of Object.keys(kinds)) inst[k] = [];
  const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);
  const mat4 = (x, y, z, ry, sx, sy, sz) => _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(_up, ry), _s.set(sx, sy, sz)).clone();
  const N = n => Math.max(0, Math.round(n * (LOW ? .65 : 1)));
  const floorAt = (x, z) => { let y = 0; for (const f of floors) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 && f.y > y) y = f.y; return y; };
  /** textured box (world-space UVs). o: { color, uv (repeats/m), ao, col: tag|false, h (standable height), top } */
  function slab(key, x0, x1, z0, z1, y0, y1, o = {}) { const g = P.box(x1 - x0, y1 - y0, z1 - z0, o.color || '#ffffff', (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); worldUV(g, o.uv ?? ((CFG.surfaces && CFG.surfaces[key] && CFG.surfaces[key].uv) || .25)); if (o.ao !== 0) bakeAO(g, o.ao ?? .35, o.aoH ?? 1.4, y0); (surfParts[key] || (surfParts[key] = [])).push(g); let c = null; if (o.col) c = addCol(x0, x1, z0, z1, o.top ?? y1, o.col, o.h != null ? { h: o.h } : undefined); return c; }
  /** axis-aligned wall on the centre line (x0,z0)-(x1,z1); key = surface; trim = skirting + cap surface; no collider when tag === null */
  function wall(x0, z0, x1, z1, { h = 3.6, th = .3, key = 'wall', trim = null, color, tag = 'wall', y0 = 0, cap = true } = {}) {
    const alongX = Math.abs(z1 - z0) < 1e-6, lo = alongX ? Math.min(x0, x1) : Math.min(z0, z1), len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const bx0 = alongX ? lo : cx - th / 2, bx1 = alongX ? lo + len : cx + th / 2, bz0 = alongX ? cz - th / 2 : lo, bz1 = alongX ? cz + th / 2 : lo + len;
    slab(key, bx0, bx1, bz0, bz1, y0, y0 + h, { color });
    if (trim) { const e = .04; slab(trim, bx0 - (alongX ? 0 : e), bx1 + (alongX ? 0 : e), bz0 - (alongX ? e : 0), bz1 + (alongX ? e : 0), y0, y0 + .22, { ao: .2 }); if (cap) slab(trim, bx0 - (alongX ? 0 : e), bx1 + (alongX ? 0 : e), bz0 - (alongX ? e : 0), bz1 + (alongX ? e : 0), y0 + h - .14, y0 + h + .02, { ao: 0 }); }
    if (tag && y0 <= .01) return addCol(bx0, bx1, bz0, bz1, h, tag); if (tag && y0 > .01) return addCol(bx0, bx1, bz0, bz1, y0 + h, tag, { h: y0 + h }); return null; }
  /** wall with door / window gaps: gaps = [[from,to],...] measured along the wall from its low end; lintel above each gap */
  function wallGaps(x0, z0, x1, z1, gaps, o = {}) { const alongX = Math.abs(z1 - z0) < 1e-6, lo = alongX ? Math.min(x0, x1) : Math.min(z0, z1), hi = alongX ? Math.max(x0, x1) : Math.max(z0, z1); let a = lo; const h = o.h ?? 3.6, dh = o.doorH ?? 2.4;
    const seg = (s, e) => { if (e - s < .05) return; if (alongX) wall(s, z0, e, z0, o); else wall(x0, s, x0, e, o); };
    for (const [g0, g1] of gaps.slice().sort((p, q) => p[0] - q[0])) { seg(a, lo + g0); if (h > dh + .05) { const so = Object.assign({}, o, { h: h - dh, y0: (o.y0 || 0) + dh, tag: null }); if (alongX) wall(lo + g0, z0, lo + g1, z0, so); else wall(x0, lo + g0, x0, lo + g1, so); } a = lo + g1; } seg(a, hi); }
  /** raised floor (deck / platform / walkway) at height y; fill = surface key for a solid block below (else steel posts); rails = edges ['n','s','e','w'] with optional gaps per edge {n:[[a,b]]} */
  function deck(x0, x1, z0, z1, y, { key = 'deck', fill = null, th = .28, rails = [], railGaps = {}, posts = true, tag = 'deck', edge = null } = {}) {
    slab(key, x0, x1, z0, z1, y - th, y, { ao: 0 }); floors.push({ x0, x1, z0, z1, y }); addCol(x0, x1, z0, z1, y, tag, { h: y });
    if (edge) slab(edge, x0 - .02, x1 + .02, z0 - .02, z1 + .02, y - th - .06, y - th + .02, { ao: 0 });
    if (fill) slab(fill, x0, x1, z0, z1, 0, y - th, { aoH: 1.2 }); else if (posts) { const pp = []; for (let X = x0 + .2; X <= x1 - .19; X += Math.max(1, (x1 - x0 - .4) / Math.max(1, Math.round((x1 - x0) / 3)))) for (const Z of [z0 + .2, z1 - .2]) pp.push(P.rbox(.2, y - th, .2, '#5b5f63', X, (y - th) / 2, Z, 0, .03)); staticParts.metal.push(...pp); }
    for (const e of rails) { const gaps = railGaps[e] || []; const run = (a, b, fixed, alongX) => { if (b - a < .1) return; rail(alongX ? a : fixed, alongX ? fixed : a, alongX ? b : fixed, alongX ? fixed : b, y); };
      const along = e === 'n' || e === 's', fixed = e === 'n' ? z0 + .06 : e === 's' ? z1 - .06 : e === 'w' ? x0 + .06 : x1 - .06, lo = along ? x0 : z0, hi = along ? x1 : z1; let a = lo; for (const [g0, g1] of gaps) { run(a, lo + g0, fixed, along); a = lo + g1; } run(a, hi, fixed, along); } }
  /** guard rail from (x0,z0) to (x1,z1) on a floor at height y (posts every ~1.4 m, top + mid rail); collider stops people walking off (standable over 1.1 m only) */
  function rail(x0, z0, x1, z1, y, c = '#8a8f93') { const alongX = Math.abs(z1 - z0) < 1e-6, len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.4)), p = [];
    for (let i = 0; i <= n; i++) { const t = i / n; p.push(P.cyl(.025, .025, 1.05, c, x0 + (x1 - x0) * t, y + .525, z0 + (z1 - z0) * t, 6)); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ry = alongX ? 0 : PI / 2; p.push(P.rbox(len, .05, .06, c, cx, y + 1.05, cz, ry, .02), P.box(len, .03, .03, c, cx, y + .55, cz, ry), P.box(len, .12, .02, '#c9a227', cx, y + .08, cz, ry)); staticParts.metal.push(...p);
    const t2 = .08; addCol(Math.min(x0, x1) - (alongX ? 0 : t2), Math.max(x0, x1) + (alongX ? 0 : t2), Math.min(z0, z1) - (alongX ? t2 : 0), Math.max(z0, z1) + (alongX ? t2 : 0), y + 1.1, 'rail', { h: y + 1.1 }); }
  /** straight stairs: starts at (x,z) on the floor y0, climbs n steps of 'rise' toward dir ('+x','-x','+z','-z'), each 'run' deep, w wide (centred on the start line) */
  function stairs(x, z, dir, w, n, rise, run, { key = 'step', y0 = 0, stringer = '#4c5054', rails = true } = {}) { const sx = dir === '+x' ? 1 : dir === '-x' ? -1 : 0, sz = dir === '+z' ? 1 : dir === '-z' ? -1 : 0;
    for (let i = 0; i < n; i++) { const a = i * run, b = (i + 1) * run, top = y0 + (i + 1) * rise; let X0, X1, Z0, Z1; if (sx) { X0 = x + sx * a; X1 = x + sx * b; if (X0 > X1) [X0, X1] = [X1, X0]; Z0 = z - w / 2; Z1 = z + w / 2; } else { Z0 = z + sz * a; Z1 = z + sz * b; if (Z0 > Z1) [Z0, Z1] = [Z1, Z0]; X0 = x - w / 2; X1 = x + w / 2; }
      slab(key, X0, X1, Z0, Z1, Math.max(0, top - .2), top, { ao: 0 }); if (i > 0 && top > .3) slab(key, X0 + .05, X1 - .05, Z0 + .05, Z1 - .05, 0, top - .2, { color: '#6b6b6b', aoH: 1.5 }); floors.push({ x0: X0, x1: X1, z0: Z0, z1: Z1, y: top }); addCol(X0, X1, Z0, Z1, top, 'step', { h: top });
      slab('trim' in tex ? 'trim' : key, sx ? X0 : X0, sx ? X1 : X1, sx ? Z0 : (sz > 0 ? Z0 : Z1 - .04), sx ? Z1 : (sz > 0 ? Z0 + .04 : Z1), top - .03, top + .002, { ao: 0, color: '#d4a62a', uv: 1 }); }
    const L = n * run, H = n * rise, ang = Math.atan2(H, L), len = Math.hypot(L, H), rotY = dir === '+x' ? 0 : dir === '-x' ? PI : dir === '+z' ? -PI / 2 : PI / 2;
    if (rails) for (const s of [-1, 1]) { const ox = sx ? 0 : s * (w / 2 + .05), oz = sx ? s * (w / 2 + .05) : 0, mx = x + sx * L / 2 + ox, mz = z + sz * L / 2 + oz;
      const g = P.rbox(len, .26, .07, stringer, 0, 0, 0, 0, .02); g.rotateZ(ang); g.rotateY(rotY); g.translate(mx, y0 + H / 2, mz); staticParts.metal.push(g);
      const hr = P.cyl(.025, .025, len, '#8a8f93', 0, 0, 0, 6, 0, PI / 2); hr.rotateZ(ang); hr.rotateY(rotY); hr.translate(mx, y0 + H / 2 + .95, mz); staticParts.metal.push(hr);
      for (const t of [.08, .5, .92]) staticParts.metal.push(P.cyl(.02, .02, .95, '#8a8f93', x + sx * L * t + ox, y0 + H * t + .5, z + sz * L * t + oz, 6)); } }
  const hunterZone = (x, z, r) => x > -6.4 - r && x < 6.4 + r && z < -HALF + 8.6 + r;
  const hit = (x0, x1, z0, z1, m = .25) => { for (const o of occ) if (x0 < o[1] + m && x1 > o[0] - m && z0 < o[3] + m && z1 > o[2] - m) return true; for (const o of spawnOcc) if (x0 < o[1] && x1 > o[0] && z0 < o[3] && z1 > o[2]) return true; return false; };
  /** place a prop of 'kind' at (x,z) (base on the floor/deck under it unless o.y). o: { color, sx, sy, sz, y, force, col:false, spot:false, h, onDeck } -> true if placed */
  function place(kind, x, z, ry, o = {}) {
    const K = kinds[kind]; if (!K) throw new Error('unknown prop kind ' + kind); const sx = o.sx || o.sc || 1, sy = o.sy || o.sc || 1, sz = o.sz || o.sc || 1; let w = K.f[0] * sx, d = K.f[1] * sz; const h = K.f[2] * sy; const rect = K.round !== true;
    if (rect) { if (!o.free) ry = Math.round(ry / (PI / 2)) * (PI / 2); if (Math.abs(Math.sin(ry)) > .5) [w, d] = [d, w]; if (o.free) { const m = Math.max(w, d); w = d = m; } } else { w = d = Math.max(w, d); }
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2; if (x0 < -HALF + .15 || x1 > HALF - .15 || z0 < -HALF + .15 || z1 > HALF - .15) return false;
    let y = o.y; if (y == null) { const ys = [floorAt(x0 + .02, z0 + .02), floorAt(x1 - .02, z0 + .02), floorAt(x0 + .02, z1 - .02), floorAt(x1 - .02, z1 - .02), floorAt(x, z)]; if (!o.force && Math.max(...ys) - Math.min(...ys) > .01) return false; y = Math.max(...ys); }
    if (!o.force) { const occF = occ.filter(q => !floors.some(f => f.x0 === q[0] && f.x1 === q[1] && f.z0 === q[2] && f.z1 === q[3])); for (const q of occF) if (x0 < q[1] + .2 && x1 > q[0] - .2 && z0 < q[3] + .2 && z1 > q[2] - .2) return false; for (const q of spawnOcc) if (x0 < q[1] && x1 > q[0] && z0 < q[3] && z1 > q[2]) return false; if (hunterZone(x, z, Math.max(w, d) / 2)) return false; }
    const color = o.color ? new THREE.Color(o.color) : new THREE.Color(0xffffff); inst[kind].push({ m: mat4(x, y, z, ry, sx, sy, sz), c: color });
    if (o.col !== false && !K.nocol) { const ch = o.h !== undefined ? o.h : (K.climb && h <= 1.05 ? y + h : undefined); const c = addCol(x0, x1, z0, z1, y + h, kind, ch != null ? { h: ch } : undefined); if (ch == null && y > .01) { c.h = y + h; } } else occ.push([x0, x1, z0, z1]);
    if (o.spot !== false && !K.decor) propSpots.push({ pos: new THREE.Vector3(x + origin.x, y + oy, z + origin.z), rotY: ry, kind, size: [w, h, d], tint: '#' + color.getHexString() });
    return true; }
  /** random scatter inside area [x0,x1,z0,z1] (default whole stage) */
  function scatter(kind, count, tints, { area = null, sc = 1, rot = 'any', tries = 30 } = {}) { const [ax0, ax1, az0, az1] = area || [-HALF + 1, HALF - 1, -HALF + 1, HALF - 1]; let ok = 0; for (let t = 0; t < count * tries && ok < count; t++) { const x = ax0 + R() * (ax1 - ax0), z = az0 + R() * (az1 - az0); const ry = rot === 'any' ? R() * PI * 2 : (R() * 4 | 0) * PI / 2; if (place(kind, x, z, ry, { color: tints ? pick(R, tints) : undefined, sc, free: rot === 'any' && kinds[kind].round !== true && false })) ok++; } return ok; }
  /** decals: floor decal (lies on the floor/deck under it), wall decal (vertical, facing ry) */
  const decal = (cell, x, z, size, rot = 0, y) => quads.decal.push({ cell, x, y: (y ?? floorAt(x, z)) + .015, z, rx: -PI / 2, ry: rot, w: size, h: size });
  const wallDecal = (cell, x, y, z, ry, w, h) => quads.decal.push({ cell, x, y, z, rx: 0, ry, w, h: h ?? w });
  const sign = (cell, x, y, z, ry, w, h, glow = false) => quads[glow ? 'neon' : 'sign'].push({ cell, x, y, z, rx: 0, ry, w, h });
  /** additive light pool on the floor (fake bounce light under lamps), colour as hex, radius m */
  const pool = (x, z, r, color = '#ffd9a0', y) => pools.push({ x, y: (y ?? floorAt(x, z)) + .03, z, r, c: new THREE.Color(color) });
  const detail = (parts, mat = 'prop') => staticParts[mat].push(...parts.flat().filter(Boolean));
  /** hunter cage (x -5..5, z -HALF..-HALF+8, barred gate in the +z face). Returns the gate z. */
  const GZ = -HALF + 8, GW = 1.5;
  function cage() { const k = CFG.cage || {}; const wk = k.wallKey || 'wall', tk = k.trimKey || null;
    wall(-5, -HALF, -5, GZ, { h: 4, th: .4, key: wk, trim: tk }); wall(5, -HALF, 5, GZ, { h: 4, th: .4, key: wk, trim: tk });
    wall(-5.2, GZ, -GW, GZ, { h: 4, th: .4, key: wk, trim: tk }); wall(GW, GZ, 5.2, GZ, { h: 4, th: .4, key: wk, trim: tk }); wall(-GW, GZ, GW, GZ, { h: .6, th: .4, y0: 3.4, key: wk, tag: null });
    slab(wk, -5.2, 5.2, -HALF, GZ + .2, 4, 4.3, { ao: 0, color: '#9a9a9a' }); sign(k.signCell ?? 0, 0, 3.7, GZ + .21, 0, 2.6, .65, true); }
  const spawns = (list) => { for (const [x, z] of list) spawnOcc.push([x - 1, x + 1, z - 1, z + 1]); };
  const K = { THREE, P, R, LOW, Q, HALF, N, tex, floorAt, slab, wall, wallGaps, deck, rail, stairs, place, scatter, decal, wallDecal, sign, pool, detail, addCol, cage, spawns, mergeParts, D: DECALS, mats: MATS, GZ, GW, pick: a => pick(R, a), surf };

  const L = layout(K) || {}; const prefSpawns = L.spawns || [];

  // ---- gate ----
  const gGeo = gateGeo(GW * 2); geos.push(gGeo); const gate = new THREE.Mesh(gGeo, mMetal); gate.position.set(0, 0, GZ); gate.name = 'hunter-gate'; group.add(gate); meshes.push(gate);
  const gateCollider = addCol(-GW, GW, GZ - .2, GZ + .2, 3.6, 'gate', { gate: true });
  // ---- meshes ----
  const add = (m, name) => { m.name = name; m.castShadow = false; m.receiveShadow = false; group.add(m); meshes.push(m); return m; };
  for (const [key, list] of Object.entries(surfParts)) { if (!list.length) continue; const g = mergeGeometries(list, false); for (const q of list) q.dispose(); g.computeBoundingSphere(); geos.push(g); add(new THREE.Mesh(g, surf(key)), 'surf-' + key); }
  for (const [mk, list] of Object.entries(staticParts)) { if (!list.length) continue; const g = mergeGeometries(list, false); for (const q of list) q.dispose(); worldUV(g, 1.2); g.computeBoundingSphere(); geos.push(g); add(new THREE.Mesh(g, MATS[mk]), 'static-' + mk); }
  const mkInst = (geo, mat, list, name) => { const im = new THREE.InstancedMesh(geo, mat, list.length); for (let i = 0; i < list.length; i++) { im.setMatrixAt(i, list[i].m); im.setColorAt(i, list[i].c); } im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.computeBoundingBox && im.computeBoundingBox(); return add(im, name); };
  const propGeos = {};
  for (const k of Object.keys(kinds)) { const list = inst[k]; if (!list.length) continue; const Kd = kinds[k]; const g = mergeParts(Kd.geo(), { uv: 1.6, ao: Kd.ao ?? .38, aoH: Kd.aoH ?? .4 }); geos.push(g); propGeos[k] = g; mkInst(g, Kd.mat === 'metal' ? mMetal : mProp, list, 'prop-' + k);
    if (Kd.glow) { const gg = mergeParts(Kd.glow(), { ao: 0 }); geos.push(gg); const im = mkInst(gg, mGlow, list.map(e => ({ m: e.m, c: new THREE.Color(1, 1, 1) })), 'glow-' + k); im.raycast = () => {}; } }
  const buildQuads = (list, mat, name, raycast = true) => { if (!list.length) return; const parts = list.map(q => { const g = new THREE.PlaneGeometry(q.w, q.h); const [u0, v0, u1, v1] = atlasUV(q.cell); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0)); if (q.rx) g.rotateX(q.rx); if (q.ry) g.rotateY(q.ry); g.translate(q.x, q.y, q.z); return g; }); const g = mergeGeometries(parts, false); for (const q of parts) q.dispose(); g.computeBoundingSphere(); geos.push(g); const m = add(new THREE.Mesh(g, mat), name); if (!raycast) m.raycast = () => {}; m.renderOrder = 1; };
  buildQuads(quads.decal, mDecal, 'decals', false); buildQuads(quads.sign, mSign, 'signs'); buildQuads(quads.neon, mNeon, 'neon');
  if (pools.length) { const pg = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2); geos.push(pg); const pm = new THREE.InstancedMesh(pg, mPool, pools.length); pools.forEach((p, i) => { pm.setMatrixAt(i, mat4(p.x, p.y, p.z, 0, p.r * 2, 1, p.r * 2)); pm.setColorAt(i, p.c.clone().multiplyScalar(LOW ? .16 : .2)); }); pm.instanceMatrix.needsUpdate = true; pm.computeBoundingSphere(); pm.raycast = () => {}; add(pm, 'light-pools').renderOrder = 2; }
  const outG = new THREE.PlaneGeometry(220, 220).rotateX(-PI / 2); geos.push(outG); const outM = STD({ color: CFG.ground || '#26282c', roughness: 1, metalness: 0 }); add(new THREE.Mesh(outG, outM), 'ground').position.y = -.03;

  // ---- spawns: preferred list validated against colliders, then deterministic fill so there are always 12 ----
  const blocked = (x, z, y, r = .45) => { if (x < -HALF + 1 || x > HALF - 1 || z < -HALF + 1 || z > HALF - 1 || hunterZone(x, z, .3)) return true; for (const c of colliders) { if (c.gate) continue; const lx0 = c.x0 - origin.x, lx1 = c.x1 - origin.x, lz0 = c.z0 - origin.z, lz1 = c.z1 - origin.z; if (x + r <= lx0 || x - r >= lx1 || z + r <= lz0 || z - r >= lz1) continue; if (c.h != null && c.h <= y + .01) continue; return true; } return false; };
  const HS = []; for (const [x, z] of prefSpawns) { const y = floorAt(x, z); if (!blocked(x, z, y)) HS.push([x, y, z]); }
  const R2 = rng(77); for (let t = 0; t < 4000 && HS.length < 12; t++) { const x = (R2() - .5) * (HALF * 2 - 3), z = (R2() - .5) * (HALF * 2 - 3), y = floorAt(x, z); if (!blocked(x, z, y) && HS.every(s => Math.hypot(s[0] - x, s[2] - z) > 5)) HS.push([x, y, z]); }
  const hunterSpawn = new THREE.Vector3(origin.x, oy, origin.z + GZ - 4.2); const hiderSpawns = HS.slice(0, 12).map(([x, y, z]) => new THREE.Vector3(origin.x + x, oy + y, origin.z + z));
  if (scene) scene.add(group);

  // ---- gate animation (0.6 s, own rAF) ----
  let raf = 0, gateOpen = false; const raf_ = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null; const caf_ = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null;
  function slide(to) { if (raf && caf_) caf_(raf); const from = gate.position.y, t0 = performance.now(); const step = () => { const k = Math.min(1, (performance.now() - t0) / 600); gate.position.y = from + (to - from) * k; if (k < 1 && raf_) raf = raf_(step); else { raf = 0; gate.visible = to < 1; } }; gate.visible = true; if (raf_) raf = raf_(step); else { gate.position.y = to; gate.visible = to < 1; } }
  function openGate() { if (gateOpen) return; gateOpen = true; gateCollider.active = false; slide(3.6); }
  function closeGate() { gateOpen = false; gateCollider.active = true; slide(0); }
  // ---- eyedropper (same contract as the studio arena) ----
  const _cc = new THREE.Color(), _t = new THREE.Color();
  function sampleColorAt(h) {
    const out = new THREE.Color(1, 1, 1); if (!h || !h.object) return out; const o = h.object, mat = Array.isArray(o.material) ? o.material[(h.face && h.face.materialIndex) || 0] : o.material; if (!mat) return out;
    const map = mat.map, im = map && map.image;
    if (map && h.uv && im && typeof im.getContext === 'function' && im.width > 1) { let u = h.uv.x * map.repeat.x + map.offset.x, v = h.uv.y * map.repeat.y + map.offset.y; u -= Math.floor(u); v -= Math.floor(v); const px = Math.min(im.width - 1, Math.max(0, Math.floor(u * im.width))), py = Math.min(im.height - 1, Math.max(0, Math.floor((1 - v) * im.height)));
      try { const d = im.getContext('2d').getImageData(px, py, 1, 1).data; _t.setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace); out.multiply(_t); } catch (e) { /* dropped canvas */ } }
    if (mat.color) out.multiply(mat.color);
    if (mat.vertexColors && h.face && o.geometry && o.geometry.attributes.color) { const ca = o.geometry.attributes.color; _cc.setRGB(ca.getX(h.face.a), ca.getY(h.face.a), ca.getZ(h.face.a)); out.multiply(_cc); }
    if (o.isInstancedMesh && o.instanceColor && h.instanceId != null) { _cc.fromBufferAttribute(o.instanceColor, h.instanceId); out.multiply(_cc); }
    return out; }
  // ---- stats + dispose ----
  let tris = 0; for (const m of meshes) { const g = m.geometry, n = g.index ? g.index.count / 3 : g.attributes.position.count / 3; tris += n * (m.isInstancedMesh ? m.count : 1); }
  const stats = { drawCalls: meshes.length, triangles: Math.round(tris), props: propSpots.length, colliders: colliders.length, textures: Object.keys(tex).length, quality: Q };
  let dead = false;
  function dispose() { if (dead) return; dead = true; if (raf && caf_) caf_(raf); raf = 0; try { if (group.parent) group.parent.remove(group); } catch (e) { /* gl */ } for (const m of meshes) { try { m.dispose && m.dispose(); } catch (e) { /* gl */ } } for (const g of geos) { try { g.dispose(); } catch (e) { /* gl */ } } for (const m of mats) { try { m.dispose(); } catch (e) { /* gl */ } } T.dispose(); group.clear(); colliders.length = 0; propSpots.length = 0; }
  const H = CFG.height || 7;
  return { group, colliders, propSpots, hunterSpawn, hiderSpawns, hunterGate: gate, gateCollider, openGate, closeGate, sampleColorAt, bounds: { min: new THREE.Vector3(origin.x - HALF, oy, origin.z - HALF), max: new THREE.Vector3(origin.x + HALF, oy + H, origin.z + HALF) }, center: origin.clone(), stats, dispose, info: CFG.info };
}

/** Disguise helper for the hider side: the SAME geometry + look as a stage's decor props, built on demand.
 *  const kit = makeStageProps(KINDS, quality); const mesh = new THREE.Mesh(kit.geometry('barrel'), kit.material('barrel')); ... kit.dispose() */
export function makeStageProps(kinds, quality = 'auto', grimeDef = drawGrime()) {
  const LOW = quality === 'low'; const T = makeTextures({ grime: { draw: grimeDef } }, LOW ? 'low' : 'high', 99); const cache = {}, gl = {};
  const mProp = new THREE.MeshStandardMaterial({ map: T.tex.grime, vertexColors: true, roughness: .8, metalness: .04 }), mMetal = new THREE.MeshStandardMaterial({ map: T.tex.grime, vertexColors: true, roughness: .48, metalness: .6 }), mGlow = new THREE.MeshBasicMaterial({ vertexColors: true });
  return { kinds: Object.keys(kinds).filter(k => !kinds[k].decor),
    geometry(k) { if (!cache[k]) { setDetail(LOW); const K = kinds[k]; cache[k] = mergeParts(K.geo(), { uv: 1.6, ao: K.ao ?? .38, aoH: K.aoH ?? .4 }); } return cache[k]; },
    glowGeometry(k) { const K = kinds[k]; if (!K || !K.glow) return null; if (!gl[k]) { setDetail(LOW); gl[k] = mergeParts(K.glow(), { ao: 0 }); } return gl[k]; },
    material(k) { return kinds[k] && kinds[k].mat === 'metal' ? mMetal : mProp; }, glowMaterial: mGlow, size(k) { return kinds[k] && kinds[k].f.slice(); },
    dispose() { for (const g of Object.values(cache)) g.dispose(); for (const g of Object.values(gl)) g.dispose(); mProp.dispose(); mMetal.dispose(); mGlow.dispose(); T.dispose(); } };
}

/** Register every stage collider in the town collision grid (identical to propHuntArena.registerArenaColliders). */
export function registerArenaColliders(col, A) { const hs = []; let gate = null; for (const c of A.colliders) { const h = col.add(c.x0, c.x1, c.z0, c.z1, c.tag, c.active, c.h); hs.push(h); if (c.gate) gate = h; } hs.gate = gate; const og = A.openGate, cg = A.closeGate; A.openGate = () => { og(); if (gate) col.set(gate, false); }; A.closeGate = () => { cg(); if (gate) col.set(gate, true); }; return hs; }
