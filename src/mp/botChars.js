// Lone Keem Studios — realistic bots. Bots are real player characters made with the game's own character creator
// (same Avatar + dress + story animation retarget as online players), a mix of men and women with random looks.
// They hold their gun in their hands, aim it, and every shot shows a muzzle flash, a small recoil, a tracer and a gunshot.
//
// Phone memory: only a few distinct "master" looks are built per visit (4 on Low, 6 otherwise). Every bot is a skeleton clone of
// a master that SHARES its geometry + materials (no per-bot mesh copies). Muzzle flashes are pooled sprites (no PointLights),
// tracers are pooled lines; one gun mesh per kind for the session, bots hold clones that share it. Everything is freed on dispose().
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadBase, Avatar } from './avatar.js';
import { dress } from './dress.js';
import { randomLook } from './look.js';
import { makeMotion, driveRemote } from './motion.js';
import { weaponMesh } from '../game/chars.js';
import { mountHeld } from '../game/hands.js';
import { resolveQuality } from '../game/quality.js';

const GUNS = new Map(); // one gun mesh per kind for the whole app session (never disposed, bots hold clones that share it)
function gunClone(id) {
  let g = GUNS.get(id);
  if (!g) {
    try { g = weaponMesh(id); } catch (e) { g = null; }
    if (!g) { try { g = weaponMesh('pistol'); } catch (e) { g = new THREE.Group(); } }
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; if (o.geometry) o.geometry.userData.shared = true; const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) if (m) m.userData.shared = true; } });
    GUNS.set(id, g);
  }
  return g.clone(true);
}

const LIVE = new Set(); // live crowds (debug / tests: botCrowds())
export function botCrowds() { return [...LIVE]; }
function lowQ() { try { const Q = resolveQuality().Q; return !Q || Q.name === 'low'; } catch (e) { return true; } }
const wrapA = a => { while (a > Math.PI) a -= 6.2832; while (a < -Math.PI) a += 6.2832; return a; };
/** turn an angle toward a wanted angle at `rate` rad/s (shortest way): bots visibly swing round to face their target */
export function turnToward(cur, want, dt, rate = 12) { const d = wrapA(want - cur), st = rate * dt; return Math.abs(d) <= st ? want : cur + Math.sign(d) * st; }
/** comfortable fighting distance for a weapon: [too close, too far] in metres (bots back off inside the first, close in past the second) */
export function engageBand(gun) { return gun === 'shotgun' || gun === 'auto12' ? [5, 11] : (gun === 'pistol' || gun === 'revolver' || gun === 'smg' || gun === 'handcannon') ? [7, 14] : (gun === 'sniper' || gun === 'lever') ? [12, 24] : [9, 19]; }
/** one frame of fighting movement: approach when far, back off when too close, otherwise strafe side to side. Returns [dx, dz] to feed the mode's own collision-safe mover. */
export function engageStep(b, d, ry, dt, band, sp = 3.2) {
  b.strafeT = (b.strafeT || 0) - dt; if (b.strafeT <= 0) { b.strafeT = 1 + Math.random() * 1.8; b.strafeDir = Math.random() < .5 ? -1 : 1; }
  const fx = Math.sin(ry), fz = Math.cos(ry), sx = Math.cos(ry), sz = -Math.sin(ry);
  const f = d > band[1] ? 1 : d < band[0] ? -.85 : 0, s = d > band[1] + 4 ? 0 : (d < band[0] ? .5 : .65) * (b.strafeDir || 1);
  return [(fx * f + sx * s) * sp * dt, (fz * f + sz * s) * sp * dt];
}
/** personal space: a push (dx, dz) away from a person closer than r metres (teammates and friendly bots never hug the player) */
export function personalSpace(x, z, px, pz, dt, r = 3.6, sp = 3) { const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz); if (d >= r) return null; const k = (1 - d / r) * sp * dt / (d || 1); return d > 1e-3 ? [dx * k, dz * k] : [sp * dt, 0]; }
export const AIM_IN = .28; // seconds the gun must be up and on target before the first shot
const yieldFrame = () => new Promise(r => setTimeout(r, 0));
const hashStr = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// realistic everyday looks: tame the random creator output a little (no masks, no chairs, no bags on bots)
function botLook(i, salt) {
  const base = i % 2 ? 'mp_f1' : 'mp_m1';
  const L = randomLook(base, (salt + i * 7919) >>> 0);
  if (L.acc) { L.acc.chair = null; L.acc.bag = null; }
  L.morph = L.morph || {}; L.morph.headSize = -.55 + ((salt * 31 + i * 17) % 40) / 100; /* natural adult head proportions (no chibi big heads) */
  L.mask = null; L.height = Math.max(-.35, Math.min(.35, L.height || 0));
  L.name = 'Bot';
  return L;
}

/**
 * createBotCrowd({ scene, aud, salt, gun, sound })
 *   fig = crowd.get(id, { fallback, gun })   -> { root } position / rotate root like the old bot mesh (feet at y)
 *   crowd.shoot(id, tx, ty, tz)               muzzle flash + recoil + tracer + gunshot, plays the shoot clip
 *   crowd.setGun(id, gunId) / crowd.setDead(id, dead)
 *   crowd.update(dt, camPos)                  animate (speed from the root's movement), fade effects
 *   crowd.drop(id) / crowd.dispose()
 */
export function createBotCrowd({ scene, aud = null, salt = 1, gun = 'rifle', sound = null } = {}) {
  const K = lowQ() ? 4 : 6;
  const masters = []; // { av, ready: Promise }
  const figs = new Map();
  let alive = true, building = null, lastSnd = 0;
  const v = new THREE.Vector3(), v2 = new THREE.Vector3();

  // ---------- pooled shot effects ----------
  const fxTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,252,230,1)'); g.addColorStop(.35, 'rgba(255,200,90,.9)'); g.addColorStop(1, 'rgba(255,110,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.keepCpu = true; return t; })();
  const flashMat = new THREE.SpriteMaterial({ map: fxTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const tracerMat = new THREE.LineBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: .9, depthWrite: false });
  const flashes = [], tracers = []; let fi = 0, ti = 0;
  for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(flashMat); s.visible = false; s.frustumCulled = false; s.userData.t = 0; scene.add(s); flashes.push(s); }
  for (let i = 0; i < 12; i++) { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]); const l = new THREE.Line(g, tracerMat); l.frustumCulled = false; l.visible = false; l.userData.t = 0; scene.add(l); tracers.push(l); }

  // ---------- masters: a few real creator characters, built one at a time so the match start doesn't hitch ----------
  function buildMasters() {
    if (building) return building;
    building = (async () => {
      for (let i = 0; i < K && alive; i++) {
        try {
          const L = botLook(i, salt); const tpl = await loadBase(L.base); if (!alive) return;
          const av = new Avatar(tpl); dress(av, L); av.root.updateMatrixWorld(true); masters[i] = { av, look: L };
        } catch (e) { console.warn('[bots] master', e); masters[i] = null; }
        await yieldFrame();
      }
    })();
    return building;
  }

  async function makeFig(F) {
    await buildMasters(); if (!alive || F.gone) return;
    const ok = masters.filter(Boolean); if (!ok.length) return;
    const M = ok[F.slot % ok.length];
    try {
      const obj = SkeletonUtils.clone(M.av.obj); // new skeleton, SHARED geometry + materials
      let skin = null; obj.traverse(o => { if (o.isSkinnedMesh && !skin && o.material === M.av.skin.material) skin = o; });
      if (!skin) obj.traverse(o => { if (o.isSkinnedMesh && !skin) skin = o; });
      rehand(obj, M.av.obj);
      const body = new THREE.Group(); body.add(obj);
      const pseudo = { root: body, obj, skin };
      const P = await makeMotion(pseudo); if (!alive || F.gone) { scene.remove(body); return; }
      P.root = body; F.P = P; F.body = body; F.obj = obj;
      F.root.add(body); if (F.fallback) { F.root.remove(F.fallback); F.fallback = null; } if (F.onReady) { try { F.onReady(F); } catch (e) { /* ready */ } }
      mountGun(F, F.gun);
      P.play('Idle_Loop', { force: true, fade: 0 });
    } catch (e) { console.warn('[bots] fig', e); }
  }
  // Object3D.clone skips the cartoon hands' non-enumerable helpers (grip, setPose): rebuild them on the clone, sharing the baked pose meshes
  function rehand(obj, mobj) {
    for (const sd of ['Left', 'Right']) {
      const h = obj.getObjectByName(sd + 'CartoonHand'), mh = mobj.getObjectByName(sd + 'CartoonHand');
      if (!h || !mh || !mh.userData || !mh.userData.setPose) continue;
      const mesh = h.getObjectByName('handMesh'), grip = h.getObjectByName('grip');
      const def = (k, val) => Object.defineProperty(h.userData, k, { value: val, enumerable: false, writable: true, configurable: true });
      def('grip', grip); def('mesh', mesh); def('mat', mesh && mesh.material);
      def('setPose', p => { if (p === h.userData.pose) return; try { mh.userData.setPose(p); if (mesh && mh.userData.mesh) mesh.geometry = mh.userData.mesh.geometry; h.userData.pose = p; } catch (e) { /* pose */ } });
    }
  }
  function mountGun(F, id) {
    if (!F.P) return; if (F.hold && F.hold.parent) F.hold.parent.remove(F.hold); F.hold = null; F.muzzle = null; F.gm = null;
    if (!id || id === 'fists') return;
    const h = new THREE.Group(); let m = null; if (F.gunMake) { try { m = F.gunMake(id); } catch (e) { m = null; } } if (!m) m = gunClone(id); h.add(m); F.gm = m; F.gmZ = m.position.z;
    try { mountHeld(F.P, h, id); } catch (e) { /* hold */ }
    F.hold = h; F.holdQ = h.quaternion.clone(); F.aimed = false; F.muzzle = m.getObjectByName('muzzle') || null;
  }

  function get(id, opts = {}) {
    let F = figs.get(id); if (F) return F;
    const root = new THREE.Group(); root.name = 'bot-char'; scene.add(root);
    F = { id, root, slot: opts.slot != null ? opts.slot : (hashStr(id) + figs.size), P: null, gun: opts.gun || gun, gunMake: opts.gunMake || null, onReady: opts.onReady || null, spd: 0, lx: null, lz: null, aimT: 0, kick: 0, dead: false, acc: 0, gone: false, fallback: null };
    if (opts.fallback) { try { F.fallback = opts.fallback(); if (F.fallback) { if (F.fallback.parent) F.fallback.parent.remove(F.fallback); F.fallback.position.x = 0; F.fallback.position.z = 0; F.fallback.rotation.set(0, 0, 0); F.fallback.visible = true; root.add(F.fallback); } } catch (e) { F.fallback = null; } }
    figs.set(id, F); makeFig(F); return F;
  }
  /** call every frame while a bot has a target: raises the gun at it. Returns true once the bot is turned toward it and has held aim for AIM_IN seconds (then it may fire). */
  function aim(id, tx, ty, tz) {
    const F = figs.get(id); if (!F) return true; if (!F.P) return true;
    if (!F.tgt) F.tgt = new THREE.Vector3(); F.tgt.set(tx, ty, tz); F.aimHold = 1.1; F.aimT = Math.max(F.aimT, 1.3);
    const p = F.root.position, want = Math.atan2(tx - p.x, tz - p.z); const err = Math.abs(wrapA(want - F.root.rotation.y));
    if (err > .35) F.aimIn = 0;
    return F.aimIn >= AIM_IN && err <= .35;
  }
  function setGun(id, g) { const F = figs.get(id); if (!F || F.gun === g) return; F.gun = g; mountGun(F, g); }
  function setDead(id, d) { const F = figs.get(id); if (F) F.dead = !!d; }

  function muzzleOf(F) {
    F.root.updateMatrixWorld(true);
    if (F.muzzle) F.muzzle.getWorldPosition(v);
    else if (F.hold) { F.hold.getWorldPosition(v); v.y += .05; const ry = F.root.rotation.y; v.x += Math.sin(ry) * .45; v.z += Math.cos(ry) * .45; }
    else { const ry = F.root.rotation.y; v.set(F.root.position.x + Math.sin(ry) * .5, F.root.position.y + 1.3, F.root.position.z + Math.cos(ry) * .5); }
    return v;
  }
  /** world position of a ready bot's muzzle (null while it is still loading or hidden) */
  function muzzle(id) { const F = figs.get(id); if (!F || !F.P || !F.root.visible) return null; return muzzleOf(F).clone(); }
  function shoot(id, tx, ty, tz, opt = {}) {
    const F = figs.get(id); if (!F || !F.root.visible) return null;
    muzzleOf(F);
    // flash
    const f = flashes[fi++ % flashes.length]; f.position.copy(v); f.scale.setScalar(opt.melee ? 0 : .3 + Math.random() * .14); f.material.rotation = Math.random() * 6.28; f.visible = !opt.melee && opt.flash !== false; f.userData.t = .06;
    // tracer
    if (!opt.melee && tx != null && opt.tracer !== false) { const l = tracers[ti++ % tracers.length]; const a = l.geometry.attributes.position; v2.set(tx, ty, tz); a.setXYZ(0, v.x, v.y, v.z); a.setXYZ(1, v2.x, v2.y, v2.z); a.needsUpdate = true; l.geometry.computeBoundingSphere(); l.visible = true; l.userData.t = .07; }
    // recoil + aim / shoot clip
    F.kick = 1; F.aimT = 1.4;
    if (F.P && !opt.melee) { try { F.P.play('Pistol_Shoot', { once: true, force: true, speed: 2, fade: .04, cb: () => { if (F.P) F.P.curName = ''; } }); } catch (e) { /* clip */ } }
    else if (F.P && opt.melee) { try { F.P.play('Sword_Attack', { once: true, force: true, speed: 1.2, cb: () => { if (F.P) F.P.curName = ''; } }); } catch (e) { /* clip */ } }
    // sound
    if (opt.sound !== false) try { if (sound) sound(v.x, v.y, v.z, F.gun, opt); else if (aud && aud.shot && !opt.melee) { const t = performance.now(); if (t - lastSnd > 70) { lastSnd = t; if (aud.at) aud.at({ x: v.x, y: v.y, z: v.z }); aud.shot(F.gun || 'rifle'); } } } catch (e) { /* audio */ }
    return v.clone();
  }

  function update(dt, camPos) {
    for (const l of tracers) if (l.visible && (l.userData.t -= dt) <= 0) l.visible = false;
    for (const s of flashes) if (s.visible && (s.userData.t -= dt) <= 0) s.visible = false;
    for (const F of figs.values()) {
      const p = F.root.position;
      if (F.lx != null && dt > 0) { const d = Math.hypot(p.x - F.lx, p.z - F.lz); const sp = d > 3 ? 0 : d / dt; F.spd += (sp - F.spd) * Math.min(1, dt * 8); }
      F.lx = p.x; F.lz = p.z;
      if (!F.P || !F.root.visible) continue;
      if (F.kick > 0) { F.kick = Math.max(0, F.kick - dt * 9); if (F.gm) F.gm.position.z = F.gmZ - .06 * F.kick; }
      // far bots animate at a lower rate (phones): every 2nd / 3rd frame past 25 m / 45 m
      F.acc += dt; let need = 0; if (camPos) { const cd = Math.hypot(p.x - camPos.x, p.z - camPos.z); need = cd > 45 ? .05 : cd > 25 ? .032 : 0; }
      if (F.acc < need) continue; const step = F.acc; F.acc = 0;
      const P = F.P;
      if (F.aimHold > 0) { F.aimHold -= step; if (F.aimIn < 5) F.aimIn += step; } else { F.aimIn = 0; F.tgt = null; }
      try {
        let aiming = false;
        if (F.aimT > 0) { F.aimT -= step; aiming = true; if (!P.oneShot && (F.spd < 2.6 || F.aimT > 1)) { if (P.curName !== 'Pistol_Aim_Neutral') P.play('Pistol_Aim_Neutral', { fade: .12 }); P.mixer.update(step); } else driveRemote(P, step, { spd: F.spd, f: 0, g: F.gun }); }
        else driveRemote(P, step, { spd: F.spd, f: 0, g: F.gun });
        aimGun(F, aiming); if (aiming) twoHand(F);
      } catch (e) { /* anim */ }
    }
  }

  // long guns are held with both hands: after the (pistol-grip) aim clip, bend the left arm so the hand rests on the fore-end
  const _S = new THREE.Vector3(), _E = new THREE.Vector3(), _W = new THREE.Vector3(), _T = new THREE.Vector3(), _D = new THREE.Vector3(), _P = new THREE.Vector3(), _E2 = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
  const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qw = new THREE.Quaternion();
  function turnBone(bone, from, to) { bone.getWorldQuaternion(_qw); _qa.setFromUnitVectors(from, to); _qw.premultiply(_qa); bone.parent.getWorldQuaternion(_qp); bone.quaternion.copy(_qp.invert().multiply(_qw)); bone.updateMatrixWorld(true); }
  function twoHand(F) {
    const g = F.gun; if (!F.gm || !F.hold || !g || g === 'pistol' || g === 'revolver' || g === 'handcannon' || g === 'fists') return;
    if (F.arm === undefined) { const f = re => { let r = null; F.obj.traverse(o => { if (!r && o.isBone && re.test(o.name)) r = o; }); return r; }; const A0 = f(/^(DEF-upper_arm\.L|LeftArm)$/), F0 = f(/^(DEF-forearm\.L|LeftForeArm)$/), H0 = f(/^(DEF-hand\.L|LeftHand)$/); F.arm = A0 && F0 && H0 ? [A0, F0, H0] : null; }
    if (!F.arm) return; const [A, Fo, H] = F.arm;
    F.root.updateMatrixWorld(true);
    F.hold.getWorldQuaternion(_qb); _D.set(0, 0, 1).applyQuaternion(_qb); F.gm.getWorldPosition(_T); _T.addScaledVector(_D, .3); _T.y -= .02;
    A.getWorldPosition(_S); Fo.getWorldPosition(_E); H.getWorldPosition(_W);
    const l1 = _S.distanceTo(_E), l2 = _E.distanceTo(_W); if (l1 < 1e-3 || l2 < 1e-3) return;
    _a.copy(_T).sub(_S); let d = _a.length(); if (d < 1e-3) return; _a.divideScalar(d); d = Math.min(d, (l1 + l2) * .985);
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    // elbow drops down and slightly out to the left of the bot
    _P.set(0, -1, 0); F.root.getWorldQuaternion(_qp); _b.set(-.55, 0, 0).applyQuaternion(_qp); _P.add(_b); _P.addScaledVector(_a, -_P.dot(_a)); if (_P.lengthSq() < 1e-6) return; _P.normalize();
    _E2.copy(_S).addScaledVector(_a, x).addScaledVector(_P, h);
    _b.copy(_E).sub(_S).normalize(); turnBone(A, _b, _D.copy(_E2).sub(_S).normalize());
    Fo.getWorldPosition(_E); H.getWorldPosition(_W); _b.copy(_W).sub(_E).normalize(); _D.copy(_S).addScaledVector(_a, d).sub(_E2).normalize(); turnBone(Fo, _b, _D);
  }
  // while aiming / firing, point the gun straight down the bot's line of fire (the shared clips were made for a pistol grip,
  // so a long gun would otherwise tip up at the sky); low-ready carry is restored after
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _d = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
  function aimGun(F, aiming) {
    const h = F.hold; if (!h || !h.parent) return;
    if (!F.holdQ) F.holdQ = h.quaternion.clone();
    if (!aiming) { if (F.aimed) { h.quaternion.copy(F.holdQ); F.aimed = false; } return; }
    F.root.updateMatrixWorld(true); h.parent.getWorldQuaternion(_q2); F.root.getWorldQuaternion(_q);
    if (F.tgt) { // barrel straight at the target (pitch limited so it never points at the sky or the floor)
      h.getWorldPosition(_v); _d.copy(F.tgt).sub(_v); const hl = Math.hypot(_d.x, _d.z) || 1; _d.y = Math.max(-.5 * hl, Math.min(.5 * hl, _d.y)); _d.normalize();
      _q.setFromUnitVectors(_z, _d);
    }
    h.quaternion.copy(_q2.invert().multiply(_q)); F.aimed = true;
  }
  function drop(id) {
    const F = figs.get(id); if (!F) return; F.gone = true; figs.delete(id);
    try { scene.remove(F.root); } catch (e) { /* gl */ }
    if (F.P) { try { F.P.mixer.stopAllAction(); F.P.mixer.uncacheRoot(F.P.model); } catch (e) { /* mixer */ } }
    if (F.obj) F.obj.traverse(o => { if (o.isSkinnedMesh && o.skeleton) { try { o.skeleton.dispose(); } catch (e) { /* sk */ } } });
    F.P = null; F.body = null; F.obj = null; F.hold = null; F.gm = null;
  }

  function dispose() {
    alive = false;
    for (const id of [...figs.keys()]) drop(id);
    for (const l of tracers) { scene.remove(l); l.geometry.dispose(); } tracers.length = 0;
    for (const s of flashes) scene.remove(s); flashes.length = 0;
    flashMat.dispose(); tracerMat.dispose(); fxTex.dispose();
    const freeMasters = () => { for (const M of masters) { if (!M) continue; const av = M.av; try { av.obj.traverse(o => { if (o.isMesh && o.name !== 'handMesh' && o.geometry && !(o.geometry.userData && o.geometry.userData.shared)) o.geometry.dispose(); }); } catch (e) { /* gl */ } try { av.skin.material.dispose(); for (const m of Object.values(av.layers || {})) if (m && m.material) m.material.dispose(); } catch (e) { /* gl */ } } masters.length = 0; };
    if (building) building.then(freeMasters, freeMasters); else freeMasters();
  }

  buildMasters();
  const api = { aim, muzzle, get, has: id => figs.has(id), fig: id => figs.get(id), shoot, setGun, setDead, update, drop, dispose, get count() { return figs.size; }, get ready() { return [...figs.values()].filter(F => !!F.P).length; } };
  LIVE.add(api); const disp0 = api.dispose; api.dispose = () => { LIVE.delete(api); disp0(); };
  return api;
}
