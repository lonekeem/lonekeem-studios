// One pet in the world: follow the owner, idle / walk, and (shepherd only) bark + fetch.
// The mesh is local. Multiplayer sends only id + name; each phone moves the pet itself.
import { makePet, makeNameSprite } from './mesh.js';
import { heelOf, shoulderOf, flyOf, catchUp, stepToward, angLerp } from './follow.js';
import { bark } from '../guardDog.js';
import { petWarn } from './warn.js';

const BARK_R = 12;
const FETCH_R = 7.5;
const CATCH = 10;

export function createPetActor(scene, spec, name, hooks) {
  const rig = makePet(spec.mesh);
  const root = rig.root;
  scene.add(root);
  let sprite = null;
  if (hooks.showName) {
    sprite = makeNameSprite(name || spec.defName);
    sprite.position.y = spec.bird ? 0.7 : spec.mesh === 'turtle' ? 0.6 : spec.mesh === 'bunny' ? 0.78 : 0.98;
    root.add(sprite);
  }
  const p = { x: 0, z: 0, y: 0, ry: 0, stuck: 0 };
  let placed = false;
  let mode = 'idle';
  let carry = null;
  let goal = null;
  let barkCd = 1.2;
  let fetchCd = 2;
  let scan = 0;
  let lastX = 0, lastZ = 0, haveLast = false;
  let shown = name || spec.defName;

  function solid(x, z) { try { return !!(hooks.solid && hooks.solid(x, z)); } catch (e) { return false; } }

  function abortCarry() {
    if (!carry) return;
    try {
      if (carry.alive && carry.alive() && carry.home) carry.home();
      if (carry.release) carry.release();
    } catch (e) { /* loot */ }
    carry = null;
  }

  function place(o) {
    catchUp(p, o, solid);
    p.y = o.y || 0;
    placed = true;
    lastX = o.x; lastZ = o.z; haveLast = true;
    root.position.set(p.x, p.y, p.z);
    root.rotation.y = p.ry || 0;
  }

  function update(dt) {
    dt = Math.min(0.05, dt || 0);
    let o = null;
    try { o = hooks.owner && hooks.owner(); } catch (e) { o = null; }
    // A dog pet next to a guard dog would look like the same dog twice, so the pet sits out.
    const twin = !!((spec.mesh === 'dog' || spec.mesh === 'husky') && hooks.guardDog && hooks.guardDog());
    if (!o || o.hide || o.car || o.dead || twin) {
      root.visible = false;
      abortCarry();
      placed = false;
      return;
    }
    root.visible = true;
    if (!placed) place(o);
    const spd = haveLast ? Math.hypot(o.x - lastX, o.z - lastZ) / Math.max(dt, 0.001) : 0;
    lastX = o.x; lastZ = o.z; haveLast = true;
    if (barkCd > 0) barkCd -= dt;
    if (fetchCd > 0) fetchCd -= dt;
    scan += dt;

    if (spec.bark && scan > 0.35) {
      scan = 0;
      let near = null, best = BARK_R;
      const list = hooks.zombies ? hooks.zombies() : [];
      for (let i = 0; i < list.length; i++) {
        const z = list[i];
        if (!z || z.dead) continue;
        const d = Math.hypot(z.x - o.x, z.z - o.z);
        if (d < best) { best = d; near = z; }
      }
      if (near && barkCd <= 0) {
        barkCd = 7;
        mode = 'bark';
        p._bark = 0.7;
        try { bark(hooks.audio, 0.62, spec.pitch || 1, 2); } catch (e) { /* audio */ }
        const who = shown || 'Your dog';
        try { petWarn(who + ' barks — zombie close'); } catch (e) { /* hud */ }
        try { hooks.toast && hooks.toast(who + ' barks — zombie close', 1.6); } catch (e) { /* toast */ }
        abortCarry();
        goal = null;
      }
    }

    if (p._bark > 0) p._bark -= dt;

    const crow = !!spec.bird;
    const pace = spec.spd || 1;
    const barking = p._bark > 0;

    if (spec.fetch && !barking && !carry && !goal && fetchCd <= 0) {
      p._look = (p._look || 0) + dt;
      if (p._look > 0.45) {
        p._look = 0;
        const list = hooks.loot ? hooks.loot() : [];
        let pick = null, bd = FETCH_R;
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          if (!it || (it.alive && !it.alive())) continue;
          const d = Math.hypot(it.x - o.x, it.z - o.z);
          if (d < bd) { bd = d; pick = it; }
        }
        if (pick) goal = pick;
      }
    }

    if (carry) {
      if (carry.alive && !carry.alive()) { carry = null; mode = 'idle'; }
      else {
        const back = heelOf(o, 0.55, 0.85);
        const dist = stepToward(p, back.x, back.z, dt, 5.4, solid);
        p.y += ((o.y || 0) - p.y) * Math.min(1, dt * 8);
        if (carry.move) {
          const mx = p.x + Math.sin(p.ry || 0) * 0.35;
          const mz = p.z + Math.cos(p.ry || 0) * 0.35;
          try { carry.move(mx, (o.y || 0) + 0.28, mz); } catch (e) { /* loot */ }
        }
        const home = Math.hypot(p.x - o.x, p.z - o.z);
        if (home < 1.25 || (dist < 0.2 && home < 2.2)) {
          const item = carry;
          carry = null;
          fetchCd = 4;
          mode = 'idle';
          try {
            if (item.alive && item.alive()) item.deliver && item.deliver();
          } catch (e) { /* loot */ }
        } else if (p.stuck > 0.7 || home > CATCH) {
          catchUp(p, o, solid);
          if (home > CATCH) abortCarry();
          mode = 'idle';
        } else mode = 'fetch';
      }
    } else if (goal && !barking) {
      if (goal.alive && !goal.alive()) { goal = null; mode = 'walk'; }
      else {
        const dist = stepToward(p, goal.x, goal.z, dt, 5.2, solid);
        p.y += ((goal.y != null ? goal.y : (o.y || 0)) - p.y) * Math.min(1, dt * 8);
        const farOwner = Math.hypot(o.x - p.x, o.z - p.z);
        if (dist < 0.45) {
          try { goal.hold && goal.hold(); } catch (e) { /* loot */ }
          carry = goal;
          goal = null;
          mode = 'fetch';
        } else if (p.stuck > 0.85 || farOwner > CATCH) {
          goal = null;
          fetchCd = 3;
          catchUp(p, o, solid);
          mode = 'idle';
        } else mode = 'walk';
      }
    } else if (crow && spd < 0.85 && !barking) {
      const sh = shoulderOf(o);
      p.x = sh.x; p.z = sh.z; p.y = sh.y;
      p.ry = angLerp(p.ry || 0, o.ry || 0, Math.min(1, dt * 6));
      p.stuck = 0;
      mode = 'perch';
    } else {
      const goalPt = crow ? flyOf(o, 1.2) : heelOf(o);
      let tx = goalPt.x, tz = goalPt.z;
      if (crow && solid(tx, tz)) {
        const alt = flyOf(o, -1.2);
        if (!solid(alt.x, alt.z)) { tx = alt.x; tz = alt.z; }
      }
      const dist = Math.hypot(tx - p.x, tz - p.z);
      const far = Math.hypot(o.x - p.x, o.z - p.z);
      if (far > CATCH || (p.stuck > 0.5 && dist > 1.2)) catchUp(p, o, solid);
      else {
        const sp = Math.min(7.2 * pace, Math.max((crow ? 4.2 : 3.1) * pace, spd * 1.15 + dist * 1.4));
        stepToward(p, tx, tz, dt, sp, solid);
      }
      const ty = crow ? (o.y || 0) + 1.55 + Math.sin((p._fly = (p._fly || 0) + dt) * 8) * 0.06 : (o.y || 0);
      p.y += (ty - p.y) * Math.min(1, dt * (crow ? 6 : 8));
      if (dist < 0.35 && spd < 0.4) {
        p.ry = angLerp(p.ry || 0, o.ry || 0, Math.min(1, dt * 3));
        mode = crow ? 'fly' : 'idle';
      } else mode = crow ? 'fly' : 'walk';
    }
    if (barking) mode = 'bark';
    root.position.set(p.x, p.y, p.z);
    root.rotation.y = p.ry || 0;
    try { rig.tick(dt, mode); } catch (e) { /* anim */ }
  }

  function setName(n) {
    shown = n || spec.defName;
    if (sprite && sprite.userData.paint) sprite.userData.paint(shown);
  }

  try {
    const o0 = hooks.owner && hooks.owner();
    if (o0 && !o0.hide && !o0.car && !o0.dead) place(o0);
    else root.visible = false;
  } catch (e) { root.visible = false; }

  function dispose() {
    abortCarry();
    try { scene.remove(root); } catch (e) { /* scene */ }
    if (sprite && sprite.userData.drop) sprite.userData.drop();
    try { rig.dispose(); } catch (e) { /* geo */ }
  }

  return { update, dispose, setName, spec, get x() { return p.x; }, get z() { return p.z; } };
}
