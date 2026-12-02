// AQG-99: articulated semi rigs (cab + hitched trailer). Original smooth cartoon models, no logos or brands.
// A trailer is its own object. Its axle centre A is derived from the cab's fifth-wheel point H every frame, so it can never detach:
//   H = A + D * (sin psi, cos psi)   and the trailer's axles cannot slide sideways, so   dpsi/dt = (dH . (cos psi, -sin psi)) / D
// (the trailer heading lags the cab and is pulled by the hitch; reversing is the unstable case, like the real thing). Jackknife limit 75 deg.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { heightAt } from './ring3.js';

export const HITCH_D = 7.4; // fifth wheel (kingpin) to trailer axle centre
export const JACK = 75 * Math.PI / 180;
export const SEMI_TUNE = { acc: 4.4, max: 13.5, brake: 12.5, div: 15, turn: 1.18, sr: 3.2, lag: 3.4, drag: .38, rev: -4.2, rmin: 9, mass: 4 };
export const CAB_KINDS = ['conv', 'sleeper', 'cabover'];
export const TRAILER_KINDS = ['box', 'reefer', 'flat', 'logs', 'tanker'];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- shared materials ----------
let MAT = null;
function mats() {
  if (MAT) return MAT;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  MAT = {
    b: std({ vertexColors: true, roughness: .56, metalness: .12 }),
    ch: std({ vertexColors: true, roughness: .26, metalness: .8 }),
    tire: std({ vertexColors: true, roughness: .86, metalness: .04 }),
    gl: std({ color: '#16232d', roughness: .08, metalness: .1, transparent: true, opacity: .52, depthWrite: false }),
    tailDim: std({ color: '#5a1210', emissive: '#300000', emissiveIntensity: .5, roughness: .4 }),
    blob: null,
  };
  return MAT;
}
function blobMat() {
  const M = mats(); if (M.blob) return M.blob;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); const gr = g.createRadialGradient(32, 32, 4, 32, 32, 31);
  gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(.6, 'rgba(0,0,0,.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const m = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, fog: false }); m.polygonOffset = true; m.polygonOffsetFactor = -2;
  return (M.blob = m);
}

// ---------- tiny geometry accumulator: everything merges to a few vertex-coloured meshes ----------
const C = (c) => (c && c.isColor) ? c : new THREE.Color(c);
const shade = (c, k) => { const o = C(c).clone(); if (k < 1) o.multiplyScalar(k); else o.lerp(new THREE.Color('#ffffff'), Math.min(1, k - 1)); return o; };
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const rb = (w, h, d, r = .12, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001));
const cyl = (rt, rbm, h, seg = 12) => new THREE.CylinderGeometry(rt, rbm, h, seg, 1);
const QT = new THREE.Quaternion(), EU = new THREE.Euler(), M4 = new THREE.Matrix4(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3();
class Acc {
  constructor(zo = 0) { this.zo = zo; this.m = { b: [], ch: [], gl: [], hl: [], tl: [] }; }
  add(k, geo, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo; if (g !== geo) geo.dispose();
    g.deleteAttribute('uv');
    M4.compose(V3.set(x, y, z + this.zo), QT.setFromEuler(EU.set(rx, ry, rz)), S3.set(sx, sy, sz)); g.applyMatrix4(M4);
    const n = g.attributes.position.count, ca = new Float32Array(n * 3), fn = typeof col === 'function';
    const c0 = fn ? null : C(col);
    for (let i = 0; i < n; i++) { const c = fn ? C(col(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i), i)) : c0; ca[i * 3] = c.r; ca[i * 3 + 1] = c.g; ca[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3)); this.m[k].push(g); return this;
  }
  mesh(k, mat, name) {
    const a = this.m[k]; if (!a.length) return null; const g = mergeGeometries(a, false); a.forEach(x => x.dispose()); if (!g) return null;
    const m = new THREE.Mesh(g, mat); m.name = name || k; m.matrixAutoUpdate = true; return m;
  }
}
const _wgeo = {};
function wheelGeo(r, w, dual) {
  const key = r + '|' + w + '|' + dual; if (_wgeo[key]) return _wgeo[key];
  const a = new Acc(0), tireC = '#1b1b1e', hubC = '#cfd3d9';
  const mk = (rr, ww, x, col) => a.add('b', cyl(rr, rr, ww, 16), col, x, 0, 0, 0, 0, Math.PI / 2);
  if (dual) { const tw = w * .46; mk(r, tw, -w * .27, tireC); mk(r, tw, w * .27, tireC); mk(r * .56, w * 1.04, 0, hubC); mk(r * .2, w * 1.1, 0, '#4a4d52'); }
  else { mk(r, w, 0, tireC); mk(r * .58, w * 1.06, 0, hubC); mk(r * .2, w * 1.12, 0, '#4a4d52'); }
  return (_wgeo[key] = a.mesh('b', mats().tire).geometry);
}
function wheelMesh(name, r, w, dual, x, z) {
  const m = new THREE.Mesh(wheelGeo(r, w, dual), mats().tire); m.name = name; m.position.set(x, r, z); m.rotation.order = 'YXZ'; m.userData.tireR = r; return m;
}

// ---------- cab ----------
const CAB = {
  conv: { front: 3.2, rear: -3.2, axF: 2.05, axR: [-1.25, -2.55], hitch: -1.75, hood: [1.5, 3.05], cab: [-.45, 1.5], cabH: 1.95, sleeper: null },
  sleeper: { front: 3.5, rear: -4.0, axF: 2.3, axR: [-2.0, -3.35], hitch: -2.7, hood: [1.7, 3.35], cab: [-.1, 1.7], cabH: 2.0, sleeper: [-1.45, -.1] },
  cabover: { front: 3.0, rear: -2.6, axF: 2.15, axR: [-.65, -1.95], hitch: -1.3, hood: null, cab: [.5, 2.95], cabH: 2.45, sleeper: null },
};
const _cabCache = {};
export function buildCab(spec = {}) {
  const kind = CAB[spec.cab] ? spec.cab : 'conv', tint = spec.tint || '#a02a22', key = kind + '|' + tint;
  if (!_cabCache[key]) _cabCache[key] = makeCab(kind, tint);
  const g = _cabCache[key].clone(true); g.userData = JSON.parse(JSON.stringify(_cabCache[key].userData)); return g;
}
function makeCab(kind, tint) {
  const V = CAB[kind], zo = -(V.front + V.rear) / 2, A = new Acc(zo), paint = C(tint), dark = shade(paint, .55), light = shade(paint, 1.3);
  const frameC = '#26282c', blk = '#1c1d20', chromeC = '#d3d7dc', amber = '#ffb02a';
  const cabC = (V.cab[0] + V.cab[1]) / 2, cabL = V.cab[1] - V.cab[0], cy0 = 1.32, cH = V.cabH;
  // chassis rails + bumper + fenders
  A.add('b', bx(1.0, .26, V.front - V.rear - .3), frameC, 0, .9, (V.front + V.rear) / 2 - .02);
  A.add('ch', rb(2.2, .3, .36, .1), chromeC, 0, .78, V.front - .02);
  for (const s of [-1, 1]) {
    A.add('b', rb(.7, .2, 1.45, .1), paint, s * 1.0, 1.2, V.axF);
    A.add('b', rb(.84, .16, (V.axR[0] - V.axR[1]) + 1.5, .08), blk, s * 1.0, 1.17, (V.axR[0] + V.axR[1]) / 2);
    A.add('b', bx(.5, .1, .5), frameC, s * 1.14, .86, V.cab[1] - .5); // step
  }
  // fuel tanks + air tank
  for (const s of [-1, 1]) A.add('ch', cyl(.34, .34, 1.35, 14), chromeC, s * 1.02, 1.0, (V.cab[0] + V.axR[0]) / 2 + .55, Math.PI / 2);
  // hood (conventional)
  if (V.hood) {
    const hl = V.hood[1] - V.hood[0], hz = (V.hood[0] + V.hood[1]) / 2;
    A.add('b', rb(1.95, .5, hl, .2, 2), paint, 0, 1.5, hz);
    A.add('b', rb(1.5, .55, hl * .96, .22, 2), paint, 0, 1.95, hz - .02);
    A.add('b', bx(1.2, .8, .1), blk, 0, 1.66, V.hood[1] + .015);
    for (let i = 0; i < 5; i++) A.add('ch', bx(1.16, .045, .07), chromeC, 0, 1.36 + i * .15, V.hood[1] + .06);
    A.add('ch', rb(1.4, .09, .12, .04), chromeC, 0, 2.08, V.hood[1] + .04);
    for (const s of [-1, 1]) { A.add('hl', bx(.34, .24, .1), '#fff3d0', s * .86, 1.52, V.hood[1] + .03); A.add('b', rb(.4, .3, .08, .05), frameC, s * .86, 1.52, V.hood[1] - .015); }
  } else {
    // cab-over: the face of the cab is the front
    A.add('b', bx(1.5, .7, .1), blk, 0, 1.2, V.front - .12);
    for (let i = 0; i < 4; i++) A.add('ch', bx(1.46, .05, .07), chromeC, 0, 1.0 + i * .15, V.front - .08);
    for (const s of [-1, 1]) { A.add('hl', bx(.36, .24, .1), '#fff3d0', s * .86, 1.34, V.front - .06); A.add('b', rb(.42, .3, .08, .05), frameC, s * .86, 1.34, V.front - .1); }
  }
  // cab box
  A.add('b', rb(2.3, cH, cabL, .26, 2), paint, 0, cy0 + cH / 2, cabC);
  A.add('b', rb(2.2, .12, cabL - .08, .05), light, 0, cy0 + cH + .02, cabC - .02);
  A.add('b', rb(2.34, .1, .4, .04), dark, 0, cy0 + cH - .12, V.cab[1] + .08); // sun visor
  A.add('b', rb(2.34, .3, cabL * .92, .1), dark, 0, cy0 + .22, cabC); // lower skirt
  const wy = cy0 + cH * .66;
  A.add('gl', bx(2.02, cH * .42, .06), '#16232d', 0, wy, V.cab[1] + .012, -.1);
  for (const s of [-1, 1]) {
    A.add('gl', bx(.06, cH * .4, cabL * .56), '#16232d', s * 1.153, wy, cabC + .12);
    A.add('ch', bx(.06, .05, .22), chromeC, s * 1.17, cy0 + cH * .38, cabC - .22); // door handle
    A.add('b', bx(.03, cH * .75, .03), dark, s * 1.16, cy0 + cH * .48, cabC - cabL * .3); // door seam
    A.add('b', bx(.03, cH * .75, .03), dark, s * 1.16, cy0 + cH * .48, cabC + cabL * .34);
    // mirrors
    A.add('ch', bx(.34, .05, .05), chromeC, s * 1.32, wy + .25, V.cab[1] - .1);
    A.add('b', rb(.1, .5, .22, .04), blk, s * 1.5, wy + .22, V.cab[1] - .1);
    // exhaust stacks
    A.add('ch', cyl(.09, .09, cH + 1.0, 10), chromeC, s * .98, cy0 + (cH + 1.0) / 2 - .1, V.cab[0] - .16);
    A.add('b', cyl(.11, .09, .12, 10), blk, s * .98, cy0 + cH + .98, V.cab[0] - .16);
  }
  for (let i = -2; i <= 2; i++) A.add('b', bx(.14, .09, .1), amber, i * .38, cy0 + cH + .1, V.cab[1] - .06);
  if (V.sleeper) {
    const sl = V.sleeper[1] - V.sleeper[0], sc = (V.sleeper[0] + V.sleeper[1]) / 2;
    A.add('b', rb(2.3, cH + .55, sl, .22, 2), paint, 0, cy0 + (cH + .55) / 2, sc);
    A.add('b', rb(2.2, .12, sl, .05), light, 0, cy0 + cH + .6, sc);
    for (const s of [-1, 1]) A.add('gl', bx(.06, .5, sl * .5), '#16232d', s * 1.153, cy0 + cH * .7, sc);
    // roof fairing
    A.add('b', rb(2.1, .62, 1.1, .2, 1), light, 0, cy0 + cH + .88, V.cab[1] - .55, -.28);
  }
  // fifth wheel plate + landing for the kingpin
  A.add('b', rb(1.55, .14, 1.55, .06), '#2e3135', 0, 1.1, V.hitch);
  A.add('b', cyl(.62, .66, .1, 18), '#3a3d42', 0, 1.18, V.hitch);
  A.add('ch', cyl(.16, .16, .08, 10), chromeC, 0, 1.25, V.hitch);
  // tail lamps + rear mud flaps
  for (const s of [-1, 1]) { A.add('tl', bx(.3, .16, .06), '#ff3a2a', s * .72, .96, V.rear - .01); A.add('b', bx(.62, .5, .03), blk, s * 1.0, .62, V.rear + .45); }
  const g = new THREE.Group(); g.name = 'car-semi';
  for (const [k, mat, nm] of [['b', mats().b, 'body'], ['ch', mats().ch, 'chrome'], ['gl', mats().gl, 'glass'], ['hl', null, 'headLenses'], ['tl', null, 'tailLenses']]) {
    const m = A.mesh(k, mat || new THREE.MeshStandardMaterial({ vertexColors: false, color: '#ffffff' }), nm); if (!m) continue;
    if (k === 'hl' || k === 'tl') { m.geometry.deleteAttribute('color'); m.userData.lt = 1; }
    if (k === 'gl') { m.renderOrder = 2; m.userData.glass = 1; } m.userData.semiPart = 1; g.add(m);
  }
  // wheels: front pair single tires, rear tandem with duals
  const track = 1.0;
  for (const s of [-1, 1]) {
    g.add(wheelMesh(s < 0 ? 'wheel-front-left' : 'wheel-front-right', .52, .44, false, s * track, V.axF + zo));
    V.axR.forEach((z, i) => g.add(wheelMesh(s < 0 ? 'wheel-back-left' : 'wheel-back-right', .52, .66, true, s * track, z + zo)));
  }
  const L = V.front - V.rear;
  g.userData = { proc: 1, semi: 1, cabKind: kind, L, hitchZ: V.hitch + zo, hitchY: 1.2, front: V.front + zo, rear: V.rear + zo, seat: { x: .55, y: 1.62, z: cabC + zo - .05 }, cockpit: { y: 1.1, z: cabC + zo - .35 }, tireR: .52 };
  return g;
}

// ---------- trailers ----------
const TR = { front: HITCH_D + .55, rear: -1.95 };
const logColor = (nx, ny, nz, i) => { if (Math.abs(ny) > .92) return '#d2ab6e'; const v = ((i * 2654435761) >>> 24) / 255; return v < .33 ? '#6b4a2e' : v < .66 ? '#5d4029' : '#74512f'; };
const _trCache = {};
export function buildTrailerModel(kind, tint) {
  kind = TRAILER_KINDS.includes(kind) ? kind : 'box'; const key = kind + '|' + tint;
  if (!_trCache[key]) _trCache[key] = makeTrailer(kind, tint);
  const g = _trCache[key].clone(true); g.userData = Object.assign({}, _trCache[key].userData); return g;
}
function makeTrailer(kind, tint) {
  const A = new Acc(0), frameC = '#26282c', blk = '#1c1d20', chromeC = '#d3d7dc';
  const zc = (TR.front + TR.rear) / 2, len = TR.front - TR.rear;
  let paint = C(tint || '#e4e6e2');
  const deckY = 1.36;
  // common running gear
  A.add('b', bx(1.05, .22, len - .5), frameC, 0, 1.27, zc - .05);
  A.add('b', rb(1.3, .12, 1.1, .05), '#2e3135', 0, 1.2, HITCH_D);
  for (const z of [-.65, .65]) A.add('b', bx(2.1, .12, .14), frameC, 0, .52, z);
  for (const s of [-1, 1]) { A.add('b', bx(.62, .5, .03), blk, s * 1.0, .6, TR.rear + .5); A.add('b', rb(.78, .1, 2.1, .05), blk, s * 1.02, 1.1, 0); }
  A.add('b', rb(2.0, .22, .2, .06), blk, 0, .92, TR.rear + .12);
  for (const s of [-1, 1]) A.add('tl', bx(.3, .16, .06), '#ff3a2a', s * .86, 1.0, TR.rear - .02);
  if (kind === 'box' || kind === 'reefer') {
    const reefer = kind === 'reefer', bodyC = reefer ? C('#e7ebea') : paint, rib = reefer ? '#c4cbcb' : shade(bodyC, .8), top = reefer ? 4.02 : 4.01;
    const bl = reefer ? len - .1 : len, bz = reefer ? zc - .05 : zc;
    A.add('b', rb(2.45, 2.66, bl, .13, 1), bodyC, 0, deckY + 1.33, bz);
    A.add('b', rb(2.2, .06, bl - .3, .02), shade(bodyC, 1.18), 0, top + .04, bz);
    for (let i = 0; i < 11; i++) for (const s of [-1, 1]) A.add('b', bx(.045, 2.5, .14), rib, s * 1.235, deckY + 1.34, TR.rear + .6 + i * ((bl - 1.2) / 10));
    const accent = reefer ? paint : shade(paint, .62);
    for (const s of [-1, 1]) A.add('b', bx(.03, .3, bl - .5), accent, s * 1.236, deckY + 1.0, bz);
    for (const s of [-1, 1]) A.add('b', bx(.5, .1, .05), '#ffb02a', s * 1.0, deckY + 2.62, TR.front - .05);
    // rear doors
    for (const s of [-1, 1]) A.add('b', bx(1.14, 2.44, .04), shade(bodyC, .88), s * .6, deckY + 1.3, TR.rear - .005);
    for (const s of [-.9, -.3, .3, .9]) A.add('ch', bx(.05, 2.0, .07), chromeC, s, deckY + 1.3, TR.rear - .04);
    if (reefer) {
      A.add('b', rb(1.95, 1.35, .6, .12, 1), '#98a2a6', 0, deckY + 2.0, TR.front + .3);
      A.add('b', cyl(.5, .5, .05, 14), blk, 0, deckY + 2.0, TR.front + .62, Math.PI / 2);
      A.add('b', bx(1.6, .08, .5), '#6e777b', 0, deckY + 2.74, TR.front + .3);
      A.add('b', cyl(.28, .28, 1.0, 12), '#3a4146', 1.0, .98, 2.2, 0, 0, Math.PI / 2); // belly tank
    }
  } else if (kind === 'flat' || kind === 'logs') {
    const deckC = kind === 'flat' ? '#7c6a52' : '#2d3135';
    A.add('b', rb(2.45, .2, len, .06), deckC, 0, deckY + .1, zc);
    A.add('b', rb(2.5, kind === 'flat' ? 1.1 : .9, .14, .05), '#2d3135', 0, deckY + (kind === 'flat' ? .75 : .65), TR.front - .1);
    for (const s of [-1, 1]) A.add('b', bx(.08, .1, len - .2), '#2d3135', s * 1.22, deckY + .22, zc);
    if (kind === 'flat') {
      const woods = ['#b08850', '#9a7442', '#c49a60', '#a88048']; let wi = 0;
      const crate = (w, h, d, x, y, z) => { const c = woods[(wi++) % 4]; A.add('b', rb(w, h, d, .05), c, x, y, z); const dk = shade(c, .62);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) A.add('b', bx(.1, h + .02, .1), dk, x + sx * (w / 2 - .02), y, z + sz * (d / 2 - .02));
        A.add('b', bx(w + .02, .08, .14), dk, x, y, z - d * .22); A.add('b', bx(w + .02, .08, .14), dk, x, y, z + d * .22); };
      crate(2.0, 1.1, 1.7, 0, deckY + .2 + .55, 6.4); crate(1.9, 1.05, 1.6, .05, deckY + .2 + 1.1 + .52, 6.4);
      crate(2.1, 1.5, 2.2, 0, deckY + .2 + .75, 3.7);
      crate(1.0, .9, 1.4, -.55, deckY + .2 + .45, 1.1); crate(1.0, .9, 1.4, .55, deckY + .2 + .45, 1.1); crate(1.5, .8, 1.2, 0, deckY + .2 + .9 + .4, 1.1);
      for (const z of [6.4, 3.7, 1.1]) A.add('b', bx(2.3, .07, .12), '#1d1d20', 0, deckY + (z > 5 ? 2.55 : z > 3 ? 2.0 : 1.9), z + .38);
    } else {
      for (const z of [6.4, 3.3, .2]) {
        A.add('b', bx(2.4, .16, .34), '#3a3f44', 0, deckY + .28, z);
        for (const s of [-1, 1]) A.add('b', bx(.09, 1.95, .12), '#3a3f44', s * 1.12, deckY + 1.2, z);
      }
      const logs = [[-.74, 0], [0, .1], [.74, -.05], [-.37, 1], [.37, 1.1], [0, 2]];
      logs.forEach(([x, row], i) => { const r = .33 + ((i * 7) % 3) * .02, ll = 8.6 + ((i * 5) % 4) * .28, y = deckY + .2 + .36 + (row >= 2 ? 1.24 : row >= 1 ? .62 : 0);
        A.add('b', cyl(r, r, ll, 11), logColor, x, y, zc - .1 + ((i * 3) % 5) * .1 - .2, Math.PI / 2); });
      for (const z of [5.3, 1.8]) { A.add('b', bx(1.9, .06, .1), '#1d1d20', 0, deckY + 3.5, z); for (const s of [-1, 1]) A.add('b', bx(.06, 1.9, .1), '#1d1d20', s * 1.04, deckY + 2.2, z); }
    }
  } else if (kind === 'tanker') {
    const sil = paint.clone().lerp(new THREE.Color('#d6dade'), .72), tl = len - .6, tz = zc, ty = deckY + 1.18;
    A.add('b', cyl(1.12, 1.12, tl, 22), sil, 0, ty, tz, Math.PI / 2);
    for (const z of [tz - tl / 2, tz + tl / 2]) A.add('b', new THREE.SphereGeometry(1.12, 16, 9), sil, 0, ty, z, 0, 0, 0, 1, 1, .42);
    for (const z of [tz - 2.7, tz, tz + 2.7]) A.add('b', cyl(1.145, 1.145, .2, 22), paint, 0, ty, z, Math.PI / 2);
    for (const z of [tz - 2.2, tz + .4, tz + 2.9]) { A.add('b', cyl(.4, .43, .2, 12), '#4a5056', 0, ty + 1.14, z); A.add('b', cyl(.26, .26, .08, 10), '#8a9096', 0, ty + 1.28, z); }
    A.add('b', bx(.55, .06, tl - .6), '#4a5056', 0, ty + 1.15, tz);
    for (const s of [-1, 1]) { A.add('b', bx(.05, 1.7, .05), '#4a5056', s * .3, ty - .4, TR.rear + .05); }
    for (let i = 0; i < 5; i++) A.add('b', bx(.6, .05, .05), '#4a5056', 0, ty - 1.0 + i * .4, TR.rear + .05);
    A.add('b', rb(.9, .5, .3, .06), '#2e3236', 0, 1.0, TR.rear + .35);
    for (const s of [-1, 1]) A.add('b', rb(.46, 1.2, .4, .08), frameC, s * .9, 1.7, 5.4); // saddle supports
    A.add('b', rb(1.6, .32, tl * .8, .08), frameC, 0, deckY + .1, tz);
  }
  // landing gear (shown only when parked free)
  const L = new Acc(0); for (const s of [-1, 1]) { L.add('b', bx(.14, 1.05, .14), '#34383d', s * .8, .72, HITCH_D - 1.3); L.add('b', bx(.5, .06, .34), '#34383d', s * .8, .19, HITCH_D - 1.3); }
  L.add('b', bx(1.7, .1, .1), '#34383d', 0, 1.0, HITCH_D - 1.3);
  const g = new THREE.Group(); g.name = 'trailer-' + kind;
  for (const [k, mat, nm] of [['b', mats().b, 'tbody'], ['ch', mats().ch, 'tchrome'], ['gl', mats().gl, 'tglass'], ['tl', null, 'tailLenses']]) {
    const m = A.mesh(k, mat || new THREE.MeshStandardMaterial({ color: '#ffffff' }), nm); if (!m) continue;
    if (k === 'tl') { m.geometry.deleteAttribute('color'); m.userData.lt = 1; m.material = mats().tailDim; }
    g.add(m);
  }
  const lg = L.mesh('b', mats().b, 'landing'); if (lg) g.add(lg);
  for (const s of [-1, 1]) for (const z of [-.65, .65]) g.add(wheelMesh('twheel', .5, .64, true, s * 1.0, z));
  g.userData = { kind, len, zc };
  return g;
}

export class Trailer {
  constructor(spec) {
    this.id = spec.id; this.kind = TRAILER_KINDS.includes(spec.kind) ? spec.kind : 'box'; this.spec = spec;
    this.g = new THREE.Group(); this.g.name = 'trailer:' + this.id; this.vis = new THREE.Group(); this.g.add(this.vis);
    const tint = spec.tint || (this.kind === 'box' ? '#cfd3cf' : this.kind === 'reefer' ? '#3a74b8' : this.kind === 'tanker' ? '#8a9aa6' : '#3a74b8');
    this.m = buildTrailerModel(this.kind, tint); this.vis.add(this.m);
    this.wheels = []; this.m.traverse(o => { if (o.isMesh && o.name === 'twheel') this.wheels.push(o); });
    this.landing = this.m.getObjectByName('landing'); this.tail = this.m.getObjectByName('tailLenses');
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 10.2).rotateX(-Math.PI / 2), blobMat()); this.blob.position.set(0, .07, 3); this.blob.renderOrder = 1; this.blob.name = 'blob'; this.g.add(this.blob);
    this.x = spec.x || 0; this.z = spec.z || 0; this.ry = spec.ry || 0; this.y = 0; this.pitch = 0; this.roll = 0; this.spin = 0; this.cab = null; this.W = null;
    this.d = HITCH_D; this.rad = 1.2; this.len = this.m.userData.len; this.mass = 3; this.jack = 0; this._rs = 0; this._pry = this.ry; this._ax = this.x; this._az = this.z;
    this.g.rotation.order = 'YXZ'; this.place();
  }
  /** world position of the kingpin (front of the trailer) */
  king() { return [this.x + Math.sin(this.ry) * this.d, this.z + Math.cos(this.ry) * this.d]; }
  circles() { const s = Math.sin(this.ry), c = Math.cos(this.ry); return [5.9, 3.5, 1.1, -1.0].map(o => [this.x + s * o, this.z + c * o]); }
  place() {
    const W = this.W; const ya = W ? heightAt(W, this.x, this.z) : 0; this.y = ya;
    let tp = 0; if (W) { const k = this.king(); const yh = this.cab ? (this.cab.y || 0) : heightAt(W, k[0], k[1]); tp = -Math.atan2(yh - ya, this.d); }
    this.pitch += (tp - this.pitch) * .5;
    this.g.position.set(this.x, ya, this.z); this.g.rotation.y = this.ry; this.g.rotation.x = this.pitch + (this.vis.userData.pitch || 0) * 0; this.vis.rotation.z = this.roll;
  }
  hook(cab, keepAngle) {
    this.cab = cab; cab.trailer = this; const [hx, hz] = cab.hitchXZ();
    if (!keepAngle) this.ry = cab.ry;
    this.x = hx - Math.sin(this.ry) * this.d; this.z = hz - Math.cos(this.ry) * this.d; this.hx = hx; this.hz = hz; this._pry = this.ry; this._ax = this.x; this._az = this.z;
    if (this.landing) this.landing.visible = false; if (this.tail) this.tail.material = cab.tailM || mats().tailDim; this.place();
  }
  unhook() {
    const c = this.cab; if (c) c.trailer = null; this.cab = null; if (this.landing) this.landing.visible = true; if (this.tail) this.tail.material = mats().tailDim; this.roll = 0; this.place();
  }
  /** kinematic articulation: the trailer axle centre follows the hitch, the heading lags (see header) */
  step(cab, dt, netTy) {
    const [hx, hz] = cab.hitchXZ(); if (this.hx == null) { this.hx = hx; this.hz = hz; }
    const dx = hx - this.hx, dz = hz - this.hz, dist = Math.hypot(dx, dz); let psi = this.ry;
    if (dist > 25) psi = cab.ry; // teleport (respawn etc): re-snap straight
    else if (dist > 1e-5) { const n = Math.min(60, Math.ceil(dist / .2)), sx = dx / n, sz = dz / n; for (let i = 0; i < n; i++) psi += (sx * Math.cos(psi) - sz * Math.sin(psi)) / this.d; }
    if (netTy != null && Number.isFinite(netTy)) psi += wrap(netTy - psi) * Math.min(1, dt * 6);
    const rel = wrap(psi - cab.ry); this.jack = 0; if (Math.abs(rel) > JACK) { psi = cab.ry + Math.sign(rel) * JACK; this.jack = 1; }
    this.hx = hx; this.hz = hz; this.ry = psi;
    this.x = hx - Math.sin(psi) * this.d; this.z = hz - Math.cos(psi) * this.d;
    // wheels roll with the axle speed, body sways with lateral acceleration (lagged, so it wallows)
    if (dt > 0) {
      const f = Math.sin(psi) * (this.x - this._ax) + Math.cos(psi) * (this.z - this._az); const sp = f / dt; this.spin += f / .5;
      const yr = wrap(psi - this._pry) / dt, tr = Math.max(-.07, Math.min(.07, sp * yr * .0105));
      this.roll += (tr - this.roll) * Math.min(1, dt * 3.2); this.v = sp;
      for (const w of this.wheels) { w.rotation.x = this.spin; }
    }
    this._pry = psi; this._ax = this.x; this._az = this.z; this.place();
  }
  lod(d) { const vis = d < 130; if (this.g.visible !== vis) this.g.visible = vis; const near = d < 60; if (this._near !== near) { this._near = near; for (const w of this.wheels) w.visible = near; } }
}

/** can this free trailer be coupled to this cab right now? returns 'ok' | reason */
export function couplable(cab, tr) {
  if (!cab || !tr || cab.trailer || tr.cab || cab.hp <= 0) return 'busy';
  const [hx, hz] = cab.hitchXZ(), k = tr.king(); if (Math.hypot(hx - k[0], hz - k[1]) > 3.4) return 'far';
  if (Math.abs(wrap(tr.ry - cab.ry)) > JACK) return 'angle';
  return 'ok';
}
