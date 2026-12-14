// AQG-155 Dead-zombie ammo & health drops in Online Multiplayer (Keem: "you should be able to get ammo or health from some
// dead zombies like it is in story mode" / "In multiplayer"). Lone Keem Studios — original code.
// Same balance and feel as Story Mode's kill drops (game.js dropLoot / addPickup / takePickup):
//   · ~26% of the zombies YOU kill drop something: ~16% ammo for your gun, ~3.5% a whole med kit, ~6.5% a +25 health pack.
//   · The same Story pickup models (buildPickup) spin and bob over a glowing ring on the ground where the zombie fell.
//   · Walk over it (within 1 m, on foot) to collect: pickup sound + toast. Ammo goes into your bag for the gun you hold
//     (or a gun you own; fists / melee only = 9mm pistol rounds, so it is never wasted).
//   · Drops blink out in their last 4 s and are gone after 26 s (about the 25 s body cleanup); max 8 on the ground at once
//     (the oldest goes first). Every removed drop is taken out of the scene and its GPU geometry / own materials freed.
//   · Local to your phone only (no network traffic, nothing written to Supabase).
import * as THREE from 'three';
import { buildPickup } from '../../game/gear.js';
import { WEAPONS } from '../../game/data.js';
import { ITEMS } from './loot.js';

export const ZD = { CHANCE: .26, AMMO: .16, MED: .195, LIFE: 26, MED_LIFE: 26, BLINK: 4, MAX: 8, TAKE_R: 1.0 };
const AMMO_BAG = { light: 'ammo_light', shell: 'ammo_shell', rifle: 'ammo_rifle', bolt: 'ammo_bolt', fuel: 'ammo_fuel', gl: 'ammo_gl' };

let GLOW = null;
function glowTex() { if (GLOW) return GLOW; const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.45, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); GLOW = new THREE.CanvasTexture(cv); GLOW.userData.shared = 1; return GLOW; }

/** Story Mode's roll: null = nothing, else 'ammo' | 'med' | 'hp'. */
export function rollDrop(r = Math.random()) { if (r > ZD.CHANCE) return null; if (r < ZD.AMMO) return 'ammo'; if (r < ZD.MED) return 'med'; return 'hp'; }

/** ctx: { scene, me, bag, ITEMS?, toast, aud, heightAt(x,z), curGun(), syncBag(), enabled() } */
export function attachZombieDrops(ctx) {
  const { scene, me, bag } = ctx; const drops = []; let t = 0; const stats = { spawned: 0, taken: 0, expired: 0, capped: 0, freed: 0 };
  const gy = (x, z) => { try { const h = ctx.heightAt ? ctx.heightAt(x, z) : 0; return Number.isFinite(h) ? h : 0; } catch (e) { return 0; } };
  /** which ammo a drop gives: the gun in hand, else a gun you own, else 9mm pistol rounds */
  function ammoPick() {
    let g = null; try { g = ctx.curGun && ctx.curGun(); } catch (e) { g = null; }
    if (!(g && ITEMS[g] && ITEMS[g].gun)) { g = null; for (const k in bag.items) if (bag.items[k] > 0 && ITEMS[k] && ITEMS[k].gun) { g = k; break; } }
    const a = g && WEAPONS[g] && WEAPONS[g].ammo ? WEAPONS[g].ammo : 'light';
    return { item: a, bid: AMMO_BAG[a] || 'ammo_light', n: a === 'shell' ? 6 : a === 'rifle' ? 20 : 12 };
  }
  function build(kind) {
    const grp = new THREE.Group(); const m = buildPickup(kind === 'ammo' ? 'ammo' : kind, true) || new THREE.Mesh(new THREE.BoxGeometry(.3, .18, .2), Object.assign(new THREE.MeshStandardMaterial({ color: kind === 'ammo' ? '#c9a227' : '#e33' }), { userData: { zdOwn: 1 } }));
    grp.add(m);
    const col = kind === 'hp' ? '#ff5050' : '#ffd040'; /* Story: red ring for health, gold ring for kill-drop ammo / med kits */
    const ring = new THREE.Mesh(new THREE.RingGeometry(.25, .34, 24), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .45, depthWrite: false, side: THREE.DoubleSide })); ring.material.userData.zdOwn = 1; ring.rotation.x = -Math.PI / 2; ring.position.y = .04; grp.add(ring);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: col, transparent: true, opacity: .6, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); glow.material.userData.zdOwn = 1; glow.scale.setScalar(.95); glow.position.y = .22; grp.add(glow);
    grp.userData.zd = kind; return { grp, m, ring, glow };
  }
  function free(d) {
    if (!d || d.freed) return; d.freed = true; try { scene.remove(d.grp); } catch (e) { /* scene */ }
    const mats = new Set();
    d.grp.traverse(o => { if (o.geometry) { try { o.geometry.dispose(); } catch (e) { /* geo */ } }
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const mm of ms) if (mm) mats.add(mm); });
    for (const mm of mats) if (mm.userData && mm.userData.zdOwn) { try { mm.dispose(); } catch (e) { /* mat */ } } // only our own ring / glow materials; the pickup models share gear.js' cached materials + label textures
    stats.freed++;
  }
  function remove(d) { const i = drops.indexOf(d); if (i >= 0) drops.splice(i, 1); free(d); }
  /** put a drop of `kind` on the ground at x,z */
  function spawn(kind, x, z) {
    if (!kind) return null;
    while (drops.length >= ZD.MAX) { stats.capped++; remove(drops[0]); }
    const b = build(kind); const px = x + (Math.random() - .5) * .8, pz = z + (Math.random() - .5) * .8; const y = gy(px, pz);
    b.grp.position.set(px, y, pz); scene.add(b.grp);
    const d = Object.assign({ kind, x: px, z: pz, y, life: ZD.LIFE, born: t }, b); drops.push(d); stats.spawned++; return d;
  }
  /** a zombie died by MY hand (zombies.js onMyKill) */
  function onKill(z) {
    try {
      if (!z || !z.root) return; if (ctx.enabled && !ctx.enabled()) return;
      if (z.boss || z.mega || z.kind === 'mega' || z._keepBody || z.victim) return;
      const kind = rollDrop(); if (!kind) return; const p = z.root.position; spawn(kind, p.x, p.z);
    } catch (e) { /* drops */ }
  }
  function take(d) {
    let msg = null;
    if (d.kind === 'ammo') { const a = ammoPick(); bag.give ? bag.give(a.bid, a.n) : bag.add(a.bid, a.n); msg = `+${a.n} ${a.item} ammo`; }
    else if (d.kind === 'hp') { if (me.hp >= 100) { if (!d.fullNoted) { d.fullNoted = 1; ctx.toast('Health is full', 1); } return false; } const b4 = me.hp; me.hp = Math.min(100, me.hp + 25); msg = `+${Math.round(me.hp - b4)} health`; }
    else if (d.kind === 'med') { const got = bag.add('medkit', 1); if (!got) { if (!d.fullNoted) { d.fullNoted = 1; ctx.toast('Too heavy to carry another first-aid kit'); } return false; } msg = '+1 Med kit'; }
    remove(d); stats.taken++;
    try { ctx.aud && ctx.aud.pickup && ctx.aud.pickup(); } catch (e) { /* aud */ }
    if (msg) ctx.toast(d.byPet ? (d.byPet + ' brought you ' + msg) : msg, d.byPet ? 1.8 : 1.4); // PETS
    try { ctx.syncBag && ctx.syncBag(); } catch (e) { /* save */ }
    return true;
  }
  function update(dt) {
    t += dt; if (!drops.length) return;
    const canTake = me.dead <= 0 && !me.drv && !me.ride;
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]; d.life -= dt;
      if (d.life <= 0) { stats.expired++; remove(d); continue; }
      const age = t - d.born; d.m.rotation.y += dt * 1.6; d.m.position.y = .2 + Math.sin(age * 3) * .05;
      const vis = d.life < ZD.BLINK ? ((Math.floor(d.life * 6) % 2) ? .25 : 1) : 1; d.grp.visible = vis > .5 || d.life >= ZD.BLINK;
      if (canTake && !d.held && Math.hypot(d.x - me.x, d.z - me.z) < ZD.TAKE_R && Math.abs((me.ly || 0) - d.y) < 1.6) take(d); // PETS: a dog carrying this drop delivers it itself
    }
  }
  function dispose() { for (const d of drops.slice()) remove(d); drops.length = 0; }
  return { onKill, spawn, update, dispose, drops, stats, ammoPick, claim(d) { if (!d || d.freed) return false; return take(d); }, list: () => drops.map(d => ({ kind: d.kind, x: +d.x.toFixed(2), z: +d.z.toFixed(2), life: +d.life.toFixed(1) })) }; // PETS: claim lets the shepherd finish a fetch
}
