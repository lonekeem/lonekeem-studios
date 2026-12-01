// Sit on chairs/couches and sleep on beds. Shared by multiplayer town and story furniture.
import * as THREE from 'three';

const _hip = new THREE.Vector3();

export function addSeat(W, s) {
  if (!W) return s;
  W.seats = W.seats || [];
  s.slots = s.slots || 1;
  s.occ = s.occ || [];
  while (s.occ.length < s.slots) s.occ.push(null);
  W.seats.push(s);
  return s;
}

export function slotWorld(seat, slot) {
  const fy = Math.sin(seat.ry || 0), fz = Math.cos(seat.ry || 0);
  const rx = Math.cos(seat.ry || 0), rz = -Math.sin(seat.ry || 0);
  const n = seat.slots || 1;
  const off = n <= 1 ? 0 : ((slot | 0) - (n - 1) / 2) * (seat.slotGap || .55);
  const back = seat.kind === 'bed' ? 0 : (seat.back != null ? seat.back : .1);
  return { x: seat.x - fy * back + rx * off, z: seat.z - fz * back + rz * off, y: seat.sitY || 0, ry: seat.ry || 0 };
}

export function nearestSeat(W, x, z, r = 1.7) {
  let best = null, bd = r, bestSlot = 0;
  for (const s of (W && W.seats) || []) {
    const reach = s.reach || 1.35;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d > reach || d >= bd) continue;
    const slot = freeSlot(s);
    if (slot < 0) continue;
    bd = d; best = s; bestSlot = slot;
  }
  return best ? { seat: best, slot: bestSlot, d: bd } : null;
}

export function freeSlot(seat) {
  const occ = seat.occ || [];
  for (let i = 0; i < (seat.slots || 1); i++) if (!occ[i]) return i;
  return -1;
}

export function occupy(seat, slot, who) {
  if (!seat) return -1;
  seat.occ = seat.occ || [];
  if (slot == null || slot < 0) slot = freeSlot(seat);
  if (slot < 0) return -1;
  seat.occ[slot] = who || 1;
  return slot;
}

export function release(seat, who, slot) {
  if (!seat || !seat.occ) return;
  if (slot != null && seat.occ[slot] === who) { seat.occ[slot] = null; return; }
  for (let i = 0; i < seat.occ.length; i++) if (seat.occ[i] === who) seat.occ[i] = null;
}

export function byId(W, id) { return ((W && W.seats) || []).find(s => s.id === id) || null; }

function findHip(root) {
  if (!root) return null;
  let hip = null;
  root.traverse(o => { if (!hip && /hips|Hips|pelvis|Pelvis/i.test(o.name || '')) hip = o; });
  return hip;
}

function snapHip(root, x, y, z) {
  const hip = findHip(root);
  if (!hip) { root.position.set(x, y, z); return; }
  root.updateMatrixWorld(true);
  hip.getWorldPosition(_hip);
  root.position.x += x - _hip.x;
  root.position.y += y - _hip.y;
  root.position.z += z - _hip.z;
  root.updateMatrixWorld(true);
}

export function playSit(P) {
  if (!P || !P.play) return;
  P._seatLock = 1;
  try { if (P.locoOn && P.endLoco) P.endLoco(0); } catch (e) { /* loco */ }
  if (P.curName === 'Sitting_Idle_Loop') return;
  try { if (!P.act || P.act('Sitting_Idle_Loop')) P.play('Sitting_Idle_Loop', { fade: 0, force: true }); } catch (e) { /* clip */ }
}

export function playSleep(P) {
  if (!P || !P.play) return;
  P._seatLock = 1;
  try { if (P.locoOn && P.endLoco) P.endLoco(0); } catch (e) { /* loco */ }
  try {
    const n = (P.act && P.act('Idle_Loop')) ? 'Idle_Loop' : 'Sitting_Idle_Loop';
    if (P.act && P.act(n)) {
      const a = P.act(n);
      P.play(n, { fade: .08, force: true });
      if (a) { a.timeScale = 0; a.time = 0; a.paused = true; }
      if (P.mixer) P.mixer.update(0);
    }
  } catch (e) { /* clip */ }
}

export function playStand(P) {
  if (!P || !P.play) return;
  P._seatLock = 0;
  const idle = () => { try { if (!P.act || P.act('Idle_Loop')) P.play('Idle_Loop', { fade: .12, force: true }); } catch (e) { /* clip */ } };
  try {
    if (P.act && P.act('Sitting_Exit')) { P.play('Sitting_Exit', { once: true, fade: .08, force: true, cb: idle }); return; }
  } catch (e) { /* clip */ }
  idle();
}

export function applySit(root, seat, slot, motion) {
  if (!root || !seat) return;
  const sw = slotWorld(seat, slot);
  root.rotation.order = 'YXZ';
  root.rotation.set(0, sw.ry, 0);
  if (motion) playSit(motion);
  const hy = seat.hipY != null ? seat.hipY : 0.48;
  const key = (seat.id || '') + ':' + slot + ':sit';
  if (root.userData._sitKey !== key) {
    root.position.set(sw.x, sw.y || 0, sw.z);
    try { if (motion && motion.mixer) motion.mixer.update(0); } catch (e) { /* pose */ }
    root.updateMatrixWorld(true);
    snapHip(root, sw.x, hy, sw.z);
    root.userData._sitKey = key;
  }
}

export function applySleep(root, seat, slot, motion) {
  if (!root || !seat) return;
  const sw = slotWorld(seat, slot);
  const yaw = seat.sleepRy != null ? seat.sleepRy : sw.ry;
  if (motion) playSleep(motion);
  root.rotation.order = 'YXZ';
  root.rotation.set(-Math.PI / 2, yaw, 0);
  const hy = seat.lieY != null ? seat.lieY : .58;
  const key = (seat.id || '') + ':' + slot;
  if (root.userData._sleepKey !== key) { snapHip(root, sw.x, hy, sw.z); root.userData._sleepKey = key; }
}

export function clearPose(root) {
  if (!root) return;
  root.rotation.order = 'YXZ';
  root.rotation.x = 0; root.rotation.z = 0;
  if (root.userData) { delete root.userData._sleepKey; delete root.userData._sitKey; }
}

export function besideSeat(seat, col, heightAt, W) {
  const fy = Math.sin(seat.ry || 0), fz = Math.cos(seat.ry || 0);
  const rx = Math.cos(seat.ry || 0), rz = -Math.sin(seat.ry || 0);
  const tries = [[rx, rz, 1.15], [-rx, -rz, 1.15], [fy, fz, 1.3], [-fy, -fz, 1.3]];
  for (const [dx, dz, m] of tries) {
    const x = seat.x + dx * m, z = seat.z + dz * m;
    if (col && col.hit && col.hit(x, z, .4)) continue;
    return { x, z, y: heightAt && W ? heightAt(W, x, z) : 0, ry: seat.ry || 0 };
  }
  return { x: seat.x + rx * 1.2, z: seat.z + rz * 1.2, y: 0, ry: seat.ry || 0 };
}

export function restLabel(seat) { return seat && seat.kind === 'bed' ? 'Sleep' : 'Sit down'; }

export const HEAL_PS = 5; // HP per second while sleeping
