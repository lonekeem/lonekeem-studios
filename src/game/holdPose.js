// Third-person weapon hold: after the locomotion / idle clip poses the body, the upper-body
// is blended onto a per-weapon hold. Legs keep walking / running.
//
// Root cause of Keem's "arms stuck out / chainsaw floating (or on the back) when holding stuff":
//  * Melee and tools used Idle_Loop, so the arms hung at the sides and the weapon sat at the hip.
//  * Walk / run never overlaid a hold, so arm-swing clips (or a mixer bind T-pose) took over.
//  * Sword_Idle's arm tracks, applied through the mannequin→avatar retarget, put the right hand
//    *behind* the torso on these rigs, so a bat / chainsaw appeared on the back.
// Guns already have a good Quaternius Pistol_Idle / Aim pose, so those still use the clip.
// Melee / tools use a two-bone IK reach to a point in front of the body instead.
import * as THREE from 'three';
import { getHold } from './hands.js';

const POSE_BONES = [
  'DEF-spine.002', 'DEF-spine.003', 'DEF-neck',
  'DEF-shoulder.L', 'DEF-upper_arm.L', 'DEF-forearm.L', 'DEF-hand.L',
  'DEF-shoulder.R', 'DEF-upper_arm.R', 'DEF-forearm.R', 'DEF-hand.R',
];

const CLIP_FOR = {
  empty: null,
  pistol: 'Pistol_Idle_Loop',
  gun: 'Pistol_Idle_Loop',
  melee: 'Sword_Idle',
  item: 'Sword_Idle',
};

const SKIP = /Roll|Jump_|Death|Punch_|Sword_Attack|Hit_|Sitting|Driving|Swim|Fixing/;

export function holdIdleClip(id) {
  if (!id || id === 'fists') return null;
  const h = getHold(id);
  if (!h || h.hide || h.kind === 'empty') return null;
  // Guns: Pistol_Idle_Loop. Melee idle can use Sword_Idle as a shoulder start, then IK
  // pulls the hand in front (the raw Sword_Idle retarget parks it behind the back).
  if (h.kind === 'melee' || h.kind === 'item') return h.idleClip || 'Sword_Idle';
  return h.idleClip || CLIP_FOR[h.kind] || null;
}

function clipQuat(clip, b) {
  const cands = new Set([b.name + '.quaternion', b.name.replace(/[.]/g, '') + '.quaternion']);
  const redot = b.name.replace(/[.]/g, '').replace(/(spine)(\d+)$/i, '$1.$2').replace(/(upper_arm|forearm|hand|shoulder|foot|toe)([LR])$/i, '$1.$2');
  cands.add(redot + '.quaternion');
  return clip.tracks.find(t => cands.has(t.name));
}

const _cache = new WeakMap();
export function holdPoseOf(ch, id) {
  const clipName = holdIdleClip(id);
  if (!clipName || !ch || !ch.lib || !ch.lib.clips) return null;
  const clip = ch.lib.clips[clipName];
  if (!clip) return null;
  let bag = _cache.get(ch);
  if (bag && bag.clipName === clipName) return bag.pose;
  const out = [];
  for (const n of POSE_BONES) {
    const b = ch.bone && ch.bone(n);
    if (!b) continue;
    const tr = clipQuat(clip, b);
    if (!tr) continue;
    out.push({ b, q: new THREE.Quaternion(tr.values[0], tr.values[1], tr.values[2], tr.values[3]), n });
  }
  _cache.set(ch, { clipName, pose: out });
  return out.length ? out : null;
}

function skipHold(ch) {
  if (!ch || ch._deadHeld || ch.dead || ch._seatLock) return true;
  const n = ch.curName || '';
  if (SKIP.test(n) || /Pistol_Shoot|Pistol_Reload/.test(n)) {
    const a = (ch.oneShot && ch.oneShot.a) || ch.cur;
    if (ch._actionPosing && ch._actionPosing(a) > 0.25) return true;
    if (ch.oneShot) return true;
  }
  return false;
}

const _t = new THREE.Vector3(), _ee = new THREE.Vector3(), _bp = new THREE.Vector3();
const _q = new THREE.Quaternion(), _pw = new THREE.Quaternion(), _bw = new THREE.Quaternion();

// CCD two-bone IK on the game (mannequin) skeleton. side is 'L' or 'R'.
export function reachHand(ch, side, target, iters = 8) {
  if (!ch || !target || !ch.bone) return false;
  const upper = ch.bone('DEF-upper_arm.' + side) || ch.bone('DEF-upper_arm' + side);
  const mid = ch.bone('DEF-forearm.' + side) || ch.bone('DEF-forearm' + side);
  const end = ch.bone('DEF-hand.' + side) || ch.bone('DEF-hand' + side);
  if (!upper || !mid || !end) return false;
  end.getWorldPosition(_ee);
  // Skip only truly impossible reaches (dismembered / unsynced matrix). 1.35m was too tight
    // after a Sword_Idle retarget (hand behind the back) or a stale first frame in town.
    if (_ee.distanceTo(target) > 2.6) return false;
  for (let i = 0; i < iters; i++) {
    for (const b of [mid, upper]) {
      end.getWorldPosition(_ee); b.getWorldPosition(_bp);
      const toE = _ee.sub(_bp); if (toE.lengthSq() < 1e-8) continue; toE.normalize();
      const toT = _t.copy(target).sub(_bp); if (toT.lengthSq() < 1e-8) continue; toT.normalize();
      _q.setFromUnitVectors(toE, toT);
      if (b.parent) b.parent.getWorldQuaternion(_pw); else _pw.identity();
      b.getWorldQuaternion(_bw); _bw.premultiply(_q);
      b.quaternion.copy(_pw.clone().invert().multiply(_bw));
      b.updateMatrixWorld(true);
    }
  }
  return true;
}

// Character-local hand targets, metres, at scale 1. x = right, y = up, z = forward.
function meleeTarget(ch, hold) {
  const k = ch.scale || 1;
  const two = hold.hands === 2;
  // 2H (chainsaw, longsword): both hands in front of the belly / lower chest.
  // 1H (bat, pan, blade): right hand beside the hip, slightly in front — a ready carry, not a back-slung sword.
  return two
    ? new THREE.Vector3(0.14 * k, 1.10 * k, 0.30 * k)
    : new THREE.Vector3(0.24 * k, 0.98 * k, 0.16 * k);
}


export function applyHoldPose(ch, weight = 1) {
  if (skipHold(ch)) { if (ch) ch._holdPosed = false; return false; }
  const id = ch._holdId;
  if (!id) return false;
  const hold = ch._hold || getHold(id);
  if (!hold || hold.hide || hold.kind === 'empty') return false;
  const W = Math.max(0, Math.min(1, weight));
  if (W <= 0.001) return false;

  if (hold.kind === 'pistol' || hold.kind === 'gun') {
    const pose = holdPoseOf(ch, id);
    if (!pose || !pose.length) return false;
    for (const { b, q } of pose) {
      if (W >= 0.999) b.quaternion.copy(q);
      else b.quaternion.slerp(q, W);
    }
    if (ch.root && ch.root.updateMatrixWorld) ch.root.updateMatrixWorld(true);
    ch._holdPosed = true;
    return true;
  }

  // melee / item / grenade: IK the right hand to a point in front of the body
  if (!ch.root) return false;
  ch.root.updateMatrixWorld(true);
  const local = meleeTarget(ch, hold);
  const target = ch.root.localToWorld(local);
  reachHand(ch, 'R', target);
  if (hold.hands === 2) {
    const k = ch.scale || 1;
    const l = ch.root.localToWorld(new THREE.Vector3(-0.02 * k, 1.10 * k, 0.34 * k));
    reachHand(ch, 'L', l);
  }
  ch.root.updateMatrixWorld(true);
  ch._holdPosed = true;
  return true;
}

if (typeof window !== 'undefined') {
  window.__atqApplyHoldPose = applyHoldPose;
  window.__atqHoldIdleClip = holdIdleClip;
}
