// AQG-90 (v1.9.173): instanced grass-blade clumps around the camera for the Riverside open world (mainland, islands, lawns).
//  - ONE draw call: an InstancedMesh of 7-blade clumps (21 triangles each). The clumps live in a toroidal grid of cells around the camera; only
//    cells that newly come into range are (re)generated on the CPU, validated against colliders, roads, floors and water, then uploaded once.
//  - wind sway, player push-aside and the distance fade all run in the vertex shader (no per-frame CPU work except two uniforms)
//  - colour = the ground's own macro colour at the root (grassTex.js GRASS_GLSL), dark roots -> light tips, lit by the scene lights, fog and
//    shadows like the ground, so day / night and the weather behave exactly as they do on the ground
//  - quality: TQ.blades (clump count) / TQ.bladeR (radius). low = a few close clumps, med / high more; nothing is drawn beyond bladeR
import * as THREE from 'three';
import { grassTextures, GRASS_GLSL } from '../../game/grassTex.js';
export { townGrassMat } from '../../game/grassTex.js';
import { onMainland, onIslandLand, onBridge } from './islands.js';
import { heightAt } from './ring3.js';
import { allRoads } from './roads.js';

const CS = 4; // cell size, m
function hash2(a, b, c = 0) { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }

// blade clump geometry: 7 tapered blades, 3 triangles each (base pair, mid pair, tip)
function clumpGeometry() {
  const pos = [], aT = [], aB = [], idx = [], nrm = []; let v = 0;
  for (let b = 0; b < 7; b++) {
    const a = b * 2.399 + .4, rad = b === 0 ? 0 : .05 + (b % 3) * .035, ox = Math.cos(a) * rad, oz = Math.sin(a) * rad;
    const dir = a + 1.1 + (b % 2) * .8, dx = Math.cos(dir), dz = Math.sin(dir), px = -dz, pz = dx; // lean direction, width axis
    const H = (.26 + (b % 4) * .035) * (b === 0 ? 1.25 : 1), lean = .07 + (b % 3) * .05, w = .017 + (b % 2) * .004;
    const lv = (t, wd) => { const bend = lean * t * t; return [[ox + dx * bend - px * wd, t * H, oz + dz * bend - pz * wd], [ox + dx * bend + px * wd, t * H, oz + dz * bend + pz * wd]]; };
    const b0 = lv(0, w), b1 = lv(.5, w * .8), tip = lv(1, 0);
    for (const q of [b0[0], b0[1], b1[0], b1[1]]) { pos.push(...q); aT.push(0); nrm.push(0, 1, 0); }
    // aT per vertex set below
    aT[aT.length - 4] = 0; aT[aT.length - 3] = 0; aT[aT.length - 2] = .5; aT[aT.length - 1] = .5;
    pos.push(...tip[0]); aT.push(1); nrm.push(0, 1, 0); for (let i = 0; i < 5; i++) aB.push(b);
    idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4); v += 5;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 1)); g.setAttribute('aBi', new THREE.Float32BufferAttribute(aB, 1)); g.setIndex(idx); return g;
}

export function createGrassField({ scene, W, TQ, shadows = false }) {
  const N0 = TQ.blades || 0; if (N0 <= 0) return null;
  const R = TQ.bladeR || 14; const half = Math.ceil(R / CS) + 1, G = half * 2 + 1, cells = G * G, K = Math.max(8, Math.floor(N0 / cells)), N = cells * K;
  const T = grassTextures(TQ.name === 'low' ? 256 : 512, TQ.aniso || 4);
  const geo = clumpGeometry(); const aG = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); aG.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < N; i++) aG.setW(i, -1); geo.setAttribute('aG', aG);
  const U = { uGMacro: { value: T.macro }, uGAvg: { value: T.avg }, uGT: { value: 0 }, uGCam: { value: new THREE.Vector3() }, uGPl: { value: new THREE.Vector2(1e5, 1e5) }, uGR: { value: R }, uGWind: { value: 1 }, uGSnow: { value: 0 }, uGWet: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aG; attribute float aT; attribute float aBi; varying vec3 vGC;
uniform float uGT, uGR, uGWind, uGSnow, uGWet; uniform vec3 uGCam, uGAvg; uniform vec2 uGPl;
${GRASS_GLSL}`).replace('#include <begin_vertex>', `
float gSeed = aG.w; vec3 root = aG.xyz;
float dist = distance(root.xz, uGCam.xz);
float dirtK, lushK; vec3 mk = grassMacro(root.xz, dirtK, lushK);
float gs = step(0., gSeed) * (1. - smoothstep(uGR * .62, uGR, dist)) * (1. - smoothstep(.15, .85, dirtK)) * (.78 + .5 * lushK) * (.72 + .56 * fract(gSeed * 7.31));
float farK = smoothstep(uGR * .3, uGR * .58, dist);
gs *= step(aBi, mix(6.5, 3.5, farK));
gs *= 1. - .9 * uGSnow;
vec3 pp = position; pp.xz *= 1. + farK * .55; float ca = cos(gSeed * 6.2832), sa = sin(gSeed * 6.2832); pp.xz = vec2(ca * pp.x - sa * pp.z, sa * pp.x + ca * pp.z);
pp *= gs; float t2 = aT * aT;
float ph = uGT * 1.7 + root.x * .31 + root.z * .23 + gSeed * 3.;
vec2 wd = vec2(.8, .45) * (sin(ph) * .55 + sin(ph * 2.3 + 1.7) * .25 + .35) * uGWind;
vec2 dp = root.xz - uGPl; float dl = length(dp); float push = 1. - smoothstep(.2, 1.25, dl);
wd += dp / (dl + .001) * push * 1.1;
pp.xz += wd * t2 * .17 * gs; pp.y -= push * t2 * .11 * gs;
vec3 transformed = root + pp;
vec3 base = uGAvg * mk; float lv = mix(.5, 1.32, pow(aT, .8)) * (.9 + .2 * fract(gSeed * 13.7 + aBi * .37));
vGC = base * lv * mix(vec3(1.), vec3(1.06, 1.05, .8), aT * .5) * (1. - .15 * uGWet);
vGC = mix(vGC, vec3(.84, .87, .9), uGSnow * .9);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGC;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vGC;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);');
  };
  mat.customProgramCacheKey = () => 'grassBlades1';
  const mesh = new THREE.InstancedMesh(geo, mat, N); const id = new THREE.Matrix4(); for (let i = 0; i < N; i++) mesh.setMatrixAt(i, id);
  mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = !!shadows; mesh.name = 'grass-blades'; mesh.userData.noGrass = 1; mesh.matrixAutoUpdate = false; mesh.renderOrder = 0;
  scene.add(mesh);

  // ---------- where grass may grow ----------
  const rects = new Map(); // source key -> [[x0,x1,z0,z1]...]
  let grid = new Map(), dirty = true; const GC = 8;
  const cellKey = (a, b) => a * 73856093 ^ b * 19349663;
  function rebuild() { grid = new Map(); for (const list of rects.values()) for (const r of list) { for (let a = Math.floor(r[0] / GC); a <= Math.floor(r[1] / GC); a++) for (let b = Math.floor(r[2] / GC); b <= Math.floor(r[3] / GC); b++) { const k = cellKey(a, b); const l = grid.get(k); if (l) l.push(r); else grid.set(k, [r]); } } dirty = false; }
  const blocked = (x, z) => { const l = grid.get(cellKey(Math.floor(x / GC), Math.floor(z / GC))); if (!l) return false; for (const r of l) if (x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]) return true; return false; };
  const _bb = new THREE.Box3(), PAD = .3;
  function scan(root, key, opt = {}) {
    if (!root) return 0; const list = []; root.updateWorldMatrix(true, true);
    root.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.grassSurface || o.userData.noGrass || (o.name && o.name.startsWith('static_')) || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      if (_bb.min.y > .7 || _bb.max.y < .012) return; const w = _bb.max.x - _bb.min.x, d = _bb.max.z - _bb.min.z; if (w > 60 || d > 60 || !isFinite(w + d)) return;
      list.push([_bb.min.x - PAD, _bb.max.x + PAD, _bb.min.z - PAD, _bb.max.z + PAD]);
    });
    rects.set(key, list); dirty = true; resetCells(); return list.length;
  }
  const unscan = (key) => { if (rects.delete(key)) { dirty = true; } };
  // Builder footprints (merged statics: floors, sidewalks, steps, slabs, walls)
  if (W.B && W.B.rects) rects.set('builder', W.B.rects.map(r => [r[0] - PAD, r[1] + PAD, r[2] - PAD, r[3] + PAD]));
  const roadList = []; let roadN = -1; const refreshRoads = () => { const n = (W.wildRoads ? W.wildRoads.length : 0); if (n === roadN) return; roadN = n; roadList.length = 0; for (const r of allRoads(W)) roadList.push(r); };
  const grows = (x, z) => {
    if (!(onMainland(x, z, 0) || onIslandLand(x, z, 0))) return false; if (onBridge(x, z, 1.5)) return false;
    if (Math.abs(x - 280) < 19 && Math.abs(z) < 400) return false; // Cedar River corridor
    if (W.col.hit(x, z, .45)) return false;
    if (W.shellAt && W.shellAt(x, z, .3)) return false; // AQG-93: no grass on enterable shell floors
    for (const r of roadList) if (x >= r.x0 - .9 && x <= r.x1 + .9 && z >= r.z0 - .9 && z <= r.z1 + .9) return false;
    if (blocked(x, z)) return false;
    if (heightAt(W, x, z) > .03) return false;
    return true;
  };

  // ---------- the toroidal cell grid ----------
  const ids = new Int32Array(cells * 2).fill(-2147483648); // cell coordinates currently held by each slot
  let cx0 = 1e9, cz0 = 1e9, stats = { cells: 0, clumps: 0 };
  function resetCells() { ids.fill(-2147483648); cx0 = cz0 = 1e9; }
  function fillCell(ix, iz, slot) {
    const base = slot * K; let n = 0; const side = Math.ceil(Math.sqrt(K));
    for (let k = 0; k < K; k++) {
      const gx = k % side, gz = (k / side) | 0, rx = hash2(ix, iz, k * 3 + 1), rz = hash2(ix, iz, k * 3 + 2), rs = hash2(ix, iz, k * 3 + 3);
      const x = (ix + (gx + rx * .9 + .05) / side) * CS, z = (iz + (gz + rz * .9 + .05) / side) * CS;
      if (gz >= side) { aG.setXYZW(base + k, 0, 0, 0, -1); continue; }
      if (grows(x, z)) { aG.setXYZW(base + k, x, 0, z, .001 + rs * .998); n++; } else aG.setXYZW(base + k, 0, 0, 0, -1);
    }
    stats.clumps += n; return n;
  }
  let t = 0;
  function update(dt, camPos, plX, plZ, wind = 1, snow = 0, wet = 0) {
    t += dt; U.uGSnow.value = snow; U.uGWet.value = wet; U.uGT.value = t; U.uGCam.value.copy(camPos); U.uGPl.value.set(plX, plZ); U.uGWind.value = wind;
    const cx = Math.floor(camPos.x / CS), cz = Math.floor(camPos.z / CS);
    if (cx === cx0 && cz === cz0 && !dirty && !pending) return; if (dirty) { rebuild(); refreshRoads(); resetCells(); } else refreshRoads(); cx0 = cx; cz0 = cz;
    let budget = 20, changed = false; pending = false;
    for (let a = cx - half; a <= cx + half; a++) for (let b = cz - half; b <= cz + half; b++) {
      const sx = ((a % G) + G) % G, sz = ((b % G) + G) % G, slot = sz * G + sx;
      if (ids[slot * 2] === a && ids[slot * 2 + 1] === b) continue;
      if (budget <= 0) { pending = true; continue; } budget--;
      ids[slot * 2] = a; ids[slot * 2 + 1] = b; fillCell(a, b, slot); changed = true;
    }
    if (changed) aG.needsUpdate = true;
    if (pending) { cx0 = 1e9; }
  }
  let pending = false;
  const setQuality = (tq) => { /* count / radius need a rebuild; handled by the town on reload */ };
  const dispose = () => { try { scene.remove(mesh); geo.dispose(); mat.dispose(); mesh.dispose(); } catch (e) { /* gone */ } };
  return { mesh, update, scan, unscan, dispose, stats: () => ({ N, K, cells, R, clumps: stats.clumps, rects: [...rects.values()].reduce((a, l) => a + l.length, 0) }), grows, uniforms: U, setQuality };
}
