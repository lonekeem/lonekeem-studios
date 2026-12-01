// Shared lightweight water for story and online (© Lone Keem Studios).
// Dual scrolling normal maps, Fresnel sky/env mix, sun/moon glint, deep-to-shallow
// color, and a soft shore/foam edge. Lighting follows day, night, fog and snow so
// water is never an unlit glowing cyan plane at night. Phones use a cheap sky
// reflection only. Desktop High/Ultra may add a small planar reflection.
import * as THREE from 'three';
import { resolveQuality, isHighLook } from './quality.js';

const KINDS = {
  inland: { edge: 1, scale: 0.042, deep: '#07161e', shallow: '#1a4652', waves: 0.7 },
  river:  { edge: 1, scale: 0.048, deep: '#08161e', shallow: '#18444e', waves: 0.75 },
  ocean:  { edge: 0, scale: 0.032, deep: '#06121a', shallow: '#163c48', waves: 0.62 },
};

const shared = {
  fogDensity: { value: 0.00025 },
  fogNear: { value: 1 },
  fogFar: { value: 2000 },
  fogColor: { value: new THREE.Color(1, 1, 1) },
  uTime: { value: 0 },
  uN1: { value: null },
  uN2: { value: null },
  uSunDir: { value: new THREE.Vector3(0.35, 0.7, 0.4).normalize() },
  uSunCol: { value: new THREE.Color('#fff0d6') },
  uZen: { value: new THREE.Color('#4a83c6') },
  uHor: { value: new THREE.Color('#b8cad6') },
  uNight: { value: 0.7 },
  uSnow: { value: 0 },
  uWet: { value: 0 },
  uUsePlanar: { value: 0 },
  uPlanar: { value: null },
  uPlanarMatrix: { value: new THREE.Matrix4() },
  uPlaneY: { value: 0 },
  uLand: { value: new Float32Array(32) },
  uLandN: { value: 0 },
};

let n1 = null, n2 = null, mats = new Map(), planar = null, frame = 0;
const _sun = new THREE.Color(), _zen = new THREE.Color(), _hor = new THREE.Color();
const _v = new THREE.Vector3(), _look = new THREE.Vector3();
const _mirror = new THREE.Matrix4(), _clip = new THREE.Matrix4(), _plane = new THREE.Plane();
const _q = new THREE.Quaternion(), _off = new THREE.Vector3();

function hash21(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function makeNormal(size, seed, freq) {
  const n = size, h = new Float32Array(n * n);
  const oct = (x, y, f) => {
    const x0 = Math.floor(x * f), y0 = Math.floor(y * f);
    const fx = x * f - x0, fy = y * f - y0;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash21(x0 + seed, y0 + seed);
    const b = hash21(x0 + 1 + seed, y0 + seed);
    const c = hash21(x0 + seed, y0 + 1 + seed);
    const d = hash21(x0 + 1 + seed, y0 + 1 + seed);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0, a = 1, f = freq, s = 0;
    for (let o = 0; o < 3; o++) { v += oct(x, y, f) * a; s += a; a *= 0.48; f *= 2; }
    h[y * n + x] = v / s;
  }
  const data = new Uint8Array(n * n * 4);
  const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * n * 0.85;
    const dy = (at(x, y + 1) - at(x, y - 1)) * n * 0.85;
    const inv = 1 / Math.sqrt(dx * dx + 1 + dy * dy);
    const i = (y * n + x) * 4;
    data[i] = Math.round((-dx * inv) * 127.5 + 127.5);
    data[i + 1] = Math.round((1 * inv) * 127.5 + 127.5);
    data[i + 2] = Math.round((-dy * inv) * 127.5 + 127.5);
    data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  t.colorSpace = THREE.NoColorSpace;
  t.userData.shared = true;
  return t;
}

function ensureNormals() {
  if (n1) return;
  // 128² × 2 keeps phone memory flat (~128 KB) and is plenty for small waves.
  n1 = makeNormal(128, 11, 0.045);
  n2 = makeNormal(128, 29, 0.07);
  shared.uN1.value = n1;
  shared.uN2.value = n2;
}

const VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
uniform float uTime;
uniform float uWaves;
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  float t = uTime;
  float d = sin(world.x * 0.31 + t * 1.15) * sin(world.z * 0.27 + t * 0.92);
  d += 0.45 * sin(world.x * 0.73 - t * 1.65 + world.z * 0.41);
  d += 0.22 * sin(world.x * 1.4 + world.z * 1.1 + t * 2.1);
  world.y += d * uWaves * 0.07;
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform float uTime;
uniform sampler2D uN1;
uniform sampler2D uN2;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uZen;
uniform vec3 uHor;
uniform float uNight;
uniform float uSnow;
uniform float uWet;
uniform float uEdge;
uniform float uScale;
uniform float uWaves;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform float uUsePlanar;
uniform sampler2D uPlanar;
uniform mat4 uPlanarMatrix;
uniform float uPlaneY;
uniform vec4 uLand[8];
uniform int uLandN;
varying vec3 vWorld;
varying vec2 vUv;

vec3 nmap(sampler2D tex, vec2 uv) {
  return texture2D(tex, uv).xyz * 2.0 - 1.0;
}

float boxDist(vec2 p, vec4 b) {
  vec2 d = max(vec2(b.x - p.x, b.z - p.y), vec2(p.x - b.y, p.y - b.w));
  vec2 pos = max(d, 0.0);
  return length(pos) + min(max(d.x, d.y), 0.0);
}

void main() {
  float day = 1.0 - clamp(uNight, 0.0, 1.0);
  vec2 xz = vWorld.xz;
  vec2 uv1 = xz * (uScale * 0.55) + vec2(uTime * 0.018, uTime * -0.011);
  vec2 uv2 = xz * (uScale * 1.15) + vec2(uTime * -0.027, uTime * 0.016);
  vec3 t1 = nmap(uN1, uv1);
  vec3 t2 = nmap(uN2, uv2);
  float nK = 0.48 * uWaves;
  vec3 N = normalize(vec3((t1.x + t2.x * 0.85) * nK, 1.0, (t1.z + t2.z * 0.85) * nK));

  vec3 V = normalize(cameraPosition - vWorld);
  // Fresnel from the geometric up-normal so looking down shows body color,
  // not a sheet of ice from bumpy-normal sky reflections. A little of the
  // perturbed fresnel keeps sparkle only near the horizon.
  float ndv = max(dot(N, V), 0.0);
  float ndvG = max(dot(vec3(0.0, 1.0, 0.0), V), 0.0);
  float fresG = mix(0.04, 1.0, pow(1.0 - ndvG, 5.0));
  float fresP = mix(0.04, 1.0, pow(1.0 - ndv, 5.0));
  float fres = mix(fresG, min(fresG * 1.25, fresP), 0.18);

  float shoreUv = 0.0;
  if (uEdge > 0.5) {
    float e = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    // Tight UV falloff so a long river does not grow a 20 m white foam skirt.
    shoreUv = 1.0 - smoothstep(0.0, 0.016, e);
  }
  float shoreLand = 0.0;
  if (uLandN > 0) {
    float dmin = 1e5;
    for (int i = 0; i < 8; i++) {
      if (i >= uLandN) break;
      dmin = min(dmin, boxDist(xz, uLand[i]));
    }
    shoreLand = 1.0 - smoothstep(0.6, 7.0, dmin);
  }
  float shore = max(shoreUv, shoreLand);
  float depthK = clamp(1.0 - shore * 0.85, 0.12, 1.0);
  vec3 body = mix(uShallow, uDeep, depthK);
  // Snow cools and slightly darkens the body — never brightens it into ice-cyan.
  body = mix(body, body * vec3(0.78, 0.82, 0.88), uSnow * 0.7);
  // Night must sit in a dark navy, not a lit cyan. A little moonlight, no emissive.
  float bodyLit = 0.32 + 0.68 * day;
  body *= bodyLit;
  body += vec3(0.03, 0.045, 0.07) * uNight * (0.45 + 0.55 * (1.0 - uSnow));

  vec3 L = normalize(uSunDir);
  vec3 R = reflect(-V, N);
  float skyH = clamp(R.y * 0.55 + 0.45, 0.0, 1.0);
  vec3 skyCol = mix(uHor, uZen, pow(skyH, 0.65));
  // Keep reflections watery (blue/grey) and never a blown white sheet, including snow.
  skyCol = mix(skyCol, vec3(0.14, 0.26, 0.34), 0.28 + 0.12 * day);
  skyCol *= 0.22 + 0.48 * day;
  skyCol *= 1.0 - 0.38 * uSnow;
  float skyLum = dot(skyCol, vec3(0.30, 0.59, 0.11));
  float skyCap = mix(0.14, 0.40, day);
  if (skyLum > skyCap) skyCol *= skyCap / max(skyLum, 1e-4);
  skyCol += uSunCol * pow(max(dot(R, L), 0.0), mix(180.0, 520.0, day)) * (0.16 + 0.70 * day) * (1.0 - 0.5 * uSnow);

  vec3 refl = skyCol;
  if (uUsePlanar > 0.5 && abs(vWorld.y - uPlaneY) < 0.7) {
    vec4 pp = uPlanarMatrix * vec4(vWorld + N * 0.35, 1.0);
    vec2 puv = pp.xy / max(pp.w, 1e-4) * 0.5 + 0.5;
    if (puv.x > 0.02 && puv.x < 0.98 && puv.y > 0.02 && puv.y < 0.98) {
      vec3 pr = texture2D(uPlanar, puv).rgb;
      refl = mix(refl, pr, 0.72);
    }
  }

  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), mix(70.0, 220.0, day));
  vec3 specCol = uSunCol * spec * fres * (0.12 + 0.45 * day);

  vec3 ambient = mix(uHor, uZen, 0.4) * (0.22 + 0.40 * day);
  float ndl = max(dot(N, L), 0.0);
  vec3 diffuse = body * (ambient + uSunCol * ndl * (0.14 + 0.40 * day));
  vec3 col = mix(diffuse, refl, fres * (0.40 + 0.26 * day));
  col += specCol;

  float crest = pow(max(t1.x * 0.45 + t2.x * 0.45, 0.0), 5.0) * 0.06 * (0.30 + 0.70 * day);
  float foam = max(shore * (0.28 + 0.22 * t2.x), crest);
  foam *= 1.0 - uNight * 0.55;
  vec3 foamCol = mix(vec3(0.58, 0.66, 0.70), vec3(0.20, 0.26, 0.30), uNight);
  foamCol = mix(foamCol, foamCol * 0.80, uSnow);
  col = mix(col, foamCol, clamp(foam, 0.0, 0.38));

  // Wet weather slightly darkens; never adds glow.
  col *= 1.0 - 0.12 * uWet;
  // Night floor: a readable navy after ACES, never a black hole and never a cyan glow.
  col += vec3(0.02, 0.03, 0.045) * uNight;

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Mute snow/white fog so close water stays a dark navy instead of a white sheet.
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    vec3 mutedFog = mix(fogColor, body, 0.40 + 0.30 * uNight);
    mutedFog = mix(mutedFog, fogColor, 0.40);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mutedFog, fogFactor);
  #endif
}
`;

function kindOf(kind) {
  return KINDS[kind] || KINDS.inland;
}

function qualityFlags(Q) {
  const q = Q || resolveQuality().Q;
  const ua = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  const phone = !!(q && (q._phone || q._ios)) || ua;
  const planarOk = !phone && isHighLook(q);
  return { Q: q, phone, planarOk };
}

/** Shared ShaderMaterial for a water kind (`inland`, `river`, or `ocean`). */
export function waterMaterial(kind = 'inland', Q) {
  ensureNormals();
  const key = kind === 'ocean' ? 'ocean' : kind === 'river' ? 'river' : 'inland';
  if (mats.has(key)) return mats.get(key);
  const k = kindOf(key);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uEdge: { value: k.edge },
      uScale: { value: k.scale },
      uWaves: { value: k.waves },
      uDeep: { value: new THREE.Color(k.deep) },
      uShallow: { value: new THREE.Color(k.shallow) },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    fog: true,
    lights: false,
    transparent: false,
    depthWrite: true,
    side: THREE.FrontSide,
    toneMapped: true,
  });
  mat.userData.shared = true;
  mat.userData.water = true;
  mat.userData.waterKind = key;
  mats.set(key, mat);
  return mat;
}

/** Subdivided plane so small vertex waves have a silhouette. */
export function waterPlane(width, depth, kind, Q) {
  const w = Math.abs(width), d = Math.abs(depth);
  // Ocean tiles cover the whole country — keep them as cheap unsplit planes so
  // phones stay memory-flat. Rivers and ponds are small enough to subdivide.
  const inland = kind !== 'ocean';
  const sx = inland ? Math.max(2, Math.min(10, Math.round(w / 12))) : 1;
  const sz = inland ? Math.max(2, Math.min(10, Math.round(d / 12))) : 1;
  return markWater(new THREE.Mesh(new THREE.PlaneGeometry(width, depth, sx, sz), waterMaterial(kind, Q)), kind);
}

/** Tag a water mesh so planar reflections can find its plane. */
export function markWater(mesh, kind) {
  if (!mesh) return mesh;
  mesh.userData.water = true;
  mesh.userData.waterKind = kind || (mesh.material && mesh.material.userData && mesh.material.userData.waterKind) || 'inland';
  mesh.receiveShadow = true;
  return mesh;
}

/** Feed land AABBs (x0,x1,z0,z1) so ocean/channel water can foam at the shoreline. */
export function setWaterShores(rects) {
  const arr = shared.uLand.value;
  arr.fill(0);
  const n = Math.min(8, (rects && rects.length) || 0);
  shared.uLandN.value = n;
  for (let i = 0; i < n; i++) {
    const r = rects[i];
    const x0 = r.x0 != null ? r.x0 : r[0];
    const x1 = r.x1 != null ? r.x1 : r[1];
    const z0 = r.z0 != null ? r.z0 : r[2];
    const z1 = r.z1 != null ? r.z1 : r[3];
    arr[i * 4] = x0; arr[i * 4 + 1] = x1; arr[i * 4 + 2] = z0; arr[i * 4 + 3] = z1;
  }
}

function ensurePlanar(renderer) {
  if (planar) return planar;
  const rt = new THREE.WebGLRenderTarget(384, 384, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false,
  });
  const cam = new THREE.PerspectiveCamera(60, 1, 0.2, 800);
  planar = { rt, cam, matrix: shared.uPlanarMatrix.value };
  shared.uPlanar.value = rt.texture;
  return planar;
}

function freePlanar() {
  if (!planar) return;
  try { planar.rt.dispose(); } catch (e) { /* gone */ }
  planar = null;
  shared.uPlanar.value = null;
  shared.uUsePlanar.value = 0;
}

function findWaterY(scene, camera) {
  if (!scene || !camera) return 0;
  let best = 0, bestD = 1e9;
  scene.traverse(o => {
    if (!o.isMesh || !o.userData || !o.userData.water || !o.visible) return;
    const d = camera.position.distanceToSquared(o.position);
    if (d < bestD) { bestD = d; best = o.position.y; }
  });
  return best;
}

function renderPlanar(renderer, scene, camera, planeY) {
  const P = ensurePlanar(renderer);
  const rc = P.cam;
  rc.fov = camera.fov;
  rc.aspect = camera.aspect;
  rc.near = camera.near;
  rc.far = Math.min(camera.far, 800);
  const py = planeY;
  rc.position.set(camera.position.x, 2 * py - camera.position.y, camera.position.z);
  camera.getWorldDirection(_look);
  _look.y *= -1;
  rc.up.set(0, 1, 0);
  rc.lookAt(rc.position.x + _look.x, rc.position.y + _look.y, rc.position.z + _look.z);
  rc.updateMatrixWorld();
  rc.updateProjectionMatrix();

  // Oblique clip so geometry below the water plane is not drawn into the reflection.
  _plane.set(new THREE.Vector3(0, 1, 0), -py);
  _plane.applyMatrix4(rc.matrixWorldInverse);
  const clip = _plane.normal;
  const w = _plane.constant;
  const proj = rc.projectionMatrix;
  const qX = (Math.sign(clip.x) + proj.elements[8]) / proj.elements[0];
  const qY = (Math.sign(clip.y) + proj.elements[9]) / proj.elements[5];
  const qZ = -1;
  const qW = (1 + proj.elements[10]) / proj.elements[14];
  const cX = clip.x, cY = clip.y, cZ = clip.z, cW = w;
  const scale = 2 / (cX * qX + cY * qY + cZ * qZ + cW * qW);
  proj.elements[2] = cX * scale;
  proj.elements[6] = cY * scale;
  proj.elements[10] = cZ * scale + 1;
  proj.elements[14] = cW * scale;

  // Texture matrix: projection of world points into the reflection UV.
  P.matrix.set(
    0.5, 0, 0, 0.5,
    0, 0.5, 0, 0.5,
    0, 0, 0.5, 0.5,
    0, 0, 0, 1,
  );
  P.matrix.multiply(rc.projectionMatrix);
  P.matrix.multiply(rc.matrixWorldInverse);

  const hidden = [];
  scene.traverse(o => {
    if (o.userData && (o.userData.water || o.name === 'islands-sea')) {
      if (o.visible) { o.visible = false; hidden.push(o); }
    }
  });
  const prev = renderer.getRenderTarget();
  const xr = renderer.xr && renderer.xr.enabled;
  if (xr) renderer.xr.enabled = false;
  const sh = renderer.shadowMap ? renderer.shadowMap.enabled : false;
  if (renderer.shadowMap) renderer.shadowMap.enabled = false;
  renderer.setRenderTarget(P.rt);
  renderer.clear();
  try { renderer.render(scene, rc); } catch (e) { /* skip a bad frame */ }
  renderer.setRenderTarget(prev);
  if (renderer.shadowMap) renderer.shadowMap.enabled = sh;
  if (xr) renderer.xr.enabled = true;
  for (const o of hidden) o.visible = true;

  shared.uPlaneY.value = py;
  shared.uUsePlanar.value = 1;
}

/**
 * Advance wave time and match water lighting to the current sky, fog, sun/moon,
 * night factor and snow cover. Safe to call from story and from the town loop.
 */
export function tickWater(dt, ctx = {}) {
  ensureNormals();
  shared.uTime.value += (dt || 0);
  const { Q, phone, planarOk } = qualityFlags(ctx.Q);
  const dn = ctx.dn || {};
  const wx = ctx.wx || (ctx.WX && ctx.WX.state) || {};
  const scene = ctx.scene;
  const camera = ctx.camera || ctx.cam;
  const renderer = ctx.renderer;

  const night = dn.nightK != null ? dn.nightK
    : (typeof dn.dayK === 'number' ? 1 - dn.dayK : 0.65);
  shared.uNight.value = Math.max(0, Math.min(1, night));

  if (dn.sunDir) shared.uSunDir.value.copy(dn.sunDir);
  else if (ctx.sun && ctx.sun.position && ctx.sun.target) {
    _v.copy(ctx.sun.position).sub(ctx.sun.target.position).normalize();
    if (_v.y < 0.05) _v.y = 0.05;
    shared.uSunDir.value.copy(_v).normalize();
  } else if (ctx.sun && ctx.sun.position) {
    shared.uSunDir.value.copy(ctx.sun.position).normalize();
    if (shared.uSunDir.value.y < 0.05) shared.uSunDir.value.y = 0.05;
  }

  if (dn.sun) shared.uSunCol.value.copy(dn.sun);
  else if (ctx.sun && ctx.sun.color) shared.uSunCol.value.copy(ctx.sun.color);
  else shared.uSunCol.value.set(night > 0.6 ? '#8fa6c8' : '#fff0d6');

  if (dn.zen) shared.uZen.value.copy(dn.zen);
  else if (scene && scene.background && scene.background.isColor) {
    shared.uZen.value.copy(scene.background);
  } else if (scene && scene.fog) shared.uZen.value.copy(scene.fog.color).multiplyScalar(0.7);
  else shared.uZen.value.set(night > 0.6 ? '#070d16' : '#4a83c6');

  if (dn.hor) shared.uHor.value.copy(dn.hor);
  else if (scene && scene.fog) shared.uHor.value.copy(scene.fog.color);
  else shared.uHor.value.set(night > 0.6 ? '#18242b' : '#b8cad6');

  try {
    const envSky = ctx.sky;
    const U = (envSky && envSky.userData && envSky.userData.U) || (envSky && envSky.material && envSky.material.uniforms);
    if (U && U.uZen && U.uHor) {
      if (!dn.zen) shared.uZen.value.copy(U.uZen.value);
      if (!dn.hor) shared.uHor.value.copy(U.uHor.value);
    }
  } catch (e) { /* sky optional */ }

  const snow = (wx.snowCover != null ? wx.snowCover : (wx.K && wx.K.snow)) || 0;
  shared.uSnow.value = Math.max(0, Math.min(1, snow));
  shared.uWet.value = Math.max(0, Math.min(1, wx.wet || (wx.K && Math.max(wx.K.rain || 0, wx.K.storm || 0)) || 0));

  frame++;
  if (planarOk && renderer && scene && camera) {
    if ((frame & 1) === 0) {
      const y = findWaterY(scene, camera);
      renderPlanar(renderer, scene, camera, y);
    }
  } else {
    if (planar) freePlanar();
    shared.uUsePlanar.value = 0;
  }
}

export function disposeWater() {
  freePlanar();
  for (const m of mats.values()) try { m.dispose(); } catch (e) { /* */ }
  mats.clear();
  if (n1) { try { n1.dispose(); } catch (e) { /* */ } n1 = null; }
  if (n2) { try { n2.dispose(); } catch (e) { /* */ } n2 = null; }
  shared.uN1.value = null;
  shared.uN2.value = null;
}
