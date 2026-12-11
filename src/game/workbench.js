// AQG-114: Weapon Workbench (Keem Family Farm, Safe Haven). Pure rules + the little suppressor mesh helper.
// Upgrades live in the shared save at save.up[gunId].{wx,wq,ws,wh} (small numbers), so they ride the same local write and cloud merge
// (savemerge.js takes the higher number per key) as the old Armory upgrades, and apply in Story AND the online town.
//   wx Extended Mag  : tier I +35% mag, tier II +50%
//   wq Quick Reload  : tier I 25% faster, tier II 35% faster
//   ws Suppressor    : 1 tier — much quieter shot, smaller zombie hearing radius, small suppressor on the barrel
//   wh Heavy Barrel  : tier I +15% damage, tier II +25%
import * as THREE from 'three';
import { WEAPONS, WEAPON_ORDER } from './data.js';

export const WB = {
  wx: { name: 'Extended Mag', icon: '📦', tiers: [0.35, 0.5], cost: 1.0 },
  wq: { name: 'Quick Reload', icon: '⚡', tiers: [0.25, 0.35], cost: 1.1 },
  ws: { name: 'Suppressor', icon: '🔇', tiers: [1], cost: 1.5 },
  wh: { name: 'Heavy Barrel', icon: '💥', tiers: [0.15, 0.25], cost: 1.3 },
};
export const WB_KEYS = ['wx', 'wq', 'ws', 'wh'];
export const WB_TIER_MUL = [1, 1.8];
export const SIL_NOISE = 17; // zombie hearing radius of a suppressed shot (a normal gun is 46, the crossbow 12)
export const SIL_VOL = 0.3; // loudness of a suppressed shot compared with the normal sample
export const SIL_AGGRO = 0.75; // Story: zombies notice you from 75% of their normal distance while a suppressed gun is in hand

export const isGun = (id) => !!(WEAPONS[id] && WEAPONS[id].type === 'gun');
/** Can this upgrade be fitted to this gun? (flamethrower / grenade launcher / crossbow / harpoon have no barrel to fit or are already quiet) */
export function wbCan(id, key) {
  const w = WEAPONS[id]; if (!w || w.type !== 'gun') return false;
  if (key === 'wx') return Math.round(w.mag * (1 + WB.wx.tiers[0])) > w.mag;
  if (key === 'wq') return !w.flame && !w.gl;
  if (key === 'ws') return !w.flame && !w.gl && !w.quiet && id !== 'harpoon';
  if (key === 'wh') return !w.flame && !w.gl;
  return false;
}
export const wbKeysFor = (id) => WB_KEYS.filter(k => wbCan(id, k));
export function wbLevel(save, id, key) {
  const u = save && save.up && save.up[id]; const n = u ? (u[key] | 0) : 0;
  return Math.max(0, Math.min(WB[key].tiers.length, n));
}
export const wbMax = (key) => WB[key].tiers.length;
/** price of the NEXT tier (level `lvl` -> lvl+1) */
export function wbPrice(id, key, lvl) {
  const ref = Math.max(WEAPONS[id].price || 0, 500); const base = 100 + ref * 0.25;
  return Math.round(base * WB[key].cost * (WB_TIER_MUL[lvl] || 1.8) / 5) * 5;
}
/** apply the workbench parts on top of an already-built stat object `o` (base WEAPONS entry, or story stat()); returns o */
export function wbApply(o, save, id) {
  if (!o || o.type !== 'gun' || !save || !save.up || !save.up[id]) return o;
  const x = wbLevel(save, id, 'wx'), q = wbLevel(save, id, 'wq'), s = wbLevel(save, id, 'ws'), h = wbLevel(save, id, 'wh');
  if (x && wbCan(id, 'wx')) o.mag = Math.round(o.mag * (1 + WB.wx.tiers[x - 1]));
  if (q && wbCan(id, 'wq')) o.reload = o.reload * (1 - WB.wq.tiers[q - 1]);
  if (h && wbCan(id, 'wh')) o.dmg = o.dmg * (1 + WB.wh.tiers[h - 1]);
  if (s && wbCan(id, 'ws')) { o.sil = true; o.quiet = true; }
  return o;
}
/** effective stats of a gun for the online town (Story stat() calls wbApply itself) */
export function wbStat(save, id) { const b = WEAPONS[id]; if (!b) return b; if (!b.type || b.type !== 'gun' || !save || !save.up || !save.up[id]) return b; return wbApply(Object.assign({}, b), save, id); }
export const wbSil = (save, id) => !!(save && wbLevel(save, id, 'ws') && wbCan(id, 'ws'));
/** one-line description of what the NEXT tier does (for the workbench cards) */
export function wbNowNext(id, key, lvl) {
  const b = WEAPONS[id]; const t = WB[key].tiers; const L = (n) => (n <= 0 ? 0 : t[n - 1]);
  if (key === 'wx') { const f = (n) => Math.round(b.mag * (1 + L(n))); return [f(lvl) + ' rounds', lvl < t.length ? f(lvl + 1) + ' rounds' : null]; }
  if (key === 'wq') { const f = (n) => (b.reload * (1 - L(n))).toFixed(1) + 's'; return [f(lvl), lvl < t.length ? f(lvl + 1) : null]; }
  if (key === 'wh') { const f = (n) => Math.round(b.dmg * (1 + L(n))) + ' dmg'; return [f(lvl), lvl < t.length ? f(lvl + 1) : null]; }
  return [lvl ? 'Fitted · quiet' : 'Loud', lvl < t.length ? 'Quiet · zombies hear less' : null];
}
export function wbOwnedGuns(save, extra = []) {
  const have = new Set([...(save && save.owned || []), ...extra]);
  if (save && save.up) for (const k of Object.keys(save.up)) if (WB_KEYS.some(w => (save.up[k] || {})[w] > 0)) have.add(k);
  return WEAPON_ORDER.filter(id => have.has(id) && isGun(id) && wbKeysFor(id).length);
}

// ---- little suppressor on the barrel (clean, small): idempotent, moves the 'muzzle' node to the tip so flash and tracer start there ----
let _mat = null, _geo = null;
export function applySuppressor(mesh, on) {
  try {
    if (!mesh) return mesh; const mz = mesh.getObjectByName && mesh.getObjectByName('muzzle'); if (!mz) return mesh;
    const par = mz.parent || mesh; const old = par.getObjectByName('wbSup');
    if (!on) { if (old) { par.remove(old); } if (mz.userData.wb0 != null) { mz.position.z = mz.userData.wb0; mz.userData.wb0 = null; } return mesh; }
    if (old) return mesh;
    const len = 0.15, r = 0.026;
    _geo = _geo || (() => { const g = new THREE.CylinderGeometry(r, r, len, 12); g.rotateX(Math.PI / 2); return g; })();
    _mat = _mat || new THREE.MeshStandardMaterial({ color: '#25272b', metalness: .75, roughness: .38 });
    const s = new THREE.Mesh(_geo, _mat); s.name = 'wbSup'; s.castShadow = true; s.position.set(mz.position.x, mz.position.y, mz.position.z + len / 2 - 0.01);
    par.add(s); mz.userData.wb0 = mz.position.z; mz.position.z += len - 0.01;
  } catch (e) { /* cosmetic only */ }
  return mesh;
}
