// First-person viewmodel: cartoon arms + held weapon, camera-parented.
// Shared by Story/Survival and the multiplayer town. No brand logos.
import * as THREE from 'three';
import { getHold } from './hands.js';
import { WEAPONS } from './data.js';
import { OUTFITS } from './looks.js';

export const FP_FOV = 75;
export const FP_AIM_FOV = 58;
export const COCKPIT_FOV = 68;

const _v = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _box = new THREE.Box3();
const _rc = new THREE.Raycaster();

export function resolveSkin(look) {
  if (!look) return '#6a4430';
  if (typeof look.skin === 'string' && look.skin[0] === '#') return look.skin;
  return '#6a4430';
}
export function resolveSleeve(look) {
  const id = look && (look.outfit || look.out);
  const o = (OUTFITS || []).find(x => x.id === id);
  const jacket = (look && look.jacket) || (o && (o.jacket || o.jsleeve)) || '#16161a';
  const cuff = (o && (o.jsleeve || o.shirt)) || '#efe6cf';
  return { sleeve: jacket, cuff };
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
  const palm = new THREE.Mesh(new THREE.BoxGeometry(.055, .022, .075), mat);
  palm.position.set(0, 0, .01); g.add(palm);
  // fingers bunched (grip)
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(.007, .032, 3, 6), mat);
    f.position.set((-0.018 + i * .012) * side, -0.004, .052);
    f.rotation.x = 0.85; g.add(f);
  }
  const th = new THREE.Mesh(new THREE.CapsuleGeometry(.008, .026, 3, 6), mat);
  th.position.set(.028 * side, .006, .02);
  th.rotation.set(0.4, 0, -0.7 * side); g.add(th);
  return g;
}

function buildArm(skinM, sleeveM, cuffM, side) {
  // side: +1 right, -1 left. Built in a bind pose along -Y, later posed.
  const root = new THREE.Group(); root.name = side > 0 ? 'armR' : 'armL';
  const upper = limb(.038, .032, .12, sleeveM);
  upper.name = 'upper'; root.add(upper);
  const elbow = new THREE.Group(); elbow.name = 'elbow'; elbow.position.set(0, -.12, 0); root.add(elbow);
  const cuff = limb(.033, .03, .04, cuffM);
  cuff.position.set(0, 0.01, 0); elbow.add(cuff);
  const fore = limb(.03, .024, .13, skinM);
  fore.name = 'fore'; elbow.add(fore);
  const wrist = new THREE.Group(); wrist.name = 'wrist'; wrist.position.set(0, -.13, 0); elbow.add(wrist);
  const h = hand(skinM, side); h.name = 'hand'; wrist.add(h);
  const grip = new THREE.Group(); grip.name = 'grip';
  // weapon attaches here; +Z of weapon will be rotated to -Z (camera forward) by the parent pose
  grip.position.set(0, -0.01, 0.02);
  wrist.add(grip);
  return root;
}

export function makeViewmodel(opts = {}) {
  const g = new THREE.Group(); g.name = 'viewmodel';
  const skin = resolveSkin(opts.look);
  const sl = resolveSleeve(opts.look);
  const skinM = mat(skin, { roughness: .7 });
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
  poseIdle(g, 'pistol', 0);
  return g;
}

export function tintViewmodel(vm, look) {
  if (!vm || !vm.userData.mats) return;
  const skin = resolveSkin(look);
  const sl = resolveSleeve(look);
  vm.userData.mats.skinM.color.set(skin);
  vm.userData.mats.sleeveM.color.set(sl.sleeve);
  vm.userData.mats.cuffM.color.set(sl.cuff);
}

function poseIdle(vm, id, t) {
  const two = isTwoHand(id);
  const melee = isMelee(id);
  const fists = !id || id === 'fists';
  const R = vm.userData.armR, L = vm.userData.armL, hold = vm.userData.hold;
  if (fists) {
    if (hold) hold.position.set(.1, -.14, -.38);
    aimArm(R,  .28, -.26, -.24,  .16, -.14, -.36, -0.15);
    L.visible = true;
    aimArm(L, -.28, -.26, -.24, -.16, -.14, -.36, -0.15);
  } else if (melee) {
    if (hold) hold.position.set(.16, -.08, -.4);
    aimArm(R,  .3, -.24, -.22,  .16, -.08, -.38, -0.1);
    L.visible = two;
    if (two) aimArm(L, -.16, -.24, -.28,  .02, -.1, -.4, -0.2);
  } else if (two) {
    if (hold) hold.position.set(.08, -.12, -.42);
    aimArm(R,  .28, -.24, -.2,  .12, -.14, -.36, -0.2);
    L.visible = true;
    aimArm(L, -.18, -.22, -.26, -.02, -.12, -.4, -0.15);
  } else {
    if (hold) hold.position.set(.14, -.1, -.38);
    aimArm(R,  .3, -.24, -.22,  .16, -.12, -.36, -0.15);
    L.visible = false;
  }
}

function isTwoHand(id) {
  if (!id || id === 'fists') return false;
  const h = getHold(id);
  if (h && h.hands === 2) return true;
  const w = WEAPONS[id];
  if (w && w.type === 'gun' && !/pistol|revolver|handcannon/i.test(id)) return true;
  return /chainsaw|shotgun|rifle|sniper|smg|saw|lever|auto12|harpoon|minigun|crossbow|flamer|launcher/.test(id);
}
function isMelee(id) {
  const w = WEAPONS[id];
  return !!(w && w.type === 'melee') || /pan|bat|crowbar|machete|axe|chainsaw|katana|tomahawk|longsword|hammer/.test(id || '');
}

const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _down = new THREE.Vector3(0, -1, 0);
function aimArm(arm, fx, fy, fz, tx, ty, tz, bend = 0) {
  arm.position.set(fx, fy, fz);
  _dir.set(tx - fx, ty - fy, tz - fz).normalize();
  arm.quaternion.setFromUnitVectors(_down, _dir);
  arm.getObjectByName('elbow').rotation.set(bend, 0, 0);
  arm.getObjectByName('wrist').rotation.set(0, 0, 0);
}

export function setViewWeapon(vm, mesh, id) {
  if (!vm) return;
  const hold = vm.userData.hold;
  hold.clear();
  vm.userData.id = id || 'fists';
  vm.userData.vmMesh = null;
  if (mesh && id && id !== 'fists') {
    // Grip at origin, barrel +Z in model space. Camera forward is -Z, so yaw 180°.
    const wrap = new THREE.Group();
    mesh.visible = true;
    wrap.add(mesh);
    wrap.rotation.y = Math.PI;
    // Nudge so the grip sits in the right hand, barrel toward the crosshair.
    const melee = isMelee(id);
    if (melee) {
      wrap.rotation.set(0.15, Math.PI, 0.15);
      wrap.position.set(.02, -.02, -.02);
    } else {
      wrap.position.set(0, -.015, 0.02);
    }
    // Slightly oversized so the model reads in first person without filling the screen.
    const long = /sniper|rifle|shotgun|saw|lever|harpoon|minigun|flamer|launcher|crossbow|auto12/.test(id);
    wrap.scale.setScalar(long ? 1.05 : 1.15);
    hold.add(wrap);
    vm.userData.vmMesh = mesh;
  }
  poseIdle(vm, id, 0);
}

export function updateViewmodel(vm, o) {
  if (!vm) return;
  const dt = o.dt || 0, t = o.t || 0;
  const aim = !!o.aim, moving = o.moving || 0, reload = o.reload || 0, atk = o.atk || 0;
  const id = vm.userData.id || 'fists';
  const melee = isMelee(id);
  poseIdle(vm, id, t);
  // Walk bob + subtle sway
  const bob = Math.sin(t * 9) * .012 * Math.min(1, moving);
  const sway = Math.sin(t * 1.3) * .006;
  // Aimed: gun toward the center, slightly in
  const px = aim ? 0.02 : 0;
  const py = (aim ? 0.04 : 0) + bob;
  const pz = aim ? 0.06 : 0;
  // Melee swing
  let swing = 0;
  if (melee && atk > 0 && o.rate) swing = -1.15 + (atk / o.rate) * 2.3;
  // Reload dip
  const dip = reload > 0 ? .35 : 0;
  vm.position.set(px, py - dip * .15, pz);
  vm.rotation.set((aim ? -0.04 : 0) + swing * 0.35 + (reload > 0 ? .45 : 0) + sway * 0.4, sway, 0);


  // Wall pull: never let the weapon poke through a wall.
  vm.userData.wallD = 99;
  const cam = o.cam;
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
