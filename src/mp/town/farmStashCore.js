// AQG-113 Farm Storage Chest at Keem Family Farm (Safe Haven): storage key, slot rules and cloud merge.
// Pure (only reads the ITEMS table), so the cloud save can use it without loading three.js.
// The stash is { v: 1, items: { id: n }, at } — `at` is when it last changed on this device.
import { ITEMS } from './loot.js';

export const FS_KEY = 'atq.farm.chest.v1';
export const FS_SLOTS = 24;      // one slot per kind of item (a stack of ammo is one slot)
export const FS_WEIGHT = 150;    // kg, generous: guns and melee count too

const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);
export const isWeaponItem = id => !!(ITEMS[id] && (ITEMS[id].gun || ITEMS[id].melee));
export const canStore = id => !!ITEMS[id] && id !== 'cash' && id !== 'fists';

/** Clean a stored stash: known storable ids only, whole positive counts. */
export function cleanStash(d) {
  const out = { v: 1, items: {}, at: 0 };
  if (!d || typeof d !== 'object') return out;
  out.at = Math.max(0, num(d.at));
  const src = d.items && typeof d.items === 'object' ? d.items : {};
  for (const [id, n] of Object.entries(src)) { const k = Math.floor(num(n)); if (k > 0 && canStore(id)) out.items[id] = k; }
  return out;
}
export function readFarmStash() { let d = null; try { d = JSON.parse(localStorage.getItem(FS_KEY) || 'null'); } catch (e) { d = null; } return cleanStash(d); }
export function writeFarmStash(d, stamp = true) { const c = cleanStash(d); if (stamp) c.at = Date.now(); try { localStorage.setItem(FS_KEY, JSON.stringify(c)); } catch (e) { /* storage full / blocked */ } return c; }

export const slotsUsed = items => Object.keys(items || {}).filter(k => items[k] > 0).length;
export function stashWeight(items) { let w = 0; for (const [k, n] of Object.entries(items || {})) { const I = ITEMS[k]; if (I && n > 0) w += (I.w || 0) * n; } return w; }
/** How many of `id` still fit (slots + weight). */
export function roomFor(items, id) {
  if (!canStore(id)) return 0; const I = ITEMS[id];
  if (!((items[id] || 0) > 0) && slotsUsed(items) >= FS_SLOTS) return 0;
  const w = I.w || 0; if (w <= 0) return 9999;
  return Math.max(0, Math.floor((FS_WEIGHT - stashWeight(items)) / w + 1e-6));
}
/** This device + cloud: the copy changed most recently wins as a whole, so taking something out is never undone by an old copy. */
export function mergeFarmStash(a, b) {
  const ok = x => x && typeof x === 'object';
  if (!ok(a)) return ok(b) ? cleanStash(b) : null; if (!ok(b)) return cleanStash(a);
  return num(a.at) >= num(b.at) ? cleanStash(a) : cleanStash(b);
}
