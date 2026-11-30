// Round-1 visual upgrade: procedural textures, materials, car/building/weapon/zed detail.
// No paid generation. Detail scales with quality presets; Low stays light (no extra maps or meshes).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function detailOf(Q) {
  const n = (Q && Q.name) || 'med';
  return n === 'ultra' ? 3 : n === 'high' ? 2 : n === 'med' ? 1 : 0;
}
export function visTexSize(Q) {
  const d = detailOf(Q);
  return d >= 3 ? 256 : d === 2 ? 256 : d === 1 ? 128 : 64;
}

const _tex = {}, _mat = {};
function cv(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; }
function ctex(c, srgb = false, wrap = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function heightToNormal(src, strength = 1.6) {
  const w = src.width, h = src.height;
  const s = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const lum = (x, y) => { const i = (((y + h) % h) * w + ((x + w) % w)) * 4; return s[i] * .299 + s[i + 1] * .587 + s[i + 2] * .114; };
  const out = new Uint8Array(w * h * 4); const k = strength;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (lum(x - 1, y) - lum(x + 1, y)) * k, ny = (lum(x, y + 1) - lum(x, y - 1)) * k;
    const inv = 127.5 / Math.sqrt(nx * nx + ny * ny + 255 * 255); const i = (y * w + x) * 4;
    out[i] = nx * inv + 128; out[i + 1] = ny * inv + 128; out[i + 2] = 255 * inv + 128; out[i + 3] = 255;
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
  return t;
}

function roughFromHeight(src, lo = 80, hi = 200) {
  const w = src.width, h = src.height;
  const s = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { const v = s[i * 4]; const r = lo + (v / 255) * (hi - lo); out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = r; out[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
  return t;
}

function paintHeight(kind, size, seed) {
  const R = mulberry(seed);
  return cv(size, size, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    if (kind === 'metal') {
      for (let x = 0; x < w; x++) { const v = 110 + Math.sin(x * 0.4) * 18 + (R() - .5) * 20; g.fillStyle = `rgb(${v|0},${v|0},${v|0})`; g.fillRect(x, 0, 1, h); }
      for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(255,255,255,${.08 + R() * .12})`; g.lineWidth = 1; g.beginPath(); g.moveTo(R() * w, R() * h); g.lineTo(R() * w, R() * h); g.stroke(); }
    } else if (kind === 'wood') {
      for (let x = 0; x < w; x += 8) { const v = 90 + R() * 50; g.fillStyle = `rgb(${v|0},${(v * .85)|0},${(v * .6)|0})`; g.fillRect(x, 0, 8, h); }
      for (let i = 0; i < 18; i++) { g.strokeStyle = `rgba(40,20,8,${.15 + R() * .25})`; g.lineWidth = 1 + R() * 2; g.beginPath(); const y = R() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + (R() - .5) * 20, w * .7, y + (R() - .5) * 20, w, y + (R() - .5) * 10); g.stroke(); }
    } else if (kind === 'cloth') {
      for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const v = 118 + ((x + y) % 4 ? 10 : -8) + (R() - .5) * 16; g.fillStyle = `rgb(${v|0},${v|0},${v|0})`; g.fillRect(x, y, 2, 2); }
    } else if (kind === 'skin') {
      for (let i = 0; i < w * 8; i++) { const v = 118 + (R() - .5) * 28; g.fillStyle = `rgb(${v|0},${v|0},${v|0})`; g.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); }
    } else if (kind === 'rubber') {
      for (let y = 0; y < h; y += 6) { g.fillStyle = y % 12 ? '#6a6a6a' : '#9a9a9a'; g.fillRect(0, y, w, 4); }
      for (let x = 0; x < w; x += 10) { g.fillStyle = '#555'; g.fillRect(x, 0, 2, h); }
    } else if (kind === 'paint') {
      for (let i = 0; i < 80; i++) { const v = 120 + (R() - .5) * 30; g.fillStyle = `rgba(${v|0},${v|0},${v|0},${.15})`; g.beginPath(); g.arc(R() * w, R() * h, 2 + R() * 8, 0, 7); g.fill(); }
    } else if (kind === 'rust') {
      g.fillStyle = '#7a4a28'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) { const v = 80 + R() * 80; g.fillStyle = `rgb(${v|0},${(v * .5)|0},${(v * .25)|0})`; g.beginPath(); g.arc(R() * w, R() * h, 4 + R() * 18, 0, 7); g.fill(); }
    } else if (kind === 'asphalt') {
      for (let i = 0; i < w * 6; i++) { const v = 90 + R() * 70; g.fillStyle = `rgb(${v|0},${v|0},${v|0})`; g.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); }
      g.strokeStyle = 'rgba(20,20,20,.7)'; g.lineWidth = 1.5;
      for (let k = 0; k < 4; k++) { g.beginPath(); let x = R() * w, y = R() * h; g.moveTo(x, y); for (let i = 0; i < 8; i++) { x += (R() - .5) * 40; y += (R() - .5) * 40; g.lineTo(x, y); } g.stroke(); }
    } else {
      for (let i = 0; i < w * 4; i++) { const v = 100 + R() * 50; g.fillStyle = `rgb(${v|0},${v|0},${v|0})`; g.fillRect(R() * w, R() * h, 2, 2); }
    }
  });
}

export function visMaps(kind, size = 128) {
  const key = kind + ':' + size;
  if (_tex[key]) return _tex[key];
  const seed = { metal: 101, wood: 202, cloth: 303, skin: 404, rubber: 505, paint: 606, rust: 707, asphalt: 808 }[kind] || 909;
  const h = paintHeight(kind, size, seed);
  const maps = { normalMap: heightToNormal(h, kind === 'rubber' ? 2.2 : kind === 'metal' ? 1.2 : 1.7), roughnessMap: roughFromHeight(h, kind === 'metal' ? 50 : 90, kind === 'metal' ? 160 : 220) };
  if (kind === 'wood' || kind === 'rust' || kind === 'cloth') maps.map = ctex(h, true, true);
  return (_tex[key] = maps);
}

export function normalFromMap(map, strength = 1.5) {
  const key = 'nfrom:' + (map.uuid || map) + strength;
  if (_tex[key]) return _tex[key];
  const img = map.image || map;
  if (!img || !img.width) return null;
  const c = cv(Math.min(256, img.width), Math.min(256, img.height), (g, w, h) => { g.drawImage(img, 0, 0, w, h); });
  return (_tex[key] = heightToNormal(c, strength));
}

export function attachMaps(mat, kind, Q, extra = {}) {
  if (!mat || detailOf(Q) < 1) return mat;
  const size = visTexSize(Q) > 128 && detailOf(Q) >= 2 ? 128 : 64; // keep maps small
  const m = visMaps(kind, size);
  if (m.normalMap && (Q.normals || detailOf(Q) >= 1)) { mat.normalMap = m.normalMap; mat.normalScale = new THREE.Vector2(extra.ns || 1, extra.ns || 1); }
  if (m.roughnessMap) mat.roughnessMap = m.roughnessMap;
  if (m.map && !mat.map) mat.map = m.map;
  return mat;
}

// ---------- shared env map (tiny equirect PMREM) for town / extra reflections ----------
let _env = null;
export function ensureEnvMap(renderer, scene, Q) {
  if (!renderer || !scene || detailOf(Q) < 1) return;
  if (scene.environment) {
    if (scene.environmentIntensity != null && scene.environmentIntensity < 0.38 && detailOf(Q) >= 2) scene.environmentIntensity = Math.min(0.46, (scene.environmentIntensity || 0.32) + 0.08);
    return;
  }
  if (_env) { scene.environment = _env; scene.environmentIntensity = 0.48; return; }
  try {
    const c = cv(256, 128, (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#8fb4d8'); sky.addColorStop(.42, '#d4dee6'); sky.addColorStop(.5, '#7a7a68'); sky.addColorStop(1, '#3e3c34');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
    });
    const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    const pm = new THREE.PMREMGenerator(renderer); _env = pm.fromEquirectangular(t).texture; t.dispose(); pm.dispose();
    scene.environment = _env; scene.environmentIntensity = 0.48;
  } catch (e) { /* phones without PMREM stay unlit-by-env */ }
}

// ---------- car materials: glass / trim / paint from Kenney colormap + optional rust ----------
export function finishCarMat(src, o = {}) {
  const d = detailOf(o.Q);
  // rustK matches env.weather: rusted=1, burnt=0, every other car=.38 (dirt at the rocker + rust patches)
  const rustK = o.rust ? 1 : (o.burnt ? 0 : (typeof o.weather === 'number' ? o.weather : .38));
  const burnK = o.burnt ? 1 : 0;
  const key = [src && src.uuid, o.tint, rustK, burnK, o.dirt, o.wheel, d].join('|');
  if (_mat[key]) return _mat[key];
  const mm = (d >= 3 && !o.wheel) ? new THREE.MeshPhysicalMaterial() : (src ? src.clone() : new THREE.MeshStandardMaterial());
  if (src && src.map) mm.map = src.map;
  if (src && src.color && !o.tint) mm.color.copy(src.color);
  if (o.tint && !o.noTint) mm.color.copy(o.tint);
  mm.metalness = o.wheel ? .12 : (d >= 1 ? .32 : .22);
  mm.roughness = o.wheel ? .78 : (burnK ? 1 : rustK >= .9 ? .9 : d >= 1 ? .42 : .5);
  if (o.burnt) mm.color.set('#2c2824');
  if (o.rust && mm.color) mm.color.lerp(new THREE.Color('#7a4a2a'), .45);
  if (o.dirt && mm.color) mm.color.multiplyScalar(.75);
  if (d >= 3 && !o.wheel && !burnK) {
    mm.clearcoat = rustK >= .9 ? 0.1 : rustK >= .25 ? 0.34 : 0.72;
    mm.clearcoatRoughness = rustK >= .25 ? 0.46 : 0.2;
    mm.envMapIntensity = 1.05;
  } else if (d >= 1 && !o.wheel && !burnK) {
    mm.envMapIntensity = 1.0;
  }
  if (o.wheel && d >= 1) { const rm = visMaps('rubber', 64); mm.normalMap = rm.normalMap; mm.normalScale = new THREE.Vector2(1.4, 1.4); mm.roughnessMap = rm.roughnessMap; }
  mm.userData.rustK = rustK; mm.userData.burnK = burnK;
  mm.onBeforeCompile = (s) => {
    s.uniforms.uRust = { value: rustK }; s.uniforms.uBurn = { value: burnK };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP2 = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP2; uniform float uRust, uBurn;
float h31(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float vn3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
{
  vec3 raw = sampledDiffuseColor.rgb;
  float luma = dot(raw, vec3(.299,.587,.114));
  float mx = max(raw.r, max(raw.g, raw.b)), mn = min(raw.r, min(raw.g, raw.b));
  float sat = mx - mn;
  bool isGlass = (raw.b > raw.r * 1.10 && raw.b > 0.30 && raw.g > raw.r * 0.85);
  bool isTrim = luma < 0.18 || (sat < 0.07 && luma < 0.42);
  if (isGlass) {
    // undo body tint: recover raw glass and give it a cooler, shinier look
    diffuseColor.rgb = raw * vec3(0.62, 0.78, 0.92);
  } else if (isTrim) {
    diffuseColor.rgb = raw * 0.92;
  }
  float paint = isGlass || isTrim ? 0.0 : 1.0;
  float nn = vn3(vWP2*vec3(3.1,3.6,3.1)) * .6 + vn3(vWP2*9.) * .4;
  float rustA = paint * uRust * smoothstep(.46, .66, nn + (1.-clamp(vWP2.y/1.5,0.,1.))*.28);
  vec3 rustC = mix(vec3(.30,.12,.05), vec3(.46,.24,.09), vn3(vWP2*17.));
  diffuseColor.rgb = mix(diffuseColor.rgb, rustC, rustA);
  float dirtA = (1. - smoothstep(.0, .75, vWP2.y)) * (.35 + .5*nn);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10,.085,.065), clamp(dirtA*.75, 0., .8));
  if (uBurn > 0.5) diffuseColor.rgb *= mix(0.35, 0.7, nn);
  diffuseColor.rgb *= 1. - .18*smoothstep(.55,.8,vn3(vWP2*5.3)) * paint;
}
#endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
#ifdef USE_MAP
{ vec3 raw = sampledDiffuseColor.rgb; float luma = dot(raw, vec3(.299,.587,.114));
  bool isGlass = (raw.b > raw.r * 1.10 && raw.b > 0.30 && raw.g > raw.r * 0.85);
  bool isTrim = luma < 0.18 || ((max(raw.r,max(raw.g,raw.b))-min(raw.r,min(raw.g,raw.b))) < 0.07 && luma < 0.42);
  if (isGlass) roughnessFactor = 0.06; else if (isTrim) roughnessFactor = 0.82;
  float nn = vn3(vWP2*vec3(3.1,3.6,3.1)) * .6 + vn3(vWP2*9.) * .4;
  float rustA = (!isGlass && !isTrim ? 1. : 0.) * uRust * smoothstep(.46,.66, nn);
  float dirtA = (1. - smoothstep(.0, .75, vWP2.y)) * (.35 + .5*nn);
  roughnessFactor = mix(roughnessFactor, 1., clamp(rustA*1.2 + dirtA*.4 + uBurn, 0., 1.));
}
#endif`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
#ifdef USE_MAP
{ vec3 raw = sampledDiffuseColor.rgb;
  bool isGlass = (raw.b > raw.r * 1.10 && raw.b > 0.30 && raw.g > raw.r * 0.85);
  if (isGlass) metalnessFactor = 0.85; else metalnessFactor *= 1. - clamp(uRust * .7 + uBurn, 0., 1.);
}
#endif`);
  };
  mm.customProgramCacheKey = () => 'vcar2' + d + (rustK ? 'r' : '') + (burnK ? 'b' : '') + (o.wheel ? 'w' : '');
  return (_mat[key] = mm);
}

// Shared car-detail geometries (mirrors, plates, hubs, handles) — one set, instanced as meshes per car.
const _G = {};
function geo(k, fn) { return _G[k] || (_G[k] = fn()); }
const chromeMat = (Q) => { const k = 'ch' + detailOf(Q); if (_mat[k]) return _mat[k]; const m = new THREE.MeshStandardMaterial({ color: '#c5c8cc', metalness: .85, roughness: .22 }); if (detailOf(Q) >= 1) attachMaps(m, 'metal', Q, { ns: .6 }); return (_mat[k] = m); };
const blackMat = () => _mat.blk || (_mat.blk = new THREE.MeshStandardMaterial({ color: '#1a1a1c', roughness: .85, metalness: .05 }));
const plateTex = (txt) => {
  if (_tex['pl:' + txt]) return _tex['pl:' + txt];
  return (_tex['pl:' + txt] = ctex(cv(128, 64, (g, w, h) => {
    g.fillStyle = '#e8e6d8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2a2a2a'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
    g.fillStyle = '#1a2a6a'; g.fillRect(0, 0, w, 14); g.fillStyle = '#f2f2f2'; g.font = 'bold 9px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('QUIET FALLS', w / 2, 8);
    g.fillStyle = '#1a1a1a'; g.font = 'bold 28px system-ui,sans-serif'; g.fillText(txt, w / 2, 38);
  }), true, false));
};

function addMerged(parent, geos, mat, name) {
  const g = geos.filter(Boolean); if (!g.length) return null;
  let mg = null;
  try { mg = mergeGeometries(g); } catch (e) { mg = null; }
  if (!mg) return null;
  mg.computeBoundingSphere();
  const m = new THREE.Mesh(mg, mat); m.castShadow = false; m.receiveShadow = true; m.name = name || 'carDetail'; m.userData.vis = 1; parent.add(m); return m;
}

export function dressCar(group, o = {}) {
  const d = detailOf(o.Q); if (!group) return;
  const kind = o.kind || '';
  group.traverse(obj => {
    if (!obj.isMesh || obj.userData.lt || obj.userData.vis || obj.name === 'blob') return;
    const wheel = /wheel/i.test(obj.name || '');
    const src = obj.material;
    if (Array.isArray(src)) return;
    obj.material = finishCarMat(src, { Q: o.Q, tint: o.tint, rust: o.rust, burnt: o.burnt, dirt: o.dirt, noTint: o.noTint, wheel });
  });
  if (d < 2) return; // High/Ultra only: extra meshes. Med stays material-only.
  const body = group.getObjectByName('body') || group;
  let bb;
  try { bb = new THREE.Box3().setFromObject(body); } catch (e) { return; }
  const L = bb.max.z - bb.min.z, hw = (bb.max.x - bb.min.x) / 2, hy = bb.max.y, ly = bb.min.y;
  const midY = (hy + ly) * 0.52;
  const parts = [], dark = [];
  // side mirrors
  for (const s of [-1, 1]) {
    const arm = new THREE.BoxGeometry(.08, .04, .06).translate(s * (hw + .04), midY + .12, bb.max.z * 0.28);
    const cap = new THREE.BoxGeometry(.1, .08, .05).translate(s * (hw + .12), midY + .14, bb.max.z * 0.28);
    parts.push(arm, cap);
  }
  // door handles
  for (const s of [-1, 1]) for (const z of [bb.max.z * 0.15, -bb.max.z * 0.05]) {
    parts.push(new THREE.BoxGeometry(.02, .03, .1).translate(s * (hw + .01), midY - .02, z));
  }
  // bumper lips
  parts.push(new THREE.BoxGeometry(hw * 2 * .92, .06, .08).translate(0, ly + .28, bb.max.z + .02));
  parts.push(new THREE.BoxGeometry(hw * 2 * .92, .05, .07).translate(0, ly + .28, bb.min.z - .02));
  // exhaust
  dark.push(new THREE.CylinderGeometry(.03, .03, .16, 6).rotateZ(Math.PI / 2).translate(hw * .45, ly + .22, bb.min.z - .06));
  if (d >= 2) {
    dark.push(new THREE.CylinderGeometry(.008, .006, .55, 5).translate(hw * .35, hy + .22, bb.min.z * .3));
  }
  // headlight rings + lenses (merged, 2 calls for the car)
  const lx = hw * 0.52, lyL = ly + 0.72, fz = bb.max.z;
  parts.push(new THREE.TorusGeometry(.08, .012, 5, 8).rotateY(Math.PI / 2).translate(-lx, lyL, fz + .01));
  parts.push(new THREE.TorusGeometry(.08, .012, 5, 8).rotateY(Math.PI / 2).translate(lx, lyL, fz + .01));
  const lenses = [];
  for (const hx of [-lx, lx]) {
    const lg = new THREE.SphereGeometry(.07, 7, 5); lg.scale(1.4, .8, .4); lg.translate(hx, lyL, fz + .02); lenses.push(lg);
  }
  addMerged(group, parts, chromeMat(o.Q), 'visChrome');
  addMerged(group, dark, blackMat(), 'visDark');
  const glass = _mat.hlens || (_mat.hlens = new THREE.MeshStandardMaterial({ color: '#f4f1e6', roughness: .08, metalness: .2, emissive: '#000', envMapIntensity: 1.4 }));
  addMerged(group, lenses, glass, 'visLenses');
  // one merged plate mesh (front + rear), shared texture
  const plate = ['QF 17', 'QF 42', 'QF 88'][Math.abs((o.id || kind || 'A').length) % 3];
  const pm = _mat['plt:' + plate] || (_mat['plt:' + plate] = new THREE.MeshStandardMaterial({ map: plateTex(plate), roughness: .7, metalness: .1 }));
  const pg1 = new THREE.PlaneGeometry(.32, .16).translate(0, ly + .45, bb.max.z + .025);
  const pg2 = new THREE.PlaneGeometry(.32, .16); pg2.rotateY(Math.PI); pg2.translate(0, ly + .45, bb.min.z - .025);
  addMerged(group, [pg1, pg2], pm, 'visPlate');
  // bake hubcaps into each wheel's geometry (cached) so they spin with 0 extra draw calls
  bakeHubs(group, d);
}

function onlyPNU(geo) {
  const g = geo.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  g.morphAttributes = {};
  return g;
}
function bakeHubs(group, d) {
  const segs = d >= 2 ? 10 : 7;
  for (const n of ['wheel-front-left', 'wheel-front-right', 'wheel-back-left', 'wheel-back-right']) {
    const w = group.getObjectByName(n); if (!w || !w.geometry || w.userData.visHub) continue;
    const side = /left/.test(n) ? 'L' : 'R';
    const key = 'whub:' + w.geometry.uuid + ':' + side + ':' + segs;
    if (_G[key] === undefined) {
      const hub = new THREE.CylinderGeometry(.09, .1, .04, segs);
      hub.rotateZ(Math.PI / 2);
      hub.translate(side === 'L' ? .12 : -.12, 0, 0);
      let mg = null;
      try { mg = mergeGeometries([onlyPNU(w.geometry), onlyPNU(hub)]); } catch (e) { mg = null; }
      hub.dispose();
      _G[key] = mg; // may be null; don't assign a failed merge
    }
    if (_G[key]) { _G[key].computeBoundingSphere(); w.geometry = _G[key]; w.userData.visHub = 1; }
  }
}

// Town cars already get rings/lenses from dressCar; keep this as a no-op if visLenses exists.
export function upgradeCarLights(group, { ly, fz, rz, lx, Q }) {
  if (detailOf(Q) < 2 || ly == null || !group) return;
  if (group.getObjectByName('visLenses')) return;
  const rings = [], lenses = [];
  for (const hx of [-lx, lx]) {
    const rg = new THREE.TorusGeometry(.08, .012, 5, 8); rg.rotateY(Math.PI / 2); rg.translate(hx, ly, fz + .01); rings.push(rg);
    const lg = new THREE.SphereGeometry(.07, 7, 5); lg.scale(1.4, .8, .4); lg.translate(hx, ly, fz + .02); lenses.push(lg);
  }
  addMerged(group, rings, chromeMat(Q), 'visRings');
  const glass = _mat.hlens || (_mat.hlens = new THREE.MeshStandardMaterial({ color: '#f4f1e6', roughness: .08, metalness: .2, emissive: '#000', envMapIntensity: 1.4 }));
  addMerged(group, lenses, glass, 'visLenses');
}

// ---------- story house extras (merged, no new colliders) ----------
const _hMat = {};
function houseMats(Q) {
  const k = 'hm' + detailOf(Q);
  if (_hMat[k]) return _hMat[k];
  const trim = new THREE.MeshStandardMaterial({ color: '#5a4a3a', roughness: .9, metalness: 0 });
  const found = new THREE.MeshStandardMaterial({ color: '#6a6860', roughness: 1 });
  const metal = new THREE.MeshStandardMaterial({ color: '#6e6c68', roughness: .45, metalness: .55 });
  if (detailOf(Q) >= 1) { attachMaps(trim, 'wood', Q, { ns: .8 }); attachMaps(found, 'asphalt', Q, { ns: .5 }); attachMaps(metal, 'metal', Q); }
  return (_hMat[k] = { trim, found, metal });
}

export function houseExtras(scene, { cx, cz, w, d, h = 3, face = 1, Q, id = '' }) {
  if (detailOf(Q) < 2 || !scene) return;
  const M = houseMats(Q); const partsT = [], partsF = [], partsM = [];
  const fx = cx + face * (w / 2);
  const box = (arr, bw, bh, bd, x, y, z) => { const g = new THREE.BoxGeometry(bw, bh, bd); g.translate(x, y, z); arr.push(g); };
  // foundation skirt
  box(partsF, w + .12, .18, d + .12, cx, .09, cz);
  // corner boards
  const inset = 0.04;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(partsT, .1, h, .1, cx + sx * (w / 2 + inset), h / 2, cz + sz * (d / 2 + inset));
  // fascia along eaves (front + back)
  box(partsT, w + .3, .1, .08, cx, h + .02, cz + d / 2 + .08);
  box(partsT, w + .3, .1, .08, cx, h + .02, cz - d / 2 - .08);
  if (detailOf(Q) >= 2) {
    // gutters + one downspout
    box(partsM, w + .2, .05, .07, cx, h - .02, cz + face * (d / 2 + .12));
    box(partsM, .05, h, .05, fx + face * .08, h / 2, cz + d / 2 - .15);
    // chimney on some houses
    const hsh = Math.abs((id || '').length * 13 + Math.floor(cx * 7 + cz)) % 3;
    if (hsh !== 0) box(partsF, .45, 1.1, .45, cx + w * .25, h + .7, cz - d * .15);
  }
  // Accumulate; flushHouseExtras() merges every house into 3 scene meshes (+ 3 number plates).
  _hb.scene = scene; _hb.Q = Q;
  _hb.T.push(...partsT); _hb.F.push(...partsF); _hb.M.push(...partsM);
  if (detailOf(Q) >= 2) {
    const nums = ['12', '27', '41']; const num = nums[Math.abs(Math.floor(cx + cz * 3)) % 3];
    const pg = new THREE.PlaneGeometry(.32, .22);
    pg.rotateY(face > 0 ? Math.PI / 2 : -Math.PI / 2);
    pg.translate(fx + face * .06, 1.7, cz - 0.7);
    (_hb.N[num] || (_hb.N[num] = [])).push(pg);
  }
}

const _hb = { T: [], F: [], M: [], N: {}, scene: null, Q: null };
export function resetHouseExtras() { _hb.T = []; _hb.F = []; _hb.M = []; _hb.N = {}; _hb.scene = null; _hb.Q = null; }
export function flushHouseExtras() {
  const scene = _hb.scene; if (!scene) { resetHouseExtras(); return; }
  const M = houseMats(_hb.Q);
  const put = (arr, mat, name) => { if (!arr.length) return; let mg = null; try { mg = mergeGeometries(arr); } catch (e) { mg = null; } if (!mg) return; mg.computeBoundingSphere(); const m = new THREE.Mesh(mg, mat); m.castShadow = true; m.receiveShadow = true; m.name = name; scene.add(m); };
  put(_hb.T, M.trim, 'visHouseTrim'); put(_hb.F, M.found, 'visHouseFound'); put(_hb.M, M.metal, 'visHouseMetal');
  for (const num of Object.keys(_hb.N)) {
    const t = _tex['hn:' + num] || (_tex['hn:' + num] = ctex(cv(64, 48, (g, W, H) => { g.fillStyle = '#e8e0d0'; g.fillRect(0, 0, W, H); g.strokeStyle = '#3a2a1a'; g.strokeRect(2, 2, W - 4, H - 4); g.fillStyle = '#2a1a10'; g.font = 'bold 28px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(num, W / 2, H / 2 + 2); }), true, false));
    const mat = _mat['hn:' + num] || (_mat['hn:' + num] = new THREE.MeshStandardMaterial({ map: t, roughness: .8 }));
    put(_hb.N[num], mat, 'visHouseNum' + num);
  }
  resetHouseExtras();
}

// ---------- MP town buildings: extras merged into the static Builder ----------
export function addTownBuildingExtras(W, bd, Q) {
  if (!W || !bd || detailOf(Q) < 2) return;
  const { B, cfg } = { B: W.B, cfg: bd.cfg }; if (!B || !cfg) return;
  const { w, d } = cfg, hw = w / 2, hd = d / 2, Hh = bd.Hh || 2.8;
  const toW = bd.toW;
  const box = (mat, x0, x1, y0, y1, z0, z1, color, scale = 2) => {
    const a = toW(x0, z0), b = toW(x1, z1);
    const r = [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    if (x1 - x0 < .004 || y1 - y0 < .004 || z1 - z0 < .004) return;
    B.bounds(mat, r[0], r[1], y0, y1, r[2], r[3], color, scale);
  };
  // foundation
  box('concrete', -hw - .08, hw + .08, 0, .16, -hd - .08, hd + .08, '#6a6860', 2);
  // corner boards
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('trim', sx * hw - .05, sx * hw + .05, 0, Hh, sz * hd - .05, sz * hd + .05, '#5a4a3a');
  // fascia / eaves
  box('trim', -hw - .15, hw + .15, Hh - .04, Hh + .08, hd, hd + .1, '#4a3c30');
  box('trim', -hw - .15, hw + .15, Hh - .04, Hh + .08, -hd - .1, -hd, '#4a3c30');
  if (detailOf(Q) >= 2) {
    box('metal', -hw - .1, hw + .1, Hh - .02, Hh + .04, hd + .08, hd + .14, '#6e6c68');
    box('metal', hw - .04, hw + .02, 0, Hh, hd + .08, hd + .14, '#6e6c68');
    if (cfg.kind === 'house') {
      const side = (cfg.id || '').length % 2 ? 1 : -1;
      box('brick', side * hw * .35 - .22, side * hw * .35 + .22, Hh, Hh + 1.05, -hd * .2 - .22, -hd * .2 + .22, '#8a7a6a', 1);
    }
  }
}

export function enrichKitMats(M, Q) {
  if (!M || detailOf(Q) < 1) return M;
  const bump = (mat, kind, ns) => {
    if (!mat || mat.normalMap) return;
    if (mat.map && mat.map.image) {
      const n = normalFromMap(mat.map, ns || 1.4);
      if (n) { mat.normalMap = n; mat.normalScale = new THREE.Vector2(ns || 1, ns || 1); }
    } else attachMaps(mat, kind, Q, { ns: ns || 1 });
  };
  bump(M.siding, 'wood', 1.3); bump(M.brick, 'asphalt', 1.6); bump(M.plaster, 'paint', .8);
  bump(M.concrete, 'asphalt', 1.1); bump(M.metal, 'metal', .7); bump(M.roofmat, 'asphalt', 1.8);
  bump(M.floor, 'wood', 1.2); bump(M.trim, 'wood', 1);
  if (M.glass) { M.glass.roughness = .08; M.glass.metalness = .35; M.glass.envMapIntensity = 1.4; M.glass.opacity = .42; }
  if (M.asphalt && !M.asphalt.normalMap) attachMaps(M.asphalt, 'asphalt', Q, { ns: 1.2 });
  return M;
}

export function enrichWeaponMats(mats, Q) {
  if (!mats || detailOf(Q) < 1) return;
  const map = { gun: 'metal', steel: 'metal', chrome: 'metal', brass: 'metal', rust: 'rust', wood: 'wood', poly: 'paint', olive: 'cloth' };
  for (const k in map) if (mats[k]) attachMaps(mats[k], map[k], Q, { ns: map[k] === 'metal' ? .7 : 1.1 });
  if (mats.lens) { mats.lens.roughness = .04; mats.lens.envMapIntensity = 1.5; }
  if (mats.glass) { mats.glass.roughness = .06; mats.glass.envMapIntensity = 1.4; }
}

export function enrichZedMats(M, Q) {
  if (!M || detailOf(Q) < 1) return;
  for (const k of ['cloth', 'clothDirty', 'rag', 'ragOlive', 'ragGray']) if (M[k]) attachMaps(M[k], 'cloth', Q, { ns: 1.1 });
  if (M.armor) attachMaps(M.armor, 'metal', Q, { ns: .8 });
  if (M.rust) attachMaps(M.rust, 'rust', Q, { ns: 1.2 });
}

// First-time weapon cylinder segment hint (Low stays 10).
export function weaponSeg(Q) { return detailOf(Q) >= 2 ? 14 : detailOf(Q) >= 1 ? 12 : 10; }

// Zombie-only shader spice (no-op when uZed is 0 — story cast is unchanged).
export function zedSkinSnippet() {
  return `
      if (uZed > 0.5) {
        float pore = sin(vBP.x*47.0+uSeed)*sin(vBP.y*53.0+uSeed*1.7)*sin(vBP.z*41.0);
        c *= 1.0 - 0.08 * pore;
        float mott = sin(vBP.x*9.0+uSeed*3.0)*sin(vBP.y*11.0+vBP.z*7.0);
        c = mix(c, c * vec3(0.85, 0.92, 0.62), smoothstep(0.45, 0.85, mott) * 0.35 * step(0.5, cl) * 0.0 + smoothstep(0.45, 0.85, mott) * 0.28 * (1.0 - cl));
        // slightly wetter wounds already mixed into c via blood
      }`;
}

export function roadWearTex() {
  if (_tex.oil) return _tex.oil;
  return (_tex.oil = ctex(cv(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const gr = g.createRadialGradient(64, 64, 8, 64, 64, 60);
    gr.addColorStop(0, 'rgba(20,18,12,.75)'); gr.addColorStop(.4, 'rgba(30,24,10,.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(40,40,30,.35)';
    for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse(30 + Math.random() * 70, 30 + Math.random() * 70, 6 + Math.random() * 10, 3 + Math.random() * 5, Math.random() * 3, 0, 7); g.fill(); }
  }), false, false));
}
