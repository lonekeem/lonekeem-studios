// Dress Kenney Car Kit 3.1 (CC0) bodies for After the Quiet.
// Keep Kenney's authored colormap, remap only the body paint, extract real glass,
// swap in visible spoked rims, and add a modest interior after scale is applied.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAR_KINDS, CAR_LEN, mergeWheelParts, prepWheel } from './carKit.js';
import { flushWheelsToFenders } from './wheelFit.js';

export const KENNEY_FILE = {
  sedan: 'sedan', suv: 'suv', 'suv-luxury': 'suv-luxury', 'hatchback-sports': 'hatchback-sports',
  van: 'van', truck: 'truck', police: 'police', taxi: 'taxi', ambulance: 'ambulance',
  boxtruck: 'delivery', semi: 'delivery-flat', military: 'delivery-flat',
};

const LIVERY = new Set(['police', 'taxi', 'ambulance']);

function qdOf(Q) {
  return Q && (Q.name === 'ultra' || Q.qd >= 3) ? 3
    : Q && (Q.name === 'high' || Q.qd >= 2) ? 2
      : Q && (Q.name === 'low' || Q.qd === 0) ? 0 : 1;
}

function mats(Qd) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const glass = (Qd >= 2 && THREE.MeshPhysicalMaterial)
    ? new THREE.MeshPhysicalMaterial({ color: '#1a2832', roughness: .06, metalness: 0, transparent: true, opacity: .34, transmission: .4, thickness: .04, envMapIntensity: 1.2, depthWrite: false })
    : std({ color: '#152028', roughness: .08, metalness: .05, transparent: true, opacity: Qd >= 1 ? .38 : .5, envMapIntensity: 1, depthWrite: false });
  return {
    paint: std({ color: '#7a7f86', metalness: .32, roughness: .4, envMapIntensity: 1.05 }),
    glass,
    head: std({ color: '#e8e6d8', emissive: '#fff3d0', emissiveIntensity: 1.15, roughness: .18, metalness: .2 }),
    tail: std({ color: '#6a1210', emissive: '#ff2218', emissiveIntensity: .9, roughness: .28, metalness: .15 }),
    chrome: std({ color: '#c5cad1', metalness: .88, roughness: .2, envMapIntensity: 1.3 }),
    plastic: std({ color: '#2a2c31', metalness: .15, roughness: .7 }),
    rubber: std({ color: '#161616', metalness: 0, roughness: .92 }),
    rim: std({ color: '#e8edf3', metalness: .78, roughness: .24, envMapIntensity: 1.2 }),
    disc: std({ color: '#4a4c50', metalness: .55, roughness: .45 }),
    canvas: std({ color: '#5a5a3a', metalness: 0, roughness: .88 }),
    seat: std({ color: '#2a2420', metalness: 0, roughness: .85 }),
    dash: std({ color: '#1c1e22', metalness: .1, roughness: .7 }),
  };
}

function texData(tex) {
  const img = tex && (tex.image || tex.source?.data);
  if (!img) return null;
  const w = img.width, h = img.height; if (!w || !h) return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  try { g.drawImage(img, 0, 0); return { data: g.getImageData(0, 0, w, h).data, w, h, img }; } catch (e) { return null; }
}

function sample(td, u, v) {
  const x = Math.max(0, Math.min(td.w - 1, Math.floor(((u % 1) + 1) % 1 * td.w)));
  const y = Math.max(0, Math.min(td.h - 1, Math.floor((1 - (((v % 1) + 1) % 1)) * td.h)));
  const i = (y * td.w + x) * 4;
  return [td.data[i] / 255, td.data[i + 1] / 255, td.data[i + 2] / 255];
}

function lumSat(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  return { lum: 0.2126 * r + 0.7152 * g + 0.0722 * b, sat: max < 1e-4 ? 0 : (max - min) / max };
}

function isGlass(r, g, b, relY, relZ, ny) {
  const { lum, sat } = lumSat(r, g, b);
  // Tight window band only. The old lum<0.2 trim rule pulled dark body panels out and punched holes.
  if (relY < .58 || relY > .84 || relZ < .22 || relZ > .82) return false;
  if (ny > .35) return false; // roof / hood
  if (sat < .16 && lum > .28 && lum < .82) return true;
  return false;
}

// Keep colormap on the body; extract only window triangles so glass can be a real material.
function extractGlass(mesh, td) {
  const srcGeo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const pos = srcGeo.attributes.position, uv = srcGeo.attributes.uv;
  if (!uv || !td) return { body: srcGeo, glass: null };
  srcGeo.computeBoundingBox();
  const bb = srcGeo.boundingBox;
  const L = Math.max(.01, bb.max.z - bb.min.z), H = Math.max(.01, bb.max.y - bb.min.y);
  const bodyIdx = [], glassIdx = [], paintIdx = [];
  // Dominant paint from a first pass
  const paintSamples = [];
  for (let i = 0; i < pos.count; i += 3) {
    const ua = (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3;
    const va = (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3;
    const [r, g, b] = sample(td, ua, va);
    const { lum, sat } = lumSat(r, g, b);
    if (sat > .22 && lum > .16 && lum < .9) paintSamples.push([r, g, b]);
  }
  let pCol = [0.8, 0.35, 0.2];
  if (paintSamples.length) {
    // mean of the largest coarse bucket
    const buckets = new Map();
    for (const [r, g, b] of paintSamples) {
      const k = `${Math.round(r*8)}_${Math.round(g*8)}_${Math.round(b*8)}`;
      const rec = buckets.get(k) || { n: 0, r: 0, g: 0, b: 0 };
      rec.n++; rec.r += r; rec.g += g; rec.b += b; buckets.set(k, rec);
    }
    const ranked = [...buckets.values()].sort((a,b)=>b.n-a.n);
    pCol = [ranked[0].r/ranked[0].n, ranked[0].g/ranked[0].n, ranked[0].b/ranked[0].n];
    // Second body color (e.g. delivery-flat orange hood) if it's a sizable cluster
    if (ranked.length > 1 && ranked[1].n > ranked[0].n * .25) {
      pCol = [pCol, [ranked[1].r/ranked[1].n, ranked[1].g/ranked[1].n, ranked[1].b/ranked[1].n]];
    }
  }
  for (let i = 0; i < pos.count; i += 3) {
    const ua = (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3;
    const va = (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3;
    const [r, g, b] = sample(td, ua, va);
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const nrm = srcGeo.attributes.normal;
    const ny = nrm ? (nrm.getY(i) + nrm.getY(i + 1) + nrm.getY(i + 2)) / 3 : 0;
    const relY = (y - bb.min.y) / H, relZ = (z - bb.min.z) / L;
    if (isGlass(r, g, b, relY, relZ, ny)) glassIdx.push(i, i + 1, i + 2);
    else {
      const { lum, sat } = lumSat(r, g, b);
      const lamp = (r > .6 && g > .45 && b < .35) || (r > .55 && g < .35 && b < .3);
      const cols = Array.isArray(pCol[0]) ? pCol : [pCol];
      const d = Math.min(...cols.map(c => Math.hypot(r - c[0], g - c[1], b - c[2])));
      const bodyish = !lamp && sat > .16 && lum > .14 && lum < .9 && d < .24;
      (bodyish ? paintIdx : bodyIdx).push(i, i + 1, i + 2);
    }
  }
  const make = (idx) => {
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry();
    const copy = (attr, sz) => {
      const src = srcGeo.attributes[attr]; if (!src) return;
      const a = new Float32Array(idx.length * sz);
      for (let i = 0; i < idx.length; i++) for (let c = 0; c < sz; c++) a[i * sz + c] = src.getComponent(idx[i], c);
      g.setAttribute(attr, new THREE.BufferAttribute(a, sz));
    };
    copy('position', 3); copy('normal', 3); copy('uv', 2);
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  };
  return { body: make(bodyIdx) || srcGeo, glass: make(glassIdx), paint: make(paintIdx), paintCol: pCol };
}

function dominantPaint(mesh, td) {
  if (!td || !mesh.geometry?.attributes?.uv) return new THREE.Color('#cc7744');
  const uv = mesh.geometry.attributes.uv, pos = mesh.geometry.attributes.position;
  const counts = new Map();
  const n = Math.min(uv.count, 4000);
  const step = Math.max(1, Math.floor(uv.count / n));
  mesh.geometry.computeBoundingBox?.();
  const bb = mesh.geometry.boundingBox;
  const H = bb ? Math.max(.01, bb.max.y - bb.min.y) : 1;
  for (let i = 0; i < uv.count; i += step) {
    const [r, g, b] = sample(td, uv.getX(i), uv.getY(i));
    const { lum, sat } = lumSat(r, g, b);
    const y = pos ? pos.getY(i) : 0;
    const relY = bb ? (y - bb.min.y) / H : .5;
    if (sat < .22 || lum < .18 || lum > .9) continue;
    if (relY < .2) continue;
    const key = `${Math.round(r * 12)}_${Math.round(g * 12)}_${Math.round(b * 12)}`;
    const rec = counts.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    rec.n++; rec.r += r; rec.g += g; rec.b += b;
    counts.set(key, rec);
  }
  let best = null;
  for (const rec of counts.values()) if (!best || rec.n > best.n) best = rec;
  if (!best) return new THREE.Color('#cc7744');
  return new THREE.Color(best.r / best.n, best.g / best.n, best.b / best.n);
}

const _tintCache = new Map();
function asColor(c) {
  if (c && c.isColor) return c;
  return new THREE.Color(c || '#cc7744');
}
function tintedMap(td, baseCol, tintCol) {
  if (!td?.img) return null;
  baseCol = asColor(baseCol); tintCol = asColor(tintCol);
  const key = `${tintCol.getHexString()}_${baseCol.getHexString()}`;
  if (_tintCache.has(key)) return _tintCache.get(key);
  const c = document.createElement('canvas'); c.width = td.w; c.height = td.h;
  const g = c.getContext('2d'); g.drawImage(td.img, 0, 0);
  const im = g.getImageData(0, 0, td.w, td.h), d = im.data;
  const br = baseCol.r, bg = baseCol.g, bb = baseCol.b;
  const tr = tintCol.r, tg = tintCol.g, tb = tintCol.b;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, gv = d[i + 1] / 255, b = d[i + 2] / 255;
    const { lum, sat } = lumSat(r, gv, b);
    if (sat < .18 || lum < .15 || lum > .92) continue;
    const dist = Math.hypot(r - br, gv - bg, b - bb);
    if (dist > .28) continue;
    const k = Math.max(0, 1 - dist / .28);
    d[i] = Math.round((r * (1 - k) + (tr + (r - br) * .45) * k) * 255);
    d[i + 1] = Math.round((gv * (1 - k) + (tg + (gv - bg) * .45) * k) * 255);
    d[i + 2] = Math.round((b * (1 - k) + (tb + (b - bb) * .45) * k) * 255);
  }
  g.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false; // already sampled like the GLB
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  _tintCache.set(key, tex);
  return tex;
}

function addMesh(g, geo, mat, name, mark) {
  if (!geo) return null;
  const m = new THREE.Mesh(geo, mat);
  m.name = name || '';
  m.castShadow = m.receiveShadow = true;
  if (mark) Object.assign(m.userData, mark);
  g.add(m);
  return m;
}

// Visible 5-spoke alloy: chrome spokes sit on the outer face, not buried in a well.
export function makeSpokeWheel(r, w, Qd, M) {
  const segs = Qd >= 2 ? 24 : Qd >= 1 ? 18 : 12;
  const g = new THREE.Group();
  M = M || mats(Qd);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, segs, 1, true), M.rubber);
  wall.rotation.z = Math.PI / 2; wall.name = 'tire'; wall.castShadow = true; g.add(wall);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(r * .72, r * .72, w * .86, segs, 1, true), M.rubber);
  inner.rotation.z = Math.PI / 2; g.add(inner);
  const tube = Math.min(w * .26, r * .16);
  const tread = new THREE.Mesh(new THREE.TorusGeometry(r - tube * .15, tube, 8, segs), M.rubber);
  tread.rotation.y = Math.PI / 2; g.add(tread);
  const nSpoke = 5;
  const spokeG = new THREE.BoxGeometry(w * .09, r * .14, r * .52);
  spokeG.translate(0, 0, r * .28);
  for (const s of [-1, 1]) {
    const lip = new THREE.Mesh(new THREE.RingGeometry(r * .5, r * .78, segs), M.chrome);
    lip.rotation.y = s * Math.PI / 2; lip.position.x = s * (w * .5 + .004); lip.name = s === 1 ? 'rim' : ''; g.add(lip);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(r * .2, 16), M.chrome);
    cap.rotation.y = s * Math.PI / 2; cap.position.x = s * (w * .5 + .008); g.add(cap);
    if (Qd >= 1) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(r * .48, 16), M.disc);
      disc.rotation.y = s * Math.PI / 2; disc.position.x = s * (w * .2); g.add(disc);
    }
    for (let i = 0; i < nSpoke; i++) {
      const sp = new THREE.Mesh(spokeG, M.rim);
      sp.position.x = s * (w * .5 + .002);
      sp.rotation.x = i * Math.PI * 2 / nSpoke;
      g.add(sp);
    }
  }
  g.userData.proc = 1;
  prepWheel(g, r);
  return mergeWheelParts(g);
}

function replaceWheels(root, Qd, M) {
  const wheels = [];
  root.traverse(o => { if (o.isMesh && /^wheel-/.test(o.name || '')) wheels.push(o); });
  for (const w of wheels) {
    if (w.name === 'wheel-back' || w.name === 'spare') { w.name = 'spare'; continue; }
    w.geometry.computeBoundingBox();
    const size = w.geometry.boundingBox.getSize(new THREE.Vector3());
    const r = Math.max(size.y, size.z) / 2;
    const width = Math.min(size.x, size.y, size.z) || .28;
    const nw = makeSpokeWheel(r * .98, Math.max(.22, width * .85), Qd, M);
    nw.name = w.name;
    nw.position.copy(w.position);
    nw.rotation.copy(w.rotation);
    // rotation.copy also copies Euler order; keep YXZ so spin+steer do not tilt the axle
    prepWheel(nw, r * .98);
    w.parent.add(nw);
    w.parent.remove(w);
  }
}

function addInterior(root, bb, Qd, M, hoodFrac) {
  if (Qd < 1) return;
  const g = new THREE.Group(); g.name = 'interior';
  const W = bb.max.x - bb.min.x, H = bb.max.y - bb.min.y, L = bb.max.z - bb.min.z;
  const y0 = bb.min.y + H * .28;
  const cabZ1 = bb.max.z - L * (hoodFrac || .3);
  const cabZ0 = bb.min.z + L * .2;
  const cabL = Math.max(.55, cabZ1 - cabZ0);
  const cabW = W * .62;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(cabW, .03, cabL), M.dash);
  floor.position.set(0, y0, (cabZ0 + cabZ1) / 2); g.add(floor);
  const seat = (x, z) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(cabW * .36, H * .12, cabL * .22), M.seat);
    s.position.set(x, y0 + H * .08, z); g.add(s);
    const back = new THREE.Mesh(new THREE.BoxGeometry(cabW * .36, H * .16, .05), M.seat);
    back.position.set(x, y0 + H * .18, z - cabL * .1); g.add(back);
  };
  const zSeat = cabZ1 - cabL * .28;
  seat(cabW * .22, zSeat); seat(-cabW * .22, zSeat);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(cabW * .9, H * .08, cabL * .16), M.dash);
  dash.position.set(0, y0 + H * .12, cabZ1 - cabL * .1); g.add(dash);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(H * .055, H * .01, 6, 14), M.plastic);
  wheel.position.set(cabW * .22, y0 + H * .16, cabZ1 - cabL * .16);
  wheel.rotation.x = Math.PI / 2.3; g.add(wheel);
  root.add(g);
}

function addCanvasCover(root, bb, M, Qd) {
  // Hooped canvas over the rear deck of delivery-flat
  const L = bb.max.z - bb.min.z, H = bb.max.y - bb.min.y, W = bb.max.x - bb.min.x;
  const z0 = bb.min.z + L * .04;
  const z1 = bb.min.z + L * .48;
  const y0 = bb.min.y + H * .38;
  const y1 = bb.max.y + H * .06;
  const hw = W * .42;
  const depth = z1 - z0;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, y0);
  shape.lineTo(-hw, y0 + (y1 - y0) * .45);
  shape.quadraticCurveTo(-hw * .15, y1, 0, y1);
  shape.quadraticCurveTo(hw * .15, y1, hw, y0 + (y1 - y0) * .45);
  shape.lineTo(hw, y0);
  const ext = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1, curveSegments: 8 });
  ext.translate(0, 0, z0);
  const cover = new THREE.Mesh(ext, M.canvas);
  cover.name = 'canvas'; cover.castShadow = true; root.add(cover);
  const hoopG = new THREE.TorusGeometry(hw * .95, .02, 6, 16, Math.PI);
  for (let i = 0; i < 3; i++) {
    const h = new THREE.Mesh(hoopG, M.plastic);
    h.rotation.z = 0; h.rotation.y = Math.PI / 2;
    h.position.set(0, y0, z0 + depth * (i + .5) / 3);
    root.add(h);
  }
  const spare = makeSpokeWheel(.26, .14, Qd, M);
  spare.name = 'spare'; spare.rotation.y = Math.PI / 2;
  spare.position.set(hw + .04, y0 + .12, z0 + .08);
  root.add(spare);
}

function rbox(w, h, d, r) {
  const s = new THREE.Shape();
  const hw = w / 2, hh = h / 2, rr = Math.min(r, hw * .4, hh * .4);
  s.moveTo(-hw + rr, -hh); s.lineTo(hw - rr, -hh); s.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  s.lineTo(hw, hh - rr); s.quadraticCurveTo(hw, hh, hw - rr, hh);
  s.lineTo(-hw + rr, hh); s.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  s.lineTo(-hw, -hh + rr); s.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: r * .5, bevelSize: r * .4, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -d / 2);
  g.computeVertexNormals();
  return g;
}

function addTrailer(root, tractorBB, M, Qd, targetLen) {
  const cabLen = tractorBB.max.z - tractorBB.min.z;
  const gap = .2;
  const trailLen = Math.max(3.2, targetLen - cabLen - gap);
  const y0 = tractorBB.min.y + .38;
  const h = 1.5, w = 1.38;
  const zMid = tractorBB.min.z - gap - trailLen / 2;
  const cargoMat = new THREE.MeshStandardMaterial({ color: M.paint.color.clone().multiplyScalar(.95), metalness: .28, roughness: .45, envMapIntensity: 1.05 });
  const cargo = new THREE.Mesh(rbox(w, h, trailLen, .07), cargoMat);
  cargo.name = 'trailer'; cargo.userData.paint = 1; cargo.userData.solid = 1;
  cargo.position.set(0, y0 + h / 2, zMid);
  cargo.castShadow = true; root.add(cargo);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w * .7, .1, trailLen * .95), M.plastic);
  frame.position.set(0, y0 - .02, zMid); root.add(frame);
  const wr = .3, ww = .24;
  for (const z of [zMid - trailLen * .28, zMid - trailLen * .12]) {
    for (const s of [-1, 1]) {
      const wh = makeSpokeWheel(wr, ww, Qd, M);
      wh.name = s > 0 ? 'wheel-back-left' : 'wheel-back-right';
      wh.position.set(s * (w * .52), wr, z);
      root.add(wh);
    }
  }
  const fifth = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .06, 12), M.chrome);
  fifth.position.set(0, y0 - .02, tractorBB.min.z - gap * .4); root.add(fifth);
}

function bodyMaterial(orig, td, livery, tint) {
  const mat = (orig && orig.clone) ? orig.clone() : new THREE.MeshStandardMaterial({ color: '#fff' });
  mat.metalness = .22; mat.roughness = .48; mat.side = THREE.FrontSide; mat.envMapIntensity = 1.05;
  if (!livery && td && tint) {
    const base = dominantPaint({ geometry: { attributes: { uv: null } } }, td);
    // dominantPaint needs the mesh; caller should pass base in. Fallback: leave map, multiply color slightly.
    if (orig && orig.map) {
      // tint applied later once we know the mesh
    }
  }
  return mat;
}


function applyPaintTint(mat, baseCol, tintCol) {
  baseCol = asColor(baseCol); tintCol = asColor(tintCol);
  mat.userData.paintBase = baseCol;
  mat.userData.paintTint = tintCol;
  if (!mat.userData._tintHooked) {
    mat.userData._tintHooked = 1;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTint = { value: mat.userData.paintTint };
      shader.uniforms.uBase = { value: mat.userData.paintBase };
      shader.fragmentShader = 'uniform vec3 uTint,uBase;\n' + shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float sat = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float d = distance(diffuseColor.rgb, uBase);
        // Remap the body paint cell (and close variants) to the game tint; leave lights, trim, glass.
        if (sat > 0.16 && lum > 0.12 && lum < 0.9 && (d < 0.34 || sat > 0.35 && lum > 0.2 && lum < 0.8)) {
          vec3 var = diffuseColor.rgb - uBase;
          float k = 1.0 - smoothstep(0.18, 0.38, d);
          if (sat > 0.35 && d >= 0.34) k = 0.85; // other body colors (two-tone cabs)
          // Keep yellow/red lamp colors
          bool lamp = (diffuseColor.r > 0.6 && diffuseColor.g > 0.45 && diffuseColor.b < 0.35) || (diffuseColor.r > 0.55 && diffuseColor.g < 0.35 && diffuseColor.b < 0.3);
          if (!lamp) diffuseColor.rgb = mix(diffuseColor.rgb, uTint + var * 0.35, k);
        }`
      );
    };
    mat.customProgramCacheKey = () => 'kenney-paint-tint';
    mat.needsUpdate = true;
  } else {
    mat.userData.paintTint.copy(tintCol);
    mat.userData.paintBase.copy(baseCol);
  }
}

function dressBodyMesh(mesh, td, kind, M, Qd, bodyRoot) {
  const livery = LIVERY.has(kind);
  const split = extractGlass(mesh, td);
  const orig = mesh.material;
  if (livery) {
    const bodyMat = orig.clone();
    bodyMat.metalness = .2; bodyMat.roughness = .5;
    const rest = split.body;
    addMesh(bodyRoot, rest, bodyMat, 'livery', { livery: 1 });
    if (split.paint) addMesh(bodyRoot, split.paint, bodyMat, 'livery', { livery: 1 });
  } else {
    const restMat = orig.clone();
    restMat.metalness = .22; restMat.roughness = .5;
    if (split.body) addMesh(bodyRoot, split.body, restMat, 'trim');
    if (split.paint) {
      const pm = M.paint.clone();
      addMesh(bodyRoot, split.paint, pm, 'body', { paint: 1 });
    }
  }
  if (split.glass) addMesh(bodyRoot, split.glass, M.glass, 'glass', { glass: 1 });
}

function applyMeshTransform(dst, src) {
  src.updateWorldMatrix(true, false);
  dst.position.copy(src.position);
  dst.quaternion.copy(src.quaternion);
  dst.scale.copy(src.scale);
}

function dressOne(kind, src, td, Q, defaultTint) {
  const Qd = qdOf(Q);
  const M = mats(Qd);
  if (defaultTint) M.paint.color = new THREE.Color(defaultTint).lerp(new THREE.Color('#ffffff'), .08).multiplyScalar(1.04);
  const root = new THREE.Group();
  root.name = 'car-' + kind;
  const visual = new THREE.Group();
  visual.name = 'visual';

  const wheelsHold = [];
  src.updateMatrixWorld(true);
  src.traverse(o => {
    if (!o.isMesh) return;
    if (/^wheel-/.test(o.name || '')) { wheelsHold.push(o); return; }
    const baked = o.clone();
    baked.geometry = o.geometry.clone();
    baked.geometry.applyMatrix4(o.matrixWorld);
    baked.position.set(0, 0, 0); baked.rotation.set(0, 0, 0); baked.scale.set(1, 1, 1);
    baked.updateMatrix();
    dressBodyMesh(baked, td, kind, M, Qd, visual);
  });
  for (const w of wheelsHold) {
    const cl = new THREE.Mesh(w.geometry, w.material);
    cl.name = w.name; cl.position.copy(w.position); cl.rotation.copy(w.rotation); cl.scale.copy(w.scale);
    visual.add(cl);
  }
  replaceWheels(visual, Qd, M);

  // Scale the Kenney visual uniformly so length matches CAR_LEN (tractor only for semi)
  visual.updateMatrixWorld(true);
  let bb = new THREE.Box3().setFromObject(visual);
  const rawL = Math.max(.5, bb.max.z - bb.min.z);
  const target = kind === 'semi' ? 4.55 : (CAR_LEN[kind] || 4.55);
  visual.scale.setScalar(target / rawL);
  root.add(visual);
  root.updateMatrixWorld(true);
  bb = new THREE.Box3().setFromObject(visual);

  if (kind === 'semi') addTrailer(root, bb, M, Qd, CAR_LEN.semi);
  if (kind === 'military') addCanvasCover(root, bb, M, Qd);

  const hoodFrac = (kind === 'boxtruck' || kind === 'semi' || kind === 'military') ? .48
    : (kind === 'van' || kind === 'ambulance') ? .22 : .3;
  addInterior(root, bb, Qd, M, hoodFrac);

  root.updateMatrixWorld(true);
  bb = new THREE.Box3().setFromObject(root);
  if (bb.min.y !== 0) root.position.y -= bb.min.y;
  root.updateMatrixWorld(true);
  bb = new THREE.Box3().setFromObject(root);

  if (!root.getObjectByName('headLenses')) {
    const hz = bb.max.z - .03, hy = bb.min.y + (bb.max.y - bb.min.y) * .34, hx = Math.min(.52, (bb.max.x - bb.min.x) * .3);
    const hg = mergeGeometries([-hx, hx].map(x => new THREE.BoxGeometry(.26, .11, .04).translate(x, hy, hz)));
    addMesh(root, hg, M.head, 'headLenses', { lt: 1 });
  }
  if (!root.getObjectByName('tailLenses')) {
    const tz = bb.min.z + .03, ty = bb.min.y + (bb.max.y - bb.min.y) * .36, tx = Math.min(.52, (bb.max.x - bb.min.x) * .3);
    const tg = mergeGeometries([-tx, tx].map(x => new THREE.BoxGeometry(.28, .1, .04).translate(x, ty, tz)));
    addMesh(root, tg, M.tail, 'tailLenses', { lt: 1 });
  }

  flushWheelsToFenders(root);
  root.updateMatrixWorld(true);
  bb = new THREE.Box3().setFromObject(root);
  root.userData.proc = 1;
  root.userData.kenney = 1;
  root.userData.L = bb.max.z - bb.min.z;
  root.userData.paintBase = true;
  return root;
}

export async function buildKenneyCarModels(Q = { name: 'med' }, base = './') {
  const loader = new GLTFLoader();
  const files = [...new Set(Object.values(KENNEY_FILE))];
  const scenes = {};
  let td = null;
  await Promise.all(files.map(f => loader.loadAsync(base + 'models/cars/' + f + '.glb').then(g => {
    scenes[f] = g.scene;
    if (!td) {
      g.scene.traverse(o => {
        if (td || !o.isMesh || !o.material) return;
        const map = o.material.map || (Array.isArray(o.material) && o.material[0]?.map);
        if (map) td = texData(map);
      });
    }
  })));
  if (!td) {
    try {
      const tex = await new THREE.TextureLoader().loadAsync(base + 'models/cars/Textures/colormap.png');
      td = texData(tex);
    } catch (e) { console.warn('kenney colormap', e); }
  }
  const out = {};
  for (const kind of CAR_KINDS) {
    const src = scenes[KENNEY_FILE[kind]];
    if (!src) continue;
    // Prototype uses a neutral mid paint; instances retint via buildKenneyCar / cars.js
    out[kind] = dressOne(kind, src.clone(true), td, Q, LIVERY.has(kind) ? null : '#8a8e94');
  }
  // v1.9.233: the colormap pixels live HERE, never in userData. three's Object3D.copy deep-copies userData with JSON, so a
  // 1M-entry Uint8ClampedArray on every car prototype became a ~13 MB JSON round trip and a huge plain object on EVERY parked car
  // clone (~300 MB of JS heap in the online town and the main reason iPhones ran out of memory).
  buildKenneyCar._cache = out; buildKenneyCar._td = td;
  return out;
}

export function buildKenneyCar(kind, Q, { tint } = {}) {
  const src = buildKenneyCar._cache && buildKenneyCar._cache[kind];
  if (!src) return null;
  const m = src.clone(true);
  if (tint && !LIVERY.has(kind)) {
    const tintCol = new THREE.Color(tint).lerp(new THREE.Color('#ffffff'), .08).multiplyScalar(1.04);
    m.traverse(o => {
      if (!o.isMesh || !o.material) return;
      if (!(o.userData.paint || o.name === 'body' || o.userData.solid)) return;
      const mm = o.material.clone();
      mm.color.copy(tintCol);
      if (mm.map && (o.userData.paint || o.userData.solid)) mm.map = null;
      o.material = mm;
    });
  }
  return m;
}

export async function preloadKenney(Q, base) {
  if (!buildKenneyCar._cache) await buildKenneyCarModels(Q, base);
  return buildKenneyCar._cache;
}

export { CAR_KINDS };
