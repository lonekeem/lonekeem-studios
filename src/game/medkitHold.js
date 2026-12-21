// AQG-142 Equippable Med kit for Story / Survival. Lone Keem Studios — original code.
// AQG-154: the Med kit is NOT part of the gun loadout any more (no slot in the weapon bar, no number key, no wheel / swap cycle).
// It has its own Medkit button (top left, under the health bar — ui/medButton.js). Tap it (or press H / tap your health bar / D-pad
// down) and the first-aid case goes in your right hand (third person + first-person viewmodel) and heals right away: one med kit
// is used up and your health climbs +50 over 1.6 s while you keep walking, running, jumping or rolling — you are never frozen in
// place. When the heal is done the case goes away and your gun is back in your hand. The heal keeps running even if you swap
// weapons mid-heal. Tap the button again before you heal (no health to heal) to put the case away.
import { buildWeapon } from './gear.js';
import { mountHeld } from './hands.js';
import { setViewWeapon } from './viewmodel.js';
import { syncWeaponBar } from '../ui/weaponBar.js';
import { MED, medProgress, medHide, medFlash, medSound } from '../ui/medkitUi.js';

export function medMesh(g) { if (!g._medMesh) g._medMesh = buildWeapon('medkit'); return g._medMesh; }

/** put the med kit in your hand (on) or go back to the current weapon (off) */
export function holdMed(g, on, silent) {
  if (!g || !g.save) return false;
  if (on && (g.save.meds | 0) <= 0) { if (!silent) g.toast('No med kits'); return false; }
  if (!on) { if (!g.medHeld) return false; g.medHeld = false; g.equip(g.save.cur, true); try { syncWeaponBar(true); } catch (e) { /* bar */ } return true; }
  g.medHeld = true;
  const m = medMesh(g);
  if (g.hand && m) { g.hand.clear(); g.hand.add(m); m.visible = true; g.hand.visible = true; mountHeld(g.player, g.hand, 'medkit'); }
  try { setViewWeapon(g.vm, m ? m.clone(true) : null, 'medkit'); g.vmMesh = g.vm && g.vm.userData.vmMesh; } catch (e) { /* vm */ }
  if (g.input) g.input.tAim = false; if (g.state) { g.state.aim = false; g.state.reload = 0; }
  if (g.audio && g.audio.flame) g.audio.flame(false);
  if (!silent) { g.toast('Med kit · tap HIT to heal', 1.4, 'wep'); try { g.audio.play('cloth', { vol: .4, flat: true }); } catch (e) { /* audio */ } }
  try { syncWeaponBar(true); } catch (e) { /* bar */ }
  return true;
}

/** per-frame: keep the case in the hand (game.ensureHeldWeapon) */
export function keepMedInHand(g) {
  const m = medMesh(g); if (!g.hand || !m) return;
  if (m.parent !== g.hand) { g.hand.clear(); g.hand.add(m); mountHeld(g.player, g.hand, 'medkit'); }
  g.hand.visible = true; m.visible = true;
}

/** HIT with the med kit in hand: use one (heal over time, move freely) */
export function useHeldMed(g) {
  if (!g || g.medCh) return false;
  if ((g.save.meds | 0) <= 0) { g.toast('No med kits'); holdMed(g, false, true); return false; }
  if (g.hp >= g.maxHp) { g.toast('Health is full'); return false; }
  g.save.meds--;
  g.medCh = { t: 0, dur: MED.SELF, amt: MED.HP, given: 0, hp0: g.hp };
  medSound(g.audio, 'start'); medProgress(0, 'Healing');
  try { dispatchEvent(new CustomEvent('atq:medkit', { detail: { mode: 'story', self: true } })); } catch (e) { /* hooks */ }
  return true;
}

/** AQG-154: the one-tap Medkit button / H / health-bar tap / D-pad down. Pull the case out, heal at once, gun comes back after. */
export function medQuick(g) {
  if (!g || !g.save || g.dying || g.paused || g.cut) return false;
  if (g.medCh) return false; // already healing
  if (g.medHeld) return holdMed(g, false, true); // case in hand but not used: put it away
  if ((g.save.meds | 0) <= 0) { g.toast('No med kits'); return false; }
  if (g.hp >= g.maxHp) { g.toast('Health is full'); return false; }
  if (g.isDriving && g.isDriving()) { g.save.meds--; g.hp = Math.min(g.maxHp, g.hp + MED.HP); g.toast('+' + MED.HP + ' health'); try { g.audio.pickup(); } catch (e) { /* audio */ } return true; } // behind the wheel: no hands free, instant
  holdMed(g, true, true);
  if (!useHeldMed(g)) { holdMed(g, false, true); return false; }
  return true;
}

/** per-frame heal-over-time; never touches movement speed */
export function tickMed(g, dt) {
  const C = g.medCh;
  if (C) {
    if (g.dying || g.hp <= 0) { g.medCh = null; medHide(); }
    else {
      C.t += dt; const k = Math.min(1, C.t / C.dur); const want = C.amt * k, step = want - C.given;
      if (step > 0) { g.hp = Math.min(g.maxHp, g.hp + step); C.given = want; }
      medProgress(k, 'Healing');
      if (k >= 1) { g.medCh = null; medHide(); medFlash(); if (g.medHeld) holdMed(g, false, true); /* AQG-154: case away, gun back */ medSound(g.audio, 'done'); try { g.floatText('+' + Math.round(C.amt) + ' health', '#8f8'); } catch (e) { g.toast('+' + Math.round(C.amt) + ' health'); }
        try { dispatchEvent(new CustomEvent('atq:stat', { detail: { type: 'heals', n: 1 } })); } catch (e) { /* stats */ } }
    }
  }
  if (g.medHeld && (g.save.meds | 0) <= 0 && !g.medCh) holdMed(g, false, true);
}

export function resetMed(g) { if (!g) return; g.medCh = null; g.medHeld = false; medHide(); }

/** AQG-142 Survival: a glowing med supply case (2 med kits) lands near you after every 2nd cleared wave. */
export function medDrop(g, n = 2) {
  try { const P = g.player && g.player.root && g.player.root.position; if (!P) return null; const a = Math.random() * Math.PI * 2; let x = P.x + Math.cos(a) * 3.2, z = P.z + Math.sin(a) * 3.2;
    if (g.freeNear) { const f = g.freeNear(x, z); if (f) { x = f[0]; z = f[1]; } }
    const l = { kind: 'med', n, medDrop: true, pos: [x, .3, z], drop: 90 }; g.addPickup(l); g.toast('Med supply drop landed near you · ' + n + ' med kits', 2.4); try { g.audio.pickup(); } catch (e) { /* audio */ } return l; } catch (e) { return null; }
}
/** AQG-142 Survival: scavengeable med kits around Main Street (no save id, so they come back every run). */
export const SURV_MEDS = [[-9.5, -205], [11, -219], [-17, -236], [16, -246], [2.5, -258]];
export function survivalMeds(g) { for (const [x0, z0] of SURV_MEDS) { let x = x0, z = z0; try { if (g.freeNear) { const f = g.freeNear(x, z); if (f) { x = f[0]; z = f[1]; } } } catch (e) { /* col */ } try { g.addPickup({ kind: 'med', pos: [x, .25, z], survMed: true }); } catch (e) { /* pickups */ } } }
