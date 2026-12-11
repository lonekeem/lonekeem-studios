// AQG-125: multiplayer enemy auto-lock, ported from Story mode.
// Story (game.js attack()): a melee swing soft-locks onto the NEAREST living zombie within meleeReach + 0.9 m (360 degrees, no cone) and turns the body onto it before the swing.
// Story (aim.js stepAimAssist): holding fire / aim steers the camera (yaw + pitch, eased, backs off while the player is looking around) onto the target nearest the crosshair
// inside a cone that widens while firing (0.12 rad idle, 0.22 firing, +0.4 * strength), 1.5 m .. weapon range. Story has it opt-in (assist slider); multiplayer turns on a floor of GUN_LOCK_MIN.
// Both here also lock onto hostile players, but NEVER onto clanmates, downed players, spawn-protected / resting players or anyone inside the Keem Family Farm Safe Haven (PV.lockable).
import * as THREE from 'three';

export const MELEE_LOCK_EXTRA = .9;   // Story: lock range = meleeReach + 0.9
export const GUN_LOCK_MIN = .6;       // multiplayer aim-assist floor (Story slider is 0..1, default 0)

/** nearest candidate {x,z} within reach + 0.9 m of (px,pz), any direction (Story attack() soft lock) */
export function pickMeleeLock(px, pz, reach, cands) {
  let best = null, bd = reach + MELEE_LOCK_EXTRA;
  for (const c of cands) { const d = Math.hypot(c.x - px, c.z - pz); if (d < .01 || d >= bd) continue; bd = d; best = c; }
  return best;
}

/** a pseudo "zombie" wrapper around a hostile remote player, so stepAimAssist can treat it like a Story target */
export function foeTarget(r) {
  let t = r._lk; if (t) return t;
  t = r._lk = { dead: false, scale: 1, remote: r, worldOf(name, out) { const p = r.av.root.position; return out.set(p.x, (p.y || 0) + 1.62, p.z); } };
  return t;
}

/** hostile, lockable players only (PV.lockable already excludes clan / downed / protected / resting / Safe Haven) */
export function lockableFoes(PV, remotes) {
  const out = []; if (!PV || !PV.on || !PV.on()) return out;
  for (const r of remotes.values()) { if (!r || !r.av || !r.av.root || !r.av.root.visible) continue; let ok = false; try { ok = PV.lockable(r); } catch (e) { ok = false; } if (ok) out.push(r); }
  return out;
}

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _ray = new THREE.Ray();
/** clear line from the player's chest to the aim point (walls / buildings block the lock) */
export function lockClear(wallDist, me, hp) {
  _o.set(me.x, (me.y || 0) + 1.3, me.z); _d.copy(hp).sub(_o); const L = _d.length(); if (L < .5) return true;
  _ray.set(_o, _d.normalize()); return wallDist(_ray, L) >= L - .6;
}

// ---- gun: pick the target nearest the crosshair (same cone maths as Story's stepAimAssist) and bend a shot onto it ----
const _hp = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion();
const norm = (a) => ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
export const SHOT_SNAP_CONE = .30; // rad (~17 deg): a shot whose crosshair is within this of a valid target is bent onto it (the camera lock itself uses Story's wider firing cone)
/** best lockable target near the crosshair: {z, p (aim point), a (angle error), len} or null. g = the town's AG shim (camera, cam.yaw/pitch, ws, alive(), lockExtra(), lockLos()). */
export function pickGunTarget(g, cone = SHOT_SNAP_CONE, xhFallback = { cx: 0, cy: .08 }) {
  const C = g.cam, cp = g.camera.position, xh = g._xh || xhFallback, th = Math.tan(THREE.MathUtils.degToRad(g.camera.fov) / 2);
  const yo = Math.atan(xh.cx * th * g.camera.aspect), po = Math.atan(xh.cy * th); const range = Math.min(32, (g.ws && g.ws.range) || 30);
  let zs = (typeof g.alive === 'function' ? g.alive() : []) || []; if (typeof g.lockExtra === 'function') { const ex = g.lockExtra(); if (ex && ex.length) zs = zs.concat(ex); }
  let best = null, ba = cone;
  for (const z of zs) { if (!z || z.dead || z.air || z._keepBody || z.victim || !z.worldOf) continue; z.worldOf('DEF-head', _hp); _hp.y -= .2 * (z.scale || 1); _f.copy(_hp).sub(cp); const len = _f.length(); if (len < 1.5 || len > range) continue;
    const yd = Math.atan2(-_f.x, -_f.z) + yo, pd = Math.asin(Math.max(-1, Math.min(1, _f.y / len))) - po; const a = Math.hypot(Math.abs(norm(yd - C.yaw)), Math.abs(pd - C.pitch) * .8);
    if (a < ba) { if (g.lockLos && !g.lockLos(cp, _hp, len)) continue; ba = a; best = { z, p: _hp.clone(), a, len }; } }
  return best;
}
/** rotate every pellet ray of this shot by the same delta that turns the exact crosshair ray onto the locked target (keeps shotgun spread) */
export function steerShot(g, tgtPoint, n) {
  const ex = g.aimRay(1, true), d0 = ex.direction.clone(), o = ex.origin.clone(); const dt = tgtPoint.clone().sub(o).normalize(); _q.setFromUnitVectors(d0, dt); return (ray) => { ray.direction.applyQuaternion(_q).normalize(); return ray; };
}
