// Third-person weapon hold.
//
// v1.9.146 used Sword_Idle + IK to a chest-height point in front of the body.
// From the MP follow camera that looked worse: a stiff arm, the blade over the
// back, a twisted spine, and a chainsaw jammed across the chest.
//
// This version does not run IK and does not play Sword_Idle (its retarget parks
// the right hand behind the torso and bends the spine). Legs and spine stay on
// Idle / Walk / Run. One-handed holds keep the clip's natural hanging arm.
//
// Two-handed low-ready and the chainsaw take the *world* arm pose from
// Quaternius Pistol_Aim_Down (hands together at the waist, both arms down) and
// re-express it onto the current upright idle/walk spine. Copying that clip's
// local arm quats alone is wrong: Aim_Down is authored on a chest pitched
// sharply forward, so those locals park the hands at chest height on an
// upright body and leave a long gun hanging down the back.
import * as THREE from 'three';
import { getHold } from './hands.js';

const SKIP = /Roll|Jump_|Death|Punch_|Sword_Attack|Hit_|Sitting|Driving|Swim|Fixing|Pistol_Shoot|Pistol_Reload|Pistol_Aim/;

const ARM_BONES = [
  'DEF-shoulder.L', 'DEF-upper_arm.L', 'DEF-forearm.L', 'DEF-hand.L',
  'DEF-shoulder.R', 'DEF-upper_arm.R', 'DEF-forearm.R', 'DEF-hand.R',
];
// Needed only to measure Aim_Down's world arm pose; they are never left applied.
const SPINE_BONES = ['DEF-hips', 'DEF-spine.001', 'DEF-spine.002', 'DEF-spine.003'];
const POSE_BONES = SPINE_BONES.concat(ARM_BONES);

// side: 1H hang at the right hip (katana, bat, machete, grenade, tools, pistol)
// saw:  2H waist carry (chainsaw)
// low:  2H low-ready (rifle, shotgun and other long guns)
function holdStyle(id, hold) {
  if (!id || id === 'fists' || !hold || hold.hide || hold.kind === 'empty') return null;
  if (id === 'chainsaw') return 'saw';
  if (hold.kind === 'gun') return 'low';
  return 'side';
}

export function holdIdleClip(/* id */) {
  // Never swap the base clip to Sword_Idle or Pistol_Idle_Loop.
  return null;
}

function skipHold(ch) {
  if (!ch || ch._deadHeld || ch.dead || ch._seatLock) return true;
  if (ch._emote || (ch.curName && /^Emote_/.test(ch.curName))) return true;
  const n = ch.curName || '';
  if (SKIP.test(n)) {
    const a = (ch.oneShot && ch.oneShot.a) || ch.cur;
    if (ch._actionPosing && ch._actionPosing(a) > 0.25) return true;
    if (ch.oneShot) return true;
    if (/Pistol_Aim/.test(n)) return true;
  }
  return false;
}

function clipQuat(clip, b) {
  const cands = new Set([b.name + '.quaternion', b.name.replace(/[.]/g, '') + '.quaternion']);
  const redot = b.name.replace(/[.]/g, '').replace(/(spine)(\d+)$/i, '$1.$2').replace(/(upper_arm|forearm|hand|shoulder|foot|toe)([LR])$/i, '$1.$2');
  cands.add(redot + '.quaternion');
  return clip.tracks.find(t => cands.has(t.name));
}

const _cache = new WeakMap();
function poseFromClip(ch, clipName, names) {
  if (!ch || !ch.lib || !ch.lib.clips) return null;
  const clip = ch.lib.clips[clipName];
  if (!clip) return null;
  let bag = _cache.get(ch);
  if (bag && bag.clipName === clipName) return bag.pose;
  const out = [];
  for (const n of names) {
    const b = ch.bone && (ch.bone(n) || ch.bone(n.replace(/[.]/g, '')));
    if (!b) continue;
    const tr = clipQuat(clip, b);
    if (!tr) continue;
    out.push({ b, q: new THREE.Quaternion(tr.values[0], tr.values[1], tr.values[2], tr.values[3]), n });
  }
  _cache.set(ch, { clipName, pose: out });
  return out.length ? out : null;
}

const _pw = new THREE.Quaternion();
const _wq = [];
const _saved = [];

export function applyHoldPose(ch, weight = 1) {
  if (skipHold(ch)) { if (ch) ch._holdPosed = false; return false; }
  const id = ch._holdId;
  if (!id) return false;
  const hold = ch._hold || getHold(id);
  const style = holdStyle(id, hold);
  if (!style) { ch._holdPosed = false; return false; }

  const W = Math.max(0, Math.min(1, weight));
  if (W <= 0.001) return false;

  // One-handed: leave the locomotion clip alone so the arm hangs or swings
  // naturally and the weapon (oriented down-forward in the palm) follows it.
  if (style === 'side') {
    ch._holdPosed = true;
    ch._holdStyle = style;
    return true;
  }

  // Two-handed: take Aim_Down's world arm pose (waist, in front) and rewrite
  // it as locals on the current upright spine, so the torso stays unbent.
  // Long guns (style 'low'): shoulder / chest-height ready, taken from Pistol_Aim_Neutral's world arm pose, re-expressed
  // on the upright spine the same way. The chainsaw keeps the waist carry from Pistol_Aim_Down.
  const pose = poseFromClip(ch, style === 'low' ? 'Pistol_Aim_Neutral' : 'Pistol_Aim_Down', POSE_BONES)
    || poseFromClip(ch, 'Pistol_Aim_Down', POSE_BONES);
  if (!pose || !pose.length) return false;

  const arm = [];
  for (let i = 0; i < pose.length; i++) {
    const p = pose[i];
    if (p.n.startsWith('DEF-hips') || p.n.startsWith('DEF-spine')) continue;
    arm.push(p);
  }
  if (!arm.length) return false;

  while (_saved.length < pose.length) _saved.push(new THREE.Quaternion());
  while (_wq.length < arm.length) _wq.push(new THREE.Quaternion());

  for (let i = 0; i < pose.length; i++) _saved[i].copy(pose[i].b.quaternion);
  for (let i = 0; i < pose.length; i++) pose[i].b.quaternion.copy(pose[i].q);
  if (ch.root && ch.root.updateMatrixWorld) ch.root.updateMatrixWorld(true);
  for (let i = 0; i < arm.length; i++) arm[i].b.getWorldQuaternion(_wq[i]);
  for (let i = 0; i < pose.length; i++) pose[i].b.quaternion.copy(_saved[i]);

  for (let i = 0; i < arm.length; i++) {
    const b = arm[i].b;
    if (b.parent) {
      b.parent.updateWorldMatrix(true, false);
      b.parent.getWorldQuaternion(_pw);
      _pw.invert().multiply(_wq[i]);
      if (W >= 0.999) b.quaternion.copy(_pw);
      else b.quaternion.slerp(_pw, W);
    } else if (W >= 0.999) b.quaternion.copy(_wq[i]);
    else b.quaternion.slerp(_wq[i], W);
  }
  if (ch.root && ch.root.updateMatrixWorld) ch.root.updateMatrixWorld(true);
  ch._holdPosed = true;
  ch._holdStyle = style;
  return true;
}

if (typeof window !== 'undefined') {
  window.__atqApplyHoldPose = applyHoldPose;
  window.__atqHoldIdleClip = holdIdleClip;
}
