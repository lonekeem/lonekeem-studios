// Cloud save merge (pure, no DOM). Used when this device and the cloud both changed since the last sync.
// Rule: the copy saved most recently decides "current" things (cash, ammo, meds, equipped gear, continue point, settings);
// the other copy can only ADD progress: furthest chapter, finished flags, level/xp, kills, everything bought or unlocked, upgrade tiers.
// The server applies the same floor (supabase/migrations/20261123_cloud_save_guard.sql), so progress can never go backwards.
import { mergeWeekly } from '../ui/weeklyCore.js';
import { mergePass } from '../ui/survivorPassCore.js';
import { mergeAch } from '../ui/achCore.js';
import { mergeBlocked } from './blocklist.js';
import { mergeLogin } from '../ui/loginCore.js';
import { mergeSafehouse } from './town/safehouseCore.js';
import { mergeFarmStash } from './town/farmStashCore.js';
import { mergeDone } from './coop/storyCore.js';
import { mergeCosEq } from '../game/cosItems.js';
import { mergeRank } from '../ui/rankCore.js';
import { mergeSP } from '../game/meta/passCore.js'; // AQG-META Season Pass
const UNION = ['owned', 'outfits', 'cosmetics', 'armors', 'pages', 'items', 'bags', 'passClaimed']; // AQG-SP: claimed Survivor Pass tiers never un-claim
const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);
const clone = o => (o == null ? o : JSON.parse(JSON.stringify(o)));
export function mergeSave(newer, older) {
  if (!older || typeof older !== 'object') return clone(newer); if (!newer || typeof newer !== 'object') return clone(older);
  const m = clone(newer);
  for (const k of ['maxCh', 'kills', 'passXp']) if (num(older[k]) > num(m[k])) m[k] = older[k]; // AQG-SP: Survivor Pass XP only goes up
  if (num(older.level) > num(m.level) || (num(older.level) === num(m.level) && num(older.xp) > num(m.xp))) { m.level = older.level; m.xp = older.xp; }
  if (older.rank || m.rank) m.rank = mergeRank(m.rank, older.rank); // AQG-127 career XP / paid rank level only ever go up
  for (const k of ['done', 'done2', 'played', 'welcomePackClaimed']) if (older[k] === true) m[k] = true;
  // Keep the furthest story position and the larger wallet. A reinstall's empty "newer"
  // save must not rewind chapter, checkpoint, or cash.
  if (num(older.cash) > num(m.cash)) m.cash = older.cash;
  if (num(older.ch) > num(m.ch || 1)) m.ch = older.ch;
  if (num(older.step) > num(m.step)) { m.step = older.step; if (older.ch != null) m.ch = older.ch; }
  const ock = older.ck, nck = m.ck;
  if (ock && typeof ock === 'object') {
    const os = num(ock.step != null ? ock.step : older.step);
    const ns = (nck && typeof nck === 'object') ? num(nck.step != null ? nck.step : m.step) : -1;
    if (!nck || os > ns) m.ck = clone(ock);
  }
  { const r = mergeCosEq(newer, older); if (r.eq) { m.cosEq = clone(r.eq); if (r.at) m.cosEqAt = r.at; } } // AQG-121 Cosmetics Shop: the most recent equip wins (owned items ride in the 'cosmetics' union below)
  for (const k of UNION) if (Array.isArray(older[k]) || Array.isArray(m[k])) m[k] = [...new Set([...(Array.isArray(m[k]) ? m[k] : []), ...(Array.isArray(older[k]) ? older[k] : [])])];
  // Owned bag tiers union above; keep the higher carry-capacity as the active bagTier. Style/colour stay on the newer copy.
  { const cap = { daypack: 40, hiking: 64, tactical: 100, hauler: 160, endless: 9000 }; if ((cap[older.bagTier] || 0) > (cap[m.bagTier] || 0)) m.bagTier = older.bagTier; }
  if (older.up && typeof older.up === 'object') { m.up = m.up && typeof m.up === 'object' ? m.up : {};
    for (const w of Object.keys(older.up)) { const o = older.up[w]; if (!o || typeof o !== 'object') continue; const n = m.up[w] = (m.up[w] && typeof m.up[w] === 'object') ? m.up[w] : {};
      for (const s of Object.keys(o)) if (num(o[s]) > num(n[s])) n[s] = o[s]; } }
  // v1.9.86 chapter star ratings: keep the better result per chapter from either copy (more stars, then faster time)
  if (older.stars && typeof older.stars === 'object') { m.stars = m.stars && typeof m.stars === 'object' ? m.stars : {};
    for (const c of Object.keys(older.stars)) { const o = older.stars[c], n = m.stars[c]; if (o && typeof o === 'object' && (!n || num(o.s) > num(n.s) || (num(o.s) === num(n.s) && num(o.t) > 0 && (!num(n.t) || num(o.t) < num(n.t))))) m.stars[c] = clone(o); } }
  return m;
}
/** Merge two cloud payloads ({ save, sel, settings, survBest, stats, chars, at }). `at` = ms timestamp of the last local change. */
export function mergePayload(local, cloud) {
  if (!cloud || typeof cloud !== 'object' || !cloud.save) return clone(local); if (!local || typeof local !== 'object' || !local.save) return clone(cloud);
  const localNewer = num(local.at) >= num(cloud.at); const N = localNewer ? local : cloud, O = localNewer ? cloud : local;
  const m = Object.assign({}, clone(O), clone(N));
  m.save = mergeSave(N.save, O.save); m.survBest = Math.max(num(local.survBest), num(cloud.survBest));
  m.settings = N.settings || O.settings || null; m.sel = N.sel || O.sel || null; m.at = Math.max(num(local.at), num(cloud.at));
  for (const k of ['keemLook', 'look', 'rewards', 'dailies', 'town', 'chars']) if (m[k] == null && O[k] != null) m[k] = clone(O[k]);
  { const a = local.town && local.town.safehouse, b = cloud.town && cloud.town.safehouse; if (a || b) { m.town = Object.assign({}, m.town || {}); m.town.safehouse = mergeSafehouse(a, b); if (m.town.safehouse && m.town.safehouse.id) m.town.safe = m.town.safehouse.id; } } // AQG-89: the safehouse changed most recently wins (own 'at' stamp), never the chest twice
  { const a = local.town && local.town.storyDone, b = cloud.town && cloud.town.storyDone; if (a || b) { m.town = Object.assign({}, m.town || {}); m.town.storyDone = mergeDone(a, b); } } // AQG-97: finished story missions only ever add up
  { const a = local.town && local.town.farmChest, b = cloud.town && cloud.town.farmChest; if (a || b) { m.town = Object.assign({}, m.town || {}); m.town.farmChest = mergeFarmStash(a, b); } } // AQG-113: the Farm Storage Chest changed most recently wins (own 'at' stamp)
  if (local.login || cloud.login) m.login = mergeLogin(local.login, cloud.login); // AQG-106: Daily Login claims never undone
  if (local.pass || cloud.pass) m.pass = mergePass(local.pass, cloud.pass); // AQG-SP Survivor Pass: XP only goes up, a claimed tier stays claimed
  if (local.blocked || cloud.blocked) m.blocked = mergeBlocked(local.blocked, cloud.blocked); // AQG voice: newest block / unblock wins
  if (local.weekly || cloud.weekly) m.weekly = mergeWeekly(local.weekly, cloud.weekly); // v1.9.164: a claimed weekly challenge stays claimed on every device
  if (local.spass || cloud.spass) m.spass = mergeSP(local.spass, cloud.spass); // AQG-META: later season wins; same season XP only goes up, claims + owned items never undone
  if (local.ach || cloud.ach) m.ach = mergeAch(local.ach, cloud.ach); // AQG-139: a claimed trophy stays claimed on every device (pays once per account)
  return m;
}
