// v2 head rig: swaps the generated head of the base body for the analytic Bitmoji-style head, painted face, ears, hair and facial hair.
// Everything is skinned to the base body's own skeleton (Head / neck bones), so the story animation retarget drives it unchanged.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { headParams, makeSDF, landmarks, buildHeadGeometry, buildEarGeometry, earLandmarks, EAR_SHAPES, sdfNormal, rayR } from './head.js';
import { paintFace } from './facepaint.js';

export const HEAD_BIG = { m: 1.48, f: 1.46 };
const HEAD_OFF = { m: [0, .112, .03], f: [0, .108, .028] };
export function headFrame(av, g) { // head centre (bind space) + scale
  // HEAD_BIG: Bitmoji proportions (bigger head on the same neck / shoulders). The head grows about its jaw line, so the chin stays
  // just above the neck instead of sinking into the chest; the neck tube keeps the base (s0) radius.
  const P = av.tpl.P, o = HEAD_OFF[g]; const s0 = (g === 'f' ? 1.07 : 1.1) * (av.hs || 1); const s = s0 * HEAD_BIG[g];
  return { C: new THREE.Vector3(P.Head.x * 0 + o[0], P.Head.y + o[1] * s0 + .128 * (s - s0), P.Head.z + o[2] * s0 + .012 * (s - s0)), s, s0 };
}
// cut the generated head out of the body mesh (the neck stays and tucks into the new head)
export const neckCut = T => T.P.neck.y - .012;
export function neckProfile(av) { // body neck cross-section (ellipse) per height, measured from the rest mesh before stripping
  const T = av.tpl; if (T._nprof) return T._nprof; const p = T.geo.attributes.position, n = p.count, B = new Map();
  for (let i = 0; i < n; i++) { if (T.aW[i * 8 + 4] > .5 || T.headW[i] > .4) continue; const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (Math.abs(x) > .09) continue; const k = Math.round(y / .005); let b = B.get(k); if (!b) B.set(k, b = { x: 0, zf: -9, zb: 9 }); b.x = Math.max(b.x, Math.abs(x)); b.zf = Math.max(b.zf, z); b.zb = Math.min(b.zb, z); }
  return T._nprof = y => { const k0 = Math.round(y / .005); const r = { x: 0, zf: -9, zb: 9 }; let ok = false; for (let d = -3; d <= 3; d++) { const b = B.get(k0 + d); if (!b) continue; ok = true; r.x = Math.max(r.x, b.x); r.zf = Math.max(r.zf, b.zf); r.zb = Math.min(r.zb, b.zb); } if (typeof window !== 'undefined') (window.nprof = window.nprof || []).push([y, ok, r.x, r.zf, r.zb]); return ok ? r : null; }; }
export function stripHead(av) {
  if (av._stripped) return; const T = av.tpl, g = av.skin.geometry, ix = g.index, hw = T.headW, pos = g.attributes.position; const keep = [];
  const cut = neckCut(T);
  const headish = j => hw[j] > .22 || (pos.getY(j) > cut && (T.aW[j * 8] + T.aW[j * 8 + 1]) > .32);
  for (let i = 0; i < ix.count; i += 3) {
    const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2);
    const nHead = (hw[a] > .4) + (hw[b] > .4) + (hw[c] > .4);
    if (nHead >= 2) continue;
    if (headish(a) && headish(b) && headish(c)) continue;
    keep.push(a, b, c);
  }
  g.setIndex(keep); av._stripped = true;
}
export function skinTo(av, geo, weights) { // weights(i, x, y, z) -> [[boneName, w], ...]
  const n = geo.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), p = geo.attributes.position;
  for (let i = 0; i < n; i++) { const ws = weights(i, p.getX(i), p.getY(i), p.getZ(i)); ws.forEach(([b, w], k) => { si[i * 4 + k] = av.boneIdx[b]; sw[i * 4 + k] = w; }); }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
}
export function bindMesh(av, mesh, order = 0) { const s = av.skin; mesh.position.copy(s.position); mesh.quaternion.copy(s.quaternion); mesh.scale.copy(s.scale); s.parent.add(mesh); mesh.bind(s.skeleton, s.bindMatrix); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.castShadow = true; mesh.receiveShadow = true; return mesh; }
const headWeights = (av, Cy, s) => (i, x, y) => { const k = Math.min(1, Math.max(0, ((Cy - .13 * s) - y) / (.05 * s))); return k > 0 ? [['Head', 1 - k], ['neck', k]] : [['Head', 1]]; };

const BEARD_GLSL = `
        float bh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float beardMask(vec3 p){ float ax = abs(p.x); float cy = -.08 + .068 * smoothstep(.03, .12, ax);
  float up = smoothstep(0.0, .014, cy - p.y); float fl = smoothstep(0.0, .012, p.y - (-.148 + ax * .25)); float fr = smoothstep(-.035, -.005, p.z);
  float mx = p.x / .048, my = (p.y + .084) / .0208; float mh = smoothstep(.85, 1.15, mx * mx + my * my); return up * fl * fr * mh; }
`.replace(/\n/g, ' ');
export function skinMaterial(U, faceTex, plain = false) { // plain: the neck tube — lit exactly like the body skin (no extra self-light) so there is no tone step where it meets the chest
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .58, metalness: 0 });
  m.userData.face = { value: faceTex || null }; m.userData.beard = { value: new THREE.Vector4(0, 0, 0, 0) }; m.userData.beardCol = { value: new THREE.Color('#6b4e36') };
  m.onBeforeCompile = sh => {
    sh.uniforms.uBeard = m.userData.beard; sh.uniforms.uBeardCol = m.userData.beardCol; sh.uniforms.uSkin = U.uSkin; sh.uniforms.uFace = m.userData.face; sh.uniforms.uHasFace = { value: faceTex ? 1 : 0 }; sh.uniforms.uJawY = { value: -0.102 }; sh.uniforms.uPlain = { value: plain ? 1 : 0 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aF; attribute vec3 aL; varying vec2 vUv2; varying float vF; varying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUv2 = uv; vF = aF; vL = aL;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSkin; uniform sampler2D uFace; uniform float uHasFace; uniform float uJawY; uniform float uPlain; varying vec2 vUv2; varying float vF; varying vec3 vL; uniform vec4 uBeard; uniform vec3 uBeardCol;' + BEARD_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 c = uSkin; if (uHasFace > .5 && vF > .001) { vec4 t = texture2D(uFace, vUv2); c = mix(c, t.rgb, t.a * vF); }
        if (uBeard.x > .5) { float bm = beardMask(vL); c = mix(c, uBeardCol, smoothstep(0.0, 1.0, bm) * .28 * uBeard.y); /* light underlay; volume comes from the beard mesh */ }
        diffuseColor.rgb = c;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 N = normalize(vNormal); vec3 V = normalize(vViewPosition); float ndv = clamp(dot(N, V), 0.0, 1.0);
          float wrap = pow(1.0 - ndv, 1.55); float rimF = pow(1.0 - ndv, 2.7);
          float fade = uPlain > .5 ? vF : smoothstep(uJawY - 0.06, uJawY + 0.03, vL.y);
          float k = uPlain > .5 ? 0.92 : 1.0;
          /* wrap/rim fade out at the jaw so the neck tube meets the face with no tone step */
          /* soft wrapped light, less plastic rim, a little warmth in the shade */
          totalEmissiveRadiance += fade * k * (diffuseColor.rgb * (0.05 + wrap * 0.12) + vec3(0.28, 0.12, 0.08) * wrap * 0.32 + vec3(0.62, 0.72, 0.88) * rimF * 0.14); }`);
  };
  m.customProgramCacheKey = () => 'v2skin6' + (faceTex ? 'f' : '') + (plain ? 'p' : ''); return m;
}


function lipRibbon(w, y, z, thick, depth, smile, lift, dir, nu = 28, nv = 8) {
  const pos = [], idx = [];
  for (let j = 0; j <= nv; j++) {
    const v = j / nv, rr = Math.sin(v * Math.PI);
    for (let i = 0; i <= nu; i++) {
      const t = i / nu * 2 - 1, taper = 1 - t * t * 0.58;
      pos.push(t * w, y + smile * t * t + lift * (1 - t * t) + dir * thick * rr * taper, z + depth * rr * taper - 0.0018 * (1 - v));
    }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + nu + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
// No 3D teeth mesh. A shared teeth box used to mount on every mouth and showed up as a
// white strip between closed lips (and a flat rectangle over painted teeth on open ones).
// Open/smiling styles open the lip ribbons; teeth come from the painted face (drawMouth).
export function buildMouthGeos(L, H, look, g) {
  const mn = (C.MOUTHS[look.mouth && look.mouth.s || 0] || C.MOUTHS[0])[0];
  const ms = MOUTH_SHAPES[mn] || MOUTH_SHAPES.Neutral; // [w, full, smile, open]
  const w0 = (g === 'f' ? 0.026 : 0.028) * (1 + 0.25 * ((ms[0] || .054) / .054 - 1));
  const full = ms[1] || .5, smile = (ms[2] || 0) * 0.007;
  const showTeeth = !!(ms[3]);
  const open = showTeeth ? 0.0058 : 0;
  const my = L.mouthY, mz = L.surfZ(0, my) + 0.0006;
  const thick = 0.0036 + full * 0.0028, depth = 0.0032 + full * 0.0024;
  const upper = lipRibbon(w0, my + 0.0016 + open * 0.35, mz, thick, depth, smile, 0.0008, 1);
  const lower = lipRibbon(w0 * 0.96, my - 0.0024 - open, mz - 0.0002, thick * 1.06, depth * 1.02, smile * 0.7, -0.0004, -1);
  return { upper, lower, teeth: null };
}
const _lipMats = new Map();
function lipMat(col, kind) {
  const k = kind + col;
  if (_lipMats.has(k)) return _lipMats.get(k);
  const m = new THREE.MeshStandardMaterial({
    color: kind === 'teeth' ? '#f4f1ea' : col, roughness: kind === 'teeth' ? 0.28 : 0.44, metalness: 0,
    polygonOffset: kind === 'teeth', polygonOffsetFactor: kind === 'teeth' ? 1 : 0, polygonOffsetUnits: kind === 'teeth' ? 1 : 0,
  });
  _lipMats.set(k, m); return m;
}
function clearLips(av) {
  if (!av._lips) return;
  for (const m of av._lips) { m.parent && m.parent.remove(m); m.geometry && m.geometry.dispose(); }
  av._lips = null;
}
function mountLips(av, look) {
  clearLips(av);
  const { L, H, C, s, g } = av.head2;
  const fo = faceOpts(look, g, L, H);
  const geos = buildMouthGeos(L, H, look, g);
  const out = [];
  const parts = [[geos.upper, 'lip', 2], [geos.lower, 'lip', 2]];
  if (geos.teeth) parts.push([geos.teeth, 'teeth', 1]);
  for (const [geo, kind, order] of parts) {
    geo.scale(s, s, s); geo.translate(C.x, C.y, C.z);
    skinTo(av, geo, () => [['Head', 1]]);
    out.push(bindMesh(av, new THREE.SkinnedMesh(geo, lipMat(fo.lipCol, kind)), order));
  }
  av._lips = out;
}

// v1.9.277: Meshy short hair — round the back of the hair cap OUTWARD into a smooth dome.
// The Meshy skull is widest just behind the ears (az ~110..135, el ~-5..20) and narrower above, which made the
// hair follow a pear/bell pinch with little side bumps. Only ever raises radii (>= the fitted skull envelope),
// only on the back half, fading out toward the front sides and below the nape. meshyFaceR is untouched.
const CBACK_K = 0.98, BUP_K = 1.0;
function roundBackDome(grid, srcRaw, padB, NAZ, NEL, idx) {
  const D2R = Math.PI / 180, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const azOf = ia => (ia / NAZ) * Math.PI * 2 - Math.PI, elOf = ie => (ie / (NEL - 1)) * Math.PI - Math.PI * .5;
  const floor = Float32Array.from(grid);
  let aLat = 0;
  for (let ia = 0; ia < NAZ; ia++) {
    const az = azOf(ia), azd = Math.abs(az) / D2R; if (azd < 85) continue;
    for (let ie = 0; ie < NEL; ie++) {
      const el = elOf(ie), eld = el / D2R; if (eld < -12 || eld > 30) continue;
      aLat = Math.max(aLat, grid[ia * NEL + ie] * Math.cos(el) * Math.abs(Math.sin(az)));
    }
  }
  if (!(aLat > 0)) return;
  // smooth outer ellipsoid around the vertical axis: lateral radius aLat, back depth cBack (az > ~95), crown height bUp
  const envR = (az, el, cBack, bUp) => {
    const ce = Math.cos(el), dx = Math.sin(az) * ce, dy = Math.sin(el), dz = Math.cos(az) * ce;
    const m = Math.min(1, Math.max(0, (Math.abs(az) / D2R - 95) / 60)), w = m * m * (3 - 2 * m);
    const c = aLat + (cBack - aLat) * w;
    return 1 / Math.sqrt((dx / aLat) ** 2 + (dy / bUp) ** 2 + (dz / c) ** 2);
  };
  const fits = (cBack, bUp) => {
    for (let ia = 0; ia < NAZ; ia++) {
      const az = azOf(ia); if (Math.abs(az) / D2R < 80) continue;
      for (let ie = 0; ie < NEL; ie++) {
        const el = elOf(ie); if (el / D2R < -32) continue;
        if (envR(az, el, cBack, bUp) < floor[ia * NEL + ie] - 1e-5) return false;
      }
    }
    return true;
  };
  let cBack = 0, bUp = 0;
  outer: for (let k = 0; k <= 20; k++) {
    const f = 1 + k * .015;
    for (let j = 0; j <= 20; j++) {
      const g = 1 + j * .015;
      if (fits(aLat * CBACK_K * f, aLat * BUP_K * g)) { cBack = aLat * CBACK_K * f; bUp = aLat * BUP_K * g; break outer; }
    }
  }
  if (!cBack) { cBack = aLat * CBACK_K * 1.3; bUp = aLat * BUP_K * 1.3; }
  const out = Float32Array.from(grid);
  for (let ia = 0; ia < NAZ; ia++) {
    const az = azOf(ia), azd = Math.abs(az) / D2R;
    const wAz = ss(62, 92, azd);
    if (wAz <= 0) continue;
    for (let ie = 0; ie < NEL; ie++) {
      const el = elOf(ie), eld = el / D2R;
      const wEl = ss(-46, -26, eld);
      const w = wAz * wEl; if (w <= 0) continue;
      const k = ia * NEL + ie;
      const e = envR(az, el, cBack, bUp);
      out[k] = Math.max(floor[k], floor[k] * (1 - w) + Math.max(floor[k], e) * w);
    }
  }
  // gentle smoothing on the back half, never below the fitted floor
  for (let pass = 0; pass < 2; pass++) {
    const tmp = Float32Array.from(out);
    for (let ia = 0; ia < NAZ; ia++) {
      if (Math.abs(azOf(ia)) / D2R < 70) continue;
      for (let ie = 1; ie < NEL - 1; ie++) {
        const k = ia * NEL + ie;
        const avg = (tmp[idx(ia - 1, ie)] + tmp[idx(ia + 1, ie)] + tmp[idx(ia, ie - 1)] + tmp[idx(ia, ie + 1)] + 4 * tmp[k]) / 8;
        out[k] = Math.max(floor[k], avg);
      }
    }
  }
  grid.set(out);
}
// Fit the analytic hair / accessory head frame onto the real Meshy AI head (its own sculpted head is kept).
function buildMeshyMaps(T, p, hw, sdf, C, s, sy, side, cx, chin) {
  // Spherical surface maps (head-local space) sampled from the real Meshy head mesh:
  // - meshyR: scalp/skull envelope (+2 mm clearance) so short hair caps never clip the occiput/crown/sides
  // - meshyFaceR: flush face/jaw/chin surface (0 mm extra bias) so beards & mustaches sit tightly on the skin
  const NAZ = 72, NEL = 36, N = NAZ * NEL;
  const raw = new Float32Array(N), rawFace = new Float32Array(N);
  const neckMin = (T.P && T.P.neck ? T.P.neck.y : C.y - .18) + .015;
  const jawMin = chin - .010;
  const n = p.count;
  const idx = (ia, ie) => ((ia % NAZ + NAZ) % NAZ) * NEL + Math.max(0, Math.min(NEL - 1, ie));
  for (let i = 0; i < n; i++) {
    if (hw[i] <= .45) continue;
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < Math.min(jawMin, neckMin)) continue;
    const lx = (x - C.x) / s, ly = (y - C.y) / sy, lz = (z - C.z) / s;
    const r = Math.hypot(lx, ly, lz);
    if (r < .02) continue;
    const az = Math.atan2(lx, lz);
    const el = Math.asin(Math.max(-1, Math.min(1, ly / r)));
    const azDeg = Math.abs(az) * 180 / Math.PI, elDeg = el * 180 / Math.PI;
    // Exclude sculpted outer ear pinna so hair/beards never tent over the ears
    if (Math.abs(x - cx) > side * 1.02 && azDeg > 70 && azDeg < 124 && elDeg > -26 && elDeg < 18) continue;
    const fa = ((az + Math.PI) / (Math.PI * 2)) * NAZ;
    const fe = ((el + Math.PI * .5) / Math.PI) * (NEL - 1);
    const ia0 = Math.floor(fa), ie0 = Math.floor(fe);
    if (y >= neckMin && elDeg >= -48) {
      for (let da = 0; da <= 1; da++) for (let de = 0; de <= 1; de++) {
        const k = idx(ia0 + da, ie0 + de);
        if (r > raw[k]) raw[k] = r;
      }
    }
    if (y >= jawMin && elDeg >= -78 && azDeg < 115) {
      for (let da = 0; da <= 1; da++) for (let de = 0; de <= 1; de++) {
        const k = idx(ia0 + da, ie0 + de);
        if (r > rawFace[k]) rawFace[k] = r;
      }
    }
  }
  const makeSampler = (srcRaw, padA, padB, smoothN, roundBack = false) => {
    const grid = new Float32Array(srcRaw);
    for (let pass = 0; pass < 5; pass++) {
      const tmp = Float32Array.from(grid);
      for (let ia = 0; ia < NAZ; ia++) for (let ie = 0; ie < NEL; ie++) {
        const k = ia * NEL + ie;
        if (grid[k] > 0) continue;
        let sum = 0, cnt = 0;
        const nbs = [idx(ia - 1, ie), idx(ia + 1, ie), idx(ia, ie - 1), idx(ia, ie + 1)];
        for (const nk of nbs) if (tmp[nk] > 0) { sum += tmp[nk]; cnt++; }
        if (cnt) grid[k] = sum / cnt;
      }
    }
    for (let ia = 0; ia < NAZ; ia++) {
      const az = (ia / NAZ) * Math.PI * 2 - Math.PI;
      const sn = Math.sin(az), cs = Math.cos(az);
      for (let ie = 0; ie < NEL; ie++) {
        const k = ia * NEL + ie;
        if (grid[k] > 0) continue;
        const el = (ie / (NEL - 1)) * Math.PI - Math.PI * .5;
        const ce = Math.cos(el);
        grid[k] = rayR(sdf, sn * ce, Math.sin(el), cs * ce);
      }
    }
    const smoothPass = (wSide) => {
      const wMid = 1 - 2 * wSide;
      const tmp = new Float32Array(N);
      for (let ia = 0; ia < NAZ; ia++) for (let ie = 0; ie < NEL; ie++) {
        tmp[ia * NEL + ie] = wSide * grid[idx(ia - 1, ie)] + wMid * grid[ia * NEL + ie] + wSide * grid[idx(ia + 1, ie)];
      }
      for (let ia = 0; ia < NAZ; ia++) for (let ie = 0; ie < NEL; ie++) {
        grid[ia * NEL + ie] = wSide * tmp[idx(ia, ie - 1)] + wMid * tmp[ia * NEL + ie] + wSide * tmp[idx(ia, ie + 1)];
      }
      let pole = 0; for (let ia = 0; ia < NAZ; ia++) pole += grid[ia * NEL + (NEL - 1)];
      pole /= NAZ; for (let ia = 0; ia < NAZ; ia++) grid[ia * NEL + (NEL - 1)] = pole;
    };
    for (let pass = 0; pass < smoothN; pass++) smoothPass(.25);
    for (let k = 0; k < N; k++) if (srcRaw[k] > 0) grid[k] = Math.max(grid[k], srcRaw[k] + padA);
    smoothPass(.2);
    for (let k = 0; k < N; k++) if (srcRaw[k] > 0) grid[k] = Math.max(grid[k], srcRaw[k] + padB);
    if (roundBack) roundBackDome(grid, srcRaw, padB, NAZ, NEL, idx);
    return (dx, dy, dz) => {
      const az = Math.atan2(dx, dz);
      const el = Math.asin(Math.max(-1, Math.min(1, dy)));
      const fa = ((az + Math.PI) / (Math.PI * 2)) * NAZ;
      const fe = ((el + Math.PI * .5) / Math.PI) * (NEL - 1);
      const ia0 = Math.floor(fa), ie0 = Math.max(0, Math.min(NEL - 2, Math.floor(fe)));
      const ta = fa - ia0, te = Math.max(0, Math.min(1, fe - ie0));
      const r00 = grid[idx(ia0, ie0)], r10 = grid[idx(ia0 + 1, ie0)];
      const r01 = grid[idx(ia0, ie0 + 1)], r11 = grid[idx(ia0 + 1, ie0 + 1)];
      return (r00 * (1 - ta) + r10 * ta) * (1 - te) + (r01 * (1 - ta) + r11 * ta) * te;
    };
  };
  return {
    meshyR: makeSampler(raw, .0024, .0020, 3, true), // v1.9.277: round the back-of-head hair dome outward
    meshyFaceR: makeSampler(rawFace, .0, .0, 2),
  };
}
function meshyHeadFit(av, L, fr, sdf) {
  const T = av.tpl, p = (av.skin && av.skin.geometry && av.skin.geometry.attributes.position) || T.geo.attributes.position, hw = T.headW, n = p.count; const xs = [], cxs = [];
  let top = -9, front = -9, back = 9;
  for (let i = 0; i < n; i++) if (hw[i] > .5) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); top = Math.max(top, y); front = Math.max(front, z); back = Math.min(back, z); cxs.push(x); }
  cxs.sort((a, b) => a - b);
  const cx = cxs.length ? (cxs[Math.floor(cxs.length * .05)] + cxs[Math.floor(cxs.length * .95)]) / 2 : 0;
  // Real chin: lowest head vertex on the front half of the face (excludes front-of-neck vertices below the jaw)
  const chinZMin = back + (front - back) * .62;
  let chin = 9;
  for (let i = 0; i < n; i++) if (hw[i] > .5) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (z > chinZMin && Math.abs(x - cx) < .045) chin = Math.min(chin, y); }
  if (chin > 8) for (let i = 0; i < n; i++) if (hw[i] > .5 && p.getZ(i) > T.P.Head.z + .02) chin = Math.min(chin, p.getY(i));
  const eyeY = chin + (top - chin) * .48;
  for (let i = 0; i < n; i++) if (hw[i] > .5 && p.getY(i) > eyeY + .025) xs.push(Math.abs(p.getX(i))); // skull width above ears
  xs.sort((a, b) => a - b);
  const side = xs[Math.floor(xs.length * .94)] || fr.s * L.sideX;
  const sH = (top - chin) / (L.top - L.chin), sW = side / L.sideX, sD = (front - back) / (L.front - L.back);
  const s = Math.max(sW, sD * .92) * 1.045, sy = sH * 1.03;
  const C = new THREE.Vector3(cx, (top + chin) / 2 - (L.top + L.chin) / 2 * sy, (front + back) / 2 - (L.front + L.back) / 2 * s);
  // Measure actual nose tip & lip peak on the Meshy face for accurate beard/mustache placement
  let tipY = eyeY - .035, tipZ = -9;
  for (let i = 0; i < n; i++) if (hw[i] > .5 && Math.abs(p.getX(i) - cx) < .015) {
    const y = p.getY(i), z = p.getZ(i);
    if (y > eyeY - .058 && y < eyeY - .005 && z > tipZ) { tipZ = z; tipY = y; }
  }
  let mouthY = tipY - .026, mouthZ = -9;
  for (let i = 0; i < n; i++) if (hw[i] > .5 && Math.abs(p.getX(i) - cx) < .012) {
    const y = p.getY(i), z = p.getZ(i);
    if (y > tipY - .042 && y < tipY - .018 && z > mouthZ) { mouthZ = z; mouthY = y; }
  }
  const meshyL = Object.assign({}, L, { noseY: (tipY - C.y) / sy, mouthY: (mouthY - C.y) / sy, chin: (chin - C.y) / sy });
  const maps = sdf ? buildMeshyMaps(T, p, hw, sdf, C, s, sy, side, cx, chin) : { meshyR: null, meshyFaceR: null };
  return { C, s, sy, side, top, chin, front, back, meshyR: maps.meshyR, meshyFaceR: maps.meshyFaceR, meshyL };
}
export function buildHead(av, look) {
  const g = /_f\d*$/.test(look.base || '') ? 'f' : 'm';
  if (av.tpl && av.tpl.meshyMap) { // real Meshy AI textured base: keep its own sculpted head / face / ears instead of the generated painted head shell
    const mo = { ...(look.morph || {}) }; const H = headParams(g, mo); const sdf = makeSDF(H); const L = landmarks(H, sdf);
    const earName = Object.keys(EAR_SHAPES)[(look.ears && look.ears.s) | 0] || 'Standard';
    const fr = headFrame(av, g); const fit = meshyHeadFit(av, L, fr, sdf); av.head2 = { H, sdf, L, C: fit.C, s: fit.s, sy: fit.sy, s0: fr.s0, g, earName, meshy: true, meshyR: fit.meshyR, meshyFaceR: fit.meshyFaceR, meshyL: fit.meshyL };
    clearLips(av); return av.head2;
  }
  stripHead(av);
  const mo = { ...(look.morph || {}) }; const H = headParams(g, mo); const sdf = makeSDF(H); const L = landmarks(H, sdf);
  const earName = Object.keys(EAR_SHAPES)[(look.ears && look.ears.s) | 0] || 'Standard';
  const { C, s, s0 } = headFrame(av, g); av.head2 = { H, sdf, L, C, s, s0, g, earName };
  const key = JSON.stringify([g, mo, s, earName]);
  if (!av._headMesh || av._headKey !== key) {
    const geo = buildHeadGeometry(H, sdf); const p = geo.attributes.position, nr = geo.attributes.normal, n = p.count; const aF = new Float32Array(n);
    for (let i = 0; i < n; i++) { const z = p.getZ(i), y = p.getY(i); aF[i] = Math.min(1, Math.max(0, (z - .02) / .04)) * Math.min(1, Math.max(0, (y + .17) / .03)); }
    geo.setAttribute('aF', new THREE.BufferAttribute(aF, 1)); geo.setAttribute('aL', geo.attributes.position.clone()); geo.scale(s, s, s); geo.translate(C.x, C.y, C.z);
    skinTo(av, geo, headWeights(av, C.y, s));
    const ears = [1, -1].map(sd => { const e = buildEarGeometry(sd, L, H, earName); e.scale(s, s, s); e.translate(C.x, C.y, C.z); e.setAttribute('aF', new THREE.BufferAttribute(new Float32Array(e.attributes.position.count), 1)); if (!e.attributes.uv) e.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(e.attributes.position.count * 2), 2)); skinTo(av, e, () => [['Head', 1]]); return e; });
    { // neck tube: from inside the head down into the chest (top -> Head, middle -> neck, bottom -> Spine)
      const P = av.tpl.P; const y0 = C.y - .06 * s, y1 = P.neck.y - .045, r0 = (g === 'f' ? .043 : .05) * s0, r1 = r0 * 1.12; let ng = new THREE.CylinderGeometry(1, 1, 1, 28, 10, true, Math.PI); const np = ng.attributes.position;
      const prof = neckProfile(av), cut = neckCut(av.tpl);
      for (let i = 0; i < np.count; i++) { const t = np.getY(i) + .5; const y = y1 + (y0 - y1) * t; const r = r1 + (r0 - r1) * t; const ux = np.getX(i), uz = np.getZ(i);
        let x = ux * r, z = C.z - .028 * s + uz * r * .92 + (1 - t) * .004; const b = prof(Math.min(y, cut + .004));
        if (b && b.x > .02) { const w = y < cut - .004 ? 1 : 1 - Math.min(1, (y - (cut - .004)) / .035); const cz = (b.zf + b.zb) / 2, rz = (uz > 0 ? b.zf - cz : cz - b.zb); const grow = y < cut - .006 ? -.004 - Math.min(.01, (cut - .006 - y) * .45) : .003; /* v1.9.81: sink the tube deeper below the cut so it can't poke between the faceted body triangles at the neckline (jagged skin flap over the collar) */
          const bx = ux * (b.x + grow), bz = cz + uz * (rz + grow); const ww = w * w * (3 - 2 * w); x = x + (bx - x) * ww; z = z + (bz - z) * ww; }
        np.setXYZ(i, x, y, z); }
      ng.deleteAttribute('uv'); ng.deleteAttribute('normal'); ng = mergeVertices(ng); ng.computeVertexNormals();
      { const pp = ng.attributes.position, aFn = new Float32Array(pp.count); for (let i = 0; i < pp.count; i++) aFn[i] = Math.min(1, Math.max(0, (pp.getY(i) - y1) / (y0 - y1))); ng.setAttribute('aF', new THREE.BufferAttribute(aFn, 1)); }
      skinTo(av, ng, (i, x, y) => { const t = (y - y1) / (y0 - y1); return t > .7 ? [['Head', Math.min(1, (t - .7) / .3)], ['neck', 1 - Math.min(1, (t - .7) / .3)]] : t > .25 ? [['neck', 1]] : [['neck', t / .25], ['Spine', 1 - t / .25]]; });
      ears.push(ng); }
    if (av._headMesh) { av._headMesh.geometry.dispose(); av._headMesh.geometry = geo; av._ears.forEach((m, k) => { m.geometry.dispose(); m.geometry = ears[k]; }); }
    else { av._faceTex = paintFace(faceOpts(look, g, L, H)); const mat = skinMaterial(av.U, av._faceTex); av._headMesh = bindMesh(av, new THREE.SkinnedMesh(geo, mat), 1); const em = skinMaterial(av.U, null), nm = skinMaterial(av.U, null, true); av._ears = ears.map((e, k) => bindMesh(av, new THREE.SkinnedMesh(e, k === 2 ? nm : em), 1)); }
    av._headKey = key;
  }
  const fk = JSON.stringify([look.eyes, look.brows, look.mouth, look.makeup, look.skinx, look.beard && look.beard.id, look.beard && look.beard.c, look.hair && look.hair.c, look.skin, look.nose, look.ears]);
  if (av._faceKey !== fk) { paintFace(faceOpts(look, g, L, H), av._faceTex); av._faceKey = fk; }
  const lk = JSON.stringify([look.mouth, look.makeup && look.makeup.lip, look.makeup && look.makeup.lipCol, g, s]);
  if (av._lipKey !== lk) { mountLips(av, look); av._lipKey = lk; }
  return av.head2;
}

import * as C from '../catalog.js';
import { EYE_SHAPES, BROW_SHAPES, MOUTH_SHAPES } from './facepaint.js';
import { skinTone } from '../shaders.js';
export function faceOpts(look, g, L, H) {
  const f = g === 'f'; const sk = skinTone(look.skin.t, look.skin.u); const skinDark = '#' + sk.clone().multiplyScalar(.55).lerp(new THREE.Color('#3a1a12'), .35).getHexString();
  const en = (C.EYES[look.eyes.s] || C.EYES[0])[0]; const es = EYE_SHAPES[en] || EYE_SHAPES.Almond; const sz = 1 + .3 * (look.eyes.size || 0);
  const bn = (C.BROWS[look.brows.s] || C.BROWS[0])[0]; const bs = BROW_SHAPES[bn] || BROW_SHAPES.Soft;
  const mn = (C.MOUTHS[look.mouth.s] || C.MOUTHS[0])[0]; const ms = MOUTH_SHAPES[mn] || MOUTH_SHAPES.Neutral;
  const hairC = look.hair && look.hair.c || '#2b1a10'; const browCol = look.brows.col || ('#' + new THREE.Color(hairC).multiplyScalar(.9).getHexString());
  const lipBase = '#' + sk.clone().multiply(new THREE.Color('#e0a090')).lerp(new THREE.Color('#9a4a42'), .3).getHexString();
  const mk = look.makeup || {}; const lipCol = mk.lip ? ('#' + new THREE.Color(lipBase).lerp(new THREE.Color(mk.lipCol), [0, .45, .8, .95][mk.lip]).getHexString()) : (look.mouth.col || lipBase);
  return { eyeX: L.eyeX + (look.eyes.space || 0) * .004, eyeY: L.eyeY, browY: L.browY + (look.brows.y || 0) * .004, noseY: L.noseY, mouthY: L.mouthY, noseW: H.noseW,
    w: es[0] * sz, h: es[1] * sz, tilt: es[2] + (look.eyes.tilt || 0) * .15, arch: es[3], flat: es[4], irisK: .9, eyeCol: look.eyes.col || '#4a2c17', lash: Math.max(look.eyes.lash || 0, f ? .5 : 0), liner: mk.liner || 0, shadow: mk.shadow || 0, shadowCol: mk.shadowCol || '#7a4a8a', wing: false,
    bArch: bs[0] + (look.brows.arch || 0) * .4, bTilt: bs[1], bTaper: bs[2], bThick: bs[3] * (1 + .5 * (look.brows.thick || 0)), bLen: bs[4], bSparse: bn === 'Sparse', unibrow: bn === 'Unibrow', browCol,
    mW: ms[0] * (1 + .2 * (look.mouth.width || 0)), mFull: Math.min(1, ms[1] + .3 * (look.mouth.full || 0)), mSmile: ms[2], mOpen: !!ms[3], mSmirk: mn === 'Smirk', lipCol,
    freckles: (look.skinx && look.skinx.freckles) || 0, freckleCol: '#' + sk.clone().multiplyScalar(.6).lerp(new THREE.Color('#6a3a20'), .4).getHexString(), moles: (look.skinx && look.skinx.moles) || 0, blush: mk.blush || 0,
    stubble: look.beard && look.beard.id === 'stubble', stubbleCol: (look.beard && look.beard.c) || hairC, skinDark,
    beardShade: look.beard && ['full', 'boxed', 'lumber', 'strap', 'curtain', 'mutton', 'circle'].includes(look.beard.id) ? 1 : 0,
    slitN: (look.brows && look.brows.slit) || 0, slitSide: (look.brows && look.brows.slitSide) || 0 };
}

// ---------- hair
import { styleOf, buildCap, buildExtras, hairMaterial } from './hair.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export function buildHairMesh(av, look, opt = {}) {
  const h = av.head2; const id = look.hair && look.hair.id || 'bald'; const st0 = styleOf(id); const key = JSON.stringify([id, av._headKey, opt.hatCut || 0, !!opt.hide]);
  const ears = av._ears; if (ears) {
    const hatId = (look.acc && look.acc.hat && look.acc.hat.id) || '';
    const cover = /hijab|helmet|wrap/.test(hatId) || opt.hide || (st0 && st0.ears === false);
    ears[0].visible = ears[1].visible = !cover;
  }
  if (av._hairKey === key) { if (av._hair) av._hair.material = hairMaterial(look.hair.c, look.hair.c2 || look.hair.c, look.hair.hl ?? .35, skinHex(av)); return av._hair; }
  if (av._hair) { av._hair.parent && av._hair.parent.remove(av._hair); av._hair.geometry.dispose(); av._hair = null; }
  av._hairKey = key; if (!st0 || opt.hide) return null;
  let st = st0; if (opt.hatCut) st = Object.assign({}, st0, { mohawk: 0, tufts: 0, top: Math.min(st0.top, .003), front: 0, spikes: 0, round: 0, locks: 0, lockAmp: 0, tips: 0, frontLift: 0, waves: 0, T: Math.min(st0.T, opt.hatCut > 1 ? .004 : .006), curl: Math.min(st0.curl, .001), flat: 0, ridge: 0, mohawkW: 0, ex: (st0.ex || []).filter(e => (e[0] === 'locs' && e[1] > .1 && opt.hatCut < 2) || (['freelocs', 'boxbraids', 'ringlets'].includes(e[0]) && opt.hatCut < 2) || (['gstrands', 'gbeads'].includes(e[0]) && opt.hatCut < 2) || e[0] === 'tendrils' || (e[0] === 'ptail' && e[1].at !== 'high') || e[0] === 'braidbundle' || e[0] === 'sidepony' || (e[0] === 'bun' && e[1] === 'low') || (e[0] === 'pony' && e[1] === 'low') || e[0] === 'braidpony' || e[0] === 'pigtails') });
  const parts = [...buildCap(h, st), ...buildExtras(h, st)];
  const geo = mergeGeometries(parts.map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'aT', 'aH', 'aE'].includes(k)) g.deleteAttribute(k); if (!g.attributes.aE) g.setAttribute('aE', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return g; }), false);
  geo.scale(h.s, h.sy || h.s, h.s); geo.translate(h.C.x, h.C.y, h.C.z);
  const C = h.C, s = h.s; const P = av.tpl.P;
  skinTo(av, geo, (i, x, y) => { const ly = (y - C.y) / s; if (ly > -.16) return [['Head', 1]]; const t = Math.min(1, (-.16 - ly) / .2); return t < .5 ? [['Head', 1 - t], ['neck', t]] : [['Head', 1 - t], ['neck', .5], ['Spine02', t - .5]]; });
  av._hair = bindMesh(av, new THREE.SkinnedMesh(geo, hairMaterial(look.hair.c, look.hair.c2 || look.hair.c, look.hair.hl ?? .35, skinHex(av))), 2);
  return av._hair;
}

// ---------- facial hair
const skinHex = av => '#' + av.U.uSkin.value.getHexString();
import { BEARD_STYLES, STACHE_STYLES, BEARD_ALIAS, STACHE_ALIAS, buildBand, LIP_CUT } from './hair.js';
export function buildFacialHair(av, look) {
  const h = av.head2; const bid = look.beard && look.beard.id || 'none', sid = look.stache && look.stache.id || 'none';
  const bs = BEARD_STYLES[bid] || BEARD_STYLES[BEARD_ALIAS[bid]], ss_ = STACHE_STYLES[sid] || STACHE_STYLES[STACHE_ALIAS[sid]];
  const len = look.beard && look.beard.len != null ? look.beard.len : .4; const key = JSON.stringify([bid, sid, len.toFixed(2), av._headKey]);
  const col0 = (look.beard && look.beard.c) || look.hair.c; const col = col0;
  { const mu = av._headMesh && av._headMesh.material.userData; if (mu) { mu.beard.value.set(bid === 'full' ? 1 : 0, 1, 0, 0); mu.beardCol.value.set(col0).multiplyScalar(.9); } }
  if (av._fhKey === key) { if (av._fh) av._fh.material = beardMaterial(col); return; }
  if (av._fh) { av._fh.parent && av._fh.parent.remove(av._fh); av._fh.geometry.dispose(); av._fh = null; } av._fhKey = key;
  const parts = []; const lipCut = !!(bs && ss_) && bid !== 'full'; // with a mustache, the beard leaves the upper lip so the mustache reads as its own shape
  if (bs) parts.push(buildBand(h, Object.assign({}, bs, { T: bs.T * (.5 + .9 * len) }, lipCut ? { mask: (p, a, L) => bs.mask(p, a, L) && !LIP_CUT(p, L) } : {}))); if (ss_) { const sg = buildBand(h, Object.assign({}, ss_, { fade: .007, T: ss_.T * (.7 + .6 * ((look.stache && look.stache.len) ?? .4)) * (bs ? 1.35 : 1) })); const a = sg.attributes.aH; for (let k = 0; k < a.count; k++) a.setW(k, 6); parts.push(sg); }
  if (!parts.length) return; const geo = parts.length > 1 ? mergeGeometries(parts, false) : parts[0]; geo.scale(h.s, h.sy || h.s, h.s); geo.translate(h.C.x, h.C.y, h.C.z);
  skinTo(av, geo, () => [['Head', 1]]); av._fh = bindMesh(av, new THREE.SkinnedMesh(geo, beardMaterial(col)), 2);
}
// v1.9.28: facial hair is a smooth, solid cartoon shape in the hair colour (the strand/stipple hair shader read as a grainy rash)
const _bm = new Map();
function beardMaterial(col) { if (_bm.has(col)) return _bm.get(col); const m = new THREE.MeshStandardMaterial({ color: col, roughness: .82, metalness: 0 });
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float rimF = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.4); totalEmissiveRadiance += diffuseColor.rgb * (0.1 + rimF * 0.18); }'); };
  m.envMapIntensity = .3; /* green scene light turned grey facial hair teal */ m.customProgramCacheKey = () => 'v2beard1'; _bm.set(col, m); return m; }
// accessory context (bind-space landmarks) from the analytic head, merged over the body context
// Meshy heads: accessories use the landmarks measured on the real mesh (ears / lobes / face surface), with nose
// piercing anchors projected onto that measured face surface.
function meshyHeadCtx(av, base) {
  const T = av.tpl, pos = T.geo.attributes.position, hw0 = T.headW, n = pos.count; const lm = T.lm;
  const grid = new Map(); const key = (x, y) => Math.round(x / .0035) + ',' + Math.round(y / .0035);
  for (let i = 0; i < n; i++) if (hw0[i] > .45) { const k = key(pos.getX(i), pos.getY(i)); const z = pos.getZ(i); if (!(grid.get(k) > z)) grid.set(k, z); }
  const surf = (x, y) => { let best = -9; const cx = Math.round(x / .0035), cy = Math.round(y / .0035); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const v = grid.get((cx + dx) + ',' + (cy + dy)); if (v !== undefined && v > best) best = v; } return best > -9 ? best : lm.front; };

  const eyeY = T.meshyEyeYM || (lm.top - .12);
  // Temple half-width above ears (90th percentile of |x|)
  const txs = [];
  for (let i = 0; i < n; i++) if (hw0[i] > .5) { const y = pos.getY(i), z = pos.getZ(i); if (y > eyeY + .025 && y < eyeY + .065 && z > -.04 && z < .03) txs.push(Math.abs(pos.getX(i))); }
  txs.sort((a, b) => a - b);
  const tw = txs.length ? txs[Math.floor(txs.length * .90)] : lm.hw * .96;

  // Earlobe piercing point = centre of the fleshy earlobe pad (front-to-back middle of the lobe, ~1/4 of the ear
  // height above the lobe bottom), on the outer surface of the pad. (The old point used the outermost |x| of the
  // lower ear, which is the back rim, so studs/hoops sat on the back edge.)
  const earInfo = (sgn) => {
    const ev = [];
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (x * sgn > .096 && z < -.004 && z > -.085 && y < eyeY + .045 && y > eyeY - .075) ev.push([x * sgn, y, z]);
    }
    if (ev.length < 8) return null;
    let yb = Infinity, yt = -Infinity; for (const v of ev) { if (v[1] < yb) yb = v[1]; if (v[1] > yt) yt = v[1]; }
    const pct = (arr, p) => { const q = arr.slice().sort((u, v) => u - v); return q[Math.min(q.length - 1, Math.max(0, Math.floor(q.length * p)))]; };
    const eh = yt - yb;
    const yP = yb + Math.max(.010, Math.min(.017, eh * .24));
    let sl = ev.filter(v => Math.abs(v[1] - yP) < .0032);
    if (sl.length < 3) sl = ev.filter(v => v[1] < yb + .02);
    const zs = sl.map(v => v[2]);
    const zF = pct(zs, .95), zB = pct(zs, .05);
    const zc = zb_(zB, zF);
    const near = sl.filter(v => Math.abs(v[2] - zc) < .004);
    const xo = (near.length ? Math.max(...near.map(v => v[0])) : Math.max(...sl.map(v => v[0])));
    const lobe = new THREE.Vector3(xo * sgn, yP, zc);
    const midSl = ev.filter(v => Math.abs(v[1] - (yb + eh * .55)) < .006);
    const ear = midSl.length ? new THREE.Vector3(pct(midSl.map(v => v[0]), .9) * sgn, yb + eh * .55, pct(midSl.map(v => v[2]), .5)) : new THREE.Vector3(xo * sgn, yb + eh * .55, zc);
    return { lobe, ear, yb, yt, zF, zB };
  };
  const zb_ = (zB, zF) => zB + .70 * (zF - zB);
  const measureEar = (sgn, fallbackLobe, fallbackEar) => { const e = earInfo(sgn); return e ? [e.lobe, e.ear] : [fallbackLobe, fallbackEar]; };
  const [lobeL, earL] = measureEar(1, lm.lobes[0], lm.ears[0]);
  const [lobeR, earR] = measureEar(-1, lm.lobes[1], lm.ears[1]);

  // Exact nose tip: max z in |x| < 0.015, y in [eyeY - 0.058, eyeY - 0.005]
  let tipY = eyeY - .035, tipZ = -9;
  for (let i = 0; i < n; i++) if (hw0[i] > .5 && Math.abs(pos.getX(i)) < .015) {
    const y = pos.getY(i), z = pos.getZ(i);
    if (y > eyeY - .058 && y < eyeY - .005 && z > tipZ) { tipZ = z; tipY = y; }
  }
  // Exact nostril wing (ala) half-width: scan z-profile at y = tipY - 0.004 to find the outer nostril crease
  let ax = .0125;
  { let prevZ = surf(.006, tipY - .004), bestDrop = 0;
    for (let x = .008; x <= .020; x += .0015) {
      const z = .5 * (surf(x, tipY - .004) + surf(-x, tipY - .004));
      const drop = prevZ - z;
      if (drop > bestDrop) { bestDrop = drop; ax = x - .0015; }
      prevZ = z;
    }
    ax = Math.max(.0105, Math.min(.0165, ax));
  }
  // Exact lip peak (mouth height)
  let mouthY = tipY - .022, mouthZ = -9;
  for (let i = 0; i < n; i++) if (hw0[i] > .5 && Math.abs(pos.getX(i)) < .012) {
    const y = pos.getY(i), z = pos.getZ(i);
    if (y > tipY - .046 && y < tipY - .018 && z > mouthZ) { mouthZ = z; mouthY = y; }
  }

  // Side surface of the nose: outermost |x| at (y, z) for the nostril wing (the wing faces sideways, not forward)
  const surfSide = (sd, x, y) => { let best = -9; for (let i = 0; i < n; i++) { if (hw0[i] < .45) continue; const px = pos.getX(i) * sd; if (px < x - .0012) continue; if (Math.abs(pos.getY(i) - y) > .0022) continue; const z = pos.getZ(i); if (z > best) best = z; } return best > -9 ? best : tipZ - .01; };
  const zAt = (x, y) => { let best = -9; for (let i = 0; i < n; i++) { if (hw0[i] < .45) continue; if (Math.abs(Math.abs(pos.getX(i)) - x) > .0022 || Math.abs(pos.getY(i) - y) > .0016 || pos.getZ(i) < 0) continue; if (pos.getZ(i) > best) best = pos.getZ(i); } return best; };
  // nostril wing outer side: where the forward surface turns into the side of the nose, slightly above the tip
  let alaOut = null;
  { const y = tipY + .0015; let prev = zAt(.004, y), bx = .013;
    for (let x = .006; x <= .022; x += .001) { const z = zAt(x, y); if (z > -8 && prev > -8 && prev - z > .0032) { bx = x - .0005; break; } if (z > -8) prev = z; bx = x; }
    bx = Math.max(.0105, Math.min(.0175, bx));
    alaOut = { x: bx * .96, y: tipY + .0055 };
  }
  // subnasale: lowest point of the underside of the nose on the centre line (first local z minimum below the tip)
  let subY = tipY - .016, subZ = tipZ - .018;
  { let prev = zAt(0, tipY), prevY = tipY;
    for (let y = tipY - .001; y > tipY - .026; y -= .001) { const z = zAt(0, y); if (z < -8) continue; if (z > prev + .0002 && prevY < tipY - .006) { subY = prevY; subZ = prev; break; } prev = z; prevY = y; }
  }
  const nrm = (x, y) => { const e = .0035; const dx = (surf(x + e, y) - surf(x - e, y)) / (2 * e), dy = (surf(x, y + e) - surf(x, y - e)) / (2 * e); return new THREE.Vector3(-dx, -dy, 1).normalize(); };
  const at = (x, y, lift) => { const p = new THREE.Vector3(x, y, surf(x, y)); const nn = nrm(x, y); p.addScaledVector(nn, lift); return { p, n: nn }; };
  const nose = { nW: 1, ty: tipY, tz: tipZ, s: 1, ax,
    tip: (lift = 0) => at(0, tipY, lift),
    ala: (sd, lift = 0, dy = 0) => { if (!alaOut) return at(sd * ax, tipY - .0025 + dy, lift); const x = sd * alaOut.x, y = alaOut.y + dy; let zz = surfSide(sd, x, y);
        // front-most rendered skin surface at (x, y), by ray along +z through the skinned head triangles
        const sg = av.skin && av.skin.geometry; if (sg) { const sp = sg.attributes.position, si = sg.index; const cnt = si ? si.count : sp.count; let fz = -9;
          for (let t = 0; t < cnt; t += 3) { const ia = si ? si.getX(t) : t, ib = si ? si.getX(t + 1) : t + 1, ic = si ? si.getX(t + 2) : t + 2;
            const ax = sp.getX(ia), ay = sp.getY(ia), bx = sp.getX(ib), by = sp.getY(ib), cx2 = sp.getX(ic), cy2 = sp.getY(ic);
            const d = (by - cy2) * (ax - cx2) + (cx2 - bx) * (ay - cy2); if (Math.abs(d) < 1e-12) continue;
            const w1 = ((by - cy2) * (x - cx2) + (cx2 - bx) * (y - cy2)) / d, w2 = ((cy2 - ay) * (x - cx2) + (ax - cx2) * (y - cy2)) / d, w3 = 1 - w1 - w2;
            if (w1 < -1e-6 || w2 < -1e-6 || w3 < -1e-6) continue; const z = w1 * sp.getZ(ia) + w2 * sp.getZ(ib) + w3 * sp.getZ(ic); if (z > fz) fz = z; }
          if (fz > -8) zz = fz - .0004; }
        const p = new THREE.Vector3(x, y, zz); const nn = new THREE.Vector3(sd * .82, -.05, .56).normalize(); p.addScaledVector(nn, lift); return { p, n: nn }; },
    sub: (lift = 0) => new THREE.Vector3(0, subY + lift, subZ),
    high: (sd, lift = 0) => at(sd * ax * .78, tipY + .009, lift),
    under: (lift = 0) => at(0, tipY - .009, lift),
    bridge: (lift = 0, dx = 0) => at(dx, eyeY - .006, lift),
    project: (lx, ly, lz, lift = 0) => at(lx, ly, lift), front: (lx, ly, lift = 0) => at(lx, ly, lift) };
  const isFem = av.head2 && av.head2.g === 'f'; const browY = eyeY + (isFem ? .0465 : .0345); const browX = .052;
  // front-most rendered skin surface at (x, y) by ray along +z (skinned head); falls back to the bind-mesh grid
  const skinZ = (x, y) => { const sg = av.skin && av.skin.geometry; if (!sg) return surf(x, y); const sp = sg.attributes.position, si = sg.index; const cnt = si ? si.count : sp.count; let fz = -9;
    for (let t = 0; t < cnt; t += 3) { const ia = si ? si.getX(t) : t, ib = si ? si.getX(t + 1) : t + 1, ic = si ? si.getX(t + 2) : t + 2;
      const ax = sp.getX(ia), ay = sp.getY(ia), bx = sp.getX(ib), by = sp.getY(ib), cx2 = sp.getX(ic), cy2 = sp.getY(ic);
      const d = (by - cy2) * (ax - cx2) + (cx2 - bx) * (ay - cy2); if (Math.abs(d) < 1e-12) continue;
      const w1 = ((by - cy2) * (x - cx2) + (cx2 - bx) * (y - cy2)) / d, w2 = ((cy2 - ay) * (x - cx2) + (ax - cx2) * (y - cy2)) / d, w3 = 1 - w1 - w2;
      if (w1 < -1e-6 || w2 < -1e-6 || w3 < -1e-6) continue; const z = w1 * sp.getZ(ia) + w2 * sp.getZ(ib) + w3 * sp.getZ(ic); if (z > fz) fz = z; }
    return fz > -8 ? fz : surf(x, y); };
  return Object.assign({}, base, { meshy: true, skinZ, eyeY, browY, browX, mouthY, noseY: tipY, subY, subZ, alaOut, hw: tw, faceZ: surf, nose, ears: [earL, earR], lobes: [lobeL, lobeR] });
}
export function headCtx(av, base) {
  if (av.head2 && av.head2.meshy) return meshyHeadCtx(av, base);
  const h = av.head2, L = h.L, C = h.C, s = h.s; const st = styleOf(av.look && av.look.hair ? av.look.hair.id : 'bald'); const hairT = st ? Math.min(.012, st.T + .003) : 0;
  const B = y => C.y + y * s; const hw = L.sideX * s;
  const lm = earLandmarks(L, h.H, h.earName || 'Standard');
  const ear = sd => { const p = lm.ear(sd); return new THREE.Vector3(p.x * s, C.y + p.y * s, C.z + p.z * s); };
  const lobe = sd => { const p = lm.lobe(sd); return new THREE.Vector3(p.x * s, C.y + p.y * s, C.z + p.z * s); };
  const faceZ = (x, y) => C.z + s * L.surfZ(x / s, (y - C.y) / s);
  const crownY = B(.03); const top = B(L.top) + hairT * s;
  // Project a head-local seed onto the analytic surface, then lift along the outward normal (bind space).
  const _n = new THREE.Vector3();
  const project = (lx, ly, lz, lift = 0) => {
    let x = lx, y = ly, z = lz;
    for (let i = 0; i < 24; i++) {
      const d = h.sdf(x, y, z);
      if (Math.abs(d) < 4e-4) break;
      sdfNormal(h.sdf, x, y, z, _n);
      x -= _n.x * d; y -= _n.y * d; z -= _n.z * d;
    }
    sdfNormal(h.sdf, x, y, z, _n);
    return { p: new THREE.Vector3(C.x + x * s + _n.x * lift, C.y + y * s + _n.y * lift, C.z + z * s + _n.z * lift), n: _n.clone() };
  };
  const Hn = h.H, ty = L.noseY + .004 * Hn.noseTip, tz = Hn.D * .97 + .013 + .004 * Hn.noseTip, nW = Hn.noseW;
  const front = (lx, ly, lift = 0) => project(lx, ly, L.surfZ(lx, ly), lift);
  const nose = {
    nW, ty, tz, s,
    tip: (lift = 0) => front(0, ty, lift),
    // Outer ala, slightly below the tip centre so a stud sits on the nostril wall.
    ala: (sd, lift = 0, dy = 0) => front(sd * .0116 * nW, ty - .0022 + dy, lift),
    // High nostril: upper ala, inward of the flare, below the inner eye.
    high: (sd, lift = 0) => front(sd * .0088 * nW, ty + .0115, lift),
    // Underside of the columella (seed just under the tip, slightly back).
    under: (lift = 0) => project(0, ty - .0118, tz - .0025, lift),
    // Upper bridge, just below the eyes, on the narrow ridge.
    bridge: (lift = 0, dx = 0) => front(dx, L.eyeY - .0108, lift),
    project, front,
  };
  return Object.assign({}, base, { hw, hs: s, eyeY: B(L.eyeY), mouthY: B(L.mouthY), noseY: B(L.noseY), zc: C.z + .0 * s, top, chinY: B(L.chin), front: C.z + L.front * s, back: C.z + L.back * s - hairT,
    faceZ, ears: [ear(1), ear(-1)], lobes: [lobe(1), lobe(-1)], earY: B(L.earY), skY: B(L.eyeY), crownY, ry: (top - crownY) + .006, rx: hw * 1.02 + hairT + .006, rz: (h.H.D * s) + hairT + .008, nose });
}

// ---------- face masks (cloth bands on the same surface)
const MASKS2 = {
  surgical: { T: .006, mask: (p, a, L) => Math.abs(a) < 88 && p.y < L.noseY + .012 && p.y > -.16 + Math.abs(p.x) * .3 },
  bandanam: { T: .007, mask: (p, a, L) => Math.abs(a) < 100 && p.y < L.noseY + .01 },
  gaiter: { T: .008, mask: (p, a, L) => Math.abs(a) < 110 && p.y < L.noseY + .004 },
};
const _clothM = new Map();
export function buildMask(av, item) {
  const key = item ? JSON.stringify([item.id, av._headKey]) : 'none'; const st = item && MASKS2[item.id];
  if (av._maskKey !== key) { if (av._mask) { av._mask.parent && av._mask.parent.remove(av._mask); av._mask.geometry.dispose(); av._mask = null; } av._maskKey = key;
    if (st) { const h = av.head2; const geo = buildBand(h, st); geo.scale(h.s, h.sy || h.s, h.s); geo.translate(h.C.x, h.C.y, h.C.z); skinTo(av, geo, () => [['Head', 1]]); av._mask = bindMesh(av, new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ roughness: .9 })), 3); } }
  if (av._mask && item) av._mask.material.color.set(item.c || '#3a5a8a');
}
