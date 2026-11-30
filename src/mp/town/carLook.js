// Safer, isolated car visuals. All entry points are try/catch so a failure
// can never blank the game. Does not hook characters, weapons, or the world.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const TEX_URL = k => BASE + 'tex/cars/' + k + '.jpg';
const KEYS = ['paint', 'dirt', 'rust', 'tire', 'glass', 'metal'];
const _tex = {};
let _preload = null;

function detailOf(Q) {
  const n = (Q && Q.name) || 'med';
  return n === 'ultra' ? 3 : n === 'high' ? 2 : n === 'med' ? 1 : 0;
}

function loadOne(name) {
  if (_tex[name] !== undefined) return Promise.resolve(_tex[name]);
  return new Promise(res => {
    try {
      const l = new THREE.TextureLoader();
      l.load(TEX_URL(name), t => {
        try {
          t.colorSpace = THREE.SRGBColorSpace;
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = 4;
          t.generateMipmaps = true;
          t.minFilter = THREE.LinearMipmapLinearFilter;
        } catch (e) { /* ignore */ }
        _tex[name] = t;
        res(t);
      }, undefined, () => { _tex[name] = null; res(null); });
    } catch (e) { _tex[name] = null; res(null); }
  });
}

export function preloadCarTex() {
  if (_preload) return _preload;
  _preload = Promise.all(KEYS.map(loadOne)).catch(() => KEYS.map(() => null));
  return _preload;
}

function tex(name) { return _tex[name] || null; }

function mergeSafe(geos) {
  if (!geos || !geos.length) return null;
  try {
    const g = mergeGeometries(geos.filter(Boolean));
    geos.forEach(x => { try { x.dispose(); } catch (e) { /* ignore */ } });
    return g || null;
  } catch (e) {
    geos.forEach(x => { try { x.dispose(); } catch (err) { /* ignore */ } });
    return null;
  }
}

const _mat = {};
function shared(key, make) {
  if (_mat[key]) return _mat[key];
  try { return (_mat[key] = make()); } catch (e) { return null; }
}

function paintMat(tint, Q, noTint) {
  const d = detailOf(Q);
  const key = 'p|' + (noTint ? 'livery' : (tint || '#888')) + '|' + d + '|' + (tex('paint') ? 1 : 0) + (tex('dirt') && d >= 1 ? 'd' : '');
  return shared(key, () => {
    const usePhys = d >= 3 && typeof THREE.MeshPhysicalMaterial === 'function';
    const mm = usePhys ? new THREE.MeshPhysicalMaterial() : new THREE.MeshStandardMaterial();
    const c = new THREE.Color(tint || '#888').lerp(new THREE.Color('#ffffff'), .1).multiplyScalar(1.04);
    if (!noTint) mm.color.copy(c);
    else mm.color.set('#ffffff');
    const paint = tex('paint');
    if (paint) { mm.map = paint; if (!noTint) mm.color.multiplyScalar(1.15); }
    const dirt = d >= 1 ? tex('dirt') : null;
    if (dirt) { mm.roughnessMap = dirt; mm.aoMap = dirt; }
    mm.metalness = d >= 2 ? .28 : .18;
    mm.roughness = d >= 2 ? .38 : .5;
    mm.envMapIntensity = d >= 2 ? 1.15 : .85;
    if (usePhys) {
      try { mm.clearcoat = .55; mm.clearcoatRoughness = .28; } catch (e) { /* ignore */ }
    }
    return mm;
  });
}

function wheelMat(Q) {
  const d = detailOf(Q);
  const key = 'w|' + d + '|' + (tex('tire') ? 1 : 0);
  return shared(key, () => {
    const mm = new THREE.MeshStandardMaterial({ color: '#1a1a1a', metalness: .08, roughness: .82 });
    const t = tex('tire');
    if (t) { mm.map = t; mm.color.set('#2a2a2a'); }
    return mm;
  });
}

function glassMat(Q) {
  const d = detailOf(Q);
  const key = 'g|' + d + '|' + (tex('glass') ? 1 : 0);
  return shared(key, () => {
    const mm = new THREE.MeshStandardMaterial({
      color: '#8fb4c8', metalness: .2, roughness: .08, transparent: true, opacity: d >= 2 ? .42 : .5,
      envMapIntensity: 1.3, depthWrite: false, side: THREE.DoubleSide,
    });
    const t = tex('glass');
    if (t) mm.map = t;
    return mm;
  });
}

function chromeMat(Q) {
  const d = detailOf(Q);
  const key = 'c|' + d + '|' + (tex('metal') ? 1 : 0);
  return shared(key, () => {
    const mm = new THREE.MeshStandardMaterial({ color: '#c5c8cc', metalness: .85, roughness: .22, envMapIntensity: 1.2 });
    const t = tex('metal');
    if (t) mm.map = t;
    return mm;
  });
}

function blackMat() {
  return shared('blk', () => new THREE.MeshStandardMaterial({ color: '#141414', metalness: .15, roughness: .7 }));
}

function applyBodyMats(car, Q) {
  if (!car || !car.m) return;
  const tint = car.spec && car.spec.tint;
  const noTint = !!(car.spec && car.spec.noTint);
  const body = paintMat(tint, Q, noTint);
  const wheel = wheelMat(Q);
  if (!body && !wheel) return;
  const proc = !!(car.m.userData && car.m.userData.proc);
  car.m.traverse(o => {
    if (!o.isMesh) return;
    try {
      const n = o.name || '';
      const isWheel = /wheel|tire/i.test(n);
      if (proc && !isWheel && !/^body$/i.test(n)) return;
      const mat = isWheel ? wheel : body;
      if (mat) o.material = mat;
    } catch (e) { /* keep original */ }
  });
}

function addWindows(car, Q, bb) {
  if (detailOf(Q) < 1) return;
  const glass = glassMat(Q); if (!glass) return;
  const w = (bb.max.x - bb.min.x), h = (bb.max.y - bb.min.y), l = (bb.max.z - bb.min.z);
  if (w < .4 || h < .4 || l < 1) return;
  const geos = [];
  const cabinY = bb.min.y + h * .62, cabinH = h * .28, cabinL = l * .42, zc = (bb.max.z + bb.min.z) / 2 + l * .04;
  // side windows
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(cabinL, cabinH);
    g.rotateY(s * Math.PI / 2);
    g.translate(s * (bb.max.x * .98), cabinY, zc);
    geos.push(g);
  }
  // windshield + rear
  const wind = new THREE.PlaneGeometry(w * .72, cabinH * .9);
  wind.rotateX(-.35);
  wind.translate(0, cabinY + .02, bb.max.z - l * .18);
  geos.push(wind);
  const rear = new THREE.PlaneGeometry(w * .68, cabinH * .8);
  rear.rotateY(Math.PI);
  rear.rotateX(.15);
  rear.translate(0, cabinY, bb.min.z + l * .16);
  geos.push(rear);
  const mg = mergeSafe(geos);
  if (!mg) return;
  const m = new THREE.Mesh(mg, glass);
  m.name = 'carGlass';
  m.renderOrder = 2;
  m.castShadow = false;
  m.receiveShadow = false;
  m.userData.carLook = 1;
  car.g.add(m);
}

function addTrim(car, Q, bb) {
  if (detailOf(Q) < 2) return;
  const ch = chromeMat(Q), blk = blackMat();
  if (!ch || !blk) return;
  const w = (bb.max.x - bb.min.x), h = (bb.max.y - bb.min.y), l = (bb.max.z - bb.min.z);
  const hw = w / 2, hy = bb.min.y + h * .55;
  const chromeG = [], blackG = [];
  // door handles
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(.05, .04, .16);
    g.translate(s * (hw + .02), hy, l * .08);
    chromeG.push(g);
  }
  // side mirrors
  for (const s of [-1, 1]) {
    const arm = new THREE.BoxGeometry(.08, .03, .03);
    arm.translate(s * (hw + .06), hy + h * .12, bb.max.z - l * .28);
    chromeG.push(arm);
    const cap = new THREE.BoxGeometry(.1, .08, .12);
    cap.translate(s * (hw + .14), hy + h * .12, bb.max.z - l * .28);
    blackG.push(cap);
  }
  // bumpers
  const fb = new THREE.BoxGeometry(w * .92, .1, .12);
  fb.translate(0, bb.min.y + .16, bb.max.z + .02);
  chromeG.push(fb);
  const rb = new THREE.BoxGeometry(w * .92, .1, .12);
  rb.translate(0, bb.min.y + .16, bb.min.z - .02);
  chromeG.push(rb);
  const cg = mergeSafe(chromeG);
  if (cg) {
    const m = new THREE.Mesh(cg, ch);
    m.name = 'carChrome';
    m.castShadow = false;
    m.receiveShadow = true;
    m.userData.carLook = 1;
    car.g.add(m);
  }
  const bg = mergeSafe(blackG);
  if (bg) {
    const m = new THREE.Mesh(bg, blk);
    m.name = 'carMirrors';
    m.castShadow = false;
    m.userData.carLook = 1;
    car.g.add(m);
  }
}

export function dressCar(car, Q) {
  try {
    if (!car || !car.g) return;
    applyBodyMats(car, Q);
    if (car.m && car.m.userData && car.m.userData.proc) return;
    const bb = car.box || (car.m ? new THREE.Box3().setFromObject(car.m) : null);
    if (!bb) return;
    addWindows(car, Q, bb);
    addTrim(car, Q, bb);
  } catch (e) {
    try { console.warn('[carLook]', e); } catch (err) { /* ignore */ }
  }
}

export function dressAllCars(cars, Q) {
  try { for (const c of cars || []) dressCar(c, Q); } catch (e) { /* ignore */ }
}
