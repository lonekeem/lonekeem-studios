// AQG-84 wildlife for the open world: white-tailed deer (does + bucks) and a few moose that graze, wander and flee
// from players, cars and zombies. Zombies that spot a deer chase it; if one catches it, the deer goes down and the
// zombie kneels to feed (zombies.js 'prey' / 'feed' states call Z.prey). Hunting: any gun, melee or blast can drop
// a deer; "Harvest venison" on the carcass (the normal use button) gives raw venison (bag weight applies) and
// "Cook venison" at a campfire turns it into cooked venison that heals. Carcasses fade out slowly, never pop.
// Perf: every live animal is drawn with 5 InstancedMeshes total (body, head, legs, two antler kinds), herds only
// exist near players, and a carcass is one merged mesh plus a small pool decal.
// Multiplayer: the zombie host (zedSync) simulates wildlife and sends compact rows inside its zed snapshot;
// everyone else interpolates. Without a wildlife-aware host (alone, or an older host) each client simulates locally.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry, bloodTex, angDiff } from './kit.js';
import { CFG, TOWN } from './map.js';
import { heightAt, inSea, inRiver, onAnyRoad } from './wilds.js';
import { bloodyMouth } from '../../game/gore.js';
import { addSeat, byId } from './rest.js';

const PHONE = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const WAKE = PHONE ? 150 : 175, SLEEP = 245, MAX = 34, MAX_CARC = 6;
// Herd sites near the roads you drive. [x, z, count, moose]
const SITES = [
  [44, 222, 4, 0], [-70, 300, 3, 0], [250, -110, 3, 0], [246, 140, 3, 0], [-300, -48, 4, 0], [-318, 70, 3, 0], [52, -252, 4, 0], [-90, -300, 3, 0],
  [452, 318, 4, 0], [-520, 380, 2, 1], [520, -480, 4, 0], [-400, -330, 3, 0], [610, -110, 3, 0], [-640, 140, 3, 0], [120, 400, 2, 1], [-80, -560, 3, 0],
  [600, 560, 3, 0], [-600, -600, 2, 1], [1150, 120, 3, 0], [-1150, 60, 3, 0], [90, 1050, 2, 0], [60, -1050, 3, 0],
];
// Campfires: hunter camps, trailheads, cabins, and a safe spot near town spawn. Exact spot is nudged to clear ground on first approach.
const FIRES = [[-14, 46], [-268, -22], [12, 256], [16, -300], [-560, 60], [470, 392], [640, -40], [96, -440], [-470, -410], [-500, 408], [140, 452], [1080, 70], [-1100, 20], [40, 960], [-20, -1000]];
const FIRE_LOGS = [[1.7, .3, 1.4], [-1.5, .9, .4], [.2, -1.8, 0]]; // [x, z, yaw] of the three sit-logs around each fire, facing inward
const SPECIES = {
  deer: { sc: 1, legK: 1, tint: '#ffffff', hp: 55, run: 7.2, stam: 5, meat: 2, r: .45 },
  moose: { sc: 1.5, legK: 1.22, tint: '#8a6a58', hp: 170, run: 6.0, stam: 4, meat: 4, r: .75 },
};
const HIP_Y = .86, BODY_UP = .07, HIPS = [[.12, .36], [-.12, .36], [.12, -.36], [-.12, -.36]]; // FL FR HL HR
const ITEM_RAW = 'raw_venison', ITEM_COOKED = 'cooked_venison';

function paint(g, color) {
  if (g.index) g = g.toNonIndexed();
  const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g;
}
const at = (g, x, y, z) => { g.translate(x, y, z); return g; };
let GEO = null;
function geos() {
  if (GEO) return GEO;
  const tan = new THREE.Color('#9a6b45'), belly = new THREE.Color('#e9ddc6'), rump = new THREE.Color('#f1e9dc');
  // body: smooth capsule along z, belly + rump colour from normals
  const shade = (g, rumpZ) => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const ny = n.getY(i), z = p.getZ(i); const k = Math.min(1, Math.max(0, (-ny - .2) / .5)); c.copy(tan).lerp(belly, k); if (rumpZ != null && z < rumpZ && ny > -.3 && ny < .35 && Math.abs(n.getX(i)) < .4) c.lerp(rump, .7); a.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g; };
  const body = new THREE.CapsuleGeometry(.24, .6, 6, 14); body.rotateX(Math.PI / 2); body.scale(.86, 1, 1);
  const chest = new THREE.SphereGeometry(.27, 14, 10); chest.scale(.86, 1.08, 1); chest.translate(0, -.01, .3);
  const haunch = new THREE.SphereGeometry(.26, 14, 10); haunch.scale(.9, 1.02, 1); haunch.translate(0, .02, -.3);
  const parts0 = [shade(body), shade(chest), shade(haunch, -.53)];
  const tail = at(paint(new THREE.SphereGeometry(.075, 8, 6).scale(1, 1.5, .7), '#f4eee4'), 0, .12, -.6);
  const tailTop = at(paint(new THREE.SphereGeometry(.05, 6, 5).scale(1, 1.4, .6), '#7a5234'), 0, .18, -.58);
  GEO = { body: mergeGeometries([...parts0, tail, tailTop]) };
  // head + neck around the neck pivot (front top of the body)
  const neck = paint(new THREE.CylinderGeometry(.075, .125, .64, 10), '#94673f'); neck.translate(0, .32, 0); neck.rotateX(.61);
  const tip = new THREE.Vector3(0, .64 * Math.cos(.61), .64 * Math.sin(.61));
  const hd = (g, c, x, y, z) => at(paint(g, c), tip.x + x, tip.y + y, tip.z + z);
  const head = new THREE.SphereGeometry(.13, 12, 9); head.scale(1, .92, 1.55); head.rotateX(.28);
  const parts = [neck, hd(head, '#9a6b45', 0, .05, .07), hd(new THREE.SphereGeometry(.085, 10, 8).scale(1, .85, 1.25), '#c8a684', 0, -.02, .25), hd(new THREE.SphereGeometry(.036, 8, 6), '#1c1814', 0, .0, .34),
    hd(new THREE.SphereGeometry(.026, 6, 5), '#141210', .085, .08, .11), hd(new THREE.SphereGeometry(.026, 6, 5), '#141210', -.085, .08, .11),
    hd(new THREE.SphereGeometry(.07, 8, 6).scale(.8, 1, .8), '#f1e9dc', 0, -.12, -.02)];
  for (const s of [1, -1]) { const e = new THREE.ConeGeometry(.055, .2, 8); e.scale(1, 1, .45); e.rotateZ(-s * .95); parts.push(hd(e, '#8a5f3e', s * .12, .15, -.04)); }
  GEO.head = mergeGeometries(parts);
  // antlers (buck): two curved beams with tines; moose: broad palms
  const ant = [];
  for (const s of [1, -1]) {
    const beam = (x0, y0, z0, x1, y1, z1, r) => { const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), d = b.clone().sub(a), L = d.length(); const g = new THREE.CylinderGeometry(r * .7, r, L, 6); g.translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(tip.x + a.x, tip.y + a.y, tip.z + a.z); return paint(g, '#d9cbb0'); };
    ant.push(beam(s * .05, .13, 0, s * .17, .3, -.06, .02), beam(s * .17, .3, -.06, s * .2, .42, .06, .016), beam(s * .2, .42, .06, s * .14, .5, .16, .012), beam(s * .19, .36, -.02, s * .24, .5, -.04, .011), beam(s * .2, .42, .06, s * .26, .55, .07, .01));
  }
  GEO.antBuck = mergeGeometries(ant);
  const pal = [];
  for (const s of [1, -1]) { const p = new THREE.BoxGeometry(.34, .035, .2); p.rotateZ(s * .35); pal.push(at(paint(p, '#cdb995'), tip.x + s * .26, tip.y + .2, tip.z - .03)); const b = new THREE.CylinderGeometry(.02, .025, .14, 6); b.rotateZ(s * 1.1); pal.push(at(paint(b, '#cdb995'), tip.x + s * .1, tip.y + .14, tip.z - .03));
    for (let k = 0; k < 3; k++) { const t2 = new THREE.ConeGeometry(.018, .1, 5); pal.push(at(paint(t2, '#cdb995'), tip.x + s * (.3 + k * .06), tip.y + .28 + k * .02, tip.z - .03 + (k - 1) * .06)); } }
  GEO.antMoose = mergeGeometries(pal);
  // leg: thigh blob, slim shank, dark hoof; origin at the hip, extends down HIP_Y
  GEO.leg = mergeGeometries([at(paint(new THREE.SphereGeometry(.1, 9, 7).scale(1, 1.7, 1.25), '#94673f'), 0, -.12, 0), at(paint(new THREE.CylinderGeometry(.05, .032, .72, 8), '#8a6040'), 0, -.46, 0), at(paint(new THREE.CylinderGeometry(.036, .04, .07, 8), '#2a2420'), 0, -.83, 0)]);
  GEO.tip = tip;
  return GEO;
}

export function createWildlife({ scene, W, Z, net, getPlayers, cars, onSound }) {
  const G = geos();
  const col = W.col;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: 0 });
  const mk = (geo, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.name = 'wildlife'; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color('#fff')); scene.add(m); return m; };
  const IM = { body: mk(G.body, MAX), head: mk(G.head, MAX), leg: mk(G.leg, MAX * 4), antBuck: mk(G.antBuck, MAX), antMoose: mk(G.antMoose, 8) };
  const rnd = mulberry(8484);
  const animals = [], carcs = [], fires = [];
  const sites = SITES.map(([x, z, n, moose], i) => ({ i, x, z, n, moose: !!moose, awake: false, serial: 0, bad: false, nextWake: 0 }));
  let t = 0, siteT = 0, lastSnapAt = -1e9, fireT = 0, feedChkT = 0;
  const S = { awake: 0, alive: 0, carcasses: 0, killedByZombie: 0, killedByCar: 0, killedByPlayer: 0, harvested: 0, cooked: 0 };

  const groundOk = (x, z, pad = .6) => !col.hit(x, z, pad) && !inSea(x, z, 2) && !inRiver(x, z, 2) && heightAt(W, x, z) < .9 && !(Math.abs(x) > 1395 || Math.abs(z) > 1215);
  const isAuthority = () => !Z || Z.authority !== false || (t - lastSnapAt) > 3;
  const players = () => { try { return getPlayers() || []; } catch (e) { return []; } };
  const minPD = (x, z, P) => { let m = 1e9; for (const p of P) m = Math.min(m, Math.hypot(p.x - x, p.z - z)); return m; };

  function makeAnimal(site, x, z, kind, buck, id) {
    const sp = SPECIES[kind];
    const a = { id, site: site ? site.i : -1, kind, buck: !!buck, sp, x, z, y: heightAt(W, x, z), ry: rnd() * 6.28, st: 'graze', stT: 1 + rnd() * 4, hp: sp.hp, v: 0, ph: rnd() * 6, pitch: 1.2, pitchT: 1.2, stam: sp.stam, hx: x, hz: z, fx: 0, fz: 0, thr: null, react: 0, scanT: rnd() * .2, tint: new THREE.Color(sp.tint).multiplyScalar(.9 + rnd() * .2) };
    animals.push(a); return a;
  }
  function wake(s) {
    const r = mulberry(s.i * 977 + s.serial * 31 + 7);
    let cx = s.x, cz = s.z, ok = groundOk(cx, cz, 1.5);
    for (let k = 0; k < 40 && !ok; k++) { const a = r() * 6.28, d = 6 + r() * 30; cx = s.x + Math.cos(a) * d; cz = s.z + Math.sin(a) * d; ok = groundOk(cx, cz, 1.5); }
    if (!ok) { s.bad = true; return; }
    s.awake = true; s.cx = cx; s.cz = cz;
    const alive = animals.filter(a => a.site === s.i).length;
    for (let k = alive; k < s.n && animals.length < MAX; k++) {
      let x = cx, z = cz; for (let q = 0; q < 12; q++) { const a = r() * 6.28, d = 1.5 + r() * 9; x = cx + Math.cos(a) * d; z = cz + Math.sin(a) * d; if (groundOk(x, z)) break; }
      const kind = s.moose && k === 0 ? 'moose' : 'deer';
      const an = makeAnimal(s, x, z, kind, kind === 'deer' && k === 0, s.i * 1000 + (s.serial++ % 1000)); an.hx = cx; an.hz = cz; an.ry = r() * 6.28;
    }
  }
  function sleep(s) { s.awake = false; for (let i = animals.length - 1; i >= 0; i--) if (animals[i].site === s.i) animals.splice(i, 1); }

  // ---------- carcasses ----------
  const poolMat = new THREE.MeshBasicMaterial({ map: bloodTex(7), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, color: '#8a8a8a' });
  const poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  function carcassGeo(a) {
    const sp = a.sp, M = (x, y, z, rx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(1, 1, 1));
    const hipY = HIP_Y * sp.legK, bodyY = hipY + BODY_UP;
    const list = [G.body.clone().applyMatrix4(M(0, bodyY, 0, 0)), G.head.clone().applyMatrix4(M(0, bodyY + .17, .36, .45))];
    HIPS.forEach(([hx, hz], i) => { const g = G.leg.clone(); g.scale(1, sp.legK, 1); g.applyMatrix4(M(hx, hipY, hz, (i < 2 ? .5 : -.45) + (i % 2 ? .15 : -.1))); list.push(g); });
    if (a.kind === 'moose') list.push(G.antMoose.clone().applyMatrix4(M(0, bodyY + .17, .36, .45))); else if (a.buck) list.push(G.antBuck.clone().applyMatrix4(M(0, bodyY + .17, .36, .45)));
    const g = mergeGeometries(list); list.forEach(q => q.dispose()); g.translate(0, -bodyY, 0); g.scale(sp.sc, sp.sc, sp.sc); g.computeBoundingSphere(); return g;
  }
  function toCarcass(a, cause, dir, o = {}) {
    const i = animals.indexOf(a); if (i >= 0) animals.splice(i, 1);
    if (carcs.some(c => c.id === a.id)) return carcs.find(c => c.id === a.id);
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, color: a.tint });
    const mesh = new THREE.Mesh(carcassGeo(a), m); mesh.castShadow = false;
    const outer = new THREE.Group(); outer.position.set(a.x, a.y, a.z); outer.rotation.y = a.ry; const inner = new THREE.Group(); inner.add(mesh); outer.add(inner); scene.add(outer);
    const pool = new THREE.Mesh(poolGeo, poolMat.clone()); pool.position.set(a.x, a.y + .04, a.z); pool.rotation.y = rnd() * 6; pool.scale.setScalar(.01); pool.renderOrder = 2; scene.add(pool);
    const side = rnd() < .5 ? 1 : -1;
    const c = { id: a.id, kind: a.kind, buck: a.buck, sp: a.sp, x: a.x, z: a.z, y: a.y, ry: a.ry, side, outer, inner, mesh, pool, fall: 0, life: 0, fade: 0, fading: false, feeders: 0, eaten: false, eatT: 0, meat: o.meat != null ? o.meat : a.sp.meat, harvested: false, cause, vx: dir ? dir.x * (o.fling || 0) : 0, vz: dir ? dir.z * (o.fling || 0) : 0, poolTo: cause === 'zombie' ? .9 : .7, idle: 0, carcass: true, gone: false };
    carcs.push(c); S.carcasses++;
    if (cause === 'zombie') S.killedByZombie++; else if (cause === 'car') S.killedByCar++; else S.killedByPlayer++;
    // keep the count small: the oldest one that nobody is eating starts its slow fade
    const live = carcs.filter(q => !q.fading); if (live.length > MAX_CARC) { const old = live.find(q => !q.feeders) || live[0]; old.fading = true; }
    return c;
  }
  function tickCarcass(c, dt) {
    if (c.fall < 1) { c.fall = Math.min(1, c.fall + dt * 1.9); const k = 1 - Math.pow(1 - c.fall, 2); c.inner.rotation.z = c.side * 1.48 * k; const sc = c.sp.sc, bodyY = (HIP_Y * c.sp.legK + BODY_UP) * sc; c.outer.position.y = c.y + bodyY + (.25 * sc - bodyY) * k; }
    if (c.vx || c.vz) { const nx = c.x + c.vx * dt, nz = c.z + c.vz * dt; if (!col.hit(nx, nz, .5)) { c.x = nx; c.z = nz; } c.vx *= Math.max(0, 1 - dt * 3.5); c.vz *= Math.max(0, 1 - dt * 3.5); if (Math.hypot(c.vx, c.vz) < .05) c.vx = c.vz = 0; c.outer.position.x = c.x; c.outer.position.z = c.z; c.pool.position.x = c.x; c.pool.position.z = c.z; }
    const want = c.poolTo * c.sp.sc * (c.eaten ? 1.5 : 1); const ps = c.pool.scale.x; if (ps < want) c.pool.scale.setScalar(Math.min(want, ps + dt * .12));
    if (c.feeders) { c.idle = 0; c.eatT += dt; c.eaten = true; if (c.eatT > 8 && c.meat > 1) c.meat = 1; if (c.eatT > 30) c.meat = 0; }
    else c.idle += dt;
    c.life += dt;
    if (isAuthority() && !c.fading && !c.feeders && (c.harvested ? c.idle > 10 : c.eaten ? c.idle > 25 : c.life > 90)) c.fading = true;
    if (c.fading && !c.feeders) {
      c.fade = Math.min(1, c.fade + dt / 9); // ~9 s slow fade
      const m = c.mesh.material; if (!m.transparent) { m.transparent = true; m.needsUpdate = true; }
      m.opacity = 1 - c.fade; c.pool.material.opacity = 1 - c.fade;
      if (c.fade >= 1) { c.gone = true; scene.remove(c.outer); scene.remove(c.pool); c.mesh.geometry.dispose(); m.dispose(); c.pool.material.dispose(); carcs.splice(carcs.indexOf(c), 1); }
    }
  }

  // ---------- campfires ----------
  let fireTex = null;
  function fireSpriteTex() { if (fireTex) return fireTex; const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); const gr = g.createRadialGradient(32, 40, 2, 32, 36, 30); gr.addColorStop(0, 'rgba(255,245,200,1)'); gr.addColorStop(.35, 'rgba(255,170,50,.9)'); gr.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.quadraticCurveTo(58, 40, 32, 62); g.quadraticCurveTo(6, 40, 32, 2); g.fill(); fireTex = new THREE.CanvasTexture(cv); fireTex.colorSpace = THREE.SRGBColorSpace; return fireTex; }
  const fireGeo = (() => { const parts = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; const s = paint(new THREE.IcosahedronGeometry(.17, 0).scale(1.2, .7, 1), i % 2 ? '#7d7a72' : '#8e8a80'); parts.push(at(s, Math.cos(a) * .62, .1, Math.sin(a) * .62)); }
    for (let i = 0; i < 4; i++) { const l = paint(new THREE.CylinderGeometry(.07, .08, .9, 7), i % 2 ? '#5e4128' : '#6b4a2e'); l.rotateZ(Math.PI / 2 - .35); l.rotateY(i * Math.PI / 4 * 2 + .3); parts.push(at(l, 0, .2, 0)); }
    parts.push(at(paint(new THREE.CylinderGeometry(.42, .45, .03, 12), '#2a2622'), 0, .02, 0));
    // log seats (offsets shared with placeFire seat registration)
    for (const [x, z, r] of FIRE_LOGS) { const s = paint(new THREE.CylinderGeometry(.2, .22, 1.3, 9), '#6b4a2e'); s.rotateZ(Math.PI / 2); s.rotateY(r); parts.push(at(s, x, .2, z)); }
    return mergeGeometries(parts); })();
  const fireMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 });
  function townRoad(x, z, pad) { if (Math.abs(x) > TOWN.x + 6 || Math.abs(z) > TOWN.z + 6) return false; for (const zz of CFG.ZR) if (Math.abs(z - zz) < 5 + pad) return true; for (const xx of CFG.XR) if (Math.abs(x - xx) < 5 + pad) return true; return false; }
  function placeFire(f) {
    let x = f.x0, z = f.z0, ok = false;
    for (let k = 0; k < 80 && !ok; k++) { if (k) { const a = k * 2.4, d = 1 + k * .45; x = f.x0 + Math.cos(a) * d; z = f.z0 + Math.sin(a) * d; } ok = !col.hit(x, z, 2.3) && !onAnyRoad(W, x, z, 3) && !townRoad(x, z, 2.5) && !inSea(x, z, 3) && !inRiver(x, z, 3) && heightAt(W, x, z) < .5; }
    if (!ok) { f.bad = true; return; }
    f.x = x; f.z = z; f.y = heightAt(W, x, z);
    const g = new THREE.Group(); g.position.set(x, f.y, z); g.name = 'campfire'; const base = new THREE.Mesh(fireGeo, fireMat); base.castShadow = false; base.receiveShadow = true; g.add(base);
    f.fl = []; for (let i = 0; i < 3; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireSpriteTex(), color: i ? '#ffb060' : '#ffe2a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true })); s.position.set((i - 1) * .12, .45, (i - 1) * .06); s.scale.set(.55, .8, 1); g.add(s); f.fl.push(s); }
    const glow = new THREE.Mesh(new THREE.CircleGeometry(1.6, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff9a40', transparent: true, opacity: .18, blending: THREE.AdditiveBlending, depthWrite: false })); glow.position.y = .05; g.add(glow); f.glow = glow;
    scene.add(g); f.g = g; f.placed = true;
    FIRE_LOGS.forEach(([sx, sz], i) => {
      col.add(x + sx - .35, x + sx + .35, z + sz - .35, z + sz + .35, 'seat', true, .45);
      const id = 'fire:' + Math.round(x * 10) + ':' + Math.round(z * 10) + ':log:' + i;
      if (!byId(W, id)) addSeat(W, { id, kind: 'log', x: x + sx, z: z + sz, ry: Math.atan2(-sx, -sz), slots: 2, slotGap: .5, back: 0, sitY: f.y, hipY: f.y + .46, reach: 1.55 });
    });
    col.add(x - .55, x + .55, z - .55, z + .55, 'fire', true);
  }
  for (const [x, z] of FIRES) fires.push({ x0: x, z0: z, x, z, placed: false, bad: false });
  // Town campfire is next to Willow Park — place it now so the log seats are ready at spawn.
  for (const f of fires) if (!f.placed && !f.bad && Math.hypot(f.x0, f.z0) < 90) placeFire(f);
  function tickFires(dt, P) {
    if ((fireT -= dt) <= 0) { fireT = .5; for (const f of fires) { if (f.bad) continue; const d = minPD(f.x, f.z, P); if (!f.placed && d < 140) placeFire(f); if (f.g) f.g.visible = d < 160; } }
    for (const f of fires) { if (!f.g || !f.g.visible) continue; f.fl.forEach((s, i) => { const k = Math.sin(t * (9 + i * 2.3) + i * 1.7) * .5 + .5; s.scale.set(.45 + k * .2, .7 + k * .35 - i * .1, 1); s.position.y = .42 + k * .06; s.material.opacity = .75 + k * .25; }); f.glow.material.opacity = .14 + Math.sin(t * 11) * .03; }
  }

  // ---------- simulation ----------
  const flee = (a, fx, fz, why) => { const d = Math.hypot(a.x - fx, a.z - fz) || 1; const j = (rnd() - .5) * .6; const ang = Math.atan2((a.x - fx) / d, (a.z - fz) / d) + j; a.fx = Math.sin(ang); a.fz = Math.cos(ang); if (a.st !== 'flee') { a.st = 'flee'; a.stT = 4 + rnd() * 3; } else a.stT = Math.max(a.stT, 3); a.why = why; };
  function scan(a, P) {
    let best = null, bd = 1e9, bx = 0, bz = 0, why = '';
    const grazing = a.st === 'graze';
    for (const p of P) { const d = Math.hypot(p.x - a.x, p.z - a.z); const r = p.drv ? 30 : p.crouch ? 8 : 16; if (d < r && d < bd) { bd = d; best = p; bx = p.x; bz = p.z; why = 'player'; } else if (d < r * 1.5 && a.st !== 'flee' && !best) { a.st = 'alert'; a.stT = 1.6; a.lookX = p.x; a.lookZ = p.z; } }
    if (Z && Z.zombies) for (const z of Z.zombies) { if (z.dead || !z.root) continue; const q = z.root.position; const d = Math.hypot(q.x - a.x, q.z - a.z); const r = z.prey === a ? (grazing ? 7 : 11) : (grazing ? 4.5 : 7); if (d < r && d < bd) { bd = d; best = z; bx = q.x; bz = q.z; why = 'zombie'; } }
    if (cars) for (const c of cars) { if (Math.abs(c.v || 0) < 3) continue; const d = Math.hypot(c.x - a.x, c.z - a.z); if (d < 24 && d < bd) { bd = d; best = c; bx = c.x; bz = c.z; why = 'car'; } }
    if (best) { if (grazing && why === 'zombie' && !a.react) { a.react = .7 + rnd() * .6; a.rx = bx; a.rz = bz; } else if (!grazing || why !== 'zombie') flee(a, bx, bz, why); }
  }
  function tryMove(a, dx, dz, dist) {
    for (const turn of [0, .55, -.55, 1.1, -1.1, 1.7, -1.7]) {
      const c = Math.cos(turn), s = Math.sin(turn); const ex = dx * c + dz * s, ez = -dx * s + dz * c;
      const nx = a.x + ex * dist, nz = a.z + ez * dist;
      if (groundOk(nx, nz, .45 * a.sp.sc)) { a.x = nx; a.z = nz; if (turn) { if (a.st === 'flee') { a.fx = ex; a.fz = ez; } else { a.tx = a.x + ex * 6; a.tz = a.z + ez * 6; } } return [ex, ez]; }
    }
    return null;
  }
  function stepAnimal(a, dt, P) {
    if ((a.scanT -= dt) <= 0) { a.scanT = .2 + rnd() * .1; scan(a, P); }
    if (a.react > 0) { a.react -= dt; a.pitchT = .2; if (a.react <= 0) { a.react = 0; flee(a, a.rx, a.rz, 'zombie'); } }
    let sp = 0, dir = null;
    a.stT -= dt;
    if (a.st === 'graze') { a.pitchT = 1.75; if (a.stT <= 0) { a.st = 'walk'; const ang = rnd() * 6.28, d = 4 + rnd() * 16; let tx = a.hx + Math.cos(ang) * d, tz = a.hz + Math.sin(ang) * d; a.tx = tx; a.tz = tz; a.stT = 8; } a.stam = Math.min(a.sp.stam, a.stam + dt * .5); }
    else if (a.st === 'walk') { a.pitchT = .35; const ex = a.tx - a.x, ez = a.tz - a.z, d = Math.hypot(ex, ez); if (d < .8 || a.stT <= 0) { a.st = 'graze'; a.stT = 3 + rnd() * 6; } else { dir = [ex / d, ez / d]; sp = 1.15; } a.stam = Math.min(a.sp.stam, a.stam + dt * .5); }
    else if (a.st === 'alert') { a.pitchT = -.15; if (a.lookX != null) { const want = Math.atan2(a.lookX - a.x, a.lookZ - a.z); a.ry += angDiff(a.ry, want) * Math.min(1, dt * 3); } if (a.stT <= 0) { a.st = 'graze'; a.stT = 2 + rnd() * 3; } }
    else if (a.st === 'flee') { a.pitchT = -.05; a.stam -= dt; sp = a.stam > 0 ? a.sp.run : 2.9; dir = [a.fx, a.fz]; if (a.stT <= 0) { a.st = 'walk'; a.hx = a.x; a.hz = a.z; a.tx = a.x + a.fx * 6; a.tz = a.z + a.fz * 6; a.stT = 4; } }
    // home drift: herds don't wander off forever
    if (Math.hypot(a.x - a.hx, a.z - a.hz) > 60 && a.st !== 'flee') { a.hx += (a.x - a.hx) * .5; a.hz += (a.z - a.hz) * .5; }
    if (dir && sp > 0) { const mv = tryMove(a, dir[0], dir[1], sp * dt); if (mv) { const want = Math.atan2(mv[0], mv[1]); a.ry += angDiff(a.ry, want) * Math.min(1, dt * (sp > 3 ? 7 : 3)); a.v += (sp - a.v) * Math.min(1, dt * 4); } else { a.v *= .5; if (a.st === 'walk') { a.st = 'graze'; a.stT = 2; } else if (a.st === 'flee') { const ang = Math.atan2(a.fx, a.fz) + (rnd() < .5 ? 1.6 : -1.6); a.fx = Math.sin(ang); a.fz = Math.cos(ang); } } }
    else a.v += (0 - a.v) * Math.min(1, dt * 5);
    a.y = heightAt(W, a.x, a.z);
    // cars: a fast car knocks the animal down (and the car loses some speed; a moose hurts)
    if (cars) for (const c of cars) { const v = Math.abs(c.v || 0); if (v < 3.5) continue; if (Math.abs(c.x - a.x) > 4 || Math.abs(c.z - a.z) > 4) continue; let hit = false; try { for (const [cx, cz] of c.circles()) if (Math.hypot(cx - a.x, cz - a.z) < (c.rad || .95) + a.sp.r) hit = true; } catch (e) { hit = Math.hypot(c.x - a.x, c.z - a.z) < 1.6 + a.sp.r; }
      if (hit) { const hd = { x: Math.sin(c.ry || 0) * Math.sign(c.v || 1), z: Math.cos(c.ry || 0) * Math.sign(c.v || 1) }; if (c.driver === 'me') { c.v *= a.kind === 'moose' ? .45 : .8; if (a.kind === 'moose') c.hp = Math.max(5, (c.hp || 100) - 18); } toCarcass(a, 'car', hd, { fling: Math.min(9, v * .45) }); onSound && onSound('thud', a.x, a.z); return false; } }
    return true;
  }
  function animate(a, dt) {
    a.pitch += (a.pitchT - a.pitch) * Math.min(1, dt * 3.2);
    const gallop = a.v > 3.2; a.ph += dt * (gallop ? a.v * 1.55 : a.v * 4.2 + (a.st === 'graze' ? 0 : 0)) / a.sp.sc;
    a.gallop = gallop;
  }
  // ---------- instancing ----------
  const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _t = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
  function render() {
    let n = 0, nb = 0, nm = 0;
    for (const a of animals) {
      if (n >= MAX) break;
      const sp = a.sp, sc = sp.sc, hipY = HIP_Y * sp.legK, amp = a.gallop ? .78 : Math.min(.42, a.v * .32);
      const bob = a.gallop ? Math.abs(Math.sin(a.ph)) * .1 : Math.abs(Math.sin(a.ph)) * .015 * Math.min(1, a.v);
      const pitchB = a.gallop ? Math.sin(a.ph) * .12 : (a.st === 'graze' ? .08 : 0);
      _q.setFromEuler(_e.set(0, a.ry, 0)); _m.compose(_p.set(a.x, a.y, a.z), _q, _s.set(sc, sc, sc));
      // body
      _t.compose(_p.set(0, hipY + BODY_UP + bob, 0), _q.setFromEuler(_e.set(pitchB, 0, 0)), _s.set(1, 1, 1)); _r.multiplyMatrices(_m, _t); IM.body.setMatrixAt(n, _r); IM.body.setColorAt(n, a.tint);
      // head (neck pivot on the front top of the body, follows the body pitch)
      const bodyM = _r.clone();
      _t.compose(_p.set(0, .17, .36), _q.setFromEuler(_e.set(a.pitch + Math.sin(t * 2 + a.id) * (a.st === 'graze' ? .06 : .02), 0, 0)), _s.set(1, 1, 1)); _r.multiplyMatrices(bodyM, _t); IM.head.setMatrixAt(n, _r); IM.head.setColorAt(n, a.tint);
      if (a.kind === 'moose') { IM.antMoose.setMatrixAt(nm, _r); IM.antMoose.setColorAt(nm, _c.set('#ffffff')); nm++; } else if (a.buck) { IM.antBuck.setMatrixAt(nb, _r); IM.antBuck.setColorAt(nb, _c.set('#ffffff')); nb++; }
      // legs
      for (let k = 0; k < 4; k++) {
        const [hx, hz] = HIPS[k];
        const off = a.gallop ? [0, .35, Math.PI, Math.PI + .35][k] : [0, Math.PI, Math.PI, 0][k];
        const sw = amp * Math.sin(a.ph + off) + (a.st === 'graze' && k < 2 ? .12 : 0);
        _t.compose(_p.set(hx, hipY + bob * .6, hz), _q.setFromEuler(_e.set(sw, 0, 0)), _s.set(1, sp.legK, 1)); _r.multiplyMatrices(_m, _t); IM.leg.setMatrixAt(n * 4 + k, _r); IM.leg.setColorAt(n * 4 + k, a.tint);
      }
      n++;
    }
    IM.body.count = IM.head.count = n; IM.leg.count = n * 4; IM.antBuck.count = nb; IM.antMoose.count = nm;
    for (const k in IM) { const m = IM[k]; m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
  }

  // ---------- zombies: chase + feed ----------
  const prey = {
    find(x, z, r, zed) {
      if (zed && zed.preyCool > t) return null;
      let best = null, bd = r;
      for (const a of animals) { const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; best = a; } }
      for (const c of carcs) { if (c.fading || c.feeders >= 2 || c.harvested) continue; const d = Math.hypot(c.x - x, c.z - z); if (d < bd * .8) { bd = d; best = c; } }
      if (best) zed.preyGive = 20;
      return best;
    },
    step(zed, dt) {
      const pp = zed.root.position;
      if (zed.st === 'feed') {
        const c = zed.eat; if (!c || c.gone || c.fading || Math.hypot(c.x - pp.x, c.z - pp.z) > 2.6 * c.sp.sc) { prey.release(zed); return null; }
        zed.feedT -= dt;
        const want = Math.atan2(c.x - pp.x, c.z - pp.z); zed.root.rotation.y += angDiff(zed.root.rotation.y, want) * Math.min(1, dt * 4);
        const a = zed.cur; if (zed.curName === 'Fixing_Kneeling' && a) { if (a.time >= 2.5 && !a.paused) { a.time = 2.5; a.clampWhenFinished = true; a.paused = true; } }
        else { // something (a finished one-shot restoring idle) took the clip: go straight back to the held kneel, no stand-up
          zed._kneelRe = (zed._kneelRe || 0) + 1; zed._kneelWhy = zed.curName; zed.oneShot = null;
          try { zed.play('Fixing_Kneeling', { force: true, fade: .12, speed: 1.4 }); const b = zed.cur; if (b && zed.curName === 'Fixing_Kneeling') { b.time = 2.5; b.clampWhenFinished = true; b.paused = true; } } catch (e) { /* clip */ } }
        if (zed.feedT <= 0) { zed.preyCool = t + 40; prey.release(zed); return null; }
        return { feed: true };
      }
      let o = zed.prey; if (!o || o.gone || (o.carcass && (o.fading || o.feeders >= 2 || o.harvested)) || (!o.carcass && animals.indexOf(o) < 0 && !carcs.some(c => c.id === o.id))) { zed.prey = null; return null; }
      if (!o.carcass && animals.indexOf(o) < 0) { o = zed.prey = carcs.find(c => c.id === o.id) || null; if (!o) return null; }
      zed.preyGive = (zed.preyGive || 20) - dt; if (zed.preyGive <= 0) { zed.prey = null; return null; }
      const ex = o.x - pp.x, ez = o.z - pp.z, d = Math.hypot(ex, ez) || 1;
      if (d < (o.carcass ? 1.25 : 1.2 + o.sp.r * .6)) {
        const c = o.carcass ? o : toCarcass(o, 'zombie', { x: ex / d, z: ez / d }, { fling: .6 });
        zed.st = 'feed'; zed.eat = c; zed.prey = null; c.feeders++; zed.feedT = 20 + Math.random() * 12;
        // kneel beside the body, on its flank
        const side = c.feeders === 1 ? 1 : -1, ang = c.ry + side * Math.PI / 2, rr = .75 * c.sp.sc;
        const nx = c.x + Math.sin(ang) * rr, nz = c.z + Math.cos(ang) * rr; if (!col.hit(nx, nz, .25)) { pp.x = nx; pp.z = nz; }
        zed.root.rotation.y = Math.atan2(c.x - pp.x, c.z - pp.z);
        zed.oneShot = null; try { zed.play('Fixing_Kneeling', { force: true, fade: .25, speed: 1.4 }); } catch (e) { /* clip */ }
        try { bloodyMouth(zed, .35); } catch (e) { /* gore */ }
        onSound && onSound('feed', c.x, c.z);
        return { feed: true };
      }
      return { dx: ex / d, dz: ez / d, sp: zed.runner ? 1.06 : 1.3 };
    },
    release(zed) {
      if (zed.eat) { zed.eat.feeders = Math.max(0, zed.eat.feeders - 1); zed.eat = null; }
      zed.prey = null; zed.feedT = 0;
      if (zed.curName === 'Fixing_Kneeling') { const a = zed.cur; if (a) { a.paused = false; a.timeScale = 1; } zed.curName = ''; try { zed.play('Walk_Loop', { force: true, fade: .3, speed: .6 }); } catch (e) { /* clip */ } }
    },
    // procedural chew on top of the frozen kneel: head dips and tugs, small bob
    feedPose(zed) {
      const B = (n) => zed.bone && zed.bone(n); const ph = t * 1.9 + (zed.id || 0);
      const cyc = ph % 3.2, dip = cyc < .5 ? cyc / .5 : cyc < 1.4 ? 1 - (cyc - .5) / .9 : 0, shake = cyc > .5 && cyc < 1.1 ? Math.sin(cyc * 40) * .25 : 0;
      const bob = Math.sin(t * 3.2 + (zed.id || 0)) * .03;
      const s2 = B('DEF-spine.002'), s3 = B('DEF-spine.003'), nk = B('DEF-neck'), hd = B('DEF-head');
      if (s2) s2.rotateX(.12 + dip * .1 + bob); if (s3) s3.rotateX(.14 + dip * .12 + bob * .6);
      if (nk) nk.rotateX(.08 + dip * .1); if (hd) { hd.rotateX(.06 + dip * .08); hd.rotateY(shake * .15); }
    },
  };
  if (Z) Z.prey = prey;

  // ---------- hunting ----------
  const _sc = new THREE.Vector3(), _oc = new THREE.Vector3();
  function raySphere(ray, cx, cy, cz, r) { _oc.copy(ray.origin).sub(_sc.set(cx, cy, cz)); const b = _oc.dot(ray.direction), c = _oc.lengthSq() - r * r, h = b * b - c; if (h < 0) return -1; const tt = -b - Math.sqrt(h); return tt > 0 ? tt : -1; }
  function rayHit(ray, maxT) {
    let best = null, bt = maxT;
    for (const a of animals) {
      const sc = a.sp.sc, by = a.y + (HIP_Y * a.sp.legK + BODY_UP) * sc, s = Math.sin(a.ry), c = Math.cos(a.ry);
      for (const [oz, oy, r] of [[.25, 0, .3], [-.25, 0, .3], [.6, .55, .2], [0, -.45, .2]]) { const tt = raySphere(ray, a.x + s * oz * sc, by + oy * sc, a.z + c * oz * sc, r * sc); if (tt > 0 && tt < bt) { bt = tt; best = a; } }
    }
    return best ? { a: best, t: bt } : null;
  }
  function hurt(a, dmg, dir, cause = 'player') {
    if (!a || animals.indexOf(a) < 0) return false;
    if (!isAuthority()) { try { net && net.evt({ t: 'wh', i: a.id, d: Math.round(dmg), x: dir ? +dir.x.toFixed(2) : 0, z: dir ? +dir.z.toFixed(2) : 0 }); } catch (e) { /* net */ } return true; }
    a.hp -= dmg;
    if (a.hp <= 0) { toCarcass(a, cause, dir, { fling: .8 }); return true; }
    if (dir) flee(a, a.x - dir.x * 5, a.z - dir.z * 5, 'shot');
    return true;
  }
  function hitNear(x, z, r, dmg, dir) { let n = 0; for (const a of animals.slice()) { if (Math.hypot(a.x - x, a.z - z) < r + a.sp.r) { hurt(a, dmg, dir); n++; } } return n; }
  function boom(x, z, R) { for (const a of animals.slice()) { const d = Math.hypot(a.x - x, a.z - z); if (d < R + a.sp.r) hurt(a, 400, { x: (a.x - x) / (d || 1), z: (a.z - z) / (d || 1) }, 'player'); } }
  function noise(x, z, r) { for (const a of animals) { const d = Math.hypot(a.x - x, a.z - z); if (d < r * .9) flee(a, x, z, 'noise'); } }

  // use-button actions: harvest and cook
  function acts(px, pz, { bag, toast }) {
    const L = [];
    for (const c of carcs) {
      if (c.fading || c.harvested) continue; const d = Math.hypot(c.x - px, c.z - pz); if (d > 2.4 * c.sp.sc) continue;
      if (c.feeders) continue;
      L.push({ label: c.meat > 0 ? 'Harvest venison' : 'Nothing left to take', d: d + .2, dur: c.meat > 0 ? 2.0 : 0, run: () => {
        if (c.meat <= 0) { toast('The zombies left nothing'); c.harvested = true; return; }
        const got = bag.add(ITEM_RAW, c.meat);
        if (!got) { toast('Your bag is too heavy'); return; }
        c.meat -= got; S.harvested += got;
        if (c.meat <= 0) { c.harvested = true; try { net && net.evt({ t: 'wv', i: c.id }); } catch (e) { /* net */ } }
        toast('+' + got + ' raw venison' + (c.meat > 0 ? ' (bag full)' : ''));
      } });
    }
    const raw = bag.count(ITEM_RAW);
    for (const f of fires) {
      if (!f.placed) continue; const d = Math.hypot(f.x - px, f.z - pz); if (d > 3.2) continue;
      L.push({ label: raw ? 'Cook venison (' + raw + ')' : 'Campfire: bring raw venison to cook', d: d + .3, dur: raw ? 2.6 : 0, run: () => {
        const n = bag.count(ITEM_RAW); if (!n) { toast('Hunt a deer and harvest it first'); return; }
        bag.remove(ITEM_RAW, n); const got = bag.add(ITEM_COOKED, n); S.cooked += got; toast('Cooked ' + got + ' venison'); onSound && onSound('cook', f.x, f.z);
      } });
    }
    return L;
  }

  // ---------- network ----------
  const SPN = { deer: 0, buck: 1, moose: 2 }, STN = { graze: 0, walk: 1, alert: 2, flee: 3 };
  function snapshot() {
    const P = players(); const rows = [];
    for (const a of animals) { if (minPD(a.x, a.z, P) > 200) continue; rows.push([a.id, Math.round(a.x * 10), Math.round(a.z * 10), Math.round(a.ry * 100), STN[a.st] || 0, a.kind === 'moose' ? 2 : a.buck ? 1 : 0, Math.round(a.v * 10)]); }
    for (const c of carcs) rows.push([c.id, Math.round(c.x * 10), Math.round(c.z * 10), Math.round(c.ry * 100), 9, c.kind === 'moose' ? 2 : c.buck ? 1 : 0, c.meat | 0, (c.fading ? 1 : 0) | (c.harvested ? 2 : 0) | (c.eaten ? 4 : 0), c.cause === 'zombie' ? 1 : c.cause === 'car' ? 2 : 0]);
    return rows;
  }
  const seenAt = new Map();
  function applySnap(rows) {
    if (!Array.isArray(rows)) return; lastSnapAt = t;
    for (const s of sites) s.awake = false; // host owns herds
    const now = t;
    for (const r of rows) {
      const id = r[0] | 0, x = r[1] / 10, z = r[2] / 10, ry = r[3] / 100, st = r[4] | 0, spn = r[5] | 0;
      seenAt.set(id, now);
      if (st === 9) {
        let c = carcs.find(q => q.id === id);
        if (!c) { let a = animals.find(q => q.id === id); if (!a) a = makeAnimal(null, x, z, spn === 2 ? 'moose' : 'deer', spn === 1, id); a.x = x; a.z = z; a.ry = ry; a.y = heightAt(W, x, z); c = toCarcass(a, r[8] === 1 ? 'zombie' : r[8] === 2 ? 'car' : 'player', null, { meat: r[6] | 0 }); }
        c.meat = Math.min(c.meat, r[6] | 0); const fl = r[7] | 0; if (fl & 1) c.fading = true; if (fl & 2) c.harvested = true; if (fl & 4) c.eaten = true;
        if (Math.hypot(c.x - x, c.z - z) > .05) { c.x = x; c.z = z; c.outer.position.x = x; c.outer.position.z = z; c.pool.position.x = x; c.pool.position.z = z; }
        continue;
      }
      let a = animals.find(q => q.id === id);
      if (!a) { if (carcs.some(q => q.id === id)) continue; a = makeAnimal(null, x, z, spn === 2 ? 'moose' : 'deer', spn === 1, id); a.ry = ry; }
      a.net = { x, z, ry, v: (r[6] | 0) / 10 }; a.st = ['graze', 'walk', 'alert', 'flee'][st] || 'graze';
    }
    for (let i = animals.length - 1; i >= 0; i--) { const a = animals[i]; if (now - (seenAt.get(a.id) ?? now) > 1.2) animals.splice(i, 1); }
    for (const c of carcs) if (now - (seenAt.get(c.id) ?? now) > 2 && !c.fading) c.fading = true;
  }
  function stepClient(a, dt) {
    const n = a.net; if (!n) return;
    a.x += (n.x - a.x) * Math.min(1, dt * 8); a.z += (n.z - a.z) * Math.min(1, dt * 8); a.ry += angDiff(a.ry, n.ry) * Math.min(1, dt * 8); a.v = n.v; a.y = heightAt(W, a.x, a.z);
    a.pitchT = a.st === 'graze' ? 1.75 : a.st === 'walk' ? .35 : a.st === 'alert' ? -.15 : -.05;
  }
  if (net) {
    const prevEvt = net.onEvt;
    net.onEvt = (e, id) => {
      if (e && e.t === 'wh') { if (isAuthority()) { const a = animals.find(q => q.id === (e.i | 0)); if (a) hurt(a, e.d || 0, { x: e.x || 0, z: e.z || 1 }); } return; }
      if (e && e.t === 'wv') { const c = carcs.find(q => q.id === (e.i | 0)); if (c) { c.harvested = true; c.meat = 0; } return; }
      return prevEvt && prevEvt(e, id);
    };
  }
  if (Z) { Z.wildSnap = snapshot; Z.wildApply = applySnap; }

  function update(dt) {
    dt = Math.min(dt, .1); t += dt;
    const P = players(); if (!P.length) return;
    const auth = isAuthority();
    if (auth) {
      if ((siteT -= dt) <= 0) { siteT = .5;
        for (const s of sites) { if (s.bad) continue; const d = minPD(s.x, s.z, P);
          if (!s.awake && d < WAKE && d > 55 && t > s.nextWake) wake(s);
          else if (s.awake && d > SLEEP) { sleep(s); s.nextWake = t + 20; } } }
      for (const a of animals.slice()) { if (stepAnimal(a, dt, P)) animate(a, dt); }
    } else {
      for (const a of animals) { stepClient(a, dt); animate(a, dt); a.gallop = a.v > 3.2; }
      // own car still knocks deer down locally, the host hears about it
      for (const c of cars || []) { if (c.driver !== 'me' || Math.abs(c.v) < 3.5) continue; for (const a of animals.slice()) { if (Math.hypot(c.x - a.x, c.z - a.z) < 1.7 + a.sp.r) { hurt(a, 999, { x: Math.sin(c.ry), z: Math.cos(c.ry) }); c.v *= a.kind === 'moose' ? .45 : .8; } } }
    }
    if (auth && Z && Z.zombies && ((feedChkT -= dt) <= 0)) { feedChkT = .5; for (const c of carcs) c.feeders = Z.zombies.filter(z => !z.dead && z.st === 'feed' && z.eat === c).length; }
    for (const c of carcs.slice()) tickCarcass(c, dt);
    tickFires(dt, P);
    render();
    S.awake = sites.filter(s => s.awake).length; S.alive = animals.length; S.carcasses = carcs.length;
  }

  // debug / proof helpers
  function spawnAt(x, z, o = {}) { const a = makeAnimal(null, x, z, o.moose ? 'moose' : 'deer', !!o.buck, 900000 + (spawnAt.n = (spawnAt.n || 0) + 1)); a.hx = x; a.hz = z; if (o.ry != null) a.ry = o.ry; if (o.st) { a.st = o.st; a.stT = o.stT || 30; } return a; }
  function dispose() { for (const k in IM) { scene.remove(IM[k]); } for (const c of carcs) { scene.remove(c.outer); scene.remove(c.pool); } for (const f of fires) if (f.g) scene.remove(f.g); if (Z && Z.prey === prey) Z.prey = null; }
  return { update, rayHit, hurt, hitNear, boom, noise, acts, snapshot, applySnap, spawnAt, dispose, animals, carcs, fires, sites, stats: () => Object.assign({}, S, { fires: fires.filter(f => f.placed).length }), prey };
}
