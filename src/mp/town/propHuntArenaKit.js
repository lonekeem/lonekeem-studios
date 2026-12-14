// Prop Hunt stage kit - shared builder, prop library and procedural texture helpers for the extra Prop Hunt stages
// (propHuntArena3..6: diner, old house, gas station, school). Lone Keem Studios.
//
// Every stage built with buildKitStage() returns EXACTLY the same API as buildPropHuntArena() in propHuntArena.js:
//   { group, colliders, propSpots, hunterSpawn, hiderSpawns, hunterGate, gateCollider, openGate(), closeGate(), sampleColorAt(hit), bounds, center, stats, dispose() }
// so registerArenaColliders(col, A) from propHuntArena.js works unchanged. The stage spans origin +/- 30 m (same as ARENA_HALF), hunter cage at the
// north edge (x -5..5, z -30..-22, gate in its south face at z -22), hunterSpawn at (0, -26.2) like the studio arena.
//
// Memory / phone rules followed here: shared geometries + materials, one InstancedMesh per prop kind (+1 for its emissive parts), walls as instanced
// boxes + instanced texture panels, floors merged per texture, NO lights at all (glow = MeshBasicMaterial "emissive" parts), no per-frame work
// except the 0.6 s gate slide. Canvas textures keep their CPU canvas (userData.keepCpu) for the eyedropper (sampleColorAt).
// quality 'low' = 256 px textures, ~35 % fewer scatter props, fewer lathe / bevel segments.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const KIT_HALF = 30;
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const pick = (r, a) => a[(r() * a.length) | 0];

// =====================================================================================================================
// canvas drawing helpers (all drawing is in a 512-wide logical space; the canvas is scaled to the real size)
// =====================================================================================================================
export function speckle(x, r, n, cols, W = 512, H = 512, s = 2) { for (let i = 0; i < n; i++) { x.fillStyle = cols[(r() * cols.length) | 0]; x.fillRect(r() * W, r() * H, s * (.5 + r()), s * (.5 + r())); } }
export function text(x, t, cx, cy, size, fill, stroke, lw = 4, font = 'bold') { x.font = font + ' ' + size + 'px Arial, Helvetica, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; if (stroke) { x.lineWidth = lw; x.strokeStyle = stroke; x.lineJoin = 'round'; x.strokeText(t, cx, cy); } x.fillStyle = fill; x.fillText(t, cx, cy); }
export function rect(x, c, X, Y, W, H) { x.fillStyle = c; x.fillRect(X, Y, W, H); }
export function poly(x, pts, fill, stroke, lw = 2) { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = lw; x.stroke(); } }
export function noiseFill(x, r, base, cols, W = 512, H = 512, n = 2200, s = 3) { x.fillStyle = base; x.fillRect(0, 0, W, H); speckle(x, r, n, cols, W, H, s); }
/** soft blotches (water stains, mould, oil) */
export function blotches(x, r, n, col, W = 512, H = 512, rMin = 10, rMax = 60) { for (let i = 0; i < n; i++) { const X = r() * W, Y = r() * H, R = rMin + r() * (rMax - rMin), g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(X - R, Y - R, 2 * R, 2 * R); } }
/** hairline cracks */
export function cracks(x, r, n, col = 'rgba(20,16,12,.55)', W = 512, H = 512) { x.strokeStyle = col; for (let i = 0; i < n; i++) { let X = r() * W, Y = r() * H; x.lineWidth = .6 + r() * 1.4; x.beginPath(); x.moveTo(X, Y); const k = 4 + (r() * 7 | 0), a0 = r() * 6.28; for (let j = 0; j < k; j++) { const a = a0 + (r() - .5) * 1.6; X += Math.cos(a) * (8 + r() * 22); Y += Math.sin(a) * (8 + r() * 22); x.lineTo(X, Y); } x.stroke(); } }
/** grime streaks running down from the top + dirty bottom band (the "abandoned" pass applied to every wall texture) */
export function weather(x, r, W = 512, H = 512, k = 1) {
  for (let i = 0; i < 26 * k; i++) { const X = r() * W, w = 3 + r() * 16, len = H * (.15 + r() * .55), g = x.createLinearGradient(0, 0, 0, len); g.addColorStop(0, 'rgba(30,24,16,' + (.18 + r() * .22) * k + ')'); g.addColorStop(1, 'rgba(30,24,16,0)'); x.fillStyle = g; x.fillRect(X, 0, w, len); }
  const b = x.createLinearGradient(0, H * .78, 0, H); b.addColorStop(0, 'rgba(25,20,14,0)'); b.addColorStop(1, 'rgba(25,20,14,' + .55 * k + ')'); x.fillStyle = b; x.fillRect(0, H * .78, W, H * .22);
  blotches(x, r, 8 * k, 'rgba(40,46,24,.22)', W, H, 12, 70); blotches(x, r, 5 * k, 'rgba(70,44,20,.2)', W, H, 10, 50); cracks(x, r, 6 * k, 'rgba(15,12,10,.45)', W, H); speckle(x, r, 500 * k, ['rgba(0,0,0,.2)', 'rgba(255,255,255,.07)'], W, H, 2);
}
/** peeling paint patches that reveal an under-colour */
export function peel(x, r, n, under, W = 512, H = 512) { for (let i = 0; i < n; i++) { const X = r() * W, Y = r() * H, pts = []; const R = 8 + r() * 28; for (let a = 0; a < 6.28; a += .5) pts.push([X + Math.cos(a) * R * (.5 + r()), Y + Math.sin(a) * R * (.5 + r())]); poly(x, pts, under, 'rgba(255,255,255,.35)', 1); } }
export function stripes(x, X, Y, W, H, a, b, w, ang = 0) { x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.translate(X + W / 2, Y + H / 2); x.rotate(ang); for (let i = -40; i < 40; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(i * w, -800, w, 1600); } x.restore(); }

// ---- common surface textures (stage files add their own on top) ----
export function drawBrickWall(x, r, base = [8, 45, 34], mortar = '#8c857a') { rect(x, mortar, 0, 0, 512, 512); for (let row = 0; row < 32; row++) for (let c = -1; c < 17; c++) { const X = c * 34 + (row % 2 ? 17 : 0), Y = row * 16; x.fillStyle = 'hsl(' + (base[0] + r() * 10) + ',' + (base[1] + r() * 14) + '%,' + (base[2] + (r() - .5) * 14) + '%)'; x.fillRect(X + 1.5, Y + 1.5, 31, 13); } speckle(x, r, 900, ['rgba(0,0,0,.22)', 'rgba(255,255,255,.08)'], 512, 512, 2); }
export function drawConcrete(x, r, base = '#8a8a86', joints = true) { noiseFill(x, r, base, ['rgba(0,0,0,.12)', 'rgba(255,255,255,.08)', 'rgba(60,50,40,.12)'], 512, 512, 3000, 3); blotches(x, r, 14, 'rgba(30,26,22,.22)', 512, 512, 20, 90); if (joints) { x.strokeStyle = 'rgba(20,20,20,.5)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 256); x.lineTo(512, 256); x.moveTo(256, 0); x.lineTo(256, 512); x.stroke(); } cracks(x, r, 10); }
export function drawAsphalt(x, r) { noiseFill(x, r, '#3c3d3f', ['#2e2f31', '#4a4b4d', '#55534f', '#26272a'], 512, 512, 6000, 2.5); blotches(x, r, 10, 'rgba(10,10,12,.45)', 512, 512, 20, 80); cracks(x, r, 14, 'rgba(10,10,10,.7)'); x.strokeStyle = 'rgba(60,62,40,.5)'; x.lineWidth = 3; for (let i = 0; i < 5; i++) { x.beginPath(); const X = r() * 512, Y = r() * 512; x.moveTo(X, Y); x.lineTo(X + (r() - .5) * 80, Y + (r() - .5) * 80); x.stroke(); } }
export function drawPlanks(x, r, hue = 28, sat = 40, lit = 34, n = 8) { const h = 512 / n; for (let i = 0; i < n; i++) { let X = -r() * 300; while (X < 512) { const L = 160 + r() * 260; x.fillStyle = 'hsl(' + (hue + (r() - .5) * 8) + ',' + sat + '%,' + (lit + (r() - .5) * 10) + '%)'; x.fillRect(X, i * h, L, h - 2); x.strokeStyle = 'rgba(40,22,10,.25)'; x.lineWidth = 1; for (let g = 0; g < 5; g++) { x.beginPath(); const Y = i * h + 3 + r() * (h - 6); x.moveTo(X, Y); x.bezierCurveTo(X + L * .3, Y + (r() - .5) * 6, X + L * .6, Y + (r() - .5) * 6, X + L, Y); x.stroke(); } rect(x, 'rgba(20,10,4,.6)', X + L - 1, i * h, 2, h); X += L; } rect(x, 'rgba(15,8,2,.7)', 0, i * h + h - 2, 512, 2); } speckle(x, r, 600, ['rgba(0,0,0,.18)', 'rgba(255,240,220,.07)'], 512, 512, 2); }
export function drawTiles(x, r, a, b, n = 8, grout = '#5c5a55') { const s = 512 / n; rect(x, grout, 0, 0, 512, 512); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? a : b; x.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3); if (r() < .12) { x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3); } } speckle(x, r, 1200, ['rgba(0,0,0,.14)', 'rgba(255,255,255,.06)'], 512, 512, 2); blotches(x, r, 12, 'rgba(40,30,20,.28)', 512, 512, 20, 80); cracks(x, r, 8); }
export function drawChainFence(x, r, sky = ['#3d4450', '#20242c']) { const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]); x.fillStyle = g; x.fillRect(0, 0, 512, 512); x.fillStyle = '#151a16'; x.beginPath(); x.moveTo(0, 512); for (let X = 0; X <= 512; X += 8) x.lineTo(X, 230 + Math.sin(X * .05) * 22 + Math.sin(X * .13 + 1) * 14 + r() * 10); x.lineTo(512, 512); x.fill(); x.strokeStyle = 'rgba(160,166,170,.55)'; x.lineWidth = 1.6; for (let X = -512; X < 512; X += 18) { x.beginPath(); x.moveTo(X, 0); x.lineTo(X + 512, 512); x.stroke(); x.beginPath(); x.moveTo(X + 512, 0); x.lineTo(X, 512); x.stroke(); } rect(x, '#6f767b', 0, 0, 512, 8); for (const X of [4, 508]) rect(x, '#5f666b', X - 4, 0, 8, 512); }
/** the shared prop grime map: almost white (so vertex colours survive) with dirt, scratches, rust specks */
export function drawGrime(x, r) { rect(x, '#f2f0ec', 0, 0, 512, 512); speckle(x, r, 2600, ['rgba(80,70,60,.16)', 'rgba(255,255,255,.3)', 'rgba(120,70,30,.14)'], 512, 512, 3); blotches(x, r, 30, 'rgba(70,60,48,.22)', 512, 512, 12, 70); blotches(x, r, 10, 'rgba(120,66,24,.2)', 512, 512, 6, 30); x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 1; for (let i = 0; i < 70; i++) { const X = r() * 512, Y = r() * 512; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + (r() - .5) * 60, Y + (r() - .5) * 20); x.stroke(); } const g = x.createLinearGradient(0, 380, 0, 512); g.addColorStop(0, 'rgba(60,50,40,0)'); g.addColorStop(1, 'rgba(60,50,40,.25)'); x.fillStyle = g; x.fillRect(0, 380, 512, 132); }

/** defs: { name: { draw(x, r, W, H), hero?, aspect? (h/w), tile? (floor: metres per repeat), clean?, grime? (weather strength) } }
 *  -> { tex: { name: CanvasTexture }, dispose() }. 'high' = hero textures 512 px (others 256), 'low' = all 256 px. Always adds '_grime'. */
export function makeKitTextures(defs, quality = 'high', seed = 1) {
  const all = Object.assign({ _grime: { draw: drawGrime, clean: true, tile: 1 } }, defs), tex = {};
  for (const name of Object.keys(all)) { const d = all[name], S = (quality === 'low' || !d.hero) ? 256 : 512, asp = d.aspect || 1, H = Math.round(S * asp);
    const cv = document.createElement('canvas'); cv.width = S; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: true }); x.scale(S / 512, S / 512); const r = rng(seed = (seed * 31 + 7919) >>> 0);
    d.draw(x, r, 512, 512 * asp); if (!d.clean) weather(x, r, 512, 512 * asp, d.grime == null ? 1 : d.grime);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.keepCpu = true; t.userData.arena = name; if (d.tile || name === '_grime') { t.wrapS = t.wrapT = THREE.RepeatWrapping; } tex[name] = t; }
  return { tex, defs: all, dispose() { for (const t of Object.values(tex)) { try { const im = t.image; t.dispose(); if (im && im.width) { im.width = 1; im.height = 1; } } catch (e) { /* gl */ } } } };
}

// =====================================================================================================================
// vertex-coloured geometry helpers (base on y = 0, front = +z). All parts are non-indexed with position/normal/uv/color
// so any mix of box / bevelled box / lathe / torus / extrude merges into ONE geometry per prop kind.
// =====================================================================================================================
let SEGK = 1, RBS = 1; // segment multiplier + rounded-box segments (set per quality)
const sg = n => Math.max(5, Math.round(n * SEGK));
function fin(g, color) { let n = g; if (g.index) { n = g.toNonIndexed(); g.dispose(); } n.clearGroups(); for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); if (!n.attributes.normal) n.computeVertexNormals();
  const c = new THREE.Color(color), cnt = n.attributes.position.count, a = new Float32Array(cnt * 3); for (let i = 0; i < cnt; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } n.setAttribute('color', new THREE.BufferAttribute(a, 3)); return n; }
function xf(g, x, y, z, ry = 0, rx = 0, rz = 0) { if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; }
export const B = (w, h, d, c, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => fin(xf(new THREE.BoxGeometry(w, h, d), x, y, z, ry, rx, rz), c);
export const RB = (w, h, d, rad, c, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => fin(xf(RBS < 1 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, RBS, Math.max(.001, Math.min(rad, Math.min(w, h, d) / 2 - .002))), x, y, z, ry, rx, rz), c);
export const CY = (rt, rb, h, c, x = 0, y = 0, z = 0, seg = 12, rx = 0, rz = 0, ry = 0) => fin(xf(new THREE.CylinderGeometry(rt, rb, h, sg(seg)), x, y, z, ry, rx, rz), c);
export const LA = (pts, c, x = 0, y = 0, z = 0, seg = 16) => fin(xf(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), sg(seg)), x, y, z), c);
export const TO = (R, t, c, x = 0, y = 0, z = 0, rx = Math.PI / 2, ry = 0, seg = 16, arc = Math.PI * 2) => fin(xf(new THREE.TorusGeometry(R, t, Math.max(4, sg(seg) >> 1), sg(seg), arc), x, y, z, ry, rx), c);
export const SP = (rad, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 10) => fin(new THREE.SphereGeometry(rad, sg(seg), Math.max(4, sg(seg) * .7 | 0)).scale(sx, sy, sz).translate(x, y, z), c);
/** extrude a 2-D outline (points in the x/y plane) by depth along z, centred on z; small bevel */
export const EX = (pts, depth, c, x = 0, y = 0, z = 0, ry = 0, bev = .015) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.001, depth - 2 * bev), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 1, curveSegments: sg(10) }); g.translate(0, 0, -(depth - 2 * bev) / 2); return fin(xf(g, x, y, z, ry), c); };
/** arch outline (flat bottom, round top) width w, total height h */
export function archPts(w, h, n = 12) { const R = w / 2, p = [[-R, 0], [R, 0], [R, h - R]]; for (let i = 1; i < n; i++) { const a = i / n * Math.PI; p.push([Math.cos(a) * R, h - R + Math.sin(a) * R]); } p.push([-R, h - R]); return p; }
export const merge = parts => { const g = mergeGeometries(parts, false); for (const p of parts) p.dispose(); g.computeBoundingSphere(); g.computeBoundingBox(); return g; };

const CHROME = '#c9ced2', DARK = '#26262a', RUST = '#8a4b26';
// =====================================================================================================================
// prop library. f = [w, d, h] of the UNSCALED model. mat: 'paint' | 'metal' | 'fabric'. rect: footprint snaps to 90 degrees.
// climb: low things (<= 1.05 m) get a climbable collider. geo() -> body, glow() -> emissive parts (drawn unlit), n = display name.
// Prop kinds never reuse the 14 studio kinds or the 8 propHunt.js PROPS ids, so a disguise always matches its own decor model.
// =====================================================================================================================
export const KIT_PROPS = {
  // ---------- diner ----------
  stool: { n: 'Counter Stool', f: [.44, .44, .78], mat: 'metal', climb: true, geo: () => merge([LA([[0, 0], [.21, 0], [.21, .02], [.17, .04], [.05, .07], [.035, .12], [.035, .6], [.06, .64], [.08, .66], [0, .66]], CHROME, 0, 0, 0, 18), CY(.2, .19, .1, '#a3242c', 0, .71, 0, 18), TO(.195, .018, CHROME, 0, .68, 0), CY(.17, .2, .02, '#c23a40', 0, .77, 0, 18)]) },
  dinertable: { n: 'Diner Table', f: [.92, .92, .76], mat: 'paint', climb: true, geo: () => merge([LA([[0, 0], [.28, 0], [.28, .025], [.06, .06], [.045, .1], [.045, .68], [.1, .71], [0, .71]], CHROME, 0, 0, 0, 16), CY(.46, .46, .035, '#d8cfb8', 0, .735, 0, 24), TO(.46, .02, '#b9bec2', 0, .735, 0, Math.PI / 2, 0, 24)]) },
  booth: { n: 'Diner Booth', f: [1.7, .7, 1.15], mat: 'fabric', rect: true, geo: () => { const p = [RB(1.7, .38, .6, .03, '#3a2a22', 0, .19, .02), RB(1.66, .17, .6, .06, '#a8262e', 0, .46, .05, 0, -.04), RB(1.66, .66, .18, .07, '#a8262e', 0, .84, -.24, 0, -.1)]; for (let i = -3; i <= 3; i++) p.push(B(.015, .58, .02, '#7a1a20', i * .22, .85, -.14, 0, -.1)); p.push(B(1.72, .03, .03, CHROME, 0, .55, .36), B(1.72, .05, .2, CHROME, 0, 1.15, -.27)); return merge(p); } },
  jukebox: { n: 'Jukebox', f: [.9, .62, 1.52], mat: 'paint', rect: true, geo: () => merge([EX(archPts(.9, 1.5), .56, '#5a2a1a', 0, 0, 0, 0, .025), B(.6, .32, .02, '#9a9a96', 0, .3, .29), B(.5, .14, .02, '#2a2a2e', 0, .66, .29), RB(.92, .06, .6, .02, CHROME, 0, .03, 0)]), glow: () => merge([EX(archPts(.78, 1.42), .05, '#ff9a3c', 0, .04, .27, 0, .008), EX(archPts(.6, 1.22), .055, '#8ad8ff', 0, .14, .28, 0, .008), B(.44, .24, .03, '#ffe6a8', 0, 1.02, .31)]) },
  fridge: { n: 'Old Fridge', f: [.8, .74, 1.78], mat: 'paint', rect: true, geo: () => merge([RB(.78, 1.7, .7, .07, '#e6e0d2', 0, .9, 0), B(.74, .012, .02, '#8f8a80', 0, 1.24, .35), CY(.018, .018, .36, CHROME, .3, 1.46, .39, 8), CY(.018, .018, .5, CHROME, .3, .9, .39, 8), B(.7, .06, .03, DARK, 0, .04, .33), B(.2, .07, .02, CHROME, 0, 1.62, .355)]) },
  menuboard: { n: 'Menu Board', f: [.62, .56, .98], mat: 'paint', rect: true, geo: () => { const p = []; for (const s of [-1, 1]) { p.push(B(.62, .98, .035, '#5c3b22', 0, .48, s * .2, 0, s * -.22)); p.push(B(.52, .78, .04, '#1f2422', 0, .5, s * .205, 0, s * -.22)); for (let i = 0; i < 5; i++) p.push(B(.18 + (i * 37 % 5) * .05, .025, .045, i % 2 ? '#d9e4dc' : '#ffd36a', -.08, .78 - i * .12, s * (.2 + .012), 0, s * -.22)); } return merge(p); } },
  milkcrates: { n: 'Milk Crates', f: [.44, .44, .87], mat: 'paint', climb: true, geo: () => { const p = []; for (let i = 0; i < 3; i++) { const y = i * .29, ry = (i - 1) * .06; p.push(RB(.42, .28, .42, .02, '#ffffff', 0, y + .14, 0, ry)); for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) { p.push(B(.08, .14, .012, '#2b2b2b', k * .12, y + .15, s * .212, ry)); p.push(B(.012, .14, .08, '#2b2b2b', s * .212, y + .15, k * .12, ry)); } } return merge(p); } },
  stove: { n: 'Kitchen Stove', f: [.8, .7, .98], mat: 'metal', rect: true, climb: true, geo: () => { const p = [RB(.8, .9, .68, .03, '#d9d6cf', 0, .45, 0), B(.66, .36, .02, '#1e1e20', 0, .42, .345), B(.5, .025, .03, CHROME, 0, .66, .36), B(.8, .1, .1, '#cfcac0', 0, .95, -.29)]; for (const [x, z] of [[-.2, -.12], [.2, -.12], [-.2, .15], [.2, .15]]) p.push(TO(.09, .012, '#2a2a2a', x, .905, z), CY(.04, .04, .01, '#3a3a3a', x, .905, z, 8)); for (let i = 0; i < 4; i++) p.push(CY(.025, .025, .03, '#222', -.27 + i * .18, .8, .35, 8, Math.PI / 2)); return merge(p); } },
  preptable: { n: 'Steel Prep Table', f: [1.5, .7, .92], mat: 'metal', rect: true, climb: true, geo: () => { const p = [RB(1.5, .04, .7, .015, '#b9bdc0', 0, .9, 0), B(1.44, .025, .64, '#9ca0a3', 0, .2, 0)]; for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(CY(.02, .02, .9, '#aeb2b5', sx * .7, .45, sz * .3, 8)); p.push(B(.3, .1, .22, '#d8c49a', -.4, .97, 0), CY(.12, .1, .16, '#bfc3c6', .35, 1.0, .05, 14), B(.42, .02, .3, '#ccb28a', .0, .93, -.12)); return merge(p); } },
  // ---------- generic junk (used by several stages) ----------
  oildrum: { n: 'Oil Drum', f: [.62, .62, .9], mat: 'metal', climb: true, geo: () => merge([LA([[0, 0], [.27, 0], [.29, .02], [.29, .28], [.305, .3], [.29, .32], [.29, .58], [.305, .6], [.29, .62], [.29, .88], [.27, .9], [0, .9]], '#ffffff', 0, 0, 0, 18), CY(.04, .04, .025, '#666', .14, .9, .08, 8), B(.3, .2, .005, '#e8d23a', 0, .5, .29)]) },
  tirepile: { n: 'Tire Pile', f: [.86, .86, .78], mat: 'fabric', climb: true, geo: () => { const p = []; for (let i = 0; i < 3; i++) { p.push(TO(.3, .13, '#1d1d1f', (i % 2 ? .03 : -.03), .13 + i * .26, (i === 1 ? .03 : 0), Math.PI / 2, 0, 18)); } p.push(CY(.17, .17, .02, '#4a4a48', 0, .64, 0, 14)); return merge(p); } },
  roadcone: { n: 'Road Cone', f: [.42, .42, .72], mat: 'paint', geo: () => merge([B(.42, .035, .42, '#1c1c1c', 0, .018, 0), LA([[.17, .035], [.04, .72], [0, .72]], '#ff5a12', 0, 0, 0, 14), LA([[.122, .3], [.092, .42], [.091, .42], [.121, .3]], '#f4f4f0', 0, 0, 0, 14)]) },
  bin: { n: 'Trash Bin', f: [.52, .52, .96], mat: 'paint', climb: true, geo: () => merge([LA([[0, 0], [.2, 0], [.22, .02], [.25, .72], [.26, .74], [0, .74]], '#ffffff', 0, 0, 0, 16), LA([[.265, .74], [.27, .8], [.2, .9], [.08, .955], [0, .96]], '#e8e8e8', 0, 0, 0, 16), B(.2, .1, .02, '#222', 0, .83, .23)]) },
  boxes: { n: 'Cardboard Boxes', f: [.72, .62, .96], mat: 'fabric', climb: true, geo: () => merge([RB(.7, .46, .6, .015, '#b8895a', 0, .23, 0), B(.71, .06, .1, '#d8c69a', 0, .46, 0), RB(.5, .36, .44, .015, '#a87b4c', .06, .64, -.02, .25), B(.12, .37, .45, '#cbb58a', .06, .64, -.02, .25), RB(.3, .14, .26, .01, '#c49a66', -.1, .89, .04, -.3)]) },
  wreck: { n: 'Wrecked Car', f: [1.9, 4.4, 1.42], mat: 'paint', rect: true, geo: () => { const p = [RB(1.86, .62, 4.3, .16, '#ffffff', 0, .62, 0), RB(1.62, .5, 2.2, .2, '#ffffff', 0, 1.14, -.25), B(1.5, .42, .05, '#1a1d22', 0, 1.15, .86, 0, -.55), B(1.5, .38, .05, '#1a1d22', 0, 1.15, -1.36, 0, .5), B(.04, .34, 1.9, '#1a1d22', .81, 1.14, -.25), B(.04, .34, 1.9, '#1a1d22', -.81, 1.14, -.25), B(1.8, .14, .12, '#8f8f8f', 0, .4, 2.17), B(1.8, .14, .12, '#8f8f8f', 0, .4, -2.17)]; for (const sx of [-.82, .82]) for (const sz of [-1.35, 1.35]) p.push(CY(.32, .32, .24, '#1b1b1b', sx, .32, sz, 14, 0, Math.PI / 2), CY(.18, .18, .25, '#6a5a4a', sx, .32, sz, 10, 0, Math.PI / 2)); p.push(B(.3, .12, .02, '#e8e4c8', .6, .72, 2.16), B(.3, .12, .02, '#e8e4c8', -.6, .72, 2.16), B(.3, .1, .02, '#7a1a14', .62, .74, -2.16), B(.3, .1, .02, '#7a1a14', -.62, .74, -2.16)); return merge(p); } },
  shelfunit: { n: 'Storage Shelf', f: [1.8, .6, 2.0], mat: 'metal', rect: true, geo: () => { const r = rng(55), p = []; for (const sx of [-.88, .88]) for (const sz of [-.27, .27]) p.push(B(.04, 2.0, .04, '#6b7480', sx, 1.0, sz)); for (const y of [.12, .7, 1.28, 1.86]) { p.push(B(1.8, .03, .58, '#8a929c', 0, y, 0)); let X = -.84; while (X < .7) { const w = .18 + r() * .3, h = .14 + r() * .34; const k = r(); p.push(k < .45 ? RB(w, h, .4, .01, pick(r, ['#b8895a', '#a87b4c', '#c9a46e']), X + w / 2, y + .015 + h / 2, 0) : CY(w * .3, w * .3, h, pick(r, ['#c23b22', '#2f6b9a', '#d8c23a', '#cfcfcf', '#3f7f4a']), X + w / 2, y + .015 + h / 2, 0, 10)); X += w + .05; } } return merge(p); } },
  // ---------- house ----------
  sofa: { n: 'Old Sofa', f: [2.06, .92, .9], mat: 'fabric', rect: true, climb: true, geo: () => { const p = [RB(2.0, .4, .88, .06, '#d8d0c0', 0, .28, 0), RB(2.04, .62, .22, .09, '#d2c8b6', 0, .6, -.34, 0, -.08)]; for (const s of [-1, 1]) p.push(RB(.22, .58, .9, .1, '#cbbfac', s * .91, .4, 0)); for (let i = -1; i <= 1; i++) p.push(RB(.54, .17, .66, .07, '#e2dacb', i * .56, .56, .07, 0, 0, i * .02), RB(.54, .44, .17, .08, '#e2dacb', i * .56, .78, -.22, 0, -.15)); for (const sx of [-.9, .9]) for (const sz of [-.36, .36]) p.push(CY(.03, .02, .1, '#2a1c12', sx, .05, sz, 8)); return merge(p); } },
  armchair: { n: 'Armchair', f: [.96, .9, .95], mat: 'fabric', rect: true, climb: true, geo: () => { const p = [RB(.92, .4, .86, .06, '#d8d0c0', 0, .28, 0), RB(.96, .72, .22, .1, '#d2c8b6', 0, .64, -.33, 0, -.1)]; for (const s of [-1, 1]) p.push(RB(.18, .56, .86, .09, '#cbbfac', s * .39, .42, 0)); p.push(RB(.58, .16, .64, .07, '#e2dacb', 0, .56, .07)); for (const sx of [-.4, .4]) for (const sz of [-.35, .35]) p.push(CY(.03, .02, .1, '#2a1c12', sx, .05, sz, 8)); return merge(p); } },
  crttv: { n: 'Old TV', f: [.92, .56, 1.08], mat: 'paint', rect: true, geo: () => { const p = [RB(.92, .44, .52, .02, '#5a3e2a', 0, .22, 0), B(.82, .02, .46, '#3a281b', 0, .12, .01), RB(.74, .58, .5, .07, '#3b3631', 0, .74, -.01), RB(.6, .48, .02, .04, '#141414', 0, .76, .24), CY(.02, .02, .04, '#888', .3, .62, .25, 8, Math.PI / 2), CY(.02, .02, .04, '#888', .3, .7, .25, 8, Math.PI / 2)]; for (const s of [-1, 1]) p.push(CY(.006, .006, .42, '#aaa', s * .1, 1.15, -.05, 5, 0, s * .45)); return merge(p); }, glow: () => merge([RB(.54, .42, .02, .05, '#6f8f9e', 0, .76, .25)]) },
  floorlamp: { n: 'Floor Lamp', f: [.46, .46, 1.64], mat: 'metal', geo: () => merge([LA([[0, 0], [.18, 0], [.19, .02], [.12, .05], [0, .06]], '#3a3226', 0, 0, 0, 16), CY(.014, .014, 1.3, '#b08d57', 0, .68, 0, 8), LA([[.11, 1.3], [.12, 1.3], [.23, 1.6], [.22, 1.6]], '#d9c9a4', 0, 0, 0, 18)]), glow: () => merge([LA([[.105, 1.31], [.21, 1.595], [.2, 1.595], [.1, 1.31]], '#ffd88a', 0, 0, 0, 14)]) },
  dresser: { n: 'Dresser', f: [1.14, .52, 1.0], mat: 'paint', rect: true, climb: true, geo: () => { const p = [RB(1.1, .92, .5, .02, '#6a4a32', 0, .5, 0), RB(1.14, .04, .52, .01, '#563a26', 0, .98, 0)]; for (let rw = 0; rw < 3; rw++) for (const s of [-1, 1]) { p.push(RB(.5, .24, .02, .015, '#7a5638', s * .27, .22 + rw * .28, .255)); p.push(SP(.022, '#c8a050', s * .27, .22 + rw * .28, .275, 1, 1, 1, 8)); } for (const sx of [-.5, .5]) for (const sz of [-.2, .2]) p.push(B(.06, .06, .06, '#3a281b', sx, .03, sz)); return merge(p); } },
  bed: { n: 'Bed', f: [1.6, 2.16, 1.02], mat: 'fabric', rect: true, geo: () => merge([RB(1.56, .3, 2.1, .03, '#5a3e2a', 0, .25, 0), RB(1.48, .24, 1.98, .08, '#d8d2c2', 0, .52, .02), RB(1.5, .14, 1.4, .07, '#4f5f7d', 0, .68, .3, 0, 0, .02), RB(.6, .14, .36, .07, '#eae4d6', -.36, .7, -.74), RB(.6, .14, .36, .07, '#eae4d6', .36, .7, -.74), RB(1.6, 1.0, .08, .03, '#5a3e2a', 0, .5, -1.04)]) },
  toolchest: { n: 'Tool Chest', f: [.72, .5, 1.1], mat: 'metal', rect: true, geo: () => { const p = [RB(.7, .96, .48, .02, '#a8261e', 0, .56, 0)]; for (let i = 0; i < 6; i++) p.push(B(.64, .012, .02, '#4a120e', 0, .22 + i * .14, .245), B(.3, .018, .03, CHROME, 0, .3 + i * .14, .25)); for (const sx of [-.3, .3]) for (const sz of [-.18, .18]) p.push(CY(.04, .04, .03, '#111', sx, .05, sz, 8, 0, Math.PI / 2)); p.push(B(.06, .05, .5, '#8e8e8e', .37, .9, 0)); return merge(p); } },
  mower: { n: 'Lawn Mower', f: [.56, 1.15, .98], mat: 'paint', rect: true, geo: () => { const p = [RB(.52, .2, .58, .05, '#2f7a3a', 0, .2, .2), CY(.13, .13, .22, '#333', 0, .37, .2, 12), CY(.08, .08, .1, '#888', 0, .52, .2, 10)]; for (const sx of [-.26, .26]) for (const sz of [-.02, .42]) p.push(CY(.09, .09, .05, '#151515', sx, .09, sz, 12, 0, Math.PI / 2)); for (const sx of [-.2, .2]) p.push(CY(.012, .012, .82, '#777', sx, .6, -.28, 6, -.75)); p.push(CY(.015, .015, .42, '#222', 0, .92, -.56, 6, 0, Math.PI / 2), RB(.3, .2, .34, .04, '#4a4a3a', 0, .4, -.32)); return merge(p); } },
  // ---------- gas station ----------
  pump: { n: 'Fuel Pump', f: [.8, .52, 1.9], mat: 'paint', rect: true, geo: () => { const p = [RB(.78, 1.3, .46, .04, '#e9e6de', 0, .65, 0), RB(.8, .5, .5, .05, '#b3261e', 0, 1.6, 0), B(.82, .06, .52, '#2d2d2d', 0, 1.33, 0), B(.6, .2, .02, '#3a3a3a', 0, 1.1, .235), RB(.12, .3, .1, .02, '#2c2c2c', .3, .85, .27), RB(.12, .3, .1, .02, '#2c2c2c', -.3, .85, .27), TO(.22, .02, '#1a1a1a', .3, .48, .32, 0, 0, 14, Math.PI * 1.2)]; return merge(p); }, glow: () => merge([B(.46, .14, .02, '#a8ff9c', 0, 1.6, .26), B(.22, .1, .02, '#ffcf6a', 0, 1.1, .245)]) },
  icechest: { n: 'Ice Chest', f: [1.22, .72, 1.08], mat: 'paint', rect: true, climb: true, geo: () => merge([RB(1.2, .98, .7, .05, '#f2f2f0', 0, .53, 0), B(1.1, .2, .02, '#2a6fb7', 0, .62, .35), B(.6, .3, .02, '#d8e8f4', 0, .9, .35), B(1.16, .015, .02, '#999', 0, .97, .35), B(.08, .06, .04, CHROME, .4, .9, .36), B(1.2, .06, .7, '#3a3a3a', 0, .03, 0)]) },
  newsbox: { n: 'Newspaper Box', f: [.48, .46, 1.02], mat: 'paint', rect: true, geo: () => { const p = [RB(.46, .5, .42, .03, '#2a5fa8', 0, .66, 0), RB(.44, .2, .02, .02, '#1a1a1a', 0, .74, .21), B(.44, .08, .43, '#1d4a86', 0, .94, 0), B(.12, .08, .03, '#888', .14, .52, .22)]; for (const sx of [-.18, .18]) for (const sz of [-.15, .15]) p.push(B(.035, .42, .035, '#333', sx, .21, sz)); return merge(p); } },
  chiprack: { n: 'Chip Rack', f: [.62, .46, 1.46], mat: 'metal', rect: true, geo: () => { const r = rng(9), p = [B(.62, .04, .44, '#333', 0, .02, 0), B(.03, 1.44, .03, '#555', -.29, .72, -.2), B(.03, 1.44, .03, '#555', .29, .72, -.2), RB(.62, .22, .04, .02, '#d22b2b', 0, 1.36, -.2)]; for (let s = 0; s < 4; s++) { const y = .22 + s * .3; p.push(B(.6, .015, .36, '#777', 0, y, -.02, 0, .1)); for (let i = 0; i < 4; i++) p.push(RB(.13, .2, .07, .03, pick(r, ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa']), -.21 + i * .14, y + .11, .04 + r() * .05, (r() - .5) * .2, -.25)); } return merge(p); } },
  gondola: { n: 'Store Aisle', f: [3.0, 1.0, 1.62], mat: 'paint', rect: true, geo: () => { const r = rng(31), p = [B(3.0, .12, 1.0, '#2a2a2c', 0, .06, 0), B(3.0, 1.5, .06, '#d6d4cc', 0, .87, 0), B(3.0, .08, .08, '#c8c4b8', 0, 1.6, 0)]; for (const s of [-1, 1]) for (const y of [.14, .5, .86, 1.22]) { p.push(B(3.0, .03, .44, '#e2e0d8', 0, y, s * .25), B(3.0, .05, .02, '#3a6fb0', 0, y - .01, s * .48)); let X = -1.46; while (X < 1.35) { const w = .1 + r() * .16, h = .12 + r() * .2, c = pick(r, ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa', '#f5f5f5', '#6d4c41', '#00acc1']); const n = 1 + (r() * 3 | 0); for (let k = 0; k < n; k++) p.push(r() < .7 ? B(w, h, .1, c, X + w / 2, y + .015 + h / 2, s * (.1 + k * .12)) : CY(w * .4, w * .4, h, c, X + w / 2, y + .015 + h / 2, s * (.1 + k * .12), 8)); X += w + .02 + (r() < .15 ? .25 : 0); } } return merge(p); } },
  cooler: { n: 'Drink Cooler', f: [1.0, .8, 2.2], mat: 'metal', rect: true, geo: () => { const p = [B(1.0, 2.2, .1, '#2b2d30', 0, 1.1, -.35), B(.06, 2.2, .8, '#2b2d30', -.47, 1.1, 0), B(.06, 2.2, .8, '#2b2d30', .47, 1.1, 0), B(1.0, .25, .8, '#1f2023', 0, 2.08, 0), B(1.0, .2, .8, '#1f2023', 0, .1, 0), B(.03, 1.7, .03, CHROME, .38, 1.1, .4), B(.9, .02, .02, '#555', 0, .2, .4)]; for (const y of [.55, 1.0, 1.45]) p.push(B(.88, .02, .6, '#777', 0, y - .12, -.02)); return merge(p); }, glow: () => { const r = rng(3), p = [B(.9, .05, .04, '#e8f4ff', 0, 1.93, .36)]; for (const y of [.55, 1.0, 1.45, 1.8]) for (let i = 0; i < 6; i++) p.push(CY(.04, .04, .24, pick(r, ['#d42a1e', '#2a78d4', '#f0c418', '#36b04a', '#e8e8e8', '#ff7a1a']), -.33 + i * .13, y - .1 + .02, .05, 8)); return merge(p); } },
  counter: { n: 'Counter', f: [2.0, .8, 1.06], mat: 'paint', rect: true, geo: () => merge([RB(2.0, .94, .7, .02, '#7a2a2a', 0, .47, 0), B(2.0, .12, .72, '#b9bec2', 0, .06, 0), RB(2.04, .06, .82, .02, '#e4dccb', 0, 1.0, .02), B(2.04, .03, .03, CHROME, 0, .97, .43), B(1.96, .5, .01, '#a43a3a', 0, .55, .356)]) },
  // ---------- school ----------
  schooldesk: { n: 'School Desk', f: [.64, .86, .8], mat: 'paint', rect: true, climb: true, geo: () => { const p = [RB(.62, .03, .46, .01, '#c9a86a', 0, .74, .16), RB(.42, .03, .38, .01, '#2f5fa0', 0, .44, -.2), RB(.42, .36, .03, .015, '#2f5fa0', 0, .66, -.4, 0, -.1)]; for (const sx of [-.26, .26]) { p.push(CY(.014, .014, .74, '#a8acb0', sx, .37, .3, 6), CY(.014, .014, .44, '#a8acb0', sx * .75, .22, -.35, 6), CY(.014, .014, .72, '#a8acb0', sx, .03, -.03, 6, Math.PI / 2)); } p.push(B(.5, .1, .3, '#3a3a3c', 0, .64, .2)); return merge(p); } },
  schoolchair: { n: 'School Chair', f: [.46, .5, .84], mat: 'paint', rect: true, climb: true, geo: () => { const p = [RB(.42, .03, .4, .015, '#ffffff', 0, .45, 0), RB(.42, .34, .03, .015, '#ffffff', 0, .66, -.2, 0, -.12)]; for (const sx of [-.18, .18]) for (const sz of [-.16, .16]) p.push(CY(.012, .012, .45, '#9ea2a6', sx, .225, sz, 6)); for (const sx of [-.18, .18]) p.push(CY(.012, .012, .4, '#9ea2a6', sx, .66, -.18, 6, -.12)); return merge(p); } },
  teacherdesk: { n: "Teacher's Desk", f: [1.42, .72, .8], mat: 'paint', rect: true, climb: true, geo: () => { const p = [RB(1.42, .04, .72, .01, '#8a6a48', 0, .76, 0), RB(.46, .72, .66, .02, '#6f7a70', -.46, .37, 0), RB(.04, .72, .66, .01, '#6f7a70', .66, .37, 0), B(1.3, .5, .02, '#5f6a60', 0, .45, -.3)]; for (let i = 0; i < 3; i++) p.push(B(.42, .2, .02, '#7a857a', -.46, .16 + i * .22, .335), B(.12, .02, .03, CHROME, -.46, .2 + i * .22, .35)); p.push(B(.34, .06, .26, '#e8e2cc', .2, .81, .05), B(.3, .05, .24, '#3a6fb0', .22, .86, .06, .2), SP(.08, '#c23a2a', .5, .86, -.14, 1, 1, 1, 10)); return merge(p); } },
  locker: { n: 'Locker', f: [.42, .48, 1.84], mat: 'metal', rect: true, geo: () => { const p = [RB(.4, 1.8, .46, .01, '#ffffff', 0, .92, 0), B(.36, 1.7, .012, '#e8e8e8', 0, .93, .232)]; for (const y of [1.6, 1.56, 1.52, 1.48, .36, .32, .28]) p.push(B(.24, .012, .01, '#333', 0, y, .24)); p.push(B(.03, .14, .03, CHROME, .14, .95, .245), B(.42, .04, .48, '#444', 0, .02, 0)); return merge(p); } },
  lockerbank: { n: 'Locker Bank', f: [1.68, .5, 1.86], mat: 'metal', rect: true, geo: () => { const p = [B(1.68, .05, .5, '#3a3a3a', 0, .025, 0), B(1.68, .04, .5, '#3a3a3a', 0, 1.84, 0)]; for (let i = 0; i < 4; i++) { const x = -.63 + i * .42; p.push(RB(.4, 1.78, .46, .01, '#ffffff', x, .93, 0), B(.36, 1.68, .012, '#e8e8e8', x, .94, .232), B(.03, .14, .03, CHROME, x + .14, .95, .245)); for (const y of [1.6, 1.55, 1.5, .34, .29]) p.push(B(.24, .012, .01, '#333', x, y, .24)); } return merge(p); } },
  ballrack: { n: 'Ball Rack', f: [1.04, .52, 1.06], mat: 'metal', rect: true, geo: () => { const r = rng(4), p = []; for (const sx of [-.5, .5]) { p.push(CY(.018, .018, 1.0, '#555', sx, .55, -.2, 6), CY(.018, .018, 1.0, '#555', sx, .55, .2, 6), CY(.035, .035, .03, '#111', sx, .05, -.2, 8, 0, Math.PI / 2), CY(.035, .035, .03, '#111', sx, .05, .2, 8, 0, Math.PI / 2)); } for (const y of [.18, .58]) { p.push(CY(.015, .015, 1.0, '#666', 0, y, -.18, 6, 0, Math.PI / 2), CY(.015, .015, 1.0, '#666', 0, y, .18, 6, 0, Math.PI / 2)); for (let i = 0; i < 4; i++) p.push(SP(.12, pick(r, ['#d9682a', '#d9682a', '#f2f2f2', '#c43a2a']), -.36 + i * .24, y + .13, 0, 1, 1, 1, 10)); } p.push(SP(.12, '#d9682a', .1, .98, 0, 1, 1, 1, 10)); return merge(p); } },
  gymmats: { n: 'Gym Mats', f: [1.24, .84, .52], mat: 'fabric', rect: true, climb: true, geo: () => { const p = []; for (let i = 0; i < 4; i++) p.push(RB(1.2, .12, .8, .05, i % 2 ? '#2a5fb0' : '#3a6fc4', (i % 2 ? .02 : -.02), .065 + i * .125, (i % 3) * .01)); return merge(p); } },
  bookcart: { n: 'Book Cart', f: [.92, .46, 1.0], mat: 'metal', rect: true, geo: () => { const r = rng(12), p = []; for (const sx of [-.42, .42]) p.push(B(.03, .9, .42, '#5a6470', sx, .53, 0)); for (const y of [.18, .54, .9]) { p.push(B(.84, .025, .4, '#6a7480', 0, y, 0)); let X = -.4; while (X < .36) { const w = .03 + r() * .04, h = .16 + r() * .1; p.push(B(w, h, .2 + r() * .06, pick(r, ['#7a1f1f', '#1f3f7a', '#2f6a3a', '#c9a227', '#5a3a6a', '#d8d2c2']), X + w / 2, y + .012 + h / 2, 0, 0, 0, (r() - .5) * .15)); X += w + .006; } } for (const sx of [-.4, .4]) for (const sz of [-.17, .17]) p.push(CY(.035, .035, .03, '#111', sx, .035, sz, 8, 0, Math.PI / 2)); return merge(p); } },
  globe: { n: 'Desk Globe', f: [.4, .4, .64], mat: 'paint', geo: () => merge([LA([[0, 0], [.14, 0], [.15, .02], [.04, .05], [.02, .14], [0, .14]], '#5a3e2a', 0, 0, 0, 14), SP(.19, '#3a78b0', 0, .38, 0, 1, 1, 1, 14), TO(.215, .012, '#b08d57', 0, .38, 0, 0, .3, 18, Math.PI * 1.1), SP(.08, '#5a8a3a', .09, .44, .12, 1, .9, .5, 8), SP(.07, '#6a8a3a', -.13, .33, .08, .6, 1, .5, 8)]) },
  bleacher: { n: 'Bleacher Tier', f: [4.0, 1.5, .6], mat: 'paint', rect: true, geo: () => { const p = [B(4.0, .56, 1.5, '#44474c', 0, .28, 0)]; p.push(RB(4.0, .05, .34, .015, '#c9a46a', 0, .585, .55)); for (const x of [-1.9, -.6, .6, 1.9]) p.push(B(.06, .58, .06, '#2a2c30', x, .29, .74)); p.push(B(4.0, .2, .03, '#33363a', 0, .45, .755)); return merge(p); } },
  hoop: { n: 'Basketball Hoop', f: [1.8, 1.0, 3.6], mat: 'metal', rect: true, geo: () => merge([B(1.8, 1.05, .05, '#f2f2f2', 0, 3.25, 0), B(.6, .45, .055, '#d6402a', 0, 3.0, .003), B(.5, .36, .06, '#f2f2f2', 0, 3.0, .006), TO(.23, .012, '#e0561e', 0, 2.78, .3, Math.PI / 2, 0, 16), B(.1, .1, .3, '#888', 0, 2.78, .12), B(.14, 3.0, .14, '#556', 0, 1.5, -.45), B(.14, .14, .5, '#556', 0, 3.0, -.22)]) },
};
for (const k of Object.keys(KIT_PROPS)) KIT_PROPS[k].kind = k;

/** STAGE_INFO.disguises entries, same fields as propHunt.js PROPS ({n, r, h}) plus kind + footprint. */
export function disguiseInfo(kinds) { return kinds.map(k => { const K = KIT_PROPS[k]; return { kind: k, n: K.n, r: +(Math.max(K.f[0], K.f[1]) / 2 * .8).toFixed(2), h: K.f[2], size: K.f.slice() }; }); }

/** Build one disguise model of a kit prop kind (same geometry as the decor, so the hider blends in).
 *  -> { group, dispose() }. tint = '#rrggbb' instance colour (use the propSpot tint). One mesh (+1 glow). */
export function makeKitDisguise(kind, { quality = 'high', tint = '#ffffff', grime = null } = {}) {
  const K = KIT_PROPS[kind]; if (!K) return null; const prev = [SEGK, RBS]; SEGK = quality === 'low' ? .6 : 1; RBS = quality === 'low' ? 0 : 1;
  const g = K.geo(), gg = K.glow ? K.glow() : null; [SEGK, RBS] = prev; const c = new THREE.Color(tint);
  const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, color: c, map: grime || null }, MATP[K.mat || 'paint'])); const group = new THREE.Group(); group.name = 'kit-disguise-' + kind; group.add(new THREE.Mesh(g, m));
  let gm = null; if (gg) { gm = new THREE.MeshBasicMaterial({ vertexColors: true }); group.add(new THREE.Mesh(gg, gm)); }
  return { group, dispose() { g.dispose(); m.dispose(); if (gg) gg.dispose(); if (gm) gm.dispose(); if (group.parent) group.parent.remove(group); } };
}
const MATP = { paint: { roughness: .82, metalness: .04 }, metal: { roughness: .5, metalness: .3 }, fabric: { roughness: .97, metalness: 0 } };

/** gate geometry (barred roller gate) */
function gateGeo(barCol = '#3a3d44', rail = '#c9a227') { const p = []; for (let i = 0; i <= 12; i++) p.push(CY(.035, .035, 3.4, barCol, -1.44 + i * .24, 1.7, 0, 6)); for (const y of [.15, 1.2, 2.3, 3.3]) p.push(RB(3.0, .12, .1, .02, rail, 0, y, 0)); p.push(B(.12, 3.4, .12, '#7a1a14', -1.5, 1.7, 0), B(.12, 3.4, .12, '#7a1a14', 1.5, 1.7, 0)); return merge(p); }

// =====================================================================================================================
// stage builder
// =====================================================================================================================
/** spec = { id, seed, textures: defs, cage: { A, B } (wall textures), layout(api) }. layout() uses the api below to place walls / floors /
 *  decks / props. Returns the arena API (identical to buildPropHuntArena). */
export function buildKitStage(scene, { origin = new THREE.Vector3(), quality = 'auto' } = {}, spec) {
  const Q = quality === 'low' ? 'low' : 'high', LOW = Q === 'low', HALF = KIT_HALF; SEGK = LOW ? .6 : 1; RBS = LOW ? 0 : 1;
  const R = rng(spec.seed || 1); const T = makeKitTextures(spec.textures, Q, spec.seed || 1), tex = T.tex; const geos = [], mats = [], meshes = [], clonedTex = [];
  const group = new THREE.Group(); group.name = 'prophunt-' + spec.id; group.position.copy(origin); const oy = origin.y;
  const colliders = [], propSpots = [], occ = [];
  const addCol = (x0, x1, z0, z1, top, tag, extra) => { const c = Object.assign({ min: new THREE.Vector3(x0 + origin.x, oy, z0 + origin.z), max: new THREE.Vector3(x1 + origin.x, oy + top, z1 + origin.z), x0: x0 + origin.x, x1: x1 + origin.x, z0: z0 + origin.z, z1: z1 + origin.z, top, tag, active: true }, extra); if (c.h == null) delete c.h; colliders.push(c); occ.push([x0, x1, z0, z1]); return c; };
  const SM = (o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff }, o)); mats.push(m); return m; };
  const propMat = {}; for (const k of Object.keys(MATP)) propMat[k] = SM(Object.assign({ vertexColors: true, map: tex._grime }, MATP[k]));
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true }); mats.push(glowMat);
  const wallMats = {}; const wallMat = k => wallMats[k] || (wallMats[k] = SM({ map: tex[k], roughness: .93, metalness: 0 }));
  const mBody = SM({ map: tex._grime, roughness: .95, metalness: 0 });
  const unit = new THREE.BoxGeometry(1, 1, 1), plane = new THREE.PlaneGeometry(1, 1); geos.push(unit, plane);
  const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);
  const mat4 = (x, y, z, ry, sx, sy, sz) => _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(_up, ry), _s.set(sx, sy, sz)).clone();
  const bodies = [], panels = {}, floors = {}, glowParts = [], signs = [];
  const panelsB = {}; const panel = (key, x, y, z, ry, w, h) => { const back = ry === Math.PI || ry === -Math.PI / 2; const P = back ? panelsB : panels; (P[key] || (P[key] = [])).push(mat4(x, y, z, ry, w, h, 1)); }; // back-facing panels get a u-mirrored texture copy so text reads correctly
  const slab = (x0, x1, z0, z1, y0, y1, color) => bodies.push({ m: mat4((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, x1 - x0, y1 - y0, z1 - z0), c: new THREE.Color(color) });
  function wall(x0, z0, x1, z1, { h = 3.4, th = .3, A = null, B: Bt = null, y0 = 0, color = '#4a4640', tag = 'wall', seg = 5 } = {}) {
    const alongX = Math.abs(z1 - z0) < 1e-6, len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; const lo = alongX ? Math.min(x0, x1) : Math.min(z0, z1);
    const bx0 = alongX ? lo : cx - th / 2, bx1 = alongX ? lo + len : cx + th / 2, bz0 = alongX ? cz - th / 2 : lo, bz1 = alongX ? cz + th / 2 : lo + len;
    slab(bx0, bx1, bz0, bz1, y0, y0 + h, color); let col = null; if (y0 === 0 && tag) col = addCol(bx0, bx1, bz0, bz1, h, tag);
    for (const [face, side] of [[A, 1], [Bt, -1]]) { if (!face) continue; const n = Array.isArray(face) ? face.length : Math.max(1, Math.round(len / seg)), sgl = len / n;
      for (let i = 0; i < n; i++) { const key = Array.isArray(face) ? face[i] : face; if (!key) continue; const c = lo + (i + .5) * sgl, off = th / 2 + .012;
        if (alongX) panel(key, c, y0 + h / 2, cz + side * off, side > 0 ? 0 : Math.PI, sgl, h); else panel(key, cx + side * off, y0 + h / 2, c, side > 0 ? Math.PI / 2 : -Math.PI / 2, sgl, h); } }
    return col; }
  /** wall with door gaps: gaps = [[from, to], ...] along the wall's own axis (world-local coords) */
  function wallGaps(x0, z0, x1, z1, gaps, o = {}) { const alongX = Math.abs(z1 - z0) < 1e-6, a0 = alongX ? Math.min(x0, x1) : Math.min(z0, z1), a1 = alongX ? Math.max(x0, x1) : Math.max(z0, z1); let s = a0; const segs = []; for (const [g0, g1] of gaps.slice().sort((a, b) => a[0] - b[0])) { if (g0 > s + .05) segs.push([s, g0]); s = Math.max(s, g1); } if (a1 > s + .05) segs.push([s, a1]);
    const pk = (f, m) => Array.isArray(f) ? f[Math.min(f.length - 1, Math.max(0, Math.floor((m - a0) / (a1 - a0) * f.length)))] : f;
    for (const [s0, s1] of segs) { const so = Object.assign({}, o, { A: pk(o.A, (s0 + s1) / 2), B: pk(o.B, (s0 + s1) / 2) }); if (alongX) wall(s0, z0, s1, z0, so); else wall(x0, s0, x0, s1, so); }
    const h = o.h || 3.4; if (o.lintel !== false) for (const [g0, g1] of gaps) { const lh = .5; if (alongX) wall(g0, z0, g1, z0, Object.assign({}, o, { h: lh, y0: h - lh, tag: null, A: o.A && !Array.isArray(o.A) ? o.A : null, B: o.B && !Array.isArray(o.B) ? o.B : null })); else wall(x0, g0, x0, g1, Object.assign({}, o, { h: lh, y0: h - lh, tag: null, A: o.A && !Array.isArray(o.A) ? o.A : null, B: o.B && !Array.isArray(o.B) ? o.B : null })); } }
  let fIdx = 0;
  /** textured floor rectangle (uv in metres / tile), merged per texture. y = surface height */
  function floor(x0, x1, z0, z1, key, { y = 0, u0 = 0, v0 = 0 } = {}) { const tile = (T.defs[key] && T.defs[key].tile) || 4; const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y + .004 + (fIdx++ % 7) * .0012, (z0 + z1) / 2); const uv = g.attributes.uv, pos = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - u0) / tile, -(pos.getZ(i) - v0) / tile); (floors[key] || (floors[key] = [])).push(g); }
  /** solid raised deck (climbable collider h = top) with a textured top */
  function deck(x0, x1, z0, z1, top, { key = null, color = '#5a4a3a', tag = 'deck', trim = null } = {}) { slab(x0, x1, z0, z1, 0, top - (key ? .01 : 0), color); if (key) floor(x0, x1, z0, z1, key, { y: top - .004 }); if (trim) slab(x0 - .02, x1 + .02, z0 - .02, z1 + .02, top - .08, top - .02, trim); return addCol(x0, x1, z0, z1, top, tag, { h: top }); }
  /** emissive strip / box (fluorescent tube, neon, exit sign) - merged into one unlit mesh */
  const glowBox = (w, h, d, c, x, y, z, ry = 0) => glowParts.push(B(w, h, d, c, x, y, z, ry));
  /** unlit sign plane from a texture */
  const sign = (key, x, y, z, ry, w, h) => signs.push({ key, x, y, z, ry, w, h });

  // ---- hunter cage (north edge, same footprint as the studio arena) ----
  const GZ = -22, GW = 1.5; const cg = spec.cage || {};
  wall(-5, -30, -5, GZ, { h: 4, th: .4, A: cg.A, B: cg.B, color: cg.color || '#3a3a3e' }); wall(5, -30, 5, GZ, { h: 4, th: .4, A: cg.B, B: cg.A, color: cg.color || '#3a3a3e' });
  wall(-5.2, GZ, -GW, GZ, { h: 4, th: .4, A: cg.A, B: cg.B, color: cg.color || '#3a3a3e' }); wall(GW, GZ, 5.2, GZ, { h: 4, th: .4, A: cg.A, B: cg.B, color: cg.color || '#3a3a3e' });
  wall(-GW, GZ, GW, GZ, { h: .6, th: .4, y0: 3.4, A: cg.A, B: cg.B, tag: null, color: cg.color || '#3a3a3e' }); slab(-5.2, 5.2, -30, GZ + .2, 4, 4.3, '#2a2a2e'); glowBox(1.2, .05, .12, '#e8f2ff', 0, 3.98, -26);
  if (cg.floor) floor(-4.8, 4.8, -30, GZ - .2, cg.floor);

  // ---- props ----
  const inst = {}; const hunterZone = (x, z, r) => x > -6.4 - r && x < 6.4 + r && z < -21.4 + r; const reserved = [];
  const hit = (x0, x1, z0, z1, m = .2) => { for (const o of occ) if (x0 < o[1] + m && x1 > o[0] - m && z0 < o[3] + m && z1 > o[2] - m) return true; for (const o of reserved) if (x0 < o[1] && x1 > o[0] && z0 < o[3] && z1 > o[2]) return true; return false; };
  const reserve = (x0, x1, z0, z1) => reserved.push([x0, x1, z0, z1]);
  /** place a kit prop. o: { y, sx, sy, sz, color, force, spot (false = decor only), col (false = no collider), h (override climb height) } -> true if placed */
  function place(kind, x, z, ry = 0, o = {}) {
    const K = KIT_PROPS[kind]; if (!K) throw new Error('kit prop ' + kind); const sx = o.sx || 1, sy = o.sy || 1, sz = o.sz || 1, y = o.y || 0; let w = K.f[0] * sx, d = K.f[1] * sz; const h = K.f[2] * sy;
    if (K.rect) { ry = Math.round(ry / (Math.PI / 2)) * (Math.PI / 2); if (Math.abs(Math.sin(ry)) > .5) [w, d] = [d, w]; } else w = d = Math.max(w, d);
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2; if (x0 < -HALF + .1 || x1 > HALF - .1 || z0 < -HALF + .1 || z1 > HALF - .1) return false;
    if (!o.force && (hit(x0, x1, z0, z1, o.margin != null ? o.margin : .2) || hunterZone(x, z, Math.max(w, d) / 2))) return false;
    const color = new THREE.Color(o.color || '#ffffff'); (inst[kind] || (inst[kind] = [])).push({ m: mat4(x, y, z, ry, sx, sy, sz), c: color });
    if (o.col !== false && K.col !== false) addCol(x0, x1, z0, z1, y + h, kind, { h: o.h !== undefined ? o.h : (K.climb && y + h <= 1.05 ? y + h : undefined) }); else occ.push([x0, x1, z0, z1]);
    if (o.spot !== false) propSpots.push({ pos: new THREE.Vector3(x + origin.x, y + oy, z + origin.z), rotY: ry, kind, size: [w, h, d], tint: '#' + color.getHexString() });
    return true; }
  const mult = LOW ? .65 : 1, N = n => Math.max(1, Math.round(n * mult));
  /** random scatter inside a rect */
  function scatter(kind, count, [x0, x1, z0, z1], tints, o = {}) { let ok = 0; for (let t = 0; t < count * 30 && ok < count; t++) { const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0); if (place(kind, x, z, o.ry != null ? o.ry : R() * Math.PI * 2, Object.assign({}, o, { color: tints ? pick(R, tints) : o.color }))) ok++; } return ok; }
  /** a row of the same prop: from (x,z) stepping (dx,dz) n times */
  function row(kind, x, z, dx, dz, n, ry, o = {}) { let ok = 0; for (let i = 0; i < n; i++) if (place(kind, x + dx * i, z + dz * i, ry, Object.assign({}, o, { color: Array.isArray(o.tints) ? o.tints[i % o.tints.length] : o.color }))) ok++; return ok; }
  /** stair blocks of .3 m (walk-up step height, STEP_GND .3 in pctl.js) climbing from height 'from' up to a level at 'to'. (ex, ez) = the point on the upper level's EDGE the stairs lead to,
   *  dir = the direction you walk while climbing ('+x' | '-x' | '+z' | '-z'). Blocks sit just outside that edge; w = stair width. */
  function steps(ex, ez, dir, from, to, { w = 1.6, run = .9, key = null, color = '#6a5a4a' } = {}) { const [dx, dz] = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] }[dir]; const n = Math.round((to - from) / .3) - 1;
    for (let k = 0; k < n; k++) { const top = from + .3 * (k + 1), back = (n - k - .5) * run, cx = ex - dx * back, cz = ez - dz * back, hw = dx ? run / 2 : w / 2, hd = dx ? w / 2 : run / 2; deck(cx - hw, cx + hw, cz - hd, cz + hd, top, { key, color, tag: 'step' }); } }

  /** solid step block whose bottom is 'bottom' (for steps standing on top of a lower deck) */
  function raisedStep(x0, x1, z0, z1, bottom, top, color = '#6a5a4a') { slab(x0, x1, z0, z1, bottom, top, color); return addCol(x0, x1, z0, z1, top, 'step', { h: top }); }

  const api = { R, LOW, N, HALF, tex, wall, wallGaps, slab, floor, deck, steps, raisedStep, place, scatter, row, glowBox, sign, reserve, addCol, occ };
  const extra = spec.layout(api) || {};

  // gate
  const gGeo = gateGeo(cg.bars, cg.rail); geos.push(gGeo); const gate = new THREE.Mesh(gGeo, propMat.metal); gate.position.set(0, 0, GZ); gate.name = 'hunter-gate'; group.add(gate); meshes.push(gate);
  const gateCollider = addCol(-GW, GW, GZ - .2, GZ + .2, 3.6, 'gate', { gate: true });

  // ---- InstancedMeshes ----
  const mk = (geo, mat, list, name, colored = true) => { if (!list.length) return null; const im = new THREE.InstancedMesh(geo, mat, list.length); im.name = name; for (let i = 0; i < list.length; i++) { const e = list[i]; im.setMatrixAt(i, e.m || e); if (colored && e.c) im.setColorAt(i, e.c); } im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.computeBoundingBox && im.computeBoundingBox(); group.add(im); meshes.push(im); return im; };
  mk(unit, mBody, bodies, 'walls'); for (const k of Object.keys(panels)) mk(plane, wallMat(k), panels[k], 'panel-' + k);
  for (const k of Object.keys(panelsB)) { const t = tex[k].clone(); t.repeat.x = -1; t.offset.x = 1; t.needsUpdate = true; clonedTex.push(t); const m = SM({ map: t, roughness: .93, metalness: 0 }); mk(plane, m, panelsB[k], 'panelB-' + k); }
  for (const k of Object.keys(inst)) { const K = KIT_PROPS[k], g = K.geo(); geos.push(g); mk(g, propMat[K.mat || 'paint'], inst[k], 'prop-' + k); if (K.glow) { const gg = K.glow(); geos.push(gg); mk(gg, glowMat, inst[k], 'glow-' + k, false); } }
  for (const k of Object.keys(floors)) { const g = mergeGeometries(floors[k], false); for (const p of floors[k]) p.dispose(); geos.push(g); const fm = new THREE.Mesh(g, wallMat(k)); fm.name = 'floor-' + k; group.add(fm); meshes.push(fm); }
  if (glowParts.length) { const g = merge(glowParts); geos.push(g); const gm = new THREE.Mesh(g, glowMat); gm.name = 'fixtures'; group.add(gm); meshes.push(gm); }
  { const bySign = {}; for (const s of signs) (bySign[s.key] || (bySign[s.key] = [])).push(s); for (const k of Object.keys(bySign)) { const m = new THREE.MeshBasicMaterial({ map: tex[k], transparent: !!(T.defs[k] && T.defs[k].alpha) }); mats.push(m); mk(plane, m, bySign[k].map(s => mat4(s.x, s.y, s.z, s.ry, s.w, s.h, 1)), 'sign-' + k, false); } }
  const outG = new THREE.PlaneGeometry(220, 220).rotateX(-Math.PI / 2); geos.push(outG); const outM = SM({ color: spec.ground || '#2a2c2a', roughness: 1 }); const out = new THREE.Mesh(outG, outM); out.position.y = -.03; out.name = 'ground'; group.add(out); meshes.push(out);

  // ---- spawns: 12 open floor points, farthest-point spread, >= 1.1 m from anything, never in the hunter zone ----
  const free = (x, z, m) => { for (const o of occ) if (x > o[0] - m && x < o[1] + m && z > o[2] - m && z < o[3] + m) return false; return true; };
  const cand = []; for (let x = -HALF + 2; x <= HALF - 2; x += 1) for (let z = -HALF + 2; z <= HALF - 2; z += 1) if (!hunterZone(x, z, 1.5) && free(x, z, 1.1)) cand.push([x, z]);
  const HS = []; if (cand.length) { let best = cand[0], bd = -1; for (const c of cand) { const d = Math.hypot(c[0], c[1] + 26); if (d > bd) { bd = d; best = c; } } HS.push(best); while (HS.length < 12 && HS.length < cand.length) { let b = null, bd2 = -1; for (const c of cand) { let md = 1e9; for (const s of HS) md = Math.min(md, Math.hypot(c[0] - s[0], c[1] - s[1])); if (md > bd2) { bd2 = md; b = c; } } HS.push(b); } }
  const hunterSpawn = new THREE.Vector3(origin.x, oy, origin.z - 26.2); const hiderSpawns = HS.map(([x, z]) => new THREE.Vector3(origin.x + x, oy, origin.z + z));
  if (scene) scene.add(group);

  let raf = 0, gateOpen = false; const raf_ = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null; const caf_ = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null;
  function slide(to) { if (raf && caf_) caf_(raf); const from = gate.position.y, t0 = performance.now(); const step = () => { const k = Math.min(1, (performance.now() - t0) / 600); gate.position.y = from + (to - from) * k; if (k < 1 && raf_) raf = raf_(step); else { raf = 0; gate.visible = to < 1; } }; gate.visible = true; if (raf_) raf = raf_(step); else { gate.position.y = to; gate.visible = to < 1; } }
  function openGate() { if (gateOpen) return; gateOpen = true; gateCollider.active = false; slide(3.6); }
  function closeGate() { gateOpen = false; gateCollider.active = true; slide(0); }

  const _c = new THREE.Color(), _t = new THREE.Color();
  function sampleColorAt(h) {
    const out = new THREE.Color(1, 1, 1); if (!h || !h.object) return out; const o = h.object, mat = Array.isArray(o.material) ? o.material[(h.face && h.face.materialIndex) || 0] : o.material; if (!mat) return out;
    const map = mat.map, im = map && map.image;
    if (map && h.uv && im && typeof im.getContext === 'function' && im.width > 1) { let u = h.uv.x * map.repeat.x + map.offset.x, v = h.uv.y * map.repeat.y + map.offset.y; u -= Math.floor(u); v -= Math.floor(v); const px = Math.min(im.width - 1, Math.max(0, Math.floor(u * im.width))), py = Math.min(im.height - 1, Math.max(0, Math.floor((1 - v) * im.height)));
      try { const d = im.getContext('2d').getImageData(px, py, 1, 1).data; _t.setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace); out.multiply(_t); } catch (e) { /* dropped canvas */ } }
    if (mat.color) out.multiply(mat.color);
    if (mat.vertexColors && h.face && o.geometry && o.geometry.attributes.color) { const ca = o.geometry.attributes.color; _c.setRGB(ca.getX(h.face.a), ca.getY(h.face.a), ca.getZ(h.face.a)); out.multiply(_c); }
    if (o.isInstancedMesh && o.instanceColor && h.instanceId != null) { _c.fromBufferAttribute(o.instanceColor, h.instanceId); out.multiply(_c); }
    return out; }

  let tris = 0; for (const m of meshes) { const g = m.geometry, n = g.index ? g.index.count / 3 : g.attributes.position.count / 3; tris += n * (m.isInstancedMesh ? m.count : 1); }
  const stats = { drawCalls: meshes.length, triangles: Math.round(tris), props: propSpots.length, colliders: colliders.length, textures: Object.keys(tex).length };
  SEGK = 1; RBS = 1;
  let dead = false;
  function dispose() { if (dead) return; dead = true; if (raf && caf_) caf_(raf); raf = 0; try { if (group.parent) group.parent.remove(group); } catch (e) { /* gl */ } for (const m of meshes) { try { m.dispose && m.dispose(); } catch (e) { /* gl */ } } for (const g of geos) { try { g.dispose(); } catch (e) { /* gl */ } } for (const m of mats) { try { m.dispose(); } catch (e) { /* gl */ } } for (const t of clonedTex) t.dispose(); T.dispose(); group.clear(); colliders.length = 0; propSpots.length = 0; }

  return Object.assign({ group, colliders, propSpots, hunterSpawn, hiderSpawns, hunterGate: gate, gateCollider, openGate, closeGate, sampleColorAt, bounds: { min: new THREE.Vector3(origin.x - HALF, oy, origin.z - HALF), max: new THREE.Vector3(origin.x + HALF, oy + 6, origin.z + HALF) }, center: origin.clone(), stats, dispose }, extra.api || {});
}
