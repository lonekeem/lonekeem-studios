// Shared player / vehicle / camera controller. Story mode (game.js) and multiplayer (src/mp/town) both call exactly these functions,
// so walking, sprinting, crouching, jumping, rolling, melee wind-up, driving and the camera behave identically in both.
import * as THREE from 'three';
import { clamp, lerp, rnd, angLerp, V3 } from './util.js';
import { holdIdleClip } from './holdPose.js';
import { padDrive, rumbleKind } from './gamepad.js'; // PAD-HOOK

// ---- on-foot movement + locomotion animation (extracted verbatim from Game.updatePlayer, v2.x) ----
// C: { P: Char, s: state, I: Input, set: settings, yaw: camera yaw, fp: first person, gun: holding a gun, runMul, audio, onMeleeHit(), collide(p, dx, dz, r) }
// v1.9.241 collision: one frame never moves more than ~0.2 m (< the .35 radius and < half of a .3 m wall) between collision pushes, so a run / roll /
// big frame step (slow phone, hitch, dt cap raised) can not tunnel through thin walls, poles, fences or props
const SUB_MAX = .2;
function subCollide(C, p, dx, dz, r, lift) { const L = Math.hypot(dx, dz); if (!(L > SUB_MAX)) { C.collide(p, dx, dz, r, lift); return; } const n = Math.min(16, Math.ceil(L / SUB_MAX)), ix = dx / n, iz = dz / n; for (let k = 0; k < n; k++) C.collide(p, ix, iz, r, lift); }
export function stepMove(C, dt) {
  const { P, s, I, set, gun } = C;
    const mv = I.move; const mag = Math.min(1, mv.length()); const run = (I.run || mag > .95 && I.touchRun) && !s.crouch && !s.aim;
    let spd = s.crouch ? 1.6 : run ? 6.2 * C.runMul : 3.1; if (s.aim) spd = 2.2; if (C.slow) spd *= C.slow; if (s.atk > 0) spd *= .3; if (s.stun > 0) { spd = 0; s.stun -= dt; }
    const yaw = C.yaw; let dx = 0, dz = 0; if (s.shotT > 0) s.shotT -= dt; const faceAim = (gun && (s.aim || s.shotT > 0)) || C.fp; // v1.9.2: face the crosshair only while aiming/firing (or first-person); otherwise turn toward travel
    if (mag > .08) { const a = Math.atan2(mv.x, mv.y) + yaw; dx = Math.sin(a) * spd * mag; dz = Math.cos(a) * spd * mag;
      s.faceTo = a; }
    // v1.9.28 (story, C.aimTwist): while aiming/firing the LEGS face the way he walks (up to 80 deg off the aim; backpedal when moving away
    // from it) and the upper body twists onto the crosshair (game.js updateAimPose), instead of the whole body facing the camera and
    // the legs walking forward while he slides sideways
    if (faceAim) { let fy = yaw + Math.PI; if (C.aimTwist && !C.fp && mag > .08 && s.faceTo != null) { const df = (a, b) => ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; let d = df(fy, s.faceTo); if (Math.abs(d) > 1.75) d = df(fy, s.faceTo + Math.PI); fy += clamp(d, -1.4, 1.4); }
      P.root.rotation.y = angLerp(P.root.rotation.y, fy, Math.min(1, dt * (C.aimTwist ? 12 : 18))); }
    if (run && mag > .5 && !s.crouch) { s.brT = (s.brT || 0) - dt; s.runT = (s.runT || 0) + dt; if (s.brT <= 0 && s.runT > 2.5) { s.brT = rnd(1.1, 1.5); C.audio.breathe && C.audio.breathe(Math.min(.35, .1 + s.runT * .02)); } } else s.runT = Math.max(0, (s.runT || 0) - dt * 2);
    if (s.roll > 0) { s.roll -= dt; const f = 6.5; dx = Math.sin(P.root.rotation.y) * f; dz = Math.cos(P.root.rotation.y) * f; }
    if (s.atk > 0) { s.atk -= dt; if (s.atkHit > 0) { s.atkHit -= dt; if (s.atkHit <= 0) C.onMeleeHit(); } }
    // v2.0 smooth movement: ease toward the target velocity (same top speeds), roll/stun stay instant; animation speed follows real ground speed
    const MV = s.mv || (s.mv = { x: 0, z: 0 }); if (!set.smoothMove || s.roll > 0 || s.stun > 0 || dt <= 0) { MV.x = dx; MV.z = dz; } else { const ex = dx - MV.x, ez = dz - MV.z, el = Math.hypot(ex, ez), acc = ((dx * dx + dz * dz) > (MV.x * MV.x + MV.z * MV.z) ? 34 : 46) * dt; if (el <= acc) { MV.x = dx; MV.z = dz; } else { MV.x += ex / el * acc; MV.z += ez / el * acc; } }
    const p = P.root.position; const px0 = p.x, pz0 = p.z;
    // AQG-146: collision knows how high your feet are, so a low fence / crate / car top stops blocking once you are above it (tall walls never do)
    const air0 = isAirborne(s); if (s.climb) stepClimb(C, dt); else subCollide(C, p, MV.x * dt, MV.z * dt, 0.35, (s.y || 0) + (air0 ? STEP_AIR : STEP_GND));
    // airborne and pushing into a waist/chest-high ledge -> grab it and mantle / vault (the jump already lifted you most of the way)
    if (!s.climb && air0 && C.climbables && mag > .3 && dt > 0) { const want = Math.hypot(MV.x, MV.z) * dt, got = Math.hypot(p.x - px0, p.z - pz0); if (want > 1e-4 && got < want * .7) { const l = Math.hypot(MV.x, MV.z); const L = findLedge(C, p.x, p.z, MV.x / l, MV.z / l, s.y || 0, .6, 1.05); if (L) startClimb(C, L); } } if (dt > 0) s.spd = lerp(s.spd || 0, Math.hypot(p.x - px0, p.z - pz0) / dt, Math.min(1, dt * 14));
    // turn toward travel. v1.9.26: when a wall deflects the move (sliding along it), face the way he actually goes so the walk cycle matches
    // the motion instead of stepping into the wall while gliding sideways
    if (mag > .08 && !faceAim && s.atk <= 0 && s.roll <= 0) { let tgt = s.faceTo; const mx = p.x - px0, mz = p.z - pz0, ml = Math.hypot(mx, mz), want = Math.hypot(MV.x, MV.z) * dt;
      if (ml > want * .25 && ml < want * .97) { const am = Math.atan2(mx, mz); let df = ((am - tgt + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; if (Math.abs(df) > .3) tgt = am; }
      P.root.rotation.y = angLerp(P.root.rotation.y, tgt, Math.min(1, dt * (set.smoothMove ? 16 : 12))); }
    // vertical
    stepVertical(C, dt); p.y = s.y;
    // locomotion anims — v1.9.26: the legs are driven by the ground speed actually covered this frame (after collisions), in any direction, for
    // the classic and the smooth control schemes alike. The old classic path picked Walk/Jog from stick size at a fixed rate, so a half-pushed
    // stick (up to 2.6 m/s on a 1.1 m/s walk clip) or wall-sliding made Keem glide with barely-moving legs, and short pushes could stay in Idle.
    const inst = dt > 0 ? Math.hypot(p.x - px0, p.z - pz0) / dt : 0; s.aspd = lerp(s.aspd || 0, inst < 14 ? inst : 0, Math.min(1, dt * 18));
    const moving = (mag > .08 && !(s.stun > 0)) || inst > .15 || (P.locoOn && s.aspd > .2);
    if (P._emote && (moving || isAirborne(s) || s.atk > 0 || s.roll > 0 || s.crouch || (s.aim && gun))) {
      const cb = P._onEmoteStop, eid = P._emoteId; P._emote = ''; P._emoteId = ''; P._onEmoteStop = null; if (cb) try { cb('move', eid); } catch (e) { /* emote */ }
    }
    if (!P.oneShot) { if (isAirborne(s)) P.play('Jump_Loop');
      else if (moving) { const asp = Math.max(inst, mag > .08 ? .3 : 0); // pushing into a wall still steps (slowly) instead of freezing mid-stride
        if (s.crouch) P.play('Crouch_Fwd_Loop', { speed: clamp(asp / (P.natSpeed ? P.natSpeed('Crouch_Fwd_Loop') : .7), .4, 2.4) });
        else { const fy = P.root.rotation.y, bk = faceAim && inst > .3 && (Math.sin(fy) * MV.x + Math.cos(fy) * MV.z) < -.5 * Math.hypot(MV.x, MV.z); if (!P.locomote(asp, bk ? -1 : 1, dt, 6.4, Math.max(s.aspd, asp * .5))) P.play(run ? 'Sprint_Loop' : 'Jog_Fwd_Loop'); } }
      else if (P._emote && P.act(P._emote)) P.play(P._emote);
      else if (s.crouch) P.play('Crouch_Idle_Loop'); else if (s.aim && gun && P.act('Pistol_Aim_Neutral')) P.play('Pistol_Aim_Neutral'); else { const holdIdle = holdIdleClip(C.holdId || (gun ? 'pistol' : null)); if (holdIdle && P.act(holdIdle)) P.play(holdIdle); else P.play('Idle_Loop'); } }
  return { mag, run, spd, faceAim };
}
export function startRoll(C) { const { P, s, I } = C; s.roll = 0.62; C.audio && C.audio.rollS && C.audio.rollS(); P.play('Roll', { once: true, force: true, speed: 1.35, cb: () => { P.curName = ''; } });
  const mv = I.move; if (mv.lengthSq() > .04) P.root.rotation.y = Math.atan2(mv.x, mv.y) + C.yaw; }
// ---- AQG-146 jumping, landing, climbing and vaulting (Story, Survival, co-op and Online Quiet Falls all share this) ----
// s.y = feet height above the base ground (terrain), s.gnd = the surface you stand on (0, or the top of a crate / car / table / fence),
// s.vy = vertical speed, s.climb = an active mantle / vault. C.climbables(x, z, R) -> nearby low boxes {x0,x1,z0,z1,h} you can stand on;
// C.solidAt(x, z, r, feetY) -> true when something you can NOT pass at that height is there (house walls, closed doors, tall props).
export const JUMP_V = 5.75, GRAV = 14; // apex = v^2 / 2g ~1.18 m (~1.05 m at a 20 fps frame step), ~0.8 s in the air
export const CLIMB_UP = 1.75; // highest top you can mantle onto from the ground (shoulder height); taller things stay walls
export const STEP_GND = .3, STEP_AIR = .06; // curbs/steps you walk up without jumping; air tolerance for clearing a top
export const isAirborne = (s) => !!s.climb || (s.vy || 0) > 0 || (s.y || 0) > (s.gnd || 0) + .02;
export const isGrounded = (s) => !isAirborne(s);
export function resetVertical(s) { s.y = 0; s.vy = 0; s.gnd = 0; s.climb = null; s.jbuf = 0; s.apex = 0; }
const inBox = (c, x, z, m) => x > c.x0 - m && x < c.x1 + m && z > c.z0 - m && z < c.z1 + m;
const overlapC = (c, x, z, r) => { const qx = Math.max(c.x0, Math.min(x, c.x1)), qz = Math.max(c.z0, Math.min(z, c.z1)); return (x - qx) * (x - qx) + (z - qz) * (z - qz) < r * r; };
/** highest climbable top under (x, z) that is no higher than feet + step (0 = the ground) */
export function groundAt(C, x, z, feet, step) { if (!C.climbables) return 0; let g = 0; for (const c of C.climbables(x, z, .8)) if (c.h > g && c.h <= feet + step && overlapC(c, x, z, .24)) g = c.h; return g; }
/** look ahead along (dx, dz) for a low obstacle to climb onto / vault over. Returns { top, vault, dist, dx, dz } or null */
export function findLedge(C, x, z, dx, dz, feet, reach, maxUp) {
  if (!C.climbables || !C.solidAt) return null; const list = C.climbables(x, z, reach + 4); if (!list.length) return null;
  const hits = (px, pz, above) => { let best = null; for (const c of list) if (c.h > above && inBox(c, px, pz, 0) && (!best || c.h > best.h)) best = c; return best; };
  let hit = null, d0 = 0;
  for (let d = .05; d <= reach + .35; d += .05) { const px = x + dx * d, pz = z + dz * d; const c = hits(px, pz, feet + STEP_AIR); if (c) { hit = c; d0 = d; break; } if (d > .3 && C.solidAt(px, pz, .06, feet + maxUp)) return null; /* a real wall (or something too tall) comes first */ }
  if (!hit) return null; let top = hit.h; const up = top - feet; if (up > maxUp || up < .22) return null;
  // walk across the top (neighbouring boxes of about the same height count as one surface) to measure how deep it is
  let d1 = d0;
  for (let d = d0; d < d0 + 4; d += .05) { const px = x + dx * d, pz = z + dz * d; const c = hits(px, pz, top - .35); if (!c) break; if (c.h > top + .25) return null; /* a taller step behind: not this one */ top = Math.max(top, c.h); d1 = d; if (C.solidAt(px, pz, .1, top + STEP_AIR)) return null; }
  const depth = d1 - d0;
  if (depth < .7) { // thin (fence, rail, low wall, barrier): vault over and land on the far side
    for (const land of [d1 + .8, d1 + 1.1, d1 + .6]) { const lx = x + dx * land, lz = z + dz * land; const g = groundAt(C, lx, lz, top, 0); if (g > top - .2) continue; let clear = true; for (let d = d1; d <= land; d += .1) if (C.solidAt(x + dx * d, z + dz * d, .3, d < land - .25 ? top + STEP_AIR : g + STEP_GND)) { clear = false; break; } if (clear) return { top, vault: true, dist: land, dx, dz, land: g }; }
    if (depth < .35) return null; // too thin to stand on and nowhere to land
  }
  const stand = Math.min(d0 + .55, d1 - .05), sx = x + dx * stand, sz = z + dz * stand; if (C.solidAt(sx, sz, .3, top + STEP_AIR)) return null;
  return { top, vault: false, dist: stand, dx, dz };
}
export function startClimb(C, L) { const { P, s } = C; const up = Math.max(.3, L.top - (s.y || 0));
  s.climb = { t: 0, dur: L.vault ? .42 + up * .12 : .3 + up * .2, y0: s.y || 0, y1: L.top, dx: L.dx, dz: L.dz, dist: L.dist, done: 0, vault: L.vault }; s.vy = 0; s.crouch = false; s.roll = 0; s.jbuf = 0;
  if (P.root && P.root.rotation) P.root.rotation.y = Math.atan2(L.dx, L.dz); if (s.mv) { s.mv.x = 0; s.mv.z = 0; }
  C.audio && C.audio.jumpS && C.audio.jumpS(); P.play('Jump_Start', { once: true, force: true, speed: L.vault ? 2.1 : 1.8, cb: () => P.play('Jump_Loop') }); }
const ease = (u) => u * u * (3 - 2 * u);
function stepClimb(C, dt) { const { P, s } = C; const cl = s.climb, p = P.root.position; cl.t += dt; const u = Math.min(1, cl.t / cl.dur);
  // vault: up and forward together, top of the arc right over the bar. mantle: lift first, then step forward onto the top
  const hu = cl.vault ? u : ease(Math.max(0, Math.min(1, (u - .3) / .7))); const want = cl.dist * hu - cl.done;
  if (want > 0) { const bx = p.x, bz = p.z; subCollide(C, p, cl.dx * want, cl.dz * want, .35, cl.y1 + STEP_AIR); cl.done += Math.hypot(p.x - bx, p.z - bz) > want * .3 ? want : 0; }
  if (cl.vault) { const pk = cl.y1 + .18; s.y = u < .5 ? cl.y0 + (pk - cl.y0) * Math.sin(u / .5 * Math.PI / 2) : pk - (u - .5) * .25; }
  else s.y = cl.y0 + (cl.y1 + .04 - cl.y0) * Math.sin(Math.min(1, u / .55) * Math.PI / 2);
  s._lean = 1; if (P.root && P.root.rotation) P.root.rotation.x = cl.vault ? -Math.sin(u * Math.PI) * .22 : -Math.sin(Math.min(1, u * 1.4) * Math.PI) * .18; // lean into it
  if (u >= 1) { if (P.root && P.root.rotation) P.root.rotation.x = 0; s.climb = null;
    if (cl.vault) { s.vy = -1.2; s.apex = s.y; } else { s.y = cl.y1; s.gnd = cl.y1; s.vy = 0; C.audio && C.audio.land && C.audio.land(); P.play('Jump_Land', { once: true, force: true, speed: 2, cb: () => P.curName = '' }); } } }
function stepVertical(C, dt) { const { P, s } = C; if (s.climb) return; if (s._lean) { s._lean = 0; if (P.root && P.root.rotation) P.root.rotation.x = 0; } if (s.y == null) s.y = 0; if (s.vy == null) s.vy = 0;
  const air = isAirborne(s); const g = C.climbables ? groundAt(C, P.root.position.x, P.root.position.z, s.y, air ? STEP_AIR : STEP_GND) : 0;
  if (s.y > g + .001 || s.vy > 0) { if (!air) s.apex = s.y; s.vy -= GRAV * dt; s.y += s.vy * dt; s.apex = Math.max(s.apex || 0, s.y);
    if (s.y <= g) { const fell = (s.apex || 0) - g; s.y = g; s.vy = 0; s.apex = 0; if (fell > .25) { C.audio && C.audio.land && C.audio.land(); P.play('Jump_Land', { once: true, force: true, speed: 1.6, cb: () => P.curName = '' }); }
      if (s.jbuf > 0 && C.onBufferedJump) { s.jbuf = 0; C.onBufferedJump(); } } }
  else { s.y = g; s.vy = 0; }
  s.gnd = g; if (s.jbuf > 0) s.jbuf -= dt; }
export function startJump(C) { const { P, s } = C; s.vy = JUMP_V; s.apex = s.y || 0; s.crouch = false; s.jbuf = 0; C.audio && C.audio.jumpS && C.audio.jumpS(); P.play('Jump_Start', { once: true, force: true, speed: 1.5, cb: () => P.play('Jump_Loop') }); }
/** the one jump entry point for every mode: never swallows a tap. Mid-air taps are buffered for landing; crouched taps stand you up and jump;
 *  tapping jump next to a low obstacle you are moving toward (or facing) climbs onto it / vaults over it. Returns 'jump' | 'climb' | 'vault' | 'buffered' | '' */
export function tryJump(C) { const { P, s, I } = C; if (s.climb) return '';
  if (isAirborne(s)) { s.jbuf = .22; return 'buffered'; }
  if (C.uncrouch) C.uncrouch(); s.crouch = false;
  if (C.climbables && C.solidAt && P.root) { const mv = I && I.move; let dx, dz; if (mv && mv.lengthSq() > .04) { const a = Math.atan2(mv.x, mv.y) + C.yaw; dx = Math.sin(a); dz = Math.cos(a); } else { const ry = P.root.rotation.y; dx = Math.sin(ry); dz = Math.cos(ry); }
    const L = findLedge(C, P.root.position.x, P.root.position.z, dx, dz, s.y || 0, .9, CLIMB_UP); if (L) { startClimb(C, L); return L.vault ? 'vault' : 'climb'; } }
  startJump(C); return 'jump'; }


// ---- arcade vehicle (extracted verbatim from Game.updateTruck): smoothed speed-sensitive steering, grip, bumps.
// T: { v, head, st }  (head = heading, steering right turns the vehicle to the player's right)  D: on-screen drive buttons {gas,brake,l,r}
// hooks.move(dx, dz) moves the vehicle with collision and returns true when it hit something
export function stepVehicle(T, I, D, dt, hooks) {
  let gas = D.gas ? 1 : 0, brk = D.brake ? 1 : 0, st = (D.r ? 1 : 0) - (D.l ? 1 : 0);
  if (!D.gas && !D.brake) { gas = Math.max(0, -I.move.y) + (I.atk ? 1 : 0); brk = Math.max(0, I.move.y); } if (!st) st = clamp(I.move.x, -1, 1);
  { const pd = padDrive(); if (pd && pd.use) { if (!D.gas && !D.brake) { gas = pd.gas; brk = pd.brk; } if (pd.steer) st = pd.steer; } } // PAD-HOOK: R2 gas, L2 brake, left stick steer (game/gamepad.js)
  const tu = hooks.tune || null; // hooks.tune (v1.9.163 AQG-83): per-vehicle numbers, used by the sports cars (faster, still controllable). Defaults = every other car.
  // AQG-99 heavy trucks: sr = steering response (slower wheel), lag = air-brake pressure build-up, drag = coast-down, rev = reverse top speed, rmin = tightest turning radius (m)
  gas = clamp(gas, 0, 1); brk = clamp(brk, 0, 1); T.st = T.st || 0; T.st += (st - T.st) * Math.min(1, dt * (tu && tu.sr ? (st ? tu.sr : tu.sr * 1.6) : (st ? 5 : 8)));
  if (tu && tu.lag) { T.bp = T.bp || 0; T.bp += (brk - T.bp) * Math.min(1, dt * (brk > T.bp ? tu.lag : tu.lag * 1.8)); brk = T.bp; }
  if (hooks.noGas) gas = 0;
  const ACC = tu ? tu.acc : 9, VMAX = tu ? tu.max : 17, BRK = tu ? tu.brake : 18, DIV = tu ? tu.div : 12, TURN = tu ? tu.turn : 1.9;
  if (gas) T.v += gas * ACC * dt * (T.v < 0 ? 2 : 1) * (tu && T.v > VMAX * .7 ? .6 : 1); if (brk) T.v -= brk * (T.v > 0.2 ? BRK : 6) * dt; if (!gas && !brk) T.v *= (1 - dt * (tu && tu.drag != null ? tu.drag : .7)); if (Math.abs(T.v) < .05 && !gas && !brk) T.v = 0;
  T.v = clamp(T.v, tu && tu.rev != null ? tu.rev : -6, VMAX); const sp = Math.abs(T.v); let yaw = T.st * TURN * Math.min(1, sp / 3) / (1 + sp / DIV); if (tu && tu.rmin) { const ym = sp / tu.rmin; yaw = clamp(yaw, -ym, ym); } T.head -= yaw * dt * Math.sign(T.v || 1);
  // fast cars move in small steps so they cannot jump through a wall in one frame
  const nStep = tu ? Math.min(4, Math.max(1, Math.ceil(sp * dt / .6))) : 1; let hit = false;
  for (let k = 0; k < nStep && !hit; k++) { const fx = Math.sin(T.head) * T.v * dt / nStep, fz = Math.cos(T.head) * T.v * dt / nStep; hit = hooks.move(fx, fz); }
  if (hit) { if (hooks.onHit) hooks.onHit(sp); if (sp > 5) rumbleKind('crash', Math.min(1, sp / 14)); /* PAD-HOOK */ T.v *= -0.15; }
  T.spin = (T.spin || 0) + T.v * dt / .38;
  return { gas, brk, sp, hit };
}

// ---- third-person follow (shared by story, Survival and the multiplayer town) ----
// A fixed, clamped spring-arm distance so the character stays a consistent size. The camera is locked
// to the player (no trailing rubber-band). Wall hits shorten the arm immediately; it eases back to the
// target afterwards and never overshoots the max.
export const CAM = {
  dist: 2.15, aimDist: 1.42, indoorDist: 2.2, indoorAim: 1.6,
  minDist: 0.75, maxDist: 3.05, indoorMin: 1.55,
  shoulder: 0.48, aimShoulder: 0.58,
  height: 1.5, crouchHeight: 1.05,
  fov: 62, aimFov: 62, defaultZoom: 1.35, minFov: 28, maxFov: 80, fpFov: 75, cockpitFov: 68
};
export function followTargetDist(aim, indoor, crouch) {
  let d = indoor ? (aim ? CAM.indoorAim : CAM.indoorDist) : (aim ? CAM.aimDist : CAM.dist);
  if (crouch && !aim) d = Math.min(d, CAM.dist - 0.12);
  return clamp(d, CAM.minDist, CAM.maxDist);
}
// o: { cam, yaw, pitch, px, py, pz, aim, crouch, indoor, dt, zoom, state, hitDist(origin, dir, max) }
export function stepFollowCam(o) {
  const cam = o.cam, yaw = o.yaw, pitch = o.pitch, dt = o.dt || 0, aim = !!o.aim;
  const targetD = followTargetDist(aim, !!o.indoor, !!o.crouch);
  const minD = o.minDist != null ? o.minDist : (o.indoor ? (CAM.indoorMin || CAM.minDist) : CAM.minDist);
  const sh0 = aim ? CAM.aimShoulder : CAM.shoulder;
  const hy = (o.py || 0) + (o.crouch ? CAM.crouchHeight : (o.height != null ? o.height : CAM.height));
  const fovT = clamp(aim ? CAM.aimFov / (o.zoom || CAM.defaultZoom) : CAM.fov, CAM.minFov, CAM.maxFov);
  if (Math.abs(cam.fov - fovT) > .05) { cam.fov = lerp(cam.fov, fovT, Math.min(1, dt * 12)); cam.updateProjectionMatrix(); }
  const cp = Math.cos(pitch), back = V3(Math.sin(yaw) * cp, -Math.sin(pitch), Math.cos(yaw) * cp), right = V3(Math.cos(yaw), 0, -Math.sin(yaw));
  const target = V3(o.px, hy, o.pz); let sh = sh0;
  if (o.hitDist) { const hs = o.hitDist(target, right, sh0 + .2); if (hs != null && hs < sh0 + .19) sh = Math.max(0, hs - .25); }
  const pivot = target.clone().addScaledVector(right, sh);
  let wallD = targetD;
  if (o.hitDist) { const h = o.hitDist(pivot, back, targetD + .3); if (h != null && h < targetD + .29) wallD = Math.max(minD, h - .25); }
  wallD = clamp(wallD, minD, CAM.maxDist);
  const st = o.state || (o.state = {});
  if (st.d == null) st.d = wallD;
  if (wallD < st.d) st.d = wallD; else st.d = lerp(st.d, wallD, Math.min(1, dt * 8));
  st.d = clamp(st.d, minD, Math.min(targetD, CAM.maxDist));
  cam.position.copy(pivot).addScaledVector(back, st.d);
  cam.rotation.order = 'YXZ'; cam.rotation.set(pitch, yaw, 0);
  return { dist: st.d, target: targetD, fov: cam.fov };
}
export function clampCamToPlayer(cam, px, py, pz, crouch) {
  const hy = py + (crouch ? CAM.crouchHeight : CAM.height);
  const dx = cam.position.x - px, dy = cam.position.y - hy, dz = cam.position.z - pz, d = Math.hypot(dx, dy, dz);
  if (d > CAM.maxDist && d > 1e-6) { const k = CAM.maxDist / d; cam.position.set(px + dx * k, hy + dy * k, pz + dz * k); }
}

