// Shared cartoon bag meshes. One set of geometries per style, reused by every character.
// Local space: +Y up, −Z out the back, contact plane at z = 0 (sits on the spine).
// Original shapes, no logos. Keep segments low; merge into body / trim / metal.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BAG_STYLES, bagMatOf } from '../game/bags.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const PARTS = new Map(); // primitive cache
const STYLES = new Map(); // merged style geos

function memo(key, fn) {
  let g = PARTS.get(key);
  if (!g) {
    g = fn();
    g.computeVertexNormals();
    g.userData.shared = true;
    PARTS.set(key, g);
  }
  return g;
}

function rbox(w, h, d, r, seg = 2) {
  const rad = Math.max(0.004, Math.min(r, w * 0.49, h * 0.49, d * 0.49));
  return memo(`rb:${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}:${rad.toFixed(3)}:${seg}`,
    () => new RoundedBoxGeometry(w, h, d, seg, rad));
}

function cap(r, len, capS = 3, radS = 10) {
  return memo(`cap:${r.toFixed(3)}:${len.toFixed(3)}:${capS}:${radS}`,
    () => new THREE.CapsuleGeometry(r, Math.max(0.001, len), capS, radS));
}

function cyl(r, h, seg = 8) {
  return memo(`cy:${r.toFixed(3)}:${h.toFixed(3)}:${seg}`, () => new THREE.CylinderGeometry(r, r, h, seg));
}

function torus(R, r, arc = Math.PI, radS = 6, tubeS = 10) {
  return memo(`to:${R.toFixed(3)}:${r.toFixed(3)}:${arc.toFixed(3)}:${radS}:${tubeS}`,
    () => new THREE.TorusGeometry(R, r, radS, tubeS, arc));
}

function tube(pts, r, seg = 12, rad = 5) {
  const key = 'tu:' + pts.map(p => p.map(n => n.toFixed(3)).join(',')).join('|') + `:${r}:${seg}:${rad}`;
  return memo(key, () => {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
    return new THREE.TubeGeometry(c, seg, r, rad, false);
  });
}

function xf(src, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) {
  const g = src.clone();
  _e.set(rot[0], rot[1], rot[2]);
  _q.setFromEuler(_e);
  _m.compose(_v.set(pos[0], pos[1], pos[2]), _q, _s.set(scl[0], scl[1], scl[2]));
  g.applyMatrix4(_m);
  return g;
}

function flatten(g) {
  let x = g;
  if (x.index) x = x.toNonIndexed();
  if (x !== g) { /* cloned already */ }
  else x = g.clone();
  if (x.getAttribute('uv')) x.deleteAttribute('uv');
  if (x.getAttribute('uv1')) x.deleteAttribute('uv1');
  if (x.getAttribute('normal')) x.deleteAttribute('normal');
  return x;
}
function pack(list) {
  const ok = list.filter(Boolean).map(flatten);
  if (!ok.length) return null;
  const m = mergeGeometries(ok, false);
  for (const g of ok) { try { g.dispose(); } catch (e) { /* ignore */ } }
  if (!m) throw new Error('bagMesh: mergeGeometries failed');
  const w = mergeVertices(m, 1e-4);
  try { m.dispose(); } catch (e) { /* ignore */ }
  w.computeVertexNormals();
  w.userData.shared = true;
  return w;
}

function liftHex(hex, minL, sat) {
  const c = new THREE.Color(hex || '#2e3a2a');
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  // Dark colours stay dark (so black is not gray-lavender) but get a small lift so edges read.
  let l = hsl.l, s = sat == null ? hsl.s : sat;
  if (hsl.l < 0.16) {
    l = Math.max(hsl.l, Math.min(minL == null ? 0.145 : minL, 0.155));
    if (sat == null) s = Math.min(hsl.s, 0.12);
  } else {
    const floor = minL == null ? 0.18 : minL;
    l = Math.max(hsl.l, Math.min(floor, hsl.l + 0.02));
    if (sat == null) s = Math.min(1, hsl.s * 0.95);
  }
  c.setHSL(hsl.h, s, l);
  return c;
}

export function liftBagColor(hex) { return '#' + new THREE.Color(hex || '#2e3a2a').getHexString(); }
export function liftBagTrim(hex) { return '#' + new THREE.Color(hex || '#3a4632').getHexString(); }
export function bagPiping(hex) { return '#' + liftHex(hex, 0.52, 0.35).getHexString(); }

/** Keep hue on chromatic colours so a swatch still reads after ACES lighting. Near-black stays dark. */
function chromaEmissive(col) {
  const hsl = { h: 0, s: 0, l: 0 };
  col.getHSL(hsl);
  if (hsl.s < 0.18 || hsl.l < 0.06 || hsl.l > 0.88) return { em: new THREE.Color(0x000000), emI: 0 };
  return { em: col.clone(), emI: 0.14 };
}

export function bagMaterials(c, c2, mat) {
  // Exact swatch colours — no lift/desaturate, no fabric map. Metalness stays tiny so
  // ACES + empty envMap cannot grey a maroon/navy/orange bag into mud.
  const p = (mat && mat.r != null) ? mat : bagMatOf({ bagMat: mat });
  const bodyC = new THREE.Color(c || '#2e3a2a');
  const trimC = new THREE.Color(c2 || c || '#3a4632');
  const be = chromaEmissive(bodyC);
  const te = chromaEmissive(trimC);
  const mt = Math.min(0.04, p.mt == null ? 0 : p.mt);
  const trimMt = Math.min(0.05, p.trimMt == null ? 0 : p.trimMt);
  const body = new THREE.MeshStandardMaterial({ color: bodyC, roughness: p.r, metalness: mt, emissive: be.em, emissiveIntensity: be.emI, toneMapped: false });
  const trim = new THREE.MeshStandardMaterial({ color: trimC, roughness: p.trimR, metalness: trimMt, emissive: te.em, emissiveIntensity: te.emI, toneMapped: false });
  const metal = new THREE.MeshStandardMaterial({ color: '#d0cbb8', roughness: 0.32, metalness: 0.72 });
  return { body, trim, metal, a: body, b: trim, m: metal };
}

/** accMaterial / mount() specs used by wearBag and dress(), matching bagMaterials. */
export function bagMountSpec(bag) {
  const c = (bag && bag.c) || '#2e3a2a';
  const c2 = (bag && bag.c2) || c;
  const mats = bagMaterials(c, c2, bagMatOf({ bagMat: bag && bag.mat }));
  const spec = (mesh, hex) => ({
    c: hex.startsWith('#') ? hex : ('#' + hex),
    r: mesh.roughness,
    mt: mesh.metalness,
    em: '#' + mesh.emissive.getHexString(),
    emI: mesh.emissiveIntensity,
    toneMapped: false,
  });
  return {
    a: spec(mats.body, c),
    b: spec(mats.trim, c2),
    m: { c: '#d0cbb8', mt: 0.65, r: 0.32, toneMapped: false },
  };
}

function handle(R = 0.045, r = 0.009, x = 0, y = 0.175, z = -0.06) {
  // Half-torus handle standing on top, opening toward +Y.
  return xf(torus(R, r, Math.PI, 6, 12), [x, y, z], [-Math.PI / 2, 0, 0]);
}

function zipper(len, x, y, z, along = 'y') {
  const rot = along === 'x' ? [0, 0, Math.PI / 2] : [0, 0, 0];
  const bar = xf(cyl(0.0045, len, 6), [x, y, z], rot);
  const pull = xf(rbox(0.012, 0.018, 0.008, 0.003, 1),
    along === 'x' ? [x + len * 0.15, y + 0.012, z] : [x, y + len * 0.15, z]);
  return [bar, pull];
}

function buildBackpack() {
  const body = [], trim = [], metal = [];
  body.push(xf(rbox(0.25, 0.34, 0.12, 0.04), [0, 0.01, -0.06]));
  // front pocket
  body.push(xf(rbox(0.18, 0.14, 0.055, 0.028), [0, -0.03, -0.135]));
  // top flap
  trim.push(xf(rbox(0.22, 0.07, 0.13, 0.025), [0, 0.155, -0.065]));
  // side pockets
  body.push(xf(rbox(0.06, 0.14, 0.08, 0.025), [-0.145, -0.02, -0.06]));
  body.push(xf(rbox(0.06, 0.14, 0.08, 0.025), [0.145, -0.02, -0.06]));
  // edge piping along the front seam
  trim.push(xf(rbox(0.236, 0.012, 0.012, 0.005, 1), [0, 0.15, -0.115]));
  trim.push(xf(rbox(0.236, 0.012, 0.012, 0.005, 1), [0, -0.14, -0.115]));
  metal.push(...zipper(0.12, 0, -0.03, -0.165, 'y'));
  trim.push(handle(0.042, 0.009, 0, 0.205, -0.06));
  // buckle tabs
  metal.push(xf(rbox(0.018, 0.014, 0.008, 0.003, 1), [-0.07, 0.16, -0.01]));
  metal.push(xf(rbox(0.018, 0.014, 0.008, 0.003, 1), [0.07, 0.16, -0.01]));
  return { body: pack(body), trim: pack(trim), metal: pack(metal) };
}

function buildDuffel() {
  const body = [], trim = [], metal = [];
  // Barrel along X; radius 0.085, sit against z=0.
  body.push(xf(cap(0.085, 0.30, 6, 18), [0, 0, -0.085], [0, 0, Math.PI / 2]));
  // Softer end caps
  trim.push(xf(torus(0.086, 0.01, Math.PI * 2, 6, 16), [-0.15, 0, -0.085], [0, 0, Math.PI / 2]));
  trim.push(xf(torus(0.086, 0.01, Math.PI * 2, 6, 16), [0.15, 0, -0.085], [0, 0, Math.PI / 2]));
  // Top dual handles
  trim.push(handle(0.05, 0.01, -0.05, 0.095, -0.085));
  trim.push(handle(0.05, 0.01, 0.05, 0.095, -0.085));
  // Single shoulder strap: off the left end, out over the left shoulder, back to the right end.
  trim.push(xf(tube([
    [-0.15, 0.06, -0.12],
    [-0.16, 0.16, -0.10],
    [-0.17, 0.26, -0.04],
    [-0.18, 0.25, 0.03],
    [-0.16, 0.14, 0.055],
    [-0.04, 0.02, 0.04],
    [0.10, 0.00, -0.04],
    [0.16, 0.04, -0.10],
  ], 0.012, 20, 5)));
  metal.push(...zipper(0.28, 0, 0.08, -0.085, 'x'));
  metal.push(xf(rbox(0.016, 0.014, 0.01, 0.003, 1), [-0.18, 0.03, -0.03]));
  metal.push(xf(rbox(0.016, 0.014, 0.01, 0.003, 1), [0.18, 0.03, -0.03]));
  return { body: pack(body), trim: pack(trim), metal: pack(metal) };
}

function buildTactical() {
  const body = [], trim = [], metal = [];
  body.push(xf(rbox(0.27, 0.34, 0.115, 0.03), [0, 0.01, -0.057]));
  // admin pocket
  body.push(xf(rbox(0.18, 0.13, 0.05, 0.02), [0, 0.05, -0.13]));
  // side pouches
  body.push(xf(rbox(0.07, 0.16, 0.09, 0.022), [-0.155, -0.02, -0.055]));
  body.push(xf(rbox(0.07, 0.16, 0.09, 0.022), [0.155, -0.02, -0.055]));
  // top lid / grab
  trim.push(xf(rbox(0.24, 0.05, 0.12, 0.02), [0, 0.175, -0.06]));
  trim.push(handle(0.04, 0.009, 0, 0.215, -0.06));
  // MOLLE webbing: short rounded horizontal straps on the pocket and the lower face
  for (const y of [0.08, 0.03]) {
    for (const x of [-0.05, 0.05]) {
      trim.push(xf(cap(0.0065, 0.06, 1, 6), [x, y, -0.162], [0, 0, Math.PI / 2]));
    }
  }
  for (const y of [-0.05, -0.10]) {
    for (const x of [-0.06, 0.06]) {
      trim.push(xf(cap(0.0065, 0.07, 1, 6), [x, y, -0.122], [0, 0, Math.PI / 2]));
    }
  }
  metal.push(...zipper(0.11, 0, 0.05, -0.158, 'y'));
  metal.push(xf(rbox(0.02, 0.014, 0.008, 0.003, 1), [-0.08, 0.17, -0.01]));
  metal.push(xf(rbox(0.02, 0.014, 0.008, 0.003, 1), [0.08, 0.17, -0.01]));
  return { body: pack(body), trim: pack(trim), metal: pack(metal) };
}

function buildHiking() {
  const body = [], trim = [], metal = [];
  body.push(xf(rbox(0.255, 0.42, 0.13, 0.04), [0, 0.03, -0.065]));
  // lid
  trim.push(xf(rbox(0.23, 0.09, 0.14, 0.03), [0, 0.22, -0.065]));
  // front shove-it pocket
  body.push(xf(rbox(0.19, 0.16, 0.055, 0.028), [0, 0.0, -0.145]));
  // side pockets
  body.push(xf(rbox(0.065, 0.16, 0.09, 0.025), [-0.15, -0.02, -0.06]));
  body.push(xf(rbox(0.065, 0.16, 0.09, 0.025), [0.15, -0.02, -0.06]));
  // rolled bedroll at the bottom
  trim.push(xf(cap(0.05, 0.24, 5, 16), [0, -0.22, -0.07], [0, 0, Math.PI / 2]));
  // straps around the bedroll
  trim.push(xf(torus(0.055, 0.008, Math.PI * 2, 6, 12), [-0.07, -0.22, -0.07], [0, 0, Math.PI / 2]));
  trim.push(xf(torus(0.055, 0.008, Math.PI * 2, 6, 12), [0.07, -0.22, -0.07], [0, 0, Math.PI / 2]));
  trim.push(handle(0.04, 0.009, 0, 0.275, -0.065));
  trim.push(xf(rbox(0.22, 0.012, 0.012, 0.005, 1), [0, 0.18, -0.13]));
  metal.push(...zipper(0.14, 0, 0.0, -0.175, 'y'));
  metal.push(xf(rbox(0.018, 0.014, 0.008, 0.003, 1), [-0.07, 0.23, -0.01]));
  metal.push(xf(rbox(0.018, 0.014, 0.008, 0.003, 1), [0.07, 0.23, -0.01]));
  return { body: pack(body), trim: pack(trim), metal: pack(metal) };
}

function styleId(style) {
  const s = (style && (style.id || style.style || style)) || 'backpack';
  const found = BAG_STYLES.find(x => x.id === s || x.catalog === s);
  return (found && found.id) || 'backpack';
}

export function bagStyleGeos(style) {
  const sid = styleId(style);
  let g = STYLES.get(sid);
  if (!g) {
    g = sid === 'duffel' ? buildDuffel()
      : sid === 'tactical' ? buildTactical()
        : sid === 'hiking' ? buildHiking()
          : buildBackpack();
    STYLES.set(sid, g);
  }
  return g;
}

// Fixed shoulder-strap paths in bag-local space (over the shoulders, back to the pack).
function strapPts(sid, s) {
  // Pack tops already sit near the shoulders, so straps go out over them and hug the chest.
  const top = sid === 'hiking' ? 0.20 : 0.17;
  const crest = sid === 'hiking' ? 0.27 : 0.26;
  const bot = sid === 'hiking' ? -0.16 : -0.13;
  return [
    [s * 0.11, top, -0.10],
    [s * 0.15, top + 0.04, -0.08],
    [s * 0.17, crest, -0.04],
    [s * 0.18, crest - 0.02, 0.02],
    [s * 0.16, crest - 0.08, 0.055],
    [s * 0.13, 0.03, 0.045],
    [s * 0.10, bot, -0.04],
  ];
}

export function bagStrapGeos(style) {
  const sid = styleId(style);
  if (sid === 'duffel') return null; // duffel has its own barrel strap in the merged geo
  const key = 'straps:' + sid;
  let g = STYLES.get(key);
  if (!g) {
    const parts = [];
    for (const s of [-1, 1]) parts.push(xf(tube(strapPts(sid, s), 0.014, 20, 5)));
    g = pack(parts);
    STYLES.set(key, g);
  }
  return g;
}

/** Char / Story Keem: a group of meshes sharing style geometries. Do not dispose those geos. */
export function makeBagGroup(spec) {
  const sid = styleId(spec);
  const mats = bagMaterials(spec && spec.c, spec && spec.c2, bagMatOf({ bagMat: spec && spec.mat }));
  const geos = bagStyleGeos(sid);
  const g = new THREE.Group();
  g.name = 'shopBag';
  const add = (geo, mat) => {
    if (!geo) return;
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.sharedGeo = true;
    g.add(m);
  };
  add(geos.body, mats.body);
  add(geos.trim, mats.trim);
  add(geos.metal, mats.metal);
  add(bagStrapGeos(sid), mats.trim);
  return g;
}

function styleY(sid) {
  if (sid === 'duffel') return -0.02;
  if (sid === 'hiking') return 0.05;
  return 0.02;
}

/** Avatar Builder: clone shared geos to the torso back, plus live over-shoulder straps. */
export function addBagToBuilder(B, c, o, style) {
  const sid = styleId(style);
  const y = (c.P.Spine01 ? c.P.Spine01.y : 1.05) + styleY(sid);
  // Sit snug on the back: contact plane z=0 at the torso back, nudged slightly into the body.
  const z = c.torsoZ(y, true) + 0.006;
  const geos = bagStyleGeos(sid);
  const place = (geo, mat) => { if (geo) B.add(geo.clone(), mat, [0, y, z]); };
  place(geos.body, 'a');
  place(geos.trim, 'b');
  place(geos.metal, 'm');
  // Never query torsoZ above the shoulders — neck/head samples pull the strap into a halo.
  const maxY = (c.P.neck ? c.P.neck.y : y + 0.16) - 0.03;
  const front = (yy) => c.torsoZ(Math.min(yy, maxY), false) + 0.008;
  const back = (yy) => c.torsoZ(Math.min(yy, maxY), true) - 0.012;
  // Front run of the shoulder straps: sit ON the chest / shirt (clear of the garment shell), never sunk into it.
  const frontS = (yy) => c.torsoZ(Math.min(yy, maxY), false) + 0.026;
  if (sid === 'duffel') {
    const sh = Math.min(y + 0.16, maxY);
    B.tube([
      [-0.15, y + 0.06, z - 0.12],
      [-0.16, y + 0.12, z - 0.10],
      [-0.17, sh, back(sh) - 0.03],
      [-0.18, sh - 0.02, back(sh) * 0.4 + front(sh) * 0.6],
      [-0.16, y + 0.10, front(y + 0.10) - 0.01],
      [-0.04, y + 0.02, front(y + 0.02) - 0.015],
      [0.10, y, back(y) - 0.04],
      [0.16, y + 0.04, z - 0.10],
    ], 0.012, 'b', false, 20, 5);
    return;
  }
  // Shoulder straps: a flat band routed over the top of each shoulder and laid on the shirt contour.
  // Each station is measured against the body surface at the strap's own x (surfFront / surfBack / surfTop / surfSide),
  // so the band hugs the tee instead of using the centre-chest depth (which juts out at the curved sides).
  if (typeof c.surfFront === 'function') {
    const neckY = c.P.neck ? c.P.neck.y : y + 0.2;
    const armX = c.P.LeftArm ? Math.abs(c.P.LeftArm.x) : 0.15;
    const gap = 0.0055; // band centre sits this far + half thickness outside the shirt
    for (const s of [-1, 1]) {
      const X = Math.min(Math.max(armX * 0.64, 0.078), 0.125);
      const stations = strapStations(c, s, X, y, bot0(sid, y), neckY, gap);
      B.add(strapRibbon(stations, 0.03, 0.007), 'b');
    }
    return;
  }
  // Fallback (no surface measurements): original centre-depth path.
  const top = y + (sid === 'hiking' ? 0.16 : 0.13);
  const sh = Math.min(y + (sid === 'hiking' ? 0.18 : 0.16), maxY);
  const bot = y + (sid === 'hiking' ? -0.16 : -0.13);
  for (const s of [-1, 1]) {
    const pts = [
      [s * 0.10, top, back(top) - 0.08],
      [s * 0.13, top + 0.02, back(top) - 0.04],
      [s * 0.145, sh, back(sh) - 0.01],
      [s * 0.14, sh - 0.03, back(sh) * 0.55 + front(sh) * 0.45],
      [s * 0.13, sh - 0.09, frontS(sh - 0.09)],
      [s * 0.11, y + 0.02, frontS(y + 0.02)],
      [s * 0.10, bot, back(bot) - 0.04],
    ];
    B.tube(pts, 0.014, 'b', false, 20, 5);
  }
}

function bot0(sid, y) { return y + (sid === 'hiking' ? -0.16 : -0.13); }

// Stations: { p: centre point, n: outward normal, w: width direction }
function strapStations(c, s, X, y, bot, neckY, gap) {
  const ax = Math.abs(X);
  const fz = (yy, x = ax) => c.surfFront(s * x, yy) ;
  const bz = (yy, x = ax) => c.surfBack(s * x, yy);
  const out = [];
  const add = (px, py, pz, nx, ny, nz) => out.push({ p: new THREE.Vector3(s * px, py, pz), n: new THREE.Vector3(s * nx, ny, nz).normalize() });
  // Shoulder crest: top of the shoulder at this x, between back and front.
  const zMid = (bz(neckY - 0.02) + fz(neckY - 0.04)) * 0.5;
  const crest = Math.min(c.surfTop(s * ax, null), neckY + 0.01);
  const half = 0.0035 + gap;
  // back: from the top of the pack up to the shoulder
  const zb0 = bz(bot) - 0.012;
  add(ax * 0.95, bot + 0.02, Math.min(zb0, c.surfBack(s * ax * 0.95, bot) - half), 0, 0, -1);
  const yb1 = bot + (crest - bot) * 0.45;
  add(ax, yb1, bz(yb1) - half, 0, 0, -1);
  const yb2 = crest - 0.035;
  add(ax, yb2, bz(yb2) - half, 0, 0.35, -1);
  // over the top of the shoulder
  const zbTop = bz(crest - 0.03);
  add(ax, crest - 0.012, zbTop - half * 0.6, 0, 0.8, -0.6);
  add(ax, crest + half, zMid - 0.005, 0, 1, 0);
  const zfTop = fz(crest - 0.035);
  add(ax, crest - 0.012, zfTop * 0.55 + zMid * 0.1 + 0.012, 0, 0.8, 0.6);
  // down the front of the shoulder / chest, flush on the shirt
  const frontYs = [crest - 0.04, crest - 0.075, crest - 0.11, y + 0.03, y - 0.02];
  for (const yy of frontYs) {
    if (yy <= bot + 0.035) continue;
    const x = ax * (yy < y + 0.03 ? 1.0 : 1.0);
    add(x, yy, fz(yy, x) + half, 0, 0.15, 1);
  }
  // lower front, then wrap outward / back under the arm to the bottom of the pack
  const yl = bot + 0.03;
  const xl = ax * 1.02;
  add(xl, yl, fz(yl, xl) + half, 0, 0, 1);
  const ys = bot + 0.005;
  const sideX = c.surfSide(ys, fz(ys, xl) * 0.45, s);
  add(Math.max(sideX, xl) + half * 0.8, ys, fz(ys, xl) * 0.45, 1, 0, 0.25);
  const sideB = c.surfSide(bot, bz(bot) * 0.5, s);
  add(Math.max(sideB, xl) + half * 0.6, bot - 0.005, bz(bot) * 0.5, 1, 0, -0.3);
  add(ax * 0.95, bot - 0.012, bz(bot) - half - 0.004, 0.2, 0, -1);
  return out;
}

// Flat band through stations: thin along the outward normal, wide across the strap.
function strapRibbon(st, width, thick) {
  const curve = new THREE.CatmullRomCurve3(st.map(q => q.p), false, 'centripetal');
  const N = 56;
  const pos = [], idx = [];
  const hw = width / 2, ht = thick / 2;
  const T = new THREE.Vector3(), Nn = new THREE.Vector3(), Wd = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = curve.getPoint(t);
    curve.getTangent(t, T).normalize();
    // interpolate outward normal from stations
    const f = t * (st.length - 1), k = Math.min(st.length - 2, Math.floor(f)), u = f - k;
    Nn.copy(st[k].n).lerp(st[k + 1].n, u);
    Nn.addScaledVector(T, -Nn.dot(T));
    if (Nn.lengthSq() < 1e-6) Nn.set(0, 0, 1);
    Nn.normalize();
    Wd.crossVectors(T, Nn).normalize();
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      pos.push(p.x + Wd.x * hw * a + Nn.x * ht * b, p.y + Wd.y * hw * a + Nn.y * ht * b, p.z + Wd.z * hw * a + Nn.z * ht * b);
    }
  }
  for (let i = 0; i < N; i++) {
    const a = i * 4, b = (i + 1) * 4;
    for (let e = 0; e < 4; e++) {
      const e2 = (e + 1) % 4;
      idx.push(a + e, b + e, b + e2, a + e, b + e2, a + e2);
    }
  }
  // end caps
  idx.push(0, 2, 1, 0, 3, 2);
  const e0 = N * 4; idx.push(e0, e0 + 1, e0 + 2, e0, e0 + 2, e0 + 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

