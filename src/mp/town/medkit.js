// AQG-142 Equippable Med kits in online Quiet Falls (free roam + co-op). Lone Keem Studios — original code.
// · AQG-154: the Med kit is NOT in the gun loadout bar any more. It has its own Medkit button (top left under the health bar,
//   ui/medButton.js) plus the H key / health-bar tap / D-pad down. quick() pulls the first-aid case into your right hand (everyone
//   else sees it in your hand too: it rides the existing held-item id in the 10 Hz state, g:'medkit'), heals right away and, when
//   the heal is done, puts the case away so your gun / melee is back in your hand.
// · quick(): if you are hurt you heal yourself (+50 HP over 1.6 s); if you are at full health and a wounded player is within reach
//   (2.8 m) you patch THEM up (+50 HP, 1.8 s, they must stay close). You keep walking / running the whole time — nothing freezes you.
//   Holding the case and pressing HIT / the "Heal NAME" interact still works (prefers the teammate).
// · Network: your health now rides the 10 Hz state as `hp` (one small int). A teammate heal is one tiny 'medheal' event
//   (sent twice, de-duplicated by key) — the healed player adds the HP on their own phone, gets a green flash and a toast.
// · World pickups: glowing first-aid cases beside furniture in the hospital, stores, school and houses, plus outdoor supply spots.
//   Walk over one to take it. Each one comes back 2 minutes after it is taken (per player, so nobody fights over them).
// · Air drops (supplyDrop.js rollLoot) already carry 2 med kits + 3 bandages in every crate.
import * as THREE from 'three';
import { buildPickup } from '../../game/gear.js';
import { MED, medProgress, medHide, medFlash, medSound } from '../../ui/medkitUi.js';

export const MK = { RESPAWN: 120, TAKE_R: 1.25, SHOW_R: 70, MAX_SPOTS: 40, EVT: 'medheal' };
function hsh(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
const MED_TABLES = { bedroom: 1, store: 1, stockroom: 1, supply: 1, duffel: 1, kitchen: .5, living: .5, station: .5 };

/** Where the world med kits go: beside loot furniture (deterministic, same spots on every phone). Hospital = every spot. */
export function medSpots(W, heightAt) {
  const out = []; const cs = (W && W.containers) || [];
  for (const c of cs) {
    if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.z) || !c.id) continue; const hosp = /hosp|clinic|pharm/i.test(String(c.bid || ''));
    const w = hosp ? 1 : MED_TABLES[c.table] || 0; if (!w) continue;
    const roll = (hsh('mk:' + c.id) % 1000) / 1000; if (!hosp && roll > .26 * w) continue;
    const fx = Number.isFinite(c.fx) ? c.fx : 0, fz = Number.isFinite(c.fz) ? c.fz : 1; const x = c.x + fx * .8, z = c.z + fz * .8;
    out.push({ id: 'mk-' + c.id, x, z, y: (heightAt ? heightAt(x, z) : 0) || 0, inside: !!c.bid, hosp });
  }
  out.sort((a, b) => (b.hosp - a.hosp) || (hsh(a.id) - hsh(b.id)));
  return out.slice(0, MK.MAX_SPOTS);
}

let GLOW = null;
function glowTex() { if (GLOW) return GLOW; const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(160,255,190,.95)'); gr.addColorStop(.4, 'rgba(70,230,130,.45)'); gr.addColorStop(1, 'rgba(40,200,100,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); GLOW = new THREE.CanvasTexture(cv); return GLOW; }

/** ctx: { scene, net, me, bag, remotes, toast, aud, heightAt(x,z), W, myName(), syncBag(), onHeld(), canAct() } */
export function attachMedkit(ctx) {
  const { scene, me, bag } = ctx; const net = ctx.net || null;
  let held = false, heal = null; const seen = new Set(); let target = null, tag = null; let spots = []; let built = false, upd = 0;
  const count = () => (bag.count ? bag.count('medkit') : 0) | 0;
  const isHeld = () => held && (count() > 0 || !!heal); /* a self heal spends the last kit the moment it starts: keep it in hand until the heal is done */
  function setHeld(on, silent) {
    const want = !!on && count() > 0; if (on && !want && !silent) ctx.toast('No first-aid kits'); if (want === held) return held; held = want;
    if (held && !silent) { ctx.toast('Med kit · tap HIT to heal', 1.4, 'wep'); try { ctx.aud.play('cloth', { vol: .4 }); } catch (e) { /* aud */ } }
    try { ctx.onHeld && ctx.onHeld(held); } catch (e) { /* visual */ } return held; }
  const peerName = id => { const p = net && net.peers && net.peers.get(id); return String((p && p.name) || 'Survivor').slice(0, 16); };
  /** nearest wounded, living player within reach (hp comes from the 10 Hz state) */
  function woundedNear(px, pz, reach) {
    if (!net || !net.peers || !ctx.remotes) return null; let best = null, bd = reach;
    for (const [id, p] of net.peers) { const s = p && p.s; if (!s) continue; if (((s.f | 0) & 64)) continue; const hp = Number(s.hp); if (!Number.isFinite(hp) || hp >= 99.5 || hp <= 0) continue;
      const r = ctx.remotes.get(id); if (!r) continue; const d = Math.hypot(r.x - px, r.z - pz); if (d < bd) { bd = d; best = { id, d, hp, name: peerName(id), r }; } }
    return best; }
  function startSelf() {
    if (me.hp >= 100) { ctx.toast('Health is full'); return false; }
    bag.remove('medkit', 1); try { ctx.syncBag && ctx.syncBag(); } catch (e) { /* save */ }
    heal = { mate: null, t: 0, dur: MED.SELF, amt: MED.HP, given: 0 }; medSound(ctx.aud, 'start'); medProgress(0, 'Healing');
    try { dispatchEvent(new CustomEvent('atq:medkit', { detail: { mode: 'town', self: true } })); } catch (e) { /* hooks */ } return true; }
  function startMate(T) {
    heal = { mate: T.id, name: T.name, t: 0, dur: MED.MATE, amt: MED.HP }; medSound(ctx.aud, 'start'); medProgress(0, 'Healing ' + T.name);
    try { dispatchEvent(new CustomEvent('atq:medkit', { detail: { mode: 'town', mate: T.id } })); } catch (e) { /* hooks */ } return true; }
  /** AQG-154: stop a heal and put the case away (gun / melee back in hand) */
  function endHeal() { heal = null; medHide(); if (held) setHeld(false, true); }
  /** AQG-154: the Medkit button / H / health-bar tap: case out, heal now, gun back afterwards */
  function quick() {
    if (me.dead > 0 || heal) return false; if (ctx.canAct && !ctx.canAct()) return false;
    if (held) { setHeld(false, true); return true; } // case in hand, nothing started: put it away
    if (!count()) { ctx.toast('No first-aid kits'); return false; }
    const T = me.hp < 100 ? null : woundedNear(me.x, me.z, MED.REACH);
    if (me.hp >= 100 && !T) { ctx.toast('Health is full'); return false; }
    setHeld(true, true); try { ctx.aud.play('cloth', { vol: .4 }); } catch (e) { /* aud */ }
    const ok = T ? startMate(T) : startSelf(); if (!ok) setHeld(false, true); return ok; }
  /** HIT (or the "Heal NAME" interact) with the case in hand */
  function hit() {
    if (!isHeld() || heal || me.dead > 0) return false; if (ctx.canAct && !ctx.canAct()) return false;
    const T = woundedNear(me.x, me.z, MED.REACH); if (T) return startMate(T); return startSelf(); }
  function finishMate(C) {
    if (!count()) { ctx.toast('No first-aid kits'); if (held) setHeld(false, true); return; }
    bag.remove('medkit', 1); try { ctx.syncBag && ctx.syncBag(); } catch (e) { /* save */ }
    const k = (net && net.id ? net.id : 'me') + ':' + Date.now().toString(36) + ':' + Math.floor(Math.random() * 1e6).toString(36);
    const m = { t: MK.EVT, to: C.mate, n: C.amt, by: ctx.myName ? ctx.myName() : 'A survivor', k };
    try { net.evt(m); setTimeout(() => { try { net.evt(m); } catch (e) { /* closed */ } }, 300); } catch (e) { /* offline */ }
    medFlash(); medSound(ctx.aud, 'done'); ctx.toast('You healed ' + C.name + ' +' + C.amt + ' HP', 1.8);
    try { dispatchEvent(new CustomEvent('atq:stat', { detail: { type: 'heals', n: 1 } })); } catch (e) { /* stats */ }
    // optimistic: show their bar fuller right away until their next state arrives
    try { const p = net.peers.get(C.mate); if (p && p.s && Number.isFinite(+p.s.hp)) p.s.hp = Math.min(100, +p.s.hp + C.amt); } catch (e) { /* peers */ } }
  /** incoming 'medheal' — true when handled */
  function onEvt(e, from) {
    if (!e || e.t !== MK.EVT) return false; if (!net || e.to !== net.id) return true; const key = String(e.k || ''); if (key && seen.has(key)) return true; if (key) { seen.add(key); if (seen.size > 64) seen.delete(seen.values().next().value); }
    if (me.dead > 0) return true; const n = Math.max(1, Math.min(MED.HP, +e.n || MED.HP)); const before = me.hp; me.hp = Math.min(100, me.hp + n);
    medFlash(); medSound(ctx.aud, 'done'); ctx.toast(String(e.by || peerName(from)).slice(0, 16) + ' healed you +' + Math.round(me.hp - before) + ' HP', 3);
    try { dispatchEvent(new CustomEvent('atq:medkit', { detail: { mode: 'town', healedBy: from, n } })); } catch (er) { /* hooks */ } return true; }
  /** interact prompt next to a wounded player while the case is in hand */
  function acts(px, pz) {
    if (!isHeld() || heal || me.dead > 0) return []; const T = woundedNear(px, pz, MED.REACH); if (!T) return [];
    return [{ label: 'Heal ' + T.name, d: T.d - 2, med: 1, run: () => hit() }]; }
  // ---- world pickups ----
  function buildSpots() {
    if (built) return; built = true; try { spots = medSpots(ctx.W, ctx.heightAt).map(s => Object.assign(s, { mesh: null, gone: 0 })); } catch (e) { spots = []; } }
  function meshFor(s) {
    const g = new THREE.Group(); const m = buildPickup('med'); if (m) { m.position.y = .16; g.add(m); }
    const ring = new THREE.Mesh(new THREE.RingGeometry(.24, .36, 24), new THREE.MeshBasicMaterial({ color: '#6fffa0', transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = .03; g.add(ring);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); glow.scale.setScalar(.9); glow.position.y = .2; g.add(glow);
    g.position.set(s.x, s.y, s.z); g.userData.medSpot = s.id; g.userData.ring = ring; g.userData.glow = glow; g.userData.box = m; scene.add(g); return g; }
  function takeSpot(s) {
    const got = bag.add('medkit', 1); if (!got) { if (!s.full) { s.full = 1; ctx.toast('Too heavy to carry another first-aid kit'); } return; }
    s.gone = MK.RESPAWN; s.full = 0; if (s.mesh) s.mesh.visible = false; try { ctx.aud.pickup(); } catch (e) { /* aud */ }
    ctx.toast('+1 First-aid kit · ' + count() + ' total (tap the Medkit button)', 2); try { ctx.syncBag && ctx.syncBag(); } catch (e) { /* save */ } }
  function tickSpots(dt) {
    buildSpots(); upd += dt; const t = performance.now() / 1000; const near = me.dead <= 0 && !me.drv && !me.ride;
    for (const s of spots) {
      if (s.gone > 0) { s.gone -= dt; if (s.gone <= 0) { s.gone = 0; if (s.mesh) s.mesh.visible = true; } continue; }
      const d = Math.hypot(s.x - me.x, s.z - me.z);
      if (d > MK.SHOW_R) { if (s.mesh) s.mesh.visible = false; continue; }
      if (!s.mesh) s.mesh = meshFor(s); s.mesh.visible = true;
      const k = .5 + .5 * Math.sin(t * 3 + (hsh(s.id) % 7)); const b = s.mesh.userData.box; if (b) { b.rotation.y = t * 1.2; b.position.y = .16 + k * .05; }
      s.mesh.userData.ring.material.opacity = .35 + .35 * k; s.mesh.userData.glow.material.opacity = .55 + .4 * k;
      if (near && d < MK.TAKE_R && Math.abs((me.ly || me.y || 0) - s.y) < 1.4) takeSpot(s); }
  }
  function tagSprite() { if (tag) return tag; tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthTest: false, depthWrite: false, fog: false, color: '#9dffbc' })); tag.renderOrder = 23; tag.visible = false; scene.add(tag); return tag; }
  /** per frame */
  function update(dt) {
    try { tickSpots(dt); } catch (e) { /* spots */ }
    if (held && count() <= 0 && !heal) setHeld(false, true);
    // pulse over the wounded player you would heal
    target = isHeld() && !heal && me.dead <= 0 ? woundedNear(me.x, me.z, MED.REACH + 1.2) : null; const tg = tagSprite();
    if (target && target.r) { const k = .5 + .5 * Math.sin(performance.now() / 160); tg.visible = true; tg.position.set(target.r.x, (target.r.y || 0) + 2.25, target.r.z); tg.scale.setScalar(.45 + k * .15); } else tg.visible = false;
    const C = heal; if (!C) return;
    if (me.dead > 0) { endHeal(); return; }
    C.t += dt; const k = Math.min(1, C.t / C.dur);
    if (C.mate) {
      const r = ctx.remotes && ctx.remotes.get(C.mate); const p = net && net.peers && net.peers.get(C.mate);
      if (!r || !p || (((p.s && p.s.f) | 0) & 64) || Math.hypot(r.x - me.x, r.z - me.z) > MED.KEEP) { endHeal(); ctx.toast('Heal cancelled · stay close to ' + (C.name || 'them'), 1.6); return; }
      medProgress(k, 'Healing ' + C.name); if (k >= 1) { endHeal(); finishMate(C); }
      return; }
    const want = C.amt * k, step = want - C.given; if (step > 0) { me.hp = Math.min(100, me.hp + step); C.given = want; }
    medProgress(k, 'Healing'); if (k >= 1) { endHeal(); medFlash(); medSound(ctx.aud, 'done'); ctx.toast('+' + C.amt + ' health', 1.4); try { dispatchEvent(new CustomEvent('atq:stat', { detail: { type: 'heals', n: 1 } })); } catch (e) { /* stats */ } }
  }
  function dispose() { heal = null; medHide(); try { for (const s of spots) if (s.mesh) scene.remove(s.mesh); if (tag) scene.remove(tag); } catch (e) { /* gl */ } spots = []; tag = null; built = false; }
  return { MK, isHeld, setHeld, hit, quick, acts, onEvt, update, dispose, woundedNear, get healing() { return heal; }, get spots() { return spots; }, get target() { return target; }, count, takeSpot };
}
