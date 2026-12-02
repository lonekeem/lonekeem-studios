// v1.9.163 (AQG-83): original low, wide cartoon sports cars ("Quiet Falls Comet"). Smooth rounded body built from a
// side profile with real wheel arches, a dark glass bubble canopy, a rear wing, slim lights. No brands or logos.
// Procedural three.js only (no paid assets). The fastest cars in the game: see SPORT_TUNE in cars.js.
import * as THREE from 'three';
import { toCreasedNormals, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { carMats, carWheel, detailOf, prepWheel } from './carKit.js';

export const SPORT_LEN = 4.6;
const L = SPORT_LEN, W = 1.98, TIRE_R = .35, TIRE_W = .3, WF = 1.4, WR = -1.34;

function smooth(g, crease = Math.PI / 4) {
  try { g.deleteAttribute('normal'); const s = toCreasedNormals(g, crease); g.dispose(); return s; } catch (e) { g.computeVertexNormals(); return g; }
}
// extrude a (z, y) side profile across the car width, centred on x = 0
function extrudeSide(shape, width, bevel, curveSegs, bevelSegs) {
  const depth = Math.max(.02, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * .6, bevelSegments: bevelSegs, curveSegments: curveSegs, steps: 1 });
  g.rotateY(-Math.PI / 2); // shape x -> world z, extrude z -> world -x
  g.translate(depth / 2, 0, 0);
  return g;
}

function bodyShape() {
  const s = new THREE.Shape();
  const zF = L / 2, zR = -L / 2, yB = .24, ar = .55;
  s.moveTo(zF - .12, yB);
  s.quadraticCurveTo(zF + .06, yB + .02, zF, .44); // front face
  s.quadraticCurveTo(zF - .06, .62, zF - .42, .68); // nose
  s.quadraticCurveTo(1.25, .86, .66, .86); // long hood over the front wheels
  s.lineTo(-.95, .9); // beltline under the canopy
  s.quadraticCurveTo(-1.7, .93, -2.12, .98); // rear deck
  s.lineTo(zR + .06, 1.02); // ducktail lip
  s.quadraticCurveTo(zR - .06, .96, zR, .66); // tail
  s.quadraticCurveTo(zR + .02, yB + .04, zR + .14, yB);
  // underside with real arches (rear then front)
  s.lineTo(WR - ar, yB); s.absarc(WR, TIRE_R - .02, ar, Math.PI, 0, true); s.lineTo(WR + ar, yB);
  s.lineTo(WF - ar, yB); s.absarc(WF, TIRE_R - .02, ar, Math.PI, 0, true); s.lineTo(WF + ar, yB);
  s.lineTo(zF - .12, yB);
  return s;
}
function canopyShape() {
  const s = new THREE.Shape();
  s.moveTo(.78, .8);
  s.quadraticCurveTo(.34, 1.06, -.12, 1.17); // raked windshield
  s.quadraticCurveTo(-.55, 1.23, -.9, 1.17); // roof
  s.quadraticCurveTo(-1.45, 1.04, -1.85, .9); // fastback
  s.lineTo(.78, .8);
  return s;
}
// pinch the sides: narrower toward the roof (tumblehome) and toward the nose / tail so it reads rounded, not a slab
function taper(g, k) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const top = Math.max(0, (y - .55) / .7), nose = Math.max(0, (z - 1.5) / .9), tail = Math.max(0, (-z - 1.7) / .7);
    p.setX(i, x * (1 - k * top * top) * (1 - .16 * nose * nose) * (1 - .06 * tail)); }
  p.needsUpdate = true;
}
function box(w, h, d, x, y, z) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; }
function rounded(w, h, d, r, x, y, z, segs = 2) {
  const sh = new THREE.Shape(); const hw = w / 2 - r, hh = h / 2 - r;
  sh.moveTo(-hw, -h / 2); sh.lineTo(hw, -h / 2); sh.quadraticCurveTo(w / 2, -h / 2, w / 2, -hh); sh.lineTo(w / 2, hh); sh.quadraticCurveTo(w / 2, h / 2, hw, h / 2); sh.lineTo(-hw, h / 2); sh.quadraticCurveTo(-w / 2, h / 2, -w / 2, hh); sh.lineTo(-w / 2, -hh); sh.quadraticCurveTo(-w / 2, -h / 2, -hw, -h / 2);
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(.01, d - r * 2), bevelEnabled: true, bevelThickness: r, bevelSize: r * .5, bevelSegments: segs, curveSegments: 4 });
  g.translate(0, 0, -(d - r * 2) / 2); g.translate(x, y, z); return g;
}

/** build one sports car prototype (tinted later by cars.js through the 'body' mesh) */
export function buildSportsCar(Q = { name: 'med' }, opt = {}) {
  const Qd = detailOf(Q); const M = carMats(Q);
  const curve = Qd >= 2 ? 28 : Qd >= 1 ? 20 : 12, bseg = Qd >= 1 ? 5 : 3;
  const root = new THREE.Group(); root.name = 'car-sports'; root.userData.proc = 1; root.userData.L = L; root.userData.kind = 'sports';
  const add = (g, mat, name, shadow = false) => { if (!g) return null; const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = shadow; m.receiveShadow = shadow; root.add(m); return m; };
  // body (smooth creased normals so it reads glossy, not faceted)
  const body0 = extrudeSide(bodyShape(), W, .2, curve, bseg);
  taper(body0, .2);
  const body = smooth(body0, Math.PI / 3.2);
  add(body, M.paint(opt.tint || '#c81e2a'), 'body', true);
  // canopy: dark glossy glass bubble + a thin body-coloured roof spine
  const can0 = extrudeSide(canopyShape(), W * .74, .16, curve, bseg); taper(can0, .3);
  const can = smooth(can0, Math.PI / 3);
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0e1620', metalness: .6, roughness: .07, envMapIntensity: 1.6 });
  add(can, glassMat, 'glass', true);
  // dark parts: splitter, side skirts, side intakes, diffuser, hood vents, wing, mirrors
  const dark = [];
  dark.push(rounded(W * .86, .06, .34, .025, 0, .23, L / 2 - .16));
  for (const s of [-1, 1]) {
    dark.push(rounded(.06, .1, 1.5, .03, s * (W / 2 - .02), .3, .03));
    dark.push(rounded(.05, .2, .55, .05, s * (W / 2 - .01), .58, -.7)); // side intake
    dark.push(rounded(.14, .07, .16, .03, s * (W * .37 + .12), .98, .55)); // mirror
    dark.push(box(.05, .2, .1, s * .62, 1.1, -1.98)); // wing struts
  }
  dark.push(rounded(1.74, .045, .34, .02, 0, 1.2, -2.02)); // rear wing
  for (const s of [-1, 1]) dark.push(rounded(.05, .16, .4, .02, s * .88, 1.21, -2.02)); // end plates
  dark.push(rounded(W * .7, .1, .26, .03, 0, .3, -L / 2 + .02)); // diffuser
  for (const s of [-1, 1]) dark.push(rounded(.28, .03, .34, .012, s * .32, .875, 1.25)); // hood vents
  add(mergeGeometries(dark.map(g => g.index ? g.toNonIndexed() : g).map(g => { g.deleteAttribute('uv'); return g; }), false), M.dark, 'trim', false);
  // chrome twin exhausts
  const ex = [];
  for (const s of [-1, 1]) { const c = new THREE.CylinderGeometry(.06, .06, .16, 14, 1, false); c.rotateX(Math.PI / 2); c.translate(s * .42, .36, -L / 2 - .12); ex.push(c); }
  add(mergeGeometries(ex, false), M.chrome, 'chrome', false);
  // lights: slim slanted headlights, a full-width tail bar
  const hl = []; for (const s of [-1, 1]) { const g = rounded(.4, .07, .2, .025, 0, 0, 0); g.rotateX(-.55); g.rotateY(s * .18); g.translate(s * .55, .55, L / 2 + .02); hl.push(g); }
  add(mergeGeometries(hl.map(g => g.index ? g.toNonIndexed() : g), false), M.head, 'headLenses', false);
  add(rounded(1.5, .07, .12, .02, 0, .9, -L / 2 - .1), M.tail, 'tailLenses', false);
  // simple dark interior hint under the canopy (driver seat back)
  add(box(.5, .4, .1, .38, 1.0, -.55), M.seat, 'seats', false);
  // wheels: big rims, flush with the body side
  const S = { tireR: TIRE_R, tireW: TIRE_W };
  // satin silver rims (full chrome mirrored the sky and read blue in game)
  const rimMat = new THREE.MeshStandardMaterial({ color: '#d6d6d4', metalness: .25, roughness: .38, emissive: '#3a3a3a', emissiveIntensity: .25, envMapIntensity: .6 }); // v1.9.172: neutral silver (the blue-grey #c9cdd3 at metalness .55 took the sky/hemi tint and read lavender)
  // dark brake disc inside each rim so you never see the body through the spokes
  const hubG = new THREE.CircleGeometry(TIRE_R * .62, 20), hubM = new THREE.MeshStandardMaterial({ color: '#2a2c30', metalness: .4, roughness: .5, side: THREE.DoubleSide });
  const xw = W / 2 - TIRE_W * .5 - .02;
  for (const [name, x, z] of [['wheel-front-left', xw, WF], ['wheel-front-right', -xw, WF], ['wheel-back-left', xw, WR], ['wheel-back-right', -xw, WR]]) {
    const w = carWheel(S, Math.max(2, Qd), M); w.name = name; prepWheel(w, TIRE_R); w.traverse(o => { if (o.isMesh && (o.material === M.chrome || o.material === M.rim)) o.material = rimMat; }); const hub = new THREE.Mesh(hubG, hubM); hub.rotation.y = Math.PI / 2; w.add(hub); w.position.set(x, TIRE_R, z); root.add(w);
  }
  return root;
}
