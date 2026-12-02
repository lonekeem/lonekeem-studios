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

export function nearestSeat(W, x, z, r = 1.7, ly = null) {
  let best = null, bd = r, bestSlot = 0;
  for (const s of (W && W.seats) || []) {
    if (ly != null && s.lvY != null && Math.abs(s.lvY - ly) > 1.4) continue; // AQG-98: seats on another floor
    if (ly == null && s.lvY != null && s.lvY > 1.5) continue;
    const reach = s.reach || 1.35;
    const n = s.slots || 1;
    for (let i = 0; i < n; i++) {
      if (s.occ && s.occ[i]) continue;
      const sw = slotWorld(s, i);
      const d = Math.hypot(sw.x - x, sw.z - z);
      if (d > reach || d >= bd) continue;
      bd = d; best = s; bestSlot = i;
    }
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

export function sleepYaw(seat, sw) {
  if (!seat) return 0;
  const p = seat.pillow;
  const ox = (sw && sw.x != null) ? sw.x : seat.x, oz = (sw && sw.z != null) ? sw.z : seat.z;
  if (p && p.x != null && p.z != null) return Math.atan2(-(p.x - ox), -(p.z - oz));
  return seat.sleepRy != null ? seat.sleepRy : ((sw && sw.ry) || seat.ry || 0);
}

export function applySleep(root, seat, slot, motion) {
  if (!root || !seat) return;
  const sw = slotWorld(seat, slot);
  const yaw = sleepYaw(seat, sw);
  if (motion) playSleep(motion);
  root.rotation.order = 'YXZ';
  root.rotation.set(-Math.PI / 2, yaw, 0);
  const hy = seat.lieY != null ? seat.lieY : .58;
  const key = (seat.id || '') + ':' + slot + ':' + yaw.toFixed(3);
  if (root.userData._sleepKey !== key) { snapHip(root, sw.x, hy, sw.z); root.userData._sleepKey = key; }
}

// Raised side / 3/4 view that frames the whole body on a bed or seat.
// Stay 1.55–2.55 m back. If a wall is in the way, keep that distance and fade the
// wall (see indoor cutaway) instead of pulling the camera into the player's face.
// opts.hit(x,z) tests walls; opts.inside(x,z) keeps the camera in the building
// (may sit in the wall shell). opts.center prefers the side toward the room.
// opts.pull(origin, dir, far) returns the free distance along the look-to-cam ray.
export function pickRestCam(seat, px, py, pz, opts) {
  opts = opts || {};
  const bed = !!(seat && seat.kind === 'bed');
  const outdoor = !!(seat && (seat.kind === 'log' || seat.kind === 'bench' || seat.kind === 'chair') && !opts.center);
  const sw = seat ? slotWorld(seat, opts.slot || 0) : { x: px, z: pz };  // used by sleepYaw fallback
  let hx, hz;
  if (seat && seat.pillow && seat.pillow.x != null) {
    const L = Math.hypot(seat.pillow.x - px, seat.pillow.z - pz) || 1;
    hx = (seat.pillow.x - px) / L; hz = (seat.pillow.z - pz) / L;
  } else if (bed) {
    const yaw = sleepYaw(seat, sw);
    hx = -Math.sin(yaw); hz = -Math.cos(yaw);
  } else {
    const ry = (seat && seat.ry) || 0;
    hx = Math.sin(ry); hz = Math.cos(ry);
  }
  const sx = -hz, sz = hx;
  const lookY = bed ? Math.max(.42, ((seat.lieY != null ? seat.lieY : .55) + .08)) : (outdoor ? ((seat.hipY != null ? seat.hipY : py) + .55) : (py + .72));
  const lookX = px, lookZ = pz;
  const MIN_D = 1.55, PREF_D = outdoor ? 2.55 : 2.2, MAX_D = outdoor ? 3.1 : 2.55;
  const hy0 = bed ? 1.62 : (outdoor ? 1.42 : 1.58);
  const along0 = bed ? -.7 : (outdoor ? .2 : .7);
  const cands = [];
  const push = (x, y, z) => { cands.push({ x, y, z }); };
  const place = (side, along, hy) => {
    push(px + sx * side + hx * along, hy, pz + sz * side + hz * along);
  };
  const sides = [1, -1];
  if (opts.center) {
    const toC = (sx * (opts.center.x - px) + sz * (opts.center.z - pz));
    if (toC < 0) sides.reverse();
  }
  for (const sgn of sides) {
    for (const dist of [PREF_D, 2.0, 2.4, MAX_D]) {
      const along = along0;
      const rest = Math.max(.8, Math.sqrt(Math.max(0, dist * dist - along * along - .55 * .55)));
      place(rest * sgn, along, hy0);
      place(rest * sgn * .85, along * .55, hy0 + .22);
    }
  }
  if (bed) {
    for (const sgn of sides) place(.45 * sgn, -2.15, 1.72);
  }
  const blocked = (x, z) => !!(opts.inside && !opts.inside(x, z));
  const distOf = (x, y, z) => Math.hypot(x - lookX, y - lookY, z - lookZ);
  const pullOne = (c) => {
    let x = c.x, y = Math.min(c.y, 2.2), z = c.z;
    const dx = x - lookX, dy = y - lookY, dz = z - lookZ;
    const far = Math.hypot(dx, dy, dz) || 1;
    const nx = dx / far, ny = dy / far, nz = dz / far;
    let use = far;
    if (opts.pull) {
      const d = opts.pull({ x: lookX, y: lookY, z: lookZ }, { x: nx, y: ny, z: nz }, far);
      if (d != null && d < far - .04) use = d;
    }
    // Never pull closer than MIN_D; sit in/near a wall and fade it instead.
    use = Math.min(MAX_D, Math.max(MIN_D, use));
    x = lookX + nx * use; y = Math.min(lookY + ny * use, 2.2); z = lookZ + nz * use;
    if (blocked(x, z)) return null;
    if (distOf(x, y, z) < MIN_D - .02) return null;
    return { cam: { x, y, z }, look: { x: lookX, y: lookY, z: lookZ }, d: distOf(x, y, z) };
  };
  const scored = [];
  for (const c of cands) {
    if (blocked(c.x, c.z)) continue;
    const got = pullOne(c);
    if (got) scored.push(got);
  }
  if (!scored.length) {
    for (const c of cands) {
      const got = pullOne(c);
      if (got) scored.push(got);
    }
  }
  if (scored.length) {
    scored.sort((a, b) => Math.abs(a.d - PREF_D) - Math.abs(b.d - PREF_D));
    const best = scored[0];
    return { cam: best.cam, look: best.look };
  }
  const fbAlong = along0, fbSide = 1.9;
  let fx = px + sx * fbSide + hx * fbAlong, fz = pz + sz * fbSide + hz * fbAlong;
  const fd = Math.hypot(fx - lookX, hy0 - lookY, fz - lookZ) || 1;
  const k = PREF_D / fd;
  fx = lookX + (fx - lookX) * k; fz = lookZ + (fz - lookZ) * k;
  return { cam: { x: fx, y: hy0, z: fz }, look: { x: lookX, y: lookY, z: lookZ } };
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
