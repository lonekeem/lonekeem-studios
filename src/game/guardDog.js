// Loyal Survivor Dogs (Lone Keem Studios): an unlockable guard dog companion bought in the Cosmetics Shop (Guard Dogs tab).
// It trots at the player's heel, barks + flashes a "behind you" cue when a walker sneaks up from behind, dashes in to bite
// nearby walkers and comes back to heel. Used by Quiet Falls (Online Multiplayer, mp/town/town.js: your dog + every other
// player's dog, theirs is look-only and never deals damage) and Survival (game.js).
// iPhone rules: every dog shares one set of geometries + one material per colour (nothing per frame is allocated),
// no lights at all (the tactical hound's collar LED is an emissive material), and dispose() removes everything it added.
import * as THREE from 'three';
import { itemOf } from './cosItems.js';

// ---------- shared assets ----------
let G = null; const MATS = new Map();
function geos() {
  if (G) return G;
  G = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(.5, .5, 1, 6), cone: new THREE.ConeGeometry(.5, 1, 4), ico: new THREE.IcosahedronGeometry(.5, 0),
    disc: new THREE.CircleGeometry(.5, 14).rotateX(-Math.PI / 2) };
  return G;
}
function mat(c, o) {
  const k = c + (o ? JSON.stringify(o) : ''); let m = MATS.get(k);
  if (!m) { m = o && o.basic ? new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o.op != null ? o.op : 1, depthWrite: false }) : new THREE.MeshLambertMaterial(Object.assign({ color: c, flatShading: true }, o || {})); m.userData.dogShared = true; MATS.set(k, m); }
  return m;
}
/** Frees the shared dog meshes' GPU data (they rebuild on next use). Called when Quiet Falls / Survival tears down. */
export function freeDogAssets() { if (G) { for (const k in G) G[k].dispose(); G = null; } for (const m of MATS.values()) m.dispose(); MATS.clear(); }

// ---------- breeds ----------
// Colours + build per breed. Stats live on the shop item (cosItems.js DOGS[].st) so the card and the game read the same numbers.
const BREEDS = {
  shepherd: { sc: 1.0, coat: '#b9803d', dark: '#1e1813', belly: '#d3a165', muzzle: '#1e1813', ears: 'up', earC: '#2a211a', eye: '#2a1a0e', tail: 'bushy', tailC: '#4a3524', tailTip: '#1e1813', saddle: true, collar: '#c0392b', leg: '#c58a45', paw: '#a87232' },
  husky: { sc: .97, coat: '#6f7782', dark: '#3e444c', belly: '#f2f0ea', muzzle: '#f2f0ea', ears: 'up', earC: '#5a616b', earIn: '#f2f0ea', eye: '#57c0ff', tail: 'curl', tailC: '#6f7782', tailTip: '#f2f0ea', mask: true, collar: '#2f7fe0', leg: '#f2f0ea', paw: '#e4e2dc' },
  golden: { sc: 1.02, coat: '#dca547', dark: '#b98232', belly: '#f0cf86', muzzle: '#e9bd6a', ears: 'flop', earC: '#c48a35', eye: '#3a2412', tail: 'feather', tailC: '#e6b65e', tailTip: '#f3d79a', chest: true, collar: '#1f8a4c', tag: '#ffd34a', leg: '#dca547', paw: '#cf9a42' },
  tactical: { sc: 1.1, coat: '#2c2c30', dark: '#18181b', belly: '#8d6c45', muzzle: '#8d6c45', ears: 'up', earC: '#232326', eye: '#e9b23a', tail: 'short', tailC: '#2c2c30', tailTip: '#2c2c30', vest: true, collar: '#151517', led: '#ff2a2a', leg: '#2c2c30', paw: '#8d6c45' },
};
export const breedOf = id => { const it = itemOf(id); return it && it.slot === 'd' && BREEDS[it.breed] ? it : null; };

function part(par, g, m, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.castShadow = false; o.receiveShadow = false; par.add(o); return o; }

/** Builds one low-poly dog (shared geometry + materials). Facing +Z, feet on y = 0. */
export function makeDog(breedKey) {
  const B = BREEDS[breedKey] || BREEDS.shepherd, g = geos();
  const root = new THREE.Group(); root.name = 'guardDog'; root.userData.dog = true;
  const sc = new THREE.Group(); sc.scale.setScalar(B.sc); root.add(sc);
  // blob shadow keeps it grounded without real shadows
  const sh = part(sc, g.disc, mat('#000000', { basic: true, op: .28 }), 0, .015, 0, .62, 1, 1.0); sh.renderOrder = 1;
  // torso pivots at the rear hips (so "sit" folds around them)
  const torso = new THREE.Group(); torso.position.set(0, .42, -.27); sc.add(torso);
  const C = mat(B.coat), D = mat(B.dark), Bl = mat(B.belly), L = mat(B.leg), P = mat(B.paw);
  part(torso, g.box, C, 0, 0, .3, .3, .27, .66);                     // body
  part(torso, g.box, Bl, 0, -.11, .32, .24, .08, .56);                // belly / underside
  part(torso, g.box, C, 0, .01, .6, .32, .3, .18);                    // chest
  if (B.chest) part(torso, g.box, mat(B.belly), 0, -.07, .69, .26, .2, .06); // golden chest feathering
  if (B.saddle) { part(torso, g.box, D, 0, .12, .24, .32, .07, .46); part(torso, g.box, D, 0, .06, .24, .33, .09, .38); } // shepherd black saddle
  if (B.mask) part(torso, g.box, Bl, 0, -.06, .66, .24, .16, .07);   // husky white chest
  if (B.vest) {                                                       // armored tactical vest
    const V = mat('#4b5236'), S = mat('#1b1c1e'), Pk = mat('#3c4230');
    part(torso, g.box, V, 0, .05, .34, .36, .25, .5); part(torso, g.box, V, 0, .16, .34, .3, .06, .46);
    part(torso, g.box, S, 0, .05, .14, .37, .26, .04); part(torso, g.box, S, 0, .05, .5, .37, .26, .04); // straps
    part(torso, g.box, Pk, .19, .02, .34, .05, .14, .16); part(torso, g.box, Pk, -.19, .02, .34, .05, .14, .16); // side pouches
    part(torso, g.box, S, 0, .2, .26, .12, .03, .1); part(torso, g.box, mat('#c9a227'), 0, .2, .4, .08, .02, .06); // grab handle + patch
  }
  // neck + head (head pivot for looks / bites / barks)
  part(torso, g.box, C, 0, .14, .66, .2, .24, .18, -.5);
  const head = new THREE.Group(); head.position.set(0, .3, .74); torso.add(head);
  part(head, g.box, C, 0, 0, 0, .24, .22, .24);                        // skull
  part(head, g.box, mat(B.muzzle), 0, -.05, .17, .14, .11, .16);         // muzzle
  if (B.mask) { part(head, g.box, Bl, 0, -.02, .06, .245, .1, .16); part(head, g.box, Bl, 0, .07, .121, .06, .06, .01); }
  part(head, g.box, mat('#111111'), 0, -.01, .255, .07, .05, .04);      // nose
  const jaw = new THREE.Group(); jaw.position.set(0, -.1, .1); head.add(jaw);
  part(jaw, g.box, mat(B.muzzle), 0, -.01, .06, .12, .04, .13); part(jaw, g.box, mat('#d9566b'), 0, .012, .05, .07, .01, .1); // jaw + tongue
  const eyeM = mat(B.eye), wh = mat('#111111');
  for (const s of [-1, 1]) { part(head, g.box, wh, s * .07, .045, .121, .05, .045, .01); part(head, g.box, eyeM, s * .07, .05, .126, .028, .028, .01); }
  const ears = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); head.add(e);
    if (B.ears === 'up') { e.position.set(s * .075, .11, -.03); part(e, g.cone, mat(B.earC), 0, .08, 0, .1, .17, .06, 0, Math.PI / 4, s * -.12); if (B.earIn) part(e, g.cone, mat(B.earIn), 0, .07, .02, .05, .1, .02, 0, Math.PI / 4, s * -.12); }
    else { e.position.set(s * .125, .07, -.02); part(e, g.box, mat(B.earC), s * .015, -.08, 0, .04, .17, .11, 0, 0, s * .12); }
    e.userData.s = s; ears.push(e);
  }
  // collar (+ golden tag, tactical LED)
  part(torso, g.box, mat(B.collar), 0, .22, .7, .23, .05, .21, -.5);
  if (B.tag) part(torso, g.ico, mat(B.tag), 0, .15, .8, .045, .045, .02);
  if (B.led) part(torso, g.box, mat(B.led, { emissive: B.led, emissiveIntensity: 1.6 }), 0, .25, .79, .04, .03, .03);
  // legs: hip pivot groups (front legs hang from the chest, back legs from the rear hips)
  const legs = [];
  const LEG = [[.1, .55, 0], [-.1, .55, 1], [.1, .04, 1], [-.1, .04, 0]];
  for (const [x, z, ph] of LEG) {
    const hip = new THREE.Group(); hip.position.set(x, -.06, z); torso.add(hip);
    part(hip, g.cyl, z < .3 ? C : L, 0, -.1, 0, .1, .2, .11);            // upper leg
    const knee = new THREE.Group(); knee.position.set(0, -.2, 0); hip.add(knee);
    part(knee, g.cyl, L, 0, -.07, 0, .075, .16, .075); part(knee, g.box, P, 0, -.15, .025, .09, .04, .12);
    hip.userData.ph = ph * Math.PI; hip.userData.front = z > .3; hip.userData.knee = knee; legs.push(hip);
  }
  // tail
  const tail = new THREE.Group(); tail.position.set(0, .08, -.04); torso.add(tail);
  const TC = mat(B.tailC), TT = mat(B.tailTip);
  if (B.tail === 'curl') { tail.rotation.x = -1.25; part(tail, g.cyl, TC, 0, .12, 0, .1, .24, .1); part(tail, g.ico, TT, 0, .25, -.06, .13, .13, .13); }
  else if (B.tail === 'feather') { tail.rotation.x = -.55; part(tail, g.cyl, TC, 0, .14, 0, .08, .3, .08); part(tail, g.box, mat(B.tailTip), 0, .14, -.05, .03, .26, .08); }
  else if (B.tail === 'short') { tail.rotation.x = -.9; part(tail, g.cyl, TC, 0, .07, 0, .07, .15, .07); }
  else { tail.rotation.x = -.45; part(tail, g.cyl, TC, 0, .13, 0, .09, .28, .09); part(tail, g.cyl, TT, 0, .3, 0, .085, .08, .085); }
  tail.userData.rx = tail.rotation.x;
  return { root, sc, torso, head, jaw, ears, legs, tail, B };
}

// ---------- bark (procedural WebAudio) ----------
let noiseBuf = null;
export function bark(audio, vol = 1, pitch = 1, n = 2) {
  const ctx = audio && audio.ctx; if (!ctx || ctx.state !== 'running' || vol <= .02) return false;
  try {
    const out = audio.sfx || ctx.destination;
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .25), ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    for (let k = 0; k < n; k++) {
      const t0 = ctx.currentTime + k * .17 + Math.random() * .02, f0 = (430 + Math.random() * 60) * pitch;
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * .8, t0); o.frequency.linearRampToValueAtTime(f0 * 1.15, t0 + .025); o.frequency.exponentialRampToValueAtTime(f0 * .42, t0 + .13);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 950 * pitch; bp.Q.value = 1.1;
      const nz = ctx.createBufferSource(); nz.buffer = noiseBuf; const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1700 * pitch; nf.Q.value = .9;
      const ng = ctx.createGain(); ng.gain.setValueAtTime(0, t0); ng.gain.linearRampToValueAtTime(.35 * vol, t0 + .008); ng.gain.exponentialRampToValueAtTime(.001, t0 + .09);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(.55 * vol, t0 + .01); g.gain.exponentialRampToValueAtTime(.001, t0 + .16);
      o.connect(bp); bp.connect(g); g.connect(out); nz.connect(nf); nf.connect(ng); ng.connect(out);
      o.start(t0); o.stop(t0 + .18); nz.start(t0); nz.stop(t0 + .1);
    }
    return true;
  } catch (e) { return false; }
}

// ---------- "behind you" cue (its own fixed element, never inside the locked #touch layout) ----------
let cueEl = null, cueTm = 0;
function cue(name, angle) {
  if (typeof document === 'undefined' || !document.body) return;
  if (!cueEl) {
    cueEl = document.createElement('div'); cueEl.id = 'dogWarn'; cueEl.setAttribute('aria-live', 'polite');
    cueEl.innerHTML = '<i class="dwA">&#x27A4;</i><span class="dwT"></span>';
    const st = document.createElement('style'); st.id = 'dogWarnCss';
    st.textContent = '#dogWarn{position:fixed;left:50%;top:21%;transform:translate(-50%,-6px) scale(.92);z-index:40;display:flex;align-items:center;gap:8px;padding:6px 14px 6px 10px;border-radius:999px;background:rgba(40,8,6,.86);border:2px solid #ff5a3c;color:#ffe2d6;font:800 14px/1.1 system-ui,sans-serif;letter-spacing:.03em;pointer-events:none;opacity:0;transition:opacity .18s,transform .18s;text-shadow:0 1px 2px #000;white-space:nowrap}#dogWarn.on{opacity:1;transform:translate(-50%,0) scale(1);animation:dwP .5s ease-in-out 3 alternate}#dogWarn .dwA{display:inline-block;font-style:normal;color:#ff7a5c;font-size:18px;transition:transform .1s}@keyframes dwP{to{border-color:#ffd34a;box-shadow:0 0 14px #ff5a3c88}}';
    document.head.appendChild(st); document.body.appendChild(cueEl);
  }
  cueEl.querySelector('.dwT').textContent = '\u{1F415} ' + name + ' barks: zombie behind you!';
  cueEl.querySelector('.dwA').style.transform = 'rotate(' + (angle * 180 / Math.PI - 90).toFixed(0) + 'deg)';
  cueEl.classList.remove('on'); void cueEl.offsetWidth; cueEl.classList.add('on');
  clearTimeout(cueTm); cueTm = setTimeout(() => { if (cueEl) cueEl.classList.remove('on'); }, 2200);
}
function cueGone() { clearTimeout(cueTm); if (cueEl) { cueEl.remove(); cueEl = null; } const s = typeof document !== 'undefined' && document.getElementById('dogWarnCss'); if (s) s.remove(); }

// ---------- one dog's brain + animation ----------
const _d = { x: 0, z: 0 };
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
/** opts: { scene, id (item id), owner() -> {x,y,z,ry,car,dead}, zombies() -> [], hurt(z, dmg, dir) | null (look-only),
 *  fwd() -> {x,z} camera forward (for "behind"), solid(x,z) -> bool, ground(x,z) -> y, audio, listener() -> {x,z}, warn: bool, name } */
export function createDog(opts) {
  const it = breedOf(opts.id); if (!it) return null;
  const st = it.st, M = makeDog(it.breed);
  const o0 = opts.owner(); const D = {
    id: it.id, item: it, M, st, x: o0.x + .8, z: o0.z - .5, y: o0.y || 0, ry: o0.ry || 0, sp: 0, ph: 0, t: 0, mode: 'heel', tgt: null, cd: .8, bite: 0, barkT: 0, warnCd: 1.5,
    warned: new WeakMap(), sitK: 0, still: 0, inCar: false, pop: 1, stuck: 0, chaseT: 0, side: Math.random() < .5 ? 1 : -1, bites: 0, barks: 0, dmg: 0, scanT: 0, lastBark: 0,
  };
  M.root.position.set(D.x, D.y, D.z); opts.scene.add(M.root);
  const heelOf = (o) => { const a = o.ry, rx = Math.cos(a), rz = -Math.sin(a); return { x: o.x - Math.sin(a) * .55 + rx * .95 * D.side * -1, z: o.z - Math.cos(a) * .55 + rz * .95 * D.side * -1 }; };
  const place = (o) => { const h = heelOf(o); let x = h.x, z = h.z; if (opts.solid && opts.solid(x, z)) { D.side = -D.side; const h2 = heelOf(o); x = h2.x; z = h2.z; if (opts.solid(x, z)) { x = o.x - Math.sin(o.ry) * .8; z = o.z - Math.cos(o.ry) * .8; } } D.x = x; D.z = z; D.y = o.y || 0; D.ry = o.ry; };
  function moveTo(tx, tz, spd, dt) {
    const dx = tx - D.x, dz = tz - D.z, d = Math.hypot(dx, dz); if (d < 1e-3) return 0;
    const step = Math.min(d, spd * dt), nx = D.x + dx / d * step, nz = D.z + dz / d * step;
    if (opts.solid && opts.solid(nx, nz)) { // slide along whatever is in the way, then give up and blink back to heel
      if (!opts.solid(nx, D.z)) D.x = nx; else if (!opts.solid(D.x, nz)) D.z = nz; else D.stuck += dt;
    } else { D.x = nx; D.z = nz; D.stuck = Math.max(0, D.stuck - dt); }
    D.ry += wrapA(Math.atan2(dx, dz) - D.ry) * Math.min(1, dt * 12);
    return step / Math.max(dt, 1e-4);
  }
  function nearestZ(x, z, r, pred) { let best = null, bd = r; const zs = opts.zombies() || []; for (const q of zs) { if (!q || q.dead || q.hp <= 0 || !q.root || (pred && !pred(q))) continue; const p = q.root.position, dd = Math.hypot(p.x - x, p.z - z); if (dd < bd) { bd = dd; best = q; } } return best; }
  D.update = (dt) => {
    D.t += dt; const o = opts.owner(); if (!o) return;
    // in a car (or dead): hop in / vanish, pop back out at the heel on exit
    const away = !!(o.car || o.dead);
    if (away) { if (!D.inCar) { D.inCar = true; D.mode = 'heel'; D.tgt = null; } D.pop = Math.max(0, D.pop - dt * 6); M.root.visible = D.pop > .01; M.sc.scale.setScalar(M.B.sc * (.3 + .7 * D.pop)); M.root.position.y = D.y + (1 - D.pop) * .5; return; }
    if (D.inCar) { D.inCar = false; place(o); D.pop = 0; D.cd = Math.max(D.cd, .6); }
    if (D.pop < 1) { D.pop = Math.min(1, D.pop + dt * 4); M.root.visible = true; M.sc.scale.setScalar(M.B.sc * (.5 + .5 * Math.sin(D.pop * Math.PI / 2))); }
    D.cd -= dt; D.warnCd -= dt; D.bite = Math.max(0, D.bite - dt); D.barkT = Math.max(0, D.barkT - dt);
    // sneak-attack alert: a walker closing in from behind the player (outside the camera view) -> bark + cue
    if ((D.scanT -= dt) <= 0) {
      D.scanT = .15; const f = opts.fwd ? opts.fwd() : { x: Math.sin(o.ry), z: Math.cos(o.ry) }; const fl = Math.hypot(f.x, f.z) || 1;
      const zs = opts.zombies() || [];
      for (const q of zs) {
        if (!q || q.dead || q.hp <= 0 || !q.root) continue; const p = q.root.position, dx = p.x - o.x, dz = p.z - o.z, dd = Math.hypot(dx, dz);
        if (dd > st.alert || dd < .5) continue; const dot = (dx * f.x + dz * f.z) / (dd * fl); if (dot > -.25) continue;
        const last = D.warned.get(q) || -99; if (D.t - last < 9 || D.warnCd > 0) continue;
        D.warned.set(q, D.t); D.warnCd = 2.4; D.barkT = .7; D.barks++; D.lastBark = D.t;
        const L = opts.listener ? opts.listener() : o; const ld = Math.hypot(L.x - D.x, L.z - D.z);
        bark(opts.audio, Math.max(0, 1 - ld / 40) * (opts.warn ? 1 : .55), it.pitch || 1, 2);
        if (opts.warn) cue(it.short || it.name, Math.atan2(dx * f.z - dz * f.x, dx * f.x + dz * f.z));
        try { opts.onBark && opts.onBark(q); } catch (e) { /* hook */ }
        if (!D.tgt && D.cd <= .4) { D.tgt = q; D.mode = 'chase'; D.chaseT = 0; } // it also goes for the sneaky one
        break;
      }
    }
    // pick a fight: nearest walker near the player
    if (D.mode === 'heel' && D.cd <= 0) { const q = nearestZ(o.x, o.z, st.reach); if (q) { D.tgt = q; D.mode = 'chase'; D.chaseT = 0; } }
    let spd = 0;
    if (D.mode === 'chase') {
      const q = D.tgt; D.chaseT += dt;
      if (!q || q.dead || q.hp <= 0 || !q.root || D.chaseT > 7 || Math.hypot(q.root.position.x - o.x, q.root.position.z - o.z) > st.reach * 1.5) { D.mode = 'heel'; D.tgt = null; D.cd = Math.max(D.cd, .5); }
      else {
        const p = q.root.position, d = Math.hypot(p.x - D.x, p.z - D.z);
        if (d > .95) spd = moveTo(p.x - (p.x - D.x) / d * .8, p.z - (p.z - D.z) / d * .8, st.spd * 1.15, dt);
        else { D.ry += wrapA(Math.atan2(p.x - D.x, p.z - D.z) - D.ry) * Math.min(1, dt * 14);
          if (D.cd <= 0) { // bite!
            D.bite = .38; D.cd = st.cd; D.bites++; const l = d || 1; _d.x = (p.x - D.x) / l; _d.z = (p.z - D.z) / l;
            if (opts.hurt) { try { opts.hurt(q, st.bite, _d); D.dmg += st.bite; } catch (e) { console.warn('[dog] bite', e); } }
            bark(opts.audio, opts.warn ? .35 : .18, (it.pitch || 1) * 1.25, 1);
            if (q.dead || q.hp <= 0) { D.mode = 'heel'; D.tgt = null; }
          }
        }
      }
    }
    if (D.mode === 'heel') {
      const h = heelOf(o), d = Math.hypot(h.x - D.x, h.z - D.z);
      if (d > (opts.snapR || 22) || D.stuck > 1.2) { place(o); D.stuck = 0; D.pop = .2; }
      else if (d > .3) spd = moveTo(h.x, h.z, Math.min(st.spd, Math.max(1.4, d * 3.2)), dt);
      else D.ry += wrapA(o.ry - D.ry) * Math.min(1, dt * 3);
    }
    if (D.stuck > 1.6) { place(o); D.stuck = 0; D.mode = 'heel'; D.tgt = null; }
    D.sp += (spd - D.sp) * Math.min(1, dt * 10);
    // height: player's floor when close (stairs / porches), the ground everywhere else
    const od = Math.hypot(o.x - D.x, o.z - D.z), gy = od < 3.5 || !opts.ground ? (o.y || 0) : opts.ground(D.x, D.z);
    D.y += (gy - D.y) * Math.min(1, dt * 10);
    animate(dt);
  };
  function animate(dt) {
    const m = Math.min(1, D.sp / 3.5), run = D.sp > 4.5; D.ph += dt * (4 + D.sp * 2.1);
    D.still = D.sp < .25 && D.mode === 'heel' ? D.still + dt : 0; const sitT = D.still > 1.6 ? 1 : 0; D.sitK += (sitT - D.sitK) * Math.min(1, dt * 5);
    const amp = (run ? .85 : .55) * m;
    const lunge = D.bite > 0 ? Math.sin((1 - D.bite / .38) * Math.PI) : 0;
    for (const L of M.legs) {
      const s = Math.sin(D.ph + L.userData.ph + (run && !L.userData.front ? .6 : 0));
      if (L.userData.front) { L.rotation.x = s * amp + D.sitK * -.45 - lunge * .5; L.userData.knee.rotation.x = Math.max(0, -s) * .6 * m; }
      else { L.rotation.x = s * amp * .9 + D.sitK * -1.25; L.userData.knee.rotation.x = Math.max(0, s) * .5 * m + D.sitK * 1.9; }
    }
    M.torso.rotation.x = D.sitK * -.42 + lunge * .22 + (run ? Math.sin(D.ph * 2) * .04 : 0);
    M.torso.position.y = .42 + Math.abs(Math.sin(D.ph)) * .045 * m - D.sitK * .1 - lunge * .04;
    M.torso.position.z = -.27 + lunge * .22;
    const wag = D.mode === 'chase' ? 6 : D.sitK > .5 ? 10 : 13;
    M.tail.rotation.y = Math.sin(D.t * wag) * (D.mode === 'chase' ? .2 : .55); M.tail.rotation.x = M.tail.userData.rx + Math.sin(D.t * wag * 2) * .05;
    const barkUp = D.barkT > 0 ? Math.abs(Math.sin(D.barkT * 18)) : 0;
    M.head.rotation.x = Math.sin(D.ph * 2) * .05 * m - barkUp * .35 + lunge * .35 + D.sitK * .3;
    M.head.rotation.y = D.mode === 'heel' && D.sp < .3 ? Math.sin(D.t * .7) * .25 : 0;
    M.jaw.rotation.x = Math.max(barkUp * .55, lunge * .7, D.sp > 3 ? .18 + Math.sin(D.t * 14) * .06 : .08); // pant / bark / bite
    for (const e of M.ears) e.rotation.x = M.B.ears === 'flop' ? Math.sin(D.ph * 2) * .25 * m : -.15 * m;
    M.root.position.set(D.x, D.y, D.z); M.root.rotation.y = D.ry;
  }
  D.setVisible = v => { M.root.visible = v; };
  D.dispose = () => { try { M.root.parent && M.root.parent.remove(M.root); } catch (e) { /* scene */ } }; // geometry + materials are shared (freeDogAssets)
  D.stats = () => ({ id: D.id, t: D.t, mode: D.mode, x: D.x, z: D.z, bites: D.bites, barks: D.barks, dmg: D.dmg, inCar: D.inCar, visible: M.root.visible, lastBark: D.lastBark });
  animate(0);
  return D;
}

/** Survival hook (game.js): your equipped dog follows Keem/your survivor, barks at sneak attacks and bites walkers. */
export function survivalDogUpdate(g, dt, dogId) {
  const want = g.survival && !g.cut && g.player && g.player.root && breedOf(dogId) ? dogId : null;
  if (!want) { survivalDogReset(g); return; }
  if (!g._dog || g._dog.id !== want) {
    survivalDogReset(g);
    const V = new THREE.Vector3(), fw = new THREE.Vector3();
    g._dog = createDog({ scene: g.scene, id: want, warn: true, audio: g.audio,
      owner: () => { const p = g.player.root.position; return { x: p.x, y: p.y, z: p.z, ry: g.player.root.rotation.y, car: !!(g.truck && g.truck.driving), dead: !!(g.dying || g.dead) }; },
      zombies: () => g.zombies, solid: (x, z) => g.inCol(x, z, .22),
      fwd: () => { try { g.camera.getWorldDirection(fw); return { x: fw.x, z: fw.z }; } catch (e) { return { x: Math.sin(g.player.root.rotation.y), z: Math.cos(g.player.root.rotation.y) }; } },
      hurt: (z, dmg, d) => { V.set(d.x, 0, d.z); g.damageZ(z, dmg, V.clone(), { dog: true }); } });
    window.__atqDog = g._dog;
  }
  if (g._dog) g._dog.update(dt);
}
export function survivalDogReset(g) { if (g && g._dog) { g._dog.dispose(); g._dog = null; if (window.__atqDog) window.__atqDog = null; } }

/** Quiet Falls: your dog + one look-only dog per other player. Call update(dt) every frame and dispose() on exit. */
export function createDogPack(o) {
  let mine = null; const theirs = new Map();
  const api = {
    setMine(id) { if (mine && mine.id === (id || null)) return mine; if (mine) { mine.dispose(); mine = null; } if (breedOf(id)) mine = createDog(Object.assign({}, o.mine, { scene: o.scene, id, warn: true, audio: o.audio })); return mine; },
    setRemote(pid, id, owner) { const cur = theirs.get(pid); if (cur && cur.id === id) return cur; if (cur) { cur.dispose(); theirs.delete(pid); } if (!breedOf(id)) return null;
      const d = createDog({ scene: o.scene, id, warn: false, audio: o.audio, owner, snapR: 9, /* a peer's position can jump (first snapshot, lag): snap straight back beside them */ zombies: o.mine.zombies, solid: o.mine.solid, ground: o.mine.ground, listener: o.mine.listener, hurt: null }); if (d) theirs.set(pid, d); return d; },
    _peer: pid => theirs.get(pid) || null,
    dropRemote(pid) { const d = theirs.get(pid); if (d) { d.dispose(); theirs.delete(pid); } },
    update(dt) { if (mine) try { mine.update(dt); } catch (e) { console.warn('[dog]', e); } for (const d of theirs.values()) try { d.update(dt); } catch (e) { if (!d._w) { d._w = 1; console.warn('[dog] peer', e); } } },
    get mine() { return mine; }, remotes: () => [...theirs.entries()].map(([pid, d]) => ({ pid, id: d.id, x: d.M.root.position.x, z: d.M.root.position.z, visible: d.M.root.visible })),
    dispose() { if (mine) mine.dispose(); mine = null; for (const d of theirs.values()) d.dispose(); theirs.clear(); cueGone(); freeDogAssets(); },
  };
  return api;
}
