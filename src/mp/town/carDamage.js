// AQG-153: zombies damage the car you sit in (so a car is not an invincible shelter). Car HP bar in the drive HUD, spark / smoke FX from a small
// pooled sprite set (nothing allocated per hit; everything disposed in dispose()), wreck -> eject -> auto-recover. NO camera shake, NO vibration.
import * as THREE from 'three';
import { maxHpOf, wearCar, hpAbs } from './carHp.js';

export const RECOVER_S = 70, RECOVER_HP = 35, SMOKE_LOW = 40, SMOKE_CRIT = 15;
export function createCarDamage({ scene, cam, driveEl, cars, me, aud, toast, onWreck }) {
  const log = { hits: 0, wrecks: 0, recovered: 0, lastHit: null, shake: 0 };
  // ---- HUD bar (inside #drive, not the touch layer) ----
  let hud = null, bar = null, num = null, lastShown = -1, hitT = 0;
  if (driveEl) {
    hud = document.createElement('div'); hud.id = 'carHp'; hud.className = 'hidden';
    hud.innerHTML = '<span class="chIc">CAR</span><div class="chBar"><i></i></div><b class="chNum">100</b>';
    driveEl.appendChild(hud); bar = hud.querySelector('i'); num = hud.querySelector('b');
  }
  // ---- pooled sprites ----
  const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const mk = (additive, n) => Array.from({ length: n }, () => { const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: 0 }); const s = new THREE.Sprite(m); s.visible = false; s.renderOrder = 8; scene.add(s); return { s, m, life: 0, age: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, o: 1 }; });
  const sparks = mk(true, 14), smoke = mk(false, 36); let si = 0, mi = 0;
  const spawn = (pool, idx, o) => { const p = pool[idx % pool.length]; p.age = 0; p.life = o.life; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0; p.s0 = o.s0; p.s1 = o.s1; p.o = o.o; p.m.color.set(o.color); p.s.position.set(o.x, o.y, o.z); p.s.scale.setScalar(o.s0); p.m.opacity = o.o; p.s.visible = true; };
  const stepPool = (pool, dt, rise) => { for (const p of pool) { if (!p.s.visible) continue; p.age += dt; const k = p.age / p.life; if (k >= 1) { p.s.visible = false; p.m.opacity = 0; continue; } p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt; p.s.scale.setScalar(p.s0 + (p.s1 - p.s0) * k); p.m.opacity = p.o * (1 - k) * (rise ? Math.min(1, k * 6) : 1); } };

  const fwdOf = (c) => ({ x: Math.sin(c.ry), z: Math.cos(c.ry) });
  /** metal impact at the hull point nearest `from`: orange flash + a few sparks + a small dark puff */
  function impactFx(car, from) {
    const s = Math.sin(car.ry), c = Math.cos(car.ry), ex = (from ? from.x : car.x) - car.x, ez = (from ? from.z : car.z) - car.z;
    const hl = (car.L || 4.5) / 2, hw = car.rad || 1, fw = Math.max(-hl, Math.min(hl, ex * s + ez * c)), sd = Math.max(-hw, Math.min(hw, ex * c - ez * s)); // nearest hull point
    const px = car.x + s * fw + c * sd, pz = car.z + c * fw - s * sd, y = (car.y || 0) + .8;
    let dx = ex, dz = ez; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    spawn(sparks, si++, { x: px, y, z: pz, life: .22, s0: .5, s1: 1.9, o: .95, color: '#ff8a2a' });
    for (let i = 0; i < 4; i++) spawn(sparks, si++, { x: px, y: y + .1, z: pz, vx: dx * 2.2 + (Math.random() - .5) * 3, vy: 1.2 + Math.random() * 2, vz: dz * 2.2 + (Math.random() - .5) * 3, life: .3 + Math.random() * .15, s0: .16, s1: .05, o: 1, color: '#ffd27a' });
    spawn(smoke, mi++, { x: px, y, z: pz, vy: .9, vx: dx * .5, vz: dz * .5, life: .8, s0: .6, s1: 1.7, o: .5, color: '#555' });
  }
  /** one zombie hit on a car: raw = absolute damage in max-HP units. Returns the raw damage taken. */
  function hit(car, raw, from) {
    if (!car || car.hp <= 0) return 0;
    const before = hpAbs(car); const took = wearCar(car, raw);
    car.zHitAt = performance.now(); log.hits++; log.lastHit = { car: car.id, kind: car.kind, before, after: hpAbs(car), raw: Math.round(raw * 10) / 10, max: maxHpOf(car) };
    try { impactFx(car, from); } catch (e) { /* fx */ }
    if (car.driver === 'me' || (me.ride && me.ride.car === car)) { hitT = .35; if (hud) { hud.classList.remove('hit'); void hud.offsetWidth; hud.classList.add('hit'); } try { aud && aud.carHit && aud.carHit('hard', { x: car.x, y: 1, z: car.z }); } catch (e) { /* sfx */ } }
    else { try { aud && aud.carHit && aud.carHit('bump', { x: car.x, y: 1, z: car.z }); } catch (e) { /* sfx */ } }
    if (car.hp <= 0) { car.engine = false; car.stalled = true; car.zWreck = true; car.recoverAt = performance.now() + RECOVER_S * 1000; log.wrecks++; }
    else if (car.driver === 'me' && car.hp < SMOKE_CRIT && !(car._failT > performance.now())) { car._failT = performance.now() + 9000; toast && toast('Car engine failing!', 2); }
    return took;
  }
  function tick(dt) {
    const now = performance.now();
    // HUD for the car I am in (driver or passenger)
    const c = me.drv || (me.ride && me.ride.car) || null;
    if (hud) {
      hud.classList.toggle('hidden', !c);
      if (c) { const hp = Math.max(0, Math.min(100, c.hp)), show = Math.round(hp); if (show !== lastShown) { lastShown = show; bar.style.width = hp + '%'; num.textContent = show; bar.style.background = hp > 60 ? '#3ddc84' : hp > 30 ? '#f2b43a' : '#ff4a3d'; } }
      if (hitT > 0) hitT -= dt;
    }
    if (me.drv && me.drv.hp <= 0 && me.dead <= 0) { try { onWreck && onWreck(me.drv); } catch (e) { /* eject */ } } // wrecked (zombies or crash): engine dead, driver steps out the side door
    for (const k of cars) {
      if (k.hp <= 0 && k.recoverAt && now > k.recoverAt && !k.driver) { k.hp = RECOVER_HP; k.recoverAt = 0; k.stalled = false; log.recovered++; }
      if (k.hp <= 0 && !k.recoverAt) k.recoverAt = now + RECOVER_S * 1000; // crash wrecks recover too: the town never runs out of cars
      if (k.hp >= SMOKE_LOW) continue;
      const dx = k.x - cam.position.x, dz = k.z - cam.position.z; if (dx * dx + dz * dz > 75 * 75) continue;
      const crit = k.hp < SMOKE_CRIT, rate = k.hp <= 0 ? .09 : crit ? .1 : .2; // seconds per puff
      k._smk = (k._smk || 0) + dt; if (k._smk < rate) continue; k._smk = 0;
      const f = fwdOf(k), hl = (k.L || 4.5) / 2;
      spawn(smoke, mi++, { x: k.x + f.x * (hl - .7) + (Math.random() - .5) * .4, y: (k.y || 0) + 1.15, z: k.z + f.z * (hl - .7) + (Math.random() - .5) * .4, vy: 1.9 + Math.random() * .7, vx: (Math.random() - .5) * .5, vz: (Math.random() - .5) * .5, life: crit ? 2.2 : 1.8, s0: .6, s1: crit ? 3.2 : 2.6, o: crit ? .85 : .65, color: crit ? '#1d1d1f' : '#8d9096' });
    }
    stepPool(sparks, dt); stepPool(smoke, dt, true);
  }
  function dispose() { for (const p of [...sparks, ...smoke]) { scene.remove(p.s); p.m.dispose(); } tex.dispose(); if (hud && hud.parentNode) hud.parentNode.removeChild(hud); }
  return { hit, tick, dispose, log, impactFx, live: () => ({ smoke: smoke.filter(q => q.s.visible).length, sparks: sparks.filter(q => q.s.visible).length }), get hud() { return hud; } };
}
