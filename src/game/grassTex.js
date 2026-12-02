// AQG-90 (v1.9.173): procedural grass ground for Lone Keem Studios. No image files, no paid assets: every pixel is generated here.
//  - detail tile: tileable 512 px (256 px on low) of mown-lawn grass: patchy greens, thousands of tiny blade strokes, clover leaves, dry straw, soil specks
//  - macro tile: tileable 256 px data texture (light/dark, yellow-dry, bare dirt, lushness) sampled at two big scales in WORLD space, so the
//    ground shows meadow-sized patches and the tile never reads as a repeat
//  - the SAME macro function is evaluated by the blade shader (grassField.js), so the blades take exactly the colour of the ground under them
// Used by the Riverside open world (mainland + islands + lawns) and the story grass floors (ch21, ch24). Lighting stays standard (fog, shadows,
// day/night, weather snow / wet patches from the host materials all keep working because the patch only replaces the albedo).
import * as THREE from 'three';

function rng(seed) { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const sm = t => t * t * (3 - 2 * t);

/** tileable fBm in 0..1 (value noise on wrapping lattices; periods are cells per tile). */
function fbm(size, periods, weights, seed) {
  const out = new Float32Array(size * size); let wsum = 0;
  periods.forEach((p, o) => {
    const r = rng(seed * 131 + o * 17 + 3), lat = new Float32Array(p * p); for (let i = 0; i < lat.length; i++) lat[i] = r();
    const w = weights[o]; wsum += w; const step = p / size;
    for (let y = 0; y < size; y++) {
      const fy = y * step, yi = Math.floor(fy), ty = sm(fy - yi), y0 = (yi % p) * p, y1 = ((yi + 1) % p) * p;
      for (let x = 0; x < size; x++) {
        const fx = x * step, xi = Math.floor(fx), tx = sm(fx - xi), x0 = xi % p, x1 = (xi + 1) % p;
        const a = lat[y0 + x0] + (lat[y0 + x1] - lat[y0 + x0]) * tx, b = lat[y1 + x0] + (lat[y1 + x1] - lat[y1 + x0]) * tx;
        out[y * size + x] += (a + (b - a) * ty) * w;
      }
    }
  });
  for (let i = 0; i < out.length; i++) out[i] /= wsum;
  return out;
}
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

let CACHE = null;
/** Shared textures (built once per page). size: detail tile px (256 low, 512 otherwise). */
export function grassTextures(size = 512, aniso = 4) {
  if (CACHE && CACHE.size >= size) { if (aniso > CACHE.detail.anisotropy) CACHE.detail.anisotropy = aniso; return CACHE; }
  const S = size, r = rng(9017);
  // ---- detail tile (canvas) ----
  const L = fbm(S, [6, 12, 24, 48], [.26, .3, .26, .18], 1), Y = fbm(S, [2, 5, 11], [.5, .3, .2], 2);
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true });
  const img = g.createImageData(S, S), d = img.data;
  const DK = [.15, .26, .09], MD = [.245, .395, .135], LT = [.37, .49, .17], YL = [.5, .48, .18]; // linear-ish 0..1 in sRGB space (canvas), tuned to the fogged ACES look
  for (let i = 0; i < S * S; i++) {
    const l = Math.min(1, Math.max(0, (L[i] - .5) * 1.7 + .5)), y = Math.min(1, Math.max(0, (Y[i] - .55) * 3.2));
    let col = l < .5 ? mix3(DK, MD, l * 2) : mix3(MD, LT, (l - .5) * 2); col = mix3(col, YL, y * .55);
    const n = (r() - .5) * .09, k = 1 + n;
    d[i * 4] = Math.min(255, col[0] * k * 255); d[i * 4 + 1] = Math.min(255, col[1] * k * 255); d[i * 4 + 2] = Math.min(255, col[2] * k * 255); d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const wrap = (x, y, fn) => { fn(x, y); const m = 18; const ox = x < m ? S : x > S - m ? -S : 0, oy = y < m ? S : y > S - m ? -S : 0; if (ox) fn(x + ox, y); if (oy) fn(x, y + oy); if (ox && oy) fn(x + ox, y + oy); };
  const k = S / 512; g.lineCap = 'round';
  // blade strokes (top-down view of blades: short, thin, every direction, light tips)
  for (let i = 0; i < 2600 * k * k; i++) {
    const x = r() * S, y = r() * S, a = r() * 6.283, len = (5 + r() * 11) * k, hue = 72 + r() * 34, sat = 34 + r() * 24, li = 20 + r() * 30;
    const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
    wrap(x, y, (X, Y2) => {
      g.strokeStyle = `hsla(${hue},${sat}%,${li}%,.62)`; g.lineWidth = (.9 + r() * 1.1) * k; g.beginPath(); g.moveTo(X, Y2); g.lineTo(X + dx, Y2 + dy); g.stroke();
      g.strokeStyle = `hsla(${hue + 6},${sat + 4}%,${Math.min(62, li + 16)}%,.5)`; g.lineWidth = .8 * k; g.beginPath(); g.moveTo(X + dx * .55, Y2 + dy * .55); g.lineTo(X + dx, Y2 + dy); g.stroke();
    });
  }
  // clover / broadleaf bits (little lighter ovals)
  for (let i = 0; i < 150 * k * k; i++) { const x = r() * S, y = r() * S, rr = (1.6 + r() * 2.2) * k, a = r() * 3.14, h = 92 + r() * 28; wrap(x, y, (X, Y2) => { g.fillStyle = `hsla(${h},${40 + r() * 20}%,${30 + r() * 16}%,.7)`; g.beginPath(); g.ellipse(X, Y2, rr, rr * .62, a, 0, 6.283); g.fill(); }); }
  // dry straw
  for (let i = 0; i < 170 * k * k; i++) { const x = r() * S, y = r() * S, a = r() * 6.283, len = (6 + r() * 12) * k; wrap(x, y, (X, Y2) => { g.strokeStyle = `hsla(${44 + r() * 14},${30 + r() * 20}%,${48 + r() * 16}%,.5)`; g.lineWidth = (.8 + r() * .8) * k; g.beginPath(); g.moveTo(X, Y2); g.lineTo(X + Math.cos(a) * len, Y2 + Math.sin(a) * len); g.stroke(); }); }
  // soil specks + pebbles peeking through
  for (let i = 0; i < 380 * k * k; i++) { const x = r() * S, y = r() * S, rr = (.7 + r() * 1.5) * k; wrap(x, y, (X, Y2) => { g.fillStyle = `hsla(${24 + r() * 12},${22 + r() * 16}%,${14 + r() * 16}%,${.35 + r() * .35})`; g.beginPath(); g.arc(X, Y2, rr, 0, 6.283); g.fill(); }); }
  // average colour (for the blade shader / any tinted host)
  const px = g.getImageData(0, 0, S, S).data; let ar = 0, ag = 0, ab = 0, n = 0; for (let i = 0; i < px.length; i += 4 * 7) { ar += px[i]; ag += px[i + 1]; ab += px[i + 2]; n++; }
  const detail = new THREE.CanvasTexture(c); detail.wrapS = detail.wrapT = THREE.RepeatWrapping; detail.colorSpace = THREE.SRGBColorSpace; detail.generateMipmaps = true; detail.minFilter = THREE.LinearMipmapLinearFilter; detail.magFilter = THREE.LinearFilter; detail.anisotropy = aniso;
  const avg = new THREE.Color().setRGB(ar / n / 255, ag / n / 255, ab / n / 255, THREE.SRGBColorSpace); // converted to linear by three
  // ---- macro tile (data): R light/dark, G dry, B bare dirt, A lushness (blade density) ----
  const M = 256, mr = fbm(M, [3, 5, 9, 18], [.38, .3, .2, .12], 11), mg = fbm(M, [2, 4, 8, 16], [.4, .3, .2, .1], 12), mb = fbm(M, [3, 6, 12, 24], [.4, .3, .2, .1], 13), ma = fbm(M, [2, 5, 10, 20], [.4, .3, .2, .1], 14);
  const md = new Uint8Array(M * M * 4); const st = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  for (let i = 0; i < M * M; i++) { md[i * 4] = st(mr[i], .22, .78) * 255; md[i * 4 + 1] = st(mg[i], .3, .72) * 255; md[i * 4 + 2] = st(mb[i], .28, .74) * 255; md[i * 4 + 3] = st(ma[i], .3, .72) * 255; }
  const macro = new THREE.DataTexture(md, M, M, THREE.RGBAFormat); macro.wrapS = macro.wrapT = THREE.RepeatWrapping; macro.minFilter = THREE.LinearMipmapLinearFilter; macro.magFilter = THREE.LinearFilter; macro.generateMipmaps = true; macro.anisotropy = 2; macro.needsUpdate = true;
  CACHE = { size: S, detail, macro, avg };
  return CACHE;
}

export function disposeGrassTextures() { if (CACHE) { try { CACHE.detail.dispose(); CACHE.macro.dispose(); } catch (e) { /* gone */ } CACHE = null; } }

/** GLSL shared by the ground fragment shader and the blade vertex shader. */
export const GRASS_GLSL = /* glsl */`
uniform sampler2D uGMacro;
vec3 grassMacro(vec2 gp, out float dirtK, out float lushK) {
  vec4 m1 = texture2D(uGMacro, gp * (1. / 97.));
  vec4 m2 = texture2D(uGMacro, gp * (1. / 29.) + vec2(.31, .67));
  float L = m1.r * .6 + m2.r * .4;
  float dry = smoothstep(.5, .85, m1.g * .65 + m2.g * .35);
  dirtK = smoothstep(.68, .86, m1.b * .55 + m2.b * .45);
  lushK = clamp(m1.a * .6 + m2.a * .4, 0., 1.);
  vec3 k = vec3(.64 + .72 * L);
  return mix(k, k * vec3(1.3, 1.06, .52), dry * .85);
}
`;

const UNI = { uGMacro: null, uGDetail: null, uGAvg: null };
/** Patch a MeshStandardMaterial in place so its albedo is the procedural world-space grass. Keeps '#include <map_fragment>' for host patches (weather). */
export function patchGrassMaterial(mat, tint = '#ffffff', quality = {}) {
  const T = grassTextures(quality.low ? 256 : 512, Math.max(1, Math.min(8, quality.aniso || 4)));
  const U = { uGMacro: { value: T.macro }, uGDetail: { value: T.detail }, uGAvg: { value: T.avg.clone() }, uGTint: { value: new THREE.Color(tint) }, uGLow: { value: quality.low ? 1 : 0 } };
  mat.userData.grass = U; mat.map = null; mat.color.set('#ffffff');
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r); Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvGWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vGWP;\nuniform sampler2D uGDetail; uniform vec3 uGAvg, uGTint; uniform float uGLow;\n${GRASS_GLSL}`)
      .replace('#include <map_fragment>', `{
  vec2 gp = vGWP.xz; float dirtK, lushK; vec3 mk = grassMacro(gp, dirtK, lushK);
  vec3 d1 = texture2D(uGDetail, gp * (1. / 4.7)).rgb;
  vec3 dt = d1;
  if (uGLow < .5) { vec3 d2 = texture2D(uGDetail, gp * (1. / 1.93) + vec2(.37, .11)).rgb; dt = mix(d1, d2, .5) * 1.04; dirtK = clamp(dirtK - (d2.g - uGAvg.g) * 3., 0., 1.); }
  vec3 col = dt * mk * uGTint;
  vec3 soil = vec3(.20, .135, .08) * (.65 + dt.g * 1.2);
  col = mix(col, soil, dirtK * .85);
  diffuseColor.rgb *= col;
}
#include <map_fragment>`);
  };
  const pk = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : null; mat.customProgramCacheKey = () => (pk ? pk() : '') + 'grassG' + (quality.low ? 'L' : 'H');
  mat.needsUpdate = true; return mat;
}

/** A ready ground material (rough, no map). tint multiplies the whole ground (e.g. a slightly lusher lawn). */
export function grassGroundMaterial(tint = '#ffffff', quality = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 });
  return patchGrassMaterial(m, tint, quality);
}

/** shared ground material per tint for every grass plane of a town (lawns, island land) */
export function townGrassMat(W, tint = '#ffffff') {
  const key = String(tint); const cache = W._grassMats || (W._grassMats = {}); if (cache[key]) return cache[key];
  const TQ = W.TQ || {}; const m = grassGroundMaterial(tint, { low: TQ.name === 'low', aniso: TQ.aniso }); m.userData.shared = true; if (W._wildShared) W._wildShared.add(m); return (cache[key] = m);
}

