// AQG-121 multiplayer item dropping + Safe Trading: pure rules (no DOM / three.js) so they can be unit-tested.
// Lone Keem Studios — original code.
import { ITEMS } from './loot.js';

export const IT = {
  DROP_TTL: 180, // s: unclaimed drops vanish after 3 minutes
  REACH: 2.1, // m: pickup prompt range
  MAX_MINE: 8, // live drops one player may have on the ground at once
  MAX_ROOM: 40, // live drops kept per room (oldest go first)
  DROP_CD: .45, // s between drops (spam guard; each drop is ONE event, not a stream)
  CLAIM_TIMEOUT: 3000, // ms: no answer from the host -> try again
  OFFER_TTL: 30, // s: an unanswered trade offer closes itself
  TRADE_REACH: 8, // m: the other player must be this close (and both inside Keem Family Farm)
  COMMIT_RETRY: 900, // ms between resends of the trade commit until the receiver acks
  COMMIT_TRIES: 8,
  ESCROW_MS: 12000, // ms: the receiver's held cash comes back if the offerer never finishes
  MAX_LINES: 8, // item lines per offer
};

const AMMO_LABEL = { ammo_light: '9mm Ammo', ammo_shell: 'Shotgun Shells', ammo_rifle: 'Rifle Ammo', ammo_bolt: 'Crossbow Bolts', ammo_fuel: 'Flamer Fuel', ammo_gl: '40mm Grenades' };
const SHORT = { medkit: 'Medkit', bandage: 'Bandage', grenade: 'Frag Grenade', pistol: '9mm Pistol', shotgun: 'Shotgun' };
/** short pickup / card label: "Medkit", "9mm Ammo x24", "Shotgun" */
export function itemLabel(id, n = 1) {
  const I = ITEMS[id]; if (!I) return 'Item'; const nm = AMMO_LABEL[id] || SHORT[id] || I.n; n = n | 0;
  return n > 1 ? nm + ' x' + n : nm;
}
/** category for the pickup colour: med / ammo / weapon / gear */
export function itemKind(id) {
  const I = ITEMS[id]; if (!I) return 'gear'; if (I.cat === 'med') return 'med'; if (I.cat === 'ammo' || id === 'grenade') return 'ammo'; if (I.gun || I.melee || I.cat === 'weapon') return 'weapon'; return 'gear';
}
/** Can this bag item be dropped / traded? Cash moves only through Safe Trade; guns and melee weapons you BOUGHT (save.owned) stay yours for good, so they never leave the bag (no duplicates). */
export function canMove(id, owned) {
  const I = ITEMS[id]; if (!I || id === 'cash' || id === 'keys') return false;
  const own = owned instanceof Set ? owned : new Set((owned || []).filter(Boolean));
  if ((I.gun || I.melee) && own.has(id)) return false; return true;
}
/** Sanitise an item list from the network: known movable ids, positive whole counts, merged, capped */
export function cleanLines(list, owned) {
  const out = new Map(); if (!Array.isArray(list)) return [];
  for (const it of list) { if (!it || typeof it.id !== 'string' || !ITEMS[it.id] || it.id === 'cash') continue; const n = Math.floor(+it.n || 0); if (n <= 0 || n > 100000) continue; out.set(it.id, (out.get(it.id) || 0) + n); }
  return [...out.entries()].slice(0, IT.MAX_LINES).map(([id, n]) => ({ id, n }));
}
export const cleanCash = v => { const n = Math.floor(+v || 0); return n > 0 && n <= 10000000 ? n : 0; };
/** Does the bag hold everything in the offer (cash + lines)? owned = bought weapons that may not move. */
export function hasAll(bagItems, cash, lines, owned) {
  const have = id => (bagItems && bagItems[id]) | 0; if (cleanCash(cash) > have('cash')) return false;
  for (const it of lines || []) { if (!canMove(it.id, owned)) return false; if (have(it.id) < it.n) return false; } return true;
}
/** added carry weight of the lines (weapons weigh nothing in the bag, like Bag.weight) */
export function linesWeight(lines) { let w = 0; for (const it of lines || []) { const I = ITEMS[it.id]; if (!I || I.gun || I.melee) continue; w += (I.w || 0) * it.n; } return w; }
/** one-line summary for cards / toasts: "$500 · Medkit x2 · Shotgun" */
export function summary(cash, lines) {
  const p = []; if (cleanCash(cash)) p.push('$' + cleanCash(cash).toLocaleString('en-US')); for (const it of lines || []) p.push(itemLabel(it.id, it.n)); return p.join(' · ') || 'nothing';
}
/** default amount offered by "Drop" for a stack: 1 for kits / weapons, up to a box of 24 for ammo */
export function dropChunk(id, have) { have = have | 0; if (have <= 0) return 0; if (itemKind(id) === 'ammo' && id !== 'grenade') return Math.min(have, 24); return 1; }
/** host rule: the first valid claim wins; later claims for the same drop are refused */
export function decideClaim(drop, from) { if (!drop || drop.taken) return { ok: false }; drop.taken = from; return { ok: true, item: drop.item, n: drop.n }; }
