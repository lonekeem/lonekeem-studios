// Drivable real-world-style cars (CC0 low-poly bodies, no manufacturer marks) wearing the original "KL" emblem. Fuel, break-in, loot, wrecks.
import { stepVehicle } from '../../game/pctl.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BASE, klTex, mulberry } from './kit.js';
import { CAR_SPAWNS, BOUNDS } from './map.js';
import { heightAt, slopeBlocked } from './ring3.js';
import { dressCar, preloadCarTex } from './carLook.js';
import { buildCarModels, CAR_LEN } from './carKit.js';
import { buildSportsCar, SPORT_LEN } from './sportsCar.js';
import { buildCab, Trailer, SEMI_TUNE, couplable } from './semi.js';
import { TRAILER_SPAWNS } from './semiSpawns.js';
// v1.9.163 (AQG-83): sports cars are the fastest cars in the game: ~62 mph top speed (others 38), quicker 0-60, strong brakes, still steady at speed
export const SPORT_TUNE = { acc: 15, max: 27.5, brake: 26, div: 17, turn: 2.05 };
import { resolveQuality } from '../../game/quality.js';

const DEBRIS = ['debris-tire', 'debris-door', 'debris-bumper'];
export async function loadCarModels() {
  const M = {};
  try { await Promise.race([preloadCarTex(), new Promise(r => setTimeout(r, 2500))]); } catch (e) { /* textures optional */ }
  try {
    const { resolveQuality } = await import('../../game/quality.js');
    const { buildKenneyCarModels } = await import('./kenneyCars.js');
    Object.assign(M, await buildKenneyCarModels(resolveQuality().Q, BASE));
  } catch (e) {
    try { console.warn('kenneyCars', e); } catch (err) { /* ignore */ }
    try { Object.assign(M, buildCarModels(resolveQuality().Q)); } catch (err) { try { console.warn('carKit', err); } catch (x) { /* ignore */ } }
  }
  try { const { resolveQuality } = await import('../../game/quality.js'); M.sports = buildSportsCar(resolveQuality().Q); } catch (e) { try { console.warn('sportsCar', e); } catch (err) { /* ignore */ } }
  await Promise.all(DEBRIS.map(k => new GLTFLoader().loadAsync(BASE + 'models/cars/' + k + '.glb').then(g => { M[k] = g.scene; }).catch(e => console.warn('car model', k, e))));
  return M;
}
const LEN = Object.assign({ truck: 5.2, van: 5, 'hatchback-sports': 4, sedan: 4.5, suv: 4.6, 'suv-luxury': 4.7, police: 4.6, taxi: 4.5, ambulance: 5.6, sports: SPORT_LEN }, CAR_LEN);
const _klMat = { m: null }; const klMat = () => _klMat.m || (_klMat.m = new THREE.MeshBasicMaterial({ map: klTex(), transparent: false }));
const mcache = {}; const tmpB = new THREE.Box3(); const lenOf = {};
export const CAP = 55; // litres
// v1.9.62 car lights (shared, built once)
export const NIGHT = { k: 0 }; export function setCarNight(k) { NIGHT.k = k; const m = _L.beam; if (m) m.uniforms.uK.value = k; if (_L.pool) _L.pool.opacity = .55 * k; }
const LIGHT_Y = { semi: .36, sedan: .36, suv: .4, 'suv-luxury': .4, truck: .38, van: .32, 'hatchback-sports': .38, police: .36, taxi: .36, ambulance: .3, boxtruck: .42, semi: .48, military: .4, sports: .5 };
const _L = {}; const glowTex = (r, g, b) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, `rgba(${r},${g},${b},1)`); gr.addColorStop(.35, `rgba(${r},${g},${b},.45)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
const SIREN_G = () => _L.siren || (_L.siren = new THREE.BoxGeometry(.34, .14, .26));
const GLOW_G = () => _L.glow || (_L.glow = new THREE.PlaneGeometry(.7, .45));
const TAIL_M = () => _L.tail || (_L.tail = new THREE.MeshBasicMaterial({ map: glowTex(255, 40, 20), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .9 }));
const POOL_G = () => _L.poolG || (_L.poolG = new THREE.PlaneGeometry(4.2, 8.5).rotateX(-Math.PI / 2));
const POOL_M = () => _L.pool || (_L.pool = new THREE.MeshBasicMaterial({ map: glowTex(255, 236, 200), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4 }));
const BEAM_G = () => { if (_L.beamG) return _L.beamG; const L = 11, g = new THREE.CylinderGeometry(.12, 1.7, L, 14, 1, true); g.translate(0, -L / 2, 0); g.rotateX(-Math.PI / 2); const p = g.attributes.position, n = p.count, a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = Math.pow(Math.max(0, 1 - p.getZ(i) / L), 1.8); g.setAttribute('fade', new THREE.BufferAttribute(a, 1)); return (_L.beamG = g); };
const BEAM_M = () => _L.beam || (_L.beam = new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  vertexShader: 'attribute float fade; varying float vF; varying vec3 vN; varying vec3 vV; void main(){ vF = fade; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform float uK; varying float vF; varying vec3 vN; varying vec3 vV; void main(){ float rim = pow(abs(dot(normalize(vN), normalize(vV))), 1.3); gl_FragColor = vec4(vec3(1.,.95,.82) * vF * rim * .16 * uK, 1.); }' }));

const _ems = {}; function emsMat(rear) { const k = rear ? 'r' : 's'; if (_ems[k]) return _ems[k]; const c = document.createElement('canvas'); c.width = 1024; c.height = rear ? 256 : 220; const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height); g.fillStyle = '#c8202a'; if (rear) { g.fillRect(0, 186, 1024, 40); } else { g.fillRect(0, 150, 1024, 46); g.fillStyle = '#1f4fa8'; g.fillRect(0, 196, 1024, 14); }
  const star = (cx, cy, r) => { g.save(); g.translate(cx, cy); g.fillStyle = '#1f4fa8'; for (let i = 0; i < 3; i++) { g.rotate(Math.PI / 3); g.fillRect(-r * .2, -r, r * .4, r * 2); } g.fillStyle = '#fff'; g.fillRect(-r * .05, -r * .7, r * .1, r * 1.4); g.restore(); };
  g.font = '900 92px system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = '#c8202a';
  if (rear) { star(512, 70, 62); g.font = '900 64px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('EMS', 512, 160); }
  else { star(90, 78, 66); g.textAlign = 'left'; g.fillText('QUIET FALLS EMS', 180, 80); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (_ems[k] = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: .05, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2 })); }
export class Car {
  constructor(spec, models) {
    this.spec = spec; this.id = spec.id; this.kind = spec.m; this.g = new THREE.Group(); const isSemi = spec.m === 'semi'; const src = isSemi ? buildCab(spec) : models[spec.m]; this.L = isSemi ? src.userData.L : (LEN[spec.m] || 4.5); this.rad = isSemi ? 1.2 : .95; this.heavy = isSemi; this.mass = isSemi ? SEMI_TUNE.mass : 1; this.trailer = null; this.far = isSemi ? 130 : 62; this.nearR = isSemi ? 60 : 30; if (isSemi) { this.hitchZ = src.userData.hitchZ; this.seatSpec = src.userData.seat; this.g.userData.cockpit = src.userData.cockpit; }
    if (src) { const m = isSemi ? src : src.clone(true); const proc = !!(src.userData && src.userData.proc); if (proc && src.userData.L) this.L = src.userData.L; if (!lenOf[spec.m]) { tmpB.setFromObject(src); lenOf[spec.m] = tmpB.max.z - tmpB.min.z || this.L; } if (proc) m.scale.set(1, 1, 1); else m.scale.set(1.27, 1.27, this.L / lenOf[spec.m]); this.m = m; this.g.add(m);
      if (!proc) { const tint = new THREE.Color(spec.tint || '#888').lerp(new THREE.Color('#ffffff'), .12).multiplyScalar(1.05);
      m.traverse(o => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; const key = o.material.uuid + (spec.noTint ? 'livery' : spec.tint); o.material = mcache[key] || (mcache[key] = (() => { const mm = o.material.clone(); mm.roughness = .62; mm.metalness = .2; if (!spec.noTint) mm.color.copy(tint); return mm; })()); }); }
      else if (!isSemi) { try { m.traverse(o => { if (o.isMesh && o.material && o.material.color && !spec.noTint && (o.name === 'body' || o.userData.paint || o.userData.solid)) { const mm = o.material.clone(); mm.color = new THREE.Color(spec.tint || '#888').lerp(new THREE.Color('#ffffff'), .1).multiplyScalar(1.04); if (mm.map && (o.userData.paint || o.userData.solid)) mm.map = null; o.material = mm; } }); } catch (e) { /* tint */ } } }
    // Tiny KL grille badge only (no hood emblem)
    if (!isSemi) { const kl = new THREE.Mesh(new THREE.CircleGeometry(.045, 16), klMat()); kl.position.set(0, .52, this.L / 2 + .04); this.g.add(kl); }
    // v1.9.62 lights: head/tail lenses placed from the model's own bounds, additive beams + road pool when the engine runs (brighter at night),
    // brake/reverse lamps, flashing roof lights on police + ambulance. No real lights per car (phone budget); town.js moves ONE spot light onto the car you drive.
    const bb = this.m ? new THREE.Box3().setFromObject(this.m) : new THREE.Box3(new THREE.Vector3(-.9, 0, -this.L / 2), new THREE.Vector3(.9, 1.5, this.L / 2));
    { const w = (bb.max.x - bb.min.x) / 2; this.hw = isFinite(w) && w > .5 ? Math.min(isSemi ? 1.45 : 1.25, Math.max(.8, w * .96)) : (isSemi ? 1.25 : .95); } // v1.9.233: half width of the body for the on-foot box collision (town.js carObbPush)
    const fz = bb.max.z, rz = bb.min.z, hw = Math.min(.95, (bb.max.x - bb.min.x) / 2), ly = bb.min.y + (bb.max.y - bb.min.y) * (LIGHT_Y[spec.m] ?? .36); this.box = bb; this.roofY = bb.max.y;
    const lm = (c, e, i) => new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: i, roughness: .3 }); this.tailM = lm('#3a0808', '#200000', 1); this.headM = lm('#c8c8bc', '#000', 1);
    const lx = hw - .3;
    const proc = !!(this.m && this.m.userData && this.m.userData.proc);
    if (proc) {
      const hl = this.m.getObjectByName('headLenses'), tl = this.m.getObjectByName('tailLenses');
      if (hl) { hl.material = this.headM; hl.userData.lt = 1; }
      if (tl) { tl.material = this.tailM; tl.userData.lt = 1; }
    } else {
      const pair = (w, h, y, z) => mergeGeometries([-lx, lx].map(x => new THREE.BoxGeometry(w, h, .04).translate(x, y, z)));
      { const hm = new THREE.Mesh(pair(.34, .14, ly, fz), this.headM), tm = new THREE.Mesh(pair(.36, .12, ly + .08, rz), this.tailM); hm.userData.lt = tm.userData.lt = 1; this.g.add(hm, tm); }
    }
    this.beams = new THREE.Group(); this.beams.userData.lt = 1; this.beams.visible = false; this.g.add(this.beams);
    for (const hx of [-lx, lx]) { const b = new THREE.Mesh(BEAM_G(), BEAM_M()); b.position.set(hx, ly, fz + .05); b.rotation.x = -.06; b.renderOrder = 4; b.frustumCulled = false; this.beams.add(b); }
    { const pool = new THREE.Mesh(POOL_G(), POOL_M()); pool.position.set(0, .06, fz + 5.2); pool.renderOrder = 3; this.beams.add(pool); }
    this.tails = new THREE.Group(); this.tails.userData.lt = 1; this.tails.visible = false; this.g.add(this.tails);
    for (const hx of [-lx, lx]) { const t = new THREE.Mesh(GLOW_G(), TAIL_M()); t.position.set(hx, ly + .08, rz - .05); t.rotation.y = Math.PI; t.renderOrder = 4; this.tails.add(t); }
    if (spec.m === 'police' || spec.m === 'ambulance') { this.siren = []; const zb = spec.m === 'police' ? (bb.min.z + bb.max.z) / 2 - .15 : fz - .55; const yb = bb.max.y - (spec.m === 'police' ? .02 : .03);
      for (const [sx, col] of [[-.32, '#ff2a1a'], [.32, spec.m === 'police' ? '#2a5bff' : '#ff2a1a'], [0, '#ffffff']]) { const mm = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); const q = new THREE.Mesh(SIREN_G(), mm); q.position.set(sx, yb, zb); q.scale.set(sx === 0 ? .6 : 1, 1, 1); q.renderOrder = 5; q.userData.lt = 1; this.g.add(q); this.siren.push(q); } }
    if (spec.m === 'ambulance') { const dm = emsMat(); const h = (bb.max.y - bb.min.y), len = (fz - rz) * .62, yy = bb.min.y + h * .55, zc = (fz + rz) / 2 - (fz - rz) * .1; // v1.9.66 Quiet Falls EMS livery on both sides + rear
      for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(len, h * .34), dm); d.position.set(s * (bb.max.x + .012), yy, zc); d.rotation.y = s * Math.PI / 2; this.g.add(d); }
      const r = new THREE.Mesh(new THREE.PlaneGeometry((bb.max.x - bb.min.x) * .7, h * .3), emsMat(true)); r.position.set(0, yy + h * .08, rz - .02); r.rotation.y = Math.PI; this.g.add(r); }
    this.wheels = []; this._tireR = .38;
    if (this.m) this.m.traverse(o => {
      const n = (o && o.name) || '';
      if (!/^wheel-/.test(n) || n === 'wheel-back' || /spare/i.test(n)) return;
      if (o.parent && /^wheel-/.test(o.parent.name || '')) return;
      o.rotation.order = 'YXZ';
      this.wheels.push(o);
    });
    { const _s = new THREE.Vector3(); try { this.m.updateMatrixWorld(true); } catch (e) { /* scale */ }
      const rs = this.wheels.map(w => {
        const loc = w.userData && w.userData.tireR;
        if (!(loc > 0)) return 0;
        try { w.getWorldScale(_s); return loc * (Math.max(_s.y, _s.z) || 1); } catch (e) { return loc; }
      }).filter(r => r > 0);
      if (rs.length) this._tireR = rs.reduce((a, b) => a + b, 0) / rs.length; }
    // state
    const r = mulberry((spec.id.length * 977 + spec.x * 13 + spec.z * 7) | 0);
    this.x = spec.x; this.z = spec.z; this.ry = spec.ry; this.v = 0; this.steer = 0; this.fuel = spec.fuel * CAP; this.engine = false; this.driver = null; this.pax = []; this.lock = spec.lock; this.hp = 100; this.spin = 0; this.crashed = false; this.net = null;
    this.broken = spec.lock !== 1; // 0 unlocked, 1 locked, 2 window already smashed
    this.cabin = { id: spec.id + ':cabin', table: 'car', label: 'Glovebox and seats', x: this.x, z: this.z, reach: 2.4, looted: false, car: this, need: 'cabin', kind: 'car' };
    this.trunk = { id: spec.id + ':trunk', table: 'trunk', label: 'Trunk', x: this.x, z: this.z, reach: 3.4, looted: false, car: this, need: 'trunk', kind: 'car' };
    if (spec.crashed) this.crashed = true; this.sync();
    if (spec.wreck && models['debris-tire']) { const t = models['debris-tire'].clone(true); t.scale.setScalar(1.27); t.position.set(1.7, .2, .4); t.rotation.set(0, .8, 1.4); this.g.add(t); }
    if (this.broken && this.lock === 2) this.smash(true);
    if (!isSemi) try { dressCar(this, resolveQuality().Q); } catch (e) { /* carLook must never blank the game */ }
  }
  smash() { this.broken = true; if (this.m) { /* shatter: darken glass-ish by tinting window mesh is not possible (single mesh), show shards on the ground */ } this.shards = this.shards || (() => { const g = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .7), new THREE.MeshStandardMaterial({ color: '#9fc3d6', transparent: true, opacity: .55, roughness: .1 })); g.rotation.x = -Math.PI / 2; g.position.set(this.spec.id.length % 2 ? -1.6 : 1.6, .03, .6); this.g.add(g); return g; })(); }
  sync() { const gy = this.W ? heightAt(this.W, this.x, this.z) : 0; this.y = gy; this.g.position.set(this.x, gy, this.z); this.g.rotation.y = this.ry; this.cabin.x = this.trunk.x = this.x; this.cabin.z = this.trunk.z = this.z; const s = Math.sin(this.ry), c = Math.cos(this.ry); this.trunk.x = this.x - s * (this.L / 2 + .2); this.trunk.z = this.z - c * (this.L / 2 + .2); this.cabin.x = this.x + c * 1.3; this.cabin.z = this.z - s * 1.3; if (this.trailer) { const t = this.trailer, s2 = Math.sin(t.ry), c2 = Math.cos(t.ry); this.trunk.x = t.x - s2 * 2.2; this.trunk.z = t.z - c2 * 2.2; } }
  hitchXZ() { return [this.x + Math.sin(this.ry) * (this.hitchZ || 0), this.z + Math.cos(this.ry) * (this.hitchZ || 0)]; }
  // collision circles (front, rear)
  cabCircles() { const s = Math.sin(this.ry), c = Math.cos(this.ry), o = this.L / 2 - this.rad; const pts = [[this.x + s * o, this.z + c * o], [this.x - s * o, this.z - c * o]]; if (this.L > 6) pts.push([this.x, this.z]); return pts; }
  circles() { const pts = this.cabCircles(); if (this.trailer) for (const q of this.trailer.circles()) pts.push(q); return pts; }
  get fuelFrac() { return this.fuel / CAP; }
  // Push this car (and a parked other) fully out of overlap. Returns {hit, other}.
  _separate(col, others) {
    let hit = 0, other = null, rad2 = this.rad * 2;
    for (let pass = 0; pass < 8; pass++) {
      const cs = this.circles(); let ax = 0, az = 0, moved = false;
      for (const [cx, cz] of cs) { const [px, pz, h] = col.push(cx, cz, this.rad); if (h) { ax += px - cx; az += pz - cz; hit = Math.max(hit, 1); moved = true; } }
      for (const o of others) {
        if (o === this) continue; const oc = o.circles();
        for (const [cx, cz] of cs) for (const [ox, oz] of oc) {
          let dx = cx - ox, dz = cz - oz, d = Math.hypot(dx, dz);
          if (d >= rad2) continue;
          if (d <= 1e-4) { dx = Math.sin(this.ry) || 1; dz = Math.cos(this.ry); d = 1e-4; }
          const nx = dx / d, nz = dz / d, need = rad2 - d;
          const wT = this.mass || 1, wO = o.mass || 1, share = o.driver === 'me' ? 1 : wO / (wT + wO); // heavy rigs shove light cars (and barely budge themselves)
          ax += nx * need * share; az += nz * need * share;
          hit = Math.max(hit, 2); other = o; moved = true;
          if (o.driver !== 'me') { o.x -= nx * need * (1 - share); o.z -= nz * need * (1 - share); o.sync(); }
        }
      }
      const FT = this.W && this.W.trailers; if (FT) for (const t of FT) { if (t.cab) continue; if (Math.abs(t.x - this.x) > 16 || Math.abs(t.z - this.z) > 16) continue; for (const [cx, cz] of cs) for (const [ox, oz] of t.circles()) { let dx = cx - ox, dz = cz - oz, d = Math.hypot(dx, dz); const rr = this.rad + t.rad; if (d >= rr) continue; if (d < 1e-4) { dx = 1; dz = 0; d = 1e-4; } ax += dx / d * (rr - d); az += dz / d * (rr - d); hit = Math.max(hit, 2); other = other || t; moved = true; } }
      if (!moved) break;
      this.x += ax; this.z += az;
    }
    return { hit, other };
  }
  update(dt, ctl, col, others) { // ctl: {gas -1..1, steer -1..1, brake bool}
    const dr = this.driver === 'me'; if (dr) { const on = this.engine && this.fuel > 0; // v2: the SAME arcade vehicle model as story mode (pctl.stepVehicle): steering right turns right, BRAKE (REV) reverses from a stop, same speeds
      const T = this._T || (this._T = { v: 0, head: this.ry, st: 0 }); T.v = this.v; T.head = this.ry; let crashSp = 0;
      const R = stepVehicle(T, ctl.I, ctl.D, dt, { noGas: !on, tune: this.kind === 'sports' ? SPORT_TUNE : this.heavy ? SEMI_TUNE : null, move: (fx, fz) => { this.ry = T.head; const ox = this.x, oz = this.z; this.x += fx; this.z += fz;
        if (this.W && slopeBlocked(this.W, ox, oz, this.x, this.z)) { this.x = ox; this.z = oz; if (Math.abs(T.v) > .2) T.v *= .35; return true; }
        // collisions: circles vs rect colliders and other cars — fully separate, and only report a new impact (cooldown per pair) so a stuck overlap cannot retrigger crash sounds/toasts every frame
        const r = this._separate(col, others); if (!r.hit) { this._inHit = null; return false; }
        const key = r.other ? r.other.id : 'wall'; const now = performance.now();
        const fresh = !this._inHit || this._inHit.key !== key || (now - this._inHit.at) > 700;
        if (fresh && Math.abs(T.v) > 3) { this._inHit = { key, at: now, other: r.other }; crashSp = Math.abs(T.v); return true; }
        if (Math.abs(T.v) > .2) T.v *= .35; // still overlapping: bleed speed, do not bounce/crash again
        return false;
      }, onHit: sp => { if (sp > crashSp) crashSp = sp; } });
      this.v = T.v; this.ry = T.head; this.brk = R.brk; this.steer = -T.st * .5; // wheel visual: positive = left, like before
      if (on) { this.fuel = Math.max(0, this.fuel - (.015 + Math.abs(this.v) * .0042 + R.gas * .012) * dt); if (this.fuel <= 0 && this.engine) { this.engine = false; this.stalled = true; } }
      if (crashSp > 3) { this.hp = Math.max(0, this.hp - crashSp * (this.heavy ? .6 : 1.5)); this.onCrash && this.onCrash(crashSp, this._inHit && this._inHit.other); }
    } else if (this.net) { const n = this.net; this.x += (n.x - this.x) * Math.min(1, dt * 10); this.z += (n.z - this.z) * Math.min(1, dt * 10); let d = n.ry - this.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); this.ry += d * Math.min(1, dt * 10); this.v = n.v; this.steer = (n.steer || 0); this.fuel = n.fuel ?? this.fuel; this.engine = !!n.engine; if (n.hp != null) this.hp = n.hp; /* AQG-153: peers see the driver's car health (smoke / wreck) */ }
    else { this.v *= Math.max(0, 1 - dt * 3); }
    if (dr) { this.x = Math.max(-BOUNDS.x + 4, Math.min(BOUNDS.x - 4, this.x)); this.z = Math.max(-BOUNDS.z + 4, Math.min(BOUNDS.z - 4, this.z)); }
    this.spin += this.v * dt / (this._tireR || .38); for (const w of this.wheels) { w.rotation.order = 'YXZ'; w.rotation.x = this.spin; if (/front/.test(w.name || '')) w.rotation.y = -this.steer * .9; else w.rotation.y = 0; }
    this.lights(dt);
    this.sync();
    if (this.heavy) this.heavyStep(dt, dr); }
  /** heavy-truck feel: body roll + pitch with lateral and longitudinal acceleration (lagged so the cab wallows), and the hitched trailer follows the fifth wheel */
  heavyStep(dt, dr) {
    if (dt <= 0) return; const T = this.trailer;
    const yr = Math.atan2(Math.sin(this.ry - (this._hry ?? this.ry)), Math.cos(this.ry - (this._hry ?? this.ry))) / dt; this._hry = this.ry;
    const a = Math.max(-10, Math.min(10, (this.v - (this._hv ?? this.v)) / dt)); this._hv = this.v;
    const sw = this.engine ? Math.sin(performance.now() / 1000 * 1.9 + this.L) * .004 * (1 - Math.min(1, Math.abs(this.v) / 6)) : 0;
    const tr = Math.max(-.055, Math.min(.055, this.v * yr * .011)) + sw, tp = Math.max(-.032, Math.min(.032, -a * .0032));
    this._rl = (this._rl || 0) + (tr - (this._rl || 0)) * Math.min(1, dt * 3.4); this._pt = (this._pt || 0) + (tp - (this._pt || 0)) * Math.min(1, dt * 3);
    if (this.m) { this.m.rotation.z = this._rl; this.m.rotation.x = this._pt; }
    if (T) { T.W = this.W; T.step(this, dt, !dr && this.net ? this.net.ty : null); if (T.jack && dr && this.v < 0) this.v *= Math.max(0, 1 - dt * 6); }
  }
  lights(dt) { const on = this.engine && this.hp > 0, nk = NIGHT.k; const rev = this.v < -.3, brake = on && (this.brk > .05 || (this.net && this._pv != null && this.v < this._pv - dt * 4)); this._pv = this.v;
    // Parked cars still show parking-light glow at night so lenses read as lights; engine-on is much brighter and casts beams.
    const park = !on && nk > .25 && this.hp > 0;
    this.headM.emissive.setHex((on || park) ? 0xfff3d0 : 0x222018);
    this.headM.emissiveIntensity = on ? 2.4 + nk * 4.2 : park ? 1.15 + nk * 1.4 : .35;
    this.tailM.emissive.setHex(on ? (rev ? 0xffffff : 0xff1a0a) : park ? 0xff2218 : 0x180000);
    this.tailM.emissiveIntensity = on ? (brake || rev ? 4.2 : 1.8 + nk * 1.6) : park ? .9 + nk : .4;
    this.beams.visible = on && nk > .02; this.tails.visible = on || park; if (this.tails.visible) for (const t of this.tails.children) t.scale.setScalar(brake ? 1.35 : .8 + nk * .3);
    if (this.siren) { const ph = (performance.now() / 1000 + this.L) * 3.2; const a = on ? (Math.sin(ph * Math.PI) > 0 ? 1 : .08) : 0, b = on ? (Math.sin(ph * Math.PI) > 0 ? .08 : 1) : 0; this.siren[0].material.opacity = a * .95; this.siren[1].material.opacity = b * .95; this.siren[2].material.opacity = on ? (Math.sin(ph * Math.PI * 2) > .6 ? .7 : 0) : 0; } }
  netState() { return { ty: this.trailer ? Math.round(this.trailer.ry * 1000) / 1000 : undefined, id: this.id, x: this.x, z: this.z, ry: this.ry, v: this.v, steer: this.steer, fuel: this.fuel, engine: this.engine ? 1 : 0, broken: this.broken ? 1 : 0, hp: Math.round(this.hp), pax: (this.pax || []).map(p => [p.id, p.seat]) }; }
  seatLocal(seat) { return seatLocal(this, seat); }
  freeSeat() { const used = new Set((this.pax || []).map(p => p.seat | 0)); used.add(0); for (let i = 1; i < SEAT_N; i++) if (!used.has(i)) return i; return -1; }
  addPax(id, seat) { if (!id) return -1; this.pax = this.pax || []; const ix = this.pax.findIndex(p => p.id === id); if (ix >= 0) { if (seat != null) this.pax[ix].seat = seat; return this.pax[ix].seat; } if (seat == null || seat < 1) seat = this.freeSeat(); if (seat < 0) return -1; this.pax.push({ id, seat }); return seat; }
  removePax(id) { if (!this.pax) return; this.pax = this.pax.filter(p => p.id !== id); }
  setPax(list) { this.pax = Array.isArray(list) ? list.map(p => Array.isArray(p) ? { id: p[0], seat: p[1] | 0 } : { id: p.id, seat: p.seat | 0 }).filter(p => p.id) : []; }
  seatWorld(seat) { const s = seatLocal(this, seat), fy = Math.sin(this.ry), fz = Math.cos(this.ry), rx = Math.cos(this.ry), rz = -Math.sin(this.ry); return { x: this.x + rx * s.x + fy * s.z, y: (this.y || 0) + s.y, z: this.z + rz * s.x + fz * s.z, ry: this.ry }; }
}

// Seat offsets in car space: x = right, y = up, z = forward. Index 0 is the driver.
export const SEAT_N = 4;
export function seatLocal(car, seat) {
  const L = (car && car.L) || 4.5;
  const ss = car && car.seatSpec; if (ss) return [{ x: -ss.x, y: ss.y, z: ss.z }, { x: ss.x, y: ss.y, z: ss.z }, { x: -ss.x, y: ss.y + .04, z: ss.z - .75 }, { x: ss.x, y: ss.y + .04, z: ss.z - .75 }][(seat | 0)] || { x: ss.x, y: ss.y, z: ss.z };
  const y = 0.58, x = 0.42, zF = 0.12, zR = -Math.min(0.9, L * 0.2);
  const seats = [{ x: -x, y, z: zF }, { x, y, z: zF }, { x: -x, y, z: zR }, { x, y, z: zR }];
  return seats[(seat | 0)] || seats[1];
}


// ---------------- manager: spawn all cars, enter / exit / break in / drive, collisions with the player ----------------
export function createCars({ scene, W, models, specs = CAR_SPAWNS, onCrash, trailerSpecs = TRAILER_SPAWNS }) {
  const trailers = []; const mkTrailer = (ts) => { const t = new Trailer(ts); t.W = W; scene.add(t.g); trailers.push(t); return t; };
  const cars = specs.map(s => { const c = new Car(s, models); c.W = W; scene.add(c.g); c.onCrash = (sp) => onCrash && onCrash(c, sp); c.sync(); if (s.m === 'semi' && s.trailer) { const t = mkTrailer({ id: 't:' + s.id, kind: s.trailer, tint: s.ttint, x: s.x, z: s.z, ry: s.ry + (s.tOff || 0) }); t.hook(c, true); } return c; }); const byId = Object.fromEntries(cars.map(c => [c.id, c]));
  for (const ts of (trailerSpecs || [])) mkTrailer(ts);
  W.cars = cars; W.trailers = trailers; W.carPush = (x, z, r) => pushOut(x, z, r);
  function pushOut(x, z, r, ignore) { let hit = false; for (const t of trailers) { if (t.cab || Math.abs(t.x - x) > 12 || Math.abs(t.z - z) > 12) continue; for (const [cx, cz] of t.circles()) { const dx = x - cx, dz = z - cz, rr = t.rad + r, d2 = dx * dx + dz * dz; if (d2 < rr * rr) { const d = Math.sqrt(d2) || .01; x = cx + dx / d * rr; z = cz + dz / d * rr; hit = true; } } } for (const c of cars) { if (c === ignore) continue; if (Math.abs(c.x - x) > 4 || Math.abs(c.z - z) > 4) continue; for (const [cx, cz] of c.circles()) { const dx = x - cx, dz = z - cz, rr = c.rad + r, d2 = dx * dx + dz * dz; if (d2 < rr * rr) { const d = Math.sqrt(d2) || .01; x = cx + dx / d * rr; z = cz + dz / d * rr; hit = true; } } } return [x, z, hit]; }
  const api = {
    cars, byId, pushOut, trailers, trailerBy: id => trailers.find(t => t.id === id),
    /** hitch / unhitch (also called for remote events): returns true if it changed */
    couple(car, tr) { if (!car || !tr || couplable(car, tr) !== 'ok') return false; tr.W = W; tr.hook(car, true); return true; },
    uncouple(car) { const t = car && car.trailer; if (!t) return null; t.W = W; t.unhook(); return t; },
    nearest(x, z, r = 3.2) { let b = null, bd = r; for (const c of cars) { const d = Math.min(Math.hypot(c.x - x, c.z - z), ...c.cabCircles().map(([cx, cz]) => Math.hypot(cx - x, cz - z) + .6)); if (d < bd) { bd = d; b = c; } } return b; },
    canEnter(car) { return car.driver ? 'occupied' : car.hp <= 0 ? 'wrecked' : (car.lock === 1 && !car.broken) ? 'locked' : 'ok'; },
    /** crowbar (bag.hasPry()) smashes the window of a locked car. Returns true if it is now open. */
    breakIn(car, bag) { if (car.broken || car.lock !== 1) return true; if (!bag || !bag.hasPry()) return false; car.smash(); return true; },
    /** sit down: engine starts at once (no hotwire). Returns 'ok' | 'locked' | 'occupied' | 'wrecked'. */
    enter(car, who = 'me') { const r = api.canEnter(car); if (r !== 'ok') return r; car.driver = who; car.engine = car.fuel > 0; car.stalled = !car.engine; return 'ok'; },
    /** step out on the free side; returns {x,z} for the player. */
    exit(car) { car.driver = null; car.engine = false; const s = Math.sin(car.ry), c = Math.cos(car.ry); for (const side of [1, -1]) for (const k of (car.heavy ? [2.5, 3.0] : [1.9, 2.4])) { const x = car.x + c * k * side, z = car.z - s * k * side; if (!W.col.hit(x, z, .4) && !pushOut(x, z, .4, car)[2]) return { x, z }; } return { x: car.x + c * 2, z: car.z - s * 2 }; },
    seat(car) { return { x: car.x, z: car.z, ry: car.ry }; },
    /** per frame: ctl = {gas, steer, brake} for the car the local player drives */
    update(dt, ctl) { for (const c of cars) { if (c.driver && !c.engine && c.fuel > 0 && c.hp > 0) { c.engine = true; c.stalled = false; } /* engine restarts by itself once there is fuel again (no hotwire) */ c.update(dt, c.driver === 'me' ? ctl : {}, W.col, cars); if (c.hp <= 0 && c.engine) { c.engine = false; c.stalled = true; } } },
  };
  return api;
}
