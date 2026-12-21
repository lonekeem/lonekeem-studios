// First-person viewmodel: cartoon arms + held weapon, camera-parented.
// Shared by Story/Survival and the multiplayer town. No brand logos.
import * as THREE from 'three';
import { getHold } from './hands.js';
import { WEAPONS } from './data.js';
import { OUTFITS } from './looks.js';
import { skinTone } from '../mp/shaders.js';

export const FP_FOV = 75;
export const FP_AIM_FOV = 58;
export const COCKPIT_FOV = 68;

const _v = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _box = new THREE.Box3();
const _rc = new THREE.Raycaster();
const _skinCol = new THREE.Color();

export function resolveSkinColor(look, out = new THREE.Color()) {
  if (!look) return out.set('#6a4430');
  const s = look.skin;
  if (typeof s === 'string' && s[0] === '#') return out.set(s);
  if (typeof s === 'number' && isFinite(s)) return out.copy(skinTone(s, 0));
  if (s && typeof s === 'object' && typeof s.t === 'number') return out.copy(skinTone(s.t, s.u || 0));
  return out.set('#6a4430');
}

export function resolveSkin(look) {
  return '#' + resolveSkinColor(look, _skinCol).getHexString();
}

const SLEEVELESS = /^(tank|crop|tube|halter|none|vest|bra|bikini)/i;

export function resolveSleeve(look) {
  const id = look && (look.outfit || look.out);
  const o = (OUTFITS || []).find(x => x.id === id);
  const top = look && look.worn && look.worn.top;
  const skinHex = resolveSkin(look);
  let sleeve = (look && look.jacket) || (o && (o.jacket || o.jsleeve));
  let cuff = (o && (o.jsleeve || o.shirt));
  if (!sleeve && top) {
    if (SLEEVELESS.test(top.id || '')) {
      sleeve = skinHex;
      cuff = skinHex;
    } else {
      sleeve = top.c || '#262930';
      cuff = top.c || '#262930';
    }
  }
  return { sleeve: sleeve || '#16161a', cuff: cuff || '#efe6cf' };
}

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: opts.roughness ?? .65, metalness: opts.metalness ?? 0, ...opts });
}

function limb(r0, r1, len, mat, segs = 8) {
  const g = new THREE.CylinderGeometry(r0, r1, len, segs);
  g.translate(0, -len / 2, 0);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = false; m.receiveShadow = false;
  return m;
}

function hand(mat, side = 1) {
  const g = new THREE.Group();
  // Smooth wrist transition matching forearm radius (0.023)
  const wrist = new THREE.Mesh(new THREE.SphereGeometry(.022, 12, 10), mat);
  wrist.scale.set(1.0, 0.88, 1.0); g.add(wrist);
  // Natural sculpted palm (compact, rounded)
  const palm = new THREE.Mesh(new THREE.SphereGeometry(.028, 14, 10), mat);
  palm.scale.set(0.95, 0.58, 1.18);
  palm.position.set(0, -0.002, .024); g.add(palm);
  // 4 tightly stacked, sleek curled fingers forming a clean closed wrap (zero splayed sticks!)
  for (let i = 0; i < 4; i++) {
    const fx = (-0.0175 + i * .0116) * side;
    const r = i === 3 ? .0056 : .0064;
    // Proximal knuckle -> forward-down curl
    const kn = new THREE.Mesh(new THREE.SphereGeometry(r * 1.02, 8, 6), mat);
    kn.position.set(fx, 0.001, .048); g.add(kn);
    const f1 = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, .022, 8), mat);
    f1.position.set(fx, -0.008, .054);
    f1.rotation.x = 1.05; g.add(f1);
    // Middle + distal segments tucking cleanly back into palm
    const j2 = new THREE.Mesh(new THREE.SphereGeometry(r * 0.90, 8, 6), mat);
    j2.position.set(fx, -0.017, .058); g.add(j2);
    const f2 = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r * 0.90, .020, 8), mat);
    f2.position.set(fx, -0.024, .050);
    f2.rotation.x = 2.35; g.add(f2);
  }
  // Natural thumb tucked smoothly along the side/top of the palm (never sticking out sideways)
  const thBase = new THREE.Mesh(new THREE.SphereGeometry(.009, 8, 6), mat);
  thBase.position.set(.021 * side, -0.002, .016); g.add(thBase);
  const th1 = new THREE.Mesh(new THREE.CylinderGeometry(.0068, .0082, .022, 8), mat);
  th1.position.set(.023 * side, 0.003, .028);
  th1.rotation.set(1.25, 0, -0.18 * side); g.add(th1);
  const thTip = new THREE.Mesh(new THREE.CylinderGeometry(.0058, .0068, .018, 8), mat);
  thTip.position.set(.017 * side, 0.004, .043);
  thTip.rotation.set(1.45, 0, 0.42 * side); g.add(thTip);
  return g;
}

function buildArm(skinM, sleeveM, cuffM, side) {
  // side: +1 right, -1 left. Built in a bind pose along -Y, later posed.
  const root = new THREE.Group(); root.name = side > 0 ? 'armR' : 'armL';
  const upper = limb(.038, .032, .14, sleeveM);
  upper.name = 'upper'; root.add(upper);
  const elbow = new THREE.Group(); elbow.name = 'elbow'; elbow.position.set(0, -.14, 0); root.add(elbow);
  const cuff = limb(.033, .03, .038, cuffM);
  cuff.position.set(0, 0.01, 0); elbow.add(cuff);
  const fore = limb(.029, .023, .14, skinM);
  fore.name = 'fore'; elbow.add(fore);
  const wrist = new THREE.Group(); wrist.name = 'wrist'; wrist.position.set(0, -.14, 0); elbow.add(wrist);
  const h = hand(skinM, side); h.name = 'hand'; wrist.add(h);
  const grip = new THREE.Group(); grip.name = 'grip';
  grip.position.set(0, -0.01, 0.02);
  wrist.add(grip);
  return root;
}

export function makeViewmodel(opts = {}) {
  const g = new THREE.Group(); g.name = 'viewmodel';
  const skinCol = resolveSkinColor(opts.look);
  const sl = resolveSleeve(opts.look);
  const skinM = mat(skinCol, { roughness: .68 });
  const sleeveM = mat(sl.sleeve, { roughness: .8 });
  const cuffM = mat(sl.cuff, { roughness: .75 });
  g.userData.mats = { skinM, sleeveM, cuffM };
  const arms = new THREE.Group(); arms.name = 'arms'; g.add(arms);
  const r = buildArm(skinM, sleeveM, cuffM, 1);
  const l = buildArm(skinM, sleeveM, cuffM, -1);
  arms.add(r, l);
  const hold = new THREE.Group(); hold.name = 'hold'; g.add(hold);
  g.userData.armR = r; g.userData.armL = l; g.userData.hold = hold;
  g.userData.pull = 0; g.userData.wallD = 99; g.userData.id = null;
  g.userData.vmMesh = null;
  g.userData.ax = 1;
  poseIdle(g, 'pistol', 0, 1);
  return g;
}

export function tintViewmodel(vm, look) {
  if (!vm || !vm.userData.mats) return;
  const skinCol = resolveSkinColor(look, _skinCol);
  const sl = resolveSleeve(look);
  vm.userData.mats.skinM.color.copy(skinCol);
  vm.userData.mats.sleeveM.color.set(sl.sleeve);
  vm.userData.mats.cuffM.color.set(sl.cuff);
}

function isTwoHand(id) {
  if (!id || id === 'fists') return false;
  const h = getHold(id);
  if (h && h.hands === 2) return true;
  const w = WEAPONS[id];
  if (w && w.type === 'gun' && !/pistol|revolver|handcannon/i.test(id)) return true;
  return /chainsaw|shotgun|rifle|sniper|smg|saw|lever|auto12|harpoon|minigun|crossbow|flamer|launcher/.test(id);
}

function fistsId(id) { return !id || id === 'fists'; }

function isMelee(id) {
  const w = WEAPONS[id];
  return !!(w && w.type === 'melee') || /pan|bat|crowbar|machete|axe|chainsaw|katana|tomahawk|longsword|hammer/.test(id || '');
}

function isItem(id) {
  return id === 'medkit' || id === 'grenade' || id === 'flashlight';
}

const _dir = new THREE.Vector3();
const _down = new THREE.Vector3(0, -1, 0);

// Position an arm so its wrist lands right at (tx, ty, tz), reaching from shoulder/elbow origin (fx, fy, fz).
function aimArm(arm, fx, fy, fz, tx, ty, tz, bend = 0, roll = 0, pitch = 0) {
  _dir.set(tx - fx, ty - fy, tz - fz);
  const len = _dir.length() || 0.28;
  _dir.divideScalar(len);
  // Arm total length from root to wrist is 0.28 m; place root exactly 0.28 m behind wrist target along -_dir
  arm.position.set(tx - _dir.x * 0.28, ty - _dir.y * 0.28, tz - _dir.z * 0.28);
  arm.quaternion.setFromUnitVectors(_down, _dir);
  arm.getObjectByName('elbow').rotation.set(bend, 0, 0);
  const w = arm.getObjectByName('wrist');
  if (w) w.rotation.set(pitch, 0, roll);
}

function poseIdle(vm, id, t, ax = 1) {
  const two = isTwoHand(id);
  const melee = isMelee(id);
  const item = isItem(id);
  const fists = !id || id === 'fists';
  const R = vm.userData.armR, L = vm.userData.armL, hold = vm.userData.hold;

  if (fists) {
    const x = 0.14 * ax;
    if (hold) hold.position.set(x, -.14, -.38);
    aimArm(R,  0.26 * ax, -.28, -.16,  x, -.13, -.36, -0.15);
    L.visible = true;
    aimArm(L, -0.26 * ax, -.28, -.16, -x, -.13, -.36, -0.15);
  } else if (id === 'chainsaw') {
    const hx = 0.10 * ax, hy = -0.15, hz = -0.44;
    if (hold) hold.position.set(hx, hy, hz);
    aimArm(R,  0.26 * ax, -.30, -.18, hx + 0.01, hy - 0.02, hz + 0.06, -0.12);
    L.visible = true;
    aimArm(L, -0.22 * ax, -.28, -.18, hx - 0.06 * ax, hy + 0.03, hz - 0.06, -0.15);
  } else if (item) {
    const hx = (id === 'medkit' ? 0.10 : 0.12) * ax;
    const hy = id === 'medkit' ? -0.14 : -0.13;
    const hz = id === 'medkit' ? -0.46 : -0.40;
    if (hold) hold.position.set(hx, hy, hz);
    aimArm(R, 0.28 * ax, -.28, -.16, hx + 0.012, hy + 0.008, hz + 0.015, -0.12, -0.45, 0.12);
    L.visible = false;
  } else if (melee) {
    const hx = 0.15 * ax, hy = -0.15, hz = -0.44;
    if (hold) hold.position.set(hx, hy, hz);
    aimArm(R, 0.30 * ax, -.30, -.18, hx + 0.012, hy + 0.012, hz + 0.010, -0.10, -0.55, 0.18);
    L.visible = false;
  } else if (two) {
    const hx = 0.11 * ax, hy = -0.13, hz = -0.44;
    if (hold) hold.position.set(hx, hy, hz);
    // Right hand grips pistol-grip/stock at hold origin; left hand supports forend ahead & underneath
    aimArm(R,  0.27 * ax, -.29, -.18, hx + 0.016, hy - 0.040, hz + 0.022, -0.12, -0.60, 0.12);
    L.visible = true;
    const foreZ = /smg|launcher|minigun/.test(id) ? -0.14 : -0.22;
    aimArm(L, -0.34 * ax, -.36, -.12, hx - 0.012 * ax, hy - 0.048, hz + foreZ, -0.18, 0.85, -0.15);
  } else {
    // One-handed guns: pistol, revolver, handcannon
    const hx = 0.105 * ax, hy = -0.095, hz = -0.34;
    if (hold) hold.position.set(hx, hy, hz);
    aimArm(R, 0.26 * ax, -.27, -.14, hx + 0.012, hy - 0.028, hz + 0.012, -0.12, -0.60, 0.12);
    L.visible = false;
  }
}

export function setViewWeapon(vm, mesh, id) {
  if (!vm) return;
  const hold = vm.userData.hold;
  hold.clear();
  vm.userData.id = id || 'fists';
  vm.userData.vmMesh = null;
  if (mesh && id && id !== 'fists') {
    // Grip at origin, barrel/blade along +Z in model space. Camera forward is -Z, so yaw PI.
    const wrap = new THREE.Group();
    mesh.visible = true;
    wrap.add(mesh);

    if (id === 'medkit') {
      // Hold upright by top handle, red cross facing slightly inward so it reads clearly
      wrap.rotation.set(0.35, Math.PI + 0.45, 0.05);
      wrap.position.set(0, -0.02, 0);
      wrap.scale.setScalar(0.85);
    } else if (id === 'grenade') {
      // Pipe bomb upright in hand, fuse visible at top
      wrap.rotation.set(-0.35, Math.PI + 0.3, 0.15);
      wrap.position.set(0, -0.01, -0.02);
      wrap.scale.setScalar(1.05);
    } else if (id === 'chainsaw') {
      wrap.rotation.set(-0.10, Math.PI + 0.18, -0.05);
      wrap.position.set(0, 0.01, 0.02);
      wrap.scale.setScalar(0.78);
    } else if (isMelee(id)) {
      // Angle melee weapon UP and slightly inward so the full blade/bat/axe head is clearly visible
      const longBlade = /longsword|katana/.test(id);
      const wideHead = /pan|axe|tomahawk/.test(id);
      wrap.rotation.set(0.82, Math.PI + 0.28, wideHead ? 0.35 : 0.18);
      wrap.position.set(0, -0.02, -0.02);
      wrap.scale.setScalar(longBlade ? 0.78 : 0.88);
    } else if (isTwoHand(id)) {
      // Long guns & SMGs: slight inward cant toward center crosshair so receiver + barrel read cleanly
      const veryLong = /sniper|harpoon|shotgun|rifle|saw|lever|crossbow/.test(id);
      const bulky = /minigun|flamer|launcher/.test(id);
      wrap.rotation.set(0.03, Math.PI - 0.06, 0.01);
      wrap.position.set(0, 0.01, veryLong ? -0.03 : 0.01);
      wrap.scale.setScalar(bulky ? 0.82 : (veryLong ? 0.88 : 0.96));
    } else {
      // 1H guns (pistol, revolver, handcannon): crisp FPS angle showing side profile + sights
      wrap.rotation.set(0.03, Math.PI - 0.10, 0.01);
      wrap.position.set(0, 0.01, -0.01);
      wrap.scale.setScalar(1.18);
    }

    hold.add(wrap);
    vm.userData.vmMesh = mesh;
  }
  poseIdle(vm, id, 0, vm.userData.ax || 1);
}

export function updateViewmodel(vm, o) {
  if (!vm) return;
  const dt = o.dt || 0, t = o.t || 0;
  const aim = !!o.aim, moving = o.moving || 0, reload = o.reload || 0, atk = o.atk || 0;
  const id = vm.userData.id || 'fists';
  const melee = isMelee(id);
  const cam = o.cam;
  const ax = cam && cam.aspect ? Math.min(1, Math.max(0.42, cam.aspect / 1.35)) : 1;
  vm.userData.ax = ax;

  poseIdle(vm, id, t, ax);
  // Walk bob + subtle sway
  const bob = Math.sin(t * 9) * .012 * Math.min(1, moving);
  const sway = Math.sin(t * 1.3) * .005;
  // Aimed: pull gun smoothly toward center sights
  const px = aim ? -0.05 * ax : 0;
  const py = (aim ? 0.035 : 0) + bob;
  const pz = aim ? 0.05 : 0;
  // Melee swing
  let swing = 0;
  if (melee && atk > 0 && o.rate) swing = -1.15 + (atk / o.rate) * 2.3;
  // v1.9.279: gun recoil kickback (gun + hands jolt back toward the camera and tip up), strongest right after the shot
  const shotT = o.shotT || 0;
  const kick = (!melee && !fistsId(id) && shotT > 0) ? Math.max(0, Math.min(1, (shotT - 0.3) / 0.2)) : 0;
  const kk = kick * kick * (id === 'sniper' || id === 'shotgun' || id === 'handcannon' ? 1.5 : 1);
  // portrait phones: keep the weapon a bit closer to the middle so it stays fully on screen
  const port = cam && cam.aspect && cam.aspect < 1 ? 0.55 : 1;
  // Reload dip
  const dip = reload > 0 ? .35 : 0;
  vm.position.set(px * port, py - dip * .15 + kk * 0.012, pz + kk * 0.07);
  vm.rotation.set((aim ? -0.03 : 0) + swing * 0.35 + kk * 0.16 + (reload > 0 ? .45 : 0) + sway * 0.4, sway, 0);

  // Wall pull: never let the weapon poke through a wall.
  vm.userData.wallD = 99;
  let pull = 0;
  if (o.wallDist != null && !(cam && o.walls)) {
    vm.userData.wallD = o.wallDist;
    pull = o.wallDist < 1.2 ? Math.max(0, Math.min(1.1, 1.0 - o.wallDist)) : 0;
  } else if (cam && o.walls) {
    cam.getWorldDirection(_fwd);
    _rc.set(cam.position, _fwd); _rc.near = 0; _rc.far = 2.6;
    const hit = _rc.intersectObjects(o.walls, false)[0];
    vm.userData.wallD = hit ? hit.distance : 99;
    if (hit) {
      _box.setFromObject(vm);
      let tip = 0;
      const min = _box.min, max = _box.max;
      for (let i = 0; i < 8; i++) {
        _v.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z);
        tip = Math.max(tip, _v.sub(cam.position).dot(_fwd));
      }
      pull = Math.max(0, Math.min(1.1, tip - (hit.distance - .1)));
    }
  }
  vm.userData.pull += (pull - (vm.userData.pull || 0)) * Math.min(1, dt * 14);
  vm.position.z += vm.userData.pull;
  vm.position.y -= vm.userData.pull * .7;
  vm.rotation.x -= vm.userData.pull * .5;
  vm.visible = (vm.userData.pull || 0) <= .62;
}

export function attachViewmodel(camera, vm) {
  if (!camera || !vm) return vm;
  if (vm.parent !== camera) camera.add(vm);
  vm.position.set(0, 0, 0);
  return vm;
}
