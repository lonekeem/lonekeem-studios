// v1.9.164 Weekly Challenges — pure logic (no DOM): week key, rotation, units, merge.
// The week runs Monday 00:00 → Sunday 23:59 America/New_York, so every player sees the same set at the same time.
import { SEASON_TITLES } from '../game/meta/passCore.js'; // AQG-META
export const MILE = 1609.344; // metres (the town map is in metres)
export const FOOT = 0.3048;
export const WEEK_N = 6;
export const CHAMP_NEED = 3, CHAMP_REWARD = 500; // AQG-118 Weekly Champion: finish 3 weekly challenges -> $500 + the Weekly Champion title

// group = only one challenge of each group per week. src = which modes feed it (for the panel hint).
export const POOL = [
  { id: 'kills100', name: 'Zombie Purge', g: 'kills', type: 'kills', need: 100, reward: 500, label: 'Put down 100 zombies', src: 'Any mode' },
  { id: 'kills150', name: 'Zombie Slayer', g: 'kills', type: 'kills', need: 150, reward: 700, label: 'Put down 150 zombies', src: 'Any mode' },
  { id: 'head30', name: 'Headhunter Pro', g: 'head', type: 'headshots', need: 30, reward: 450, label: 'Land 30 headshots', src: 'Any mode' },
  { id: 'head50', name: 'Deadeye Marksman', g: 'head', type: 'headshots', need: 50, reward: 650, label: 'Land 50 headshots', src: 'Any mode' },
  { id: 'drive5', name: 'Road Trip', g: 'drive', type: 'drive', need: 5 * MILE, reward: 400, label: 'Drive 5 miles', src: 'Quiet Falls', dist: 1 },
  { id: 'drive10', name: 'Long Haul', g: 'drive', type: 'drive', need: 10 * MILE, reward: 650, label: 'Drive 10 miles', src: 'Quiet Falls', dist: 1 },
  { id: 'clean2', name: 'Smooth Driver', g: 'clean', type: 'cleanDrive', need: 2 * MILE, reward: 500, label: 'Drive 2 miles without a scratch', src: 'One trip · no crashes, no damage', dist: 1 },
  { id: 'clean5', name: 'Careful Driver', g: 'clean', type: 'cleanDrive', need: 5 * MILE, reward: 1000, label: 'Drive 5 miles without a scratch', src: 'One trip · no crashes, no damage', dist: 1 },
  { id: 'miss3', name: 'Mission Runner', g: 'mission', type: 'missions', need: 3, reward: 600, label: 'Finish 3 missions', src: 'Co-op or story missions' },
  { id: 'isle2', name: 'Island Missions', g: 'mission', type: 'islandMissions', need: 2, reward: 700, label: 'Finish 2 island missions', src: 'Heron, Otter, Gull or Cinder' },
  { id: 'night1', name: 'Night Watch', g: 'night', type: 'nights', need: 1, reward: 400, label: 'Survive a night', src: 'Dusk to sunrise, no deaths · Quiet Falls or Survival' },
  { id: 'night2', name: 'Two-Night Stand', g: 'night', type: 'nights', need: 2, reward: 650, label: 'Survive 2 nights', src: 'Dusk to sunrise, no deaths · Quiet Falls or Survival' },
  { id: 'isles3', name: 'Island Hopper', g: 'isles', type: 'islands', need: 3, reward: 350, label: 'Set foot on 3 islands', src: 'Quiet Falls' },
  { id: 'isles4', name: 'Island Explorer', g: 'isles', type: 'islands', need: 4, reward: 500, label: 'Set foot on all 4 islands', src: 'Quiet Falls' },
  { id: 'dance3', name: 'Dance Floor', g: 'dance', type: 'dancesOnline', need: 3, reward: 250, label: 'Do 3 dances online', src: 'Dance wheel · online town' },
  { id: 'dance6', name: 'Show Off', g: 'dance', type: 'dancesOnline', need: 6, reward: 400, label: 'Do 6 dances or emotes online', src: 'Dance wheel · online town' },
  { id: 'wave10', name: 'Wave Runner', g: 'wave', type: 'wave', need: 10, reward: 600, label: 'Reach wave 10 in Survival', src: 'Survival' },
  { id: 'loot25', name: 'Town Scavenger', g: 'loot', type: 'loot', need: 25, reward: 350, label: 'Search 25 cars, crates or cabinets', src: 'Quiet Falls' },
  // AQG-118: lighter weekly goals so a few short sessions are enough
  { id: 'kills30', name: 'Zombie Sweeper', g: 'kills', type: 'kills', need: 30, reward: 250, label: 'Take out 30 zombies', src: 'Any mode' },
  { id: 'kills60', name: 'Zombie Hunter', g: 'kills', type: 'kills', need: 60, reward: 350, label: 'Take out 60 zombies', src: 'Any mode' },
  { id: 'head10', name: 'Headhunter', g: 'head', type: 'headshots', need: 10, reward: 250, label: 'Land 10 headshots', src: 'Any mode' },
  { id: 'head20', name: 'Sharpshooter', g: 'head', type: 'headshots', need: 20, reward: 350, label: 'Land 20 headshots', src: 'Any mode' },
  { id: 'townrun', name: 'Town Runner', g: 'town', type: 'townRun', need: 1, reward: 300, label: 'Finish 3 town jobs or loot 5 containers', src: 'Quiet Falls · jobs or searches', jobs: 3, loot: 5 },
  { id: 'nightstay', name: 'Night Survivor', g: 'stay', type: 'nightStay', need: 1, reward: 300, label: 'Survive 2 nights or play 10 minutes in Quiet Falls', src: 'Quiet Falls', nights: 2, secs: 600 },
];

function nyParts(d) {
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short', hourCycle: 'h23' });
    const o = {}; for (const p of f.formatToParts(d)) o[p.type] = p.value;
    const wd = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[o.weekday] || 1;
    return { y: +o.year, m: +o.month, d: +o.day, h: (+o.hour) % 24, mi: +o.minute, s: +o.second, wd };
  } catch (e) { // very old WebView without time zones: fall back to UTC-5
    const t = new Date(d.getTime() - 5 * 3600e3);
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes(), s: t.getUTCSeconds(), wd: t.getUTCDay() || 7 };
  }
}
/** ISO week key of the New York calendar date, e.g. "2026-W49". */
export function weekKey(d = new Date()) {
  const p = nyParts(d);
  const t = new Date(Date.UTC(p.y, p.m - 1, p.d));
  t.setUTCDate(t.getUTCDate() + 4 - p.wd); // Thursday of this ISO week decides the year
  const y = t.getUTCFullYear();
  const wk = Math.ceil(((t - Date.UTC(y, 0, 1)) / 86400e3 + 1) / 7);
  return y + '-W' + String(wk).padStart(2, '0');
}
/** ms until next Monday 00:00 New York time. */
export function msToReset(d = new Date()) {
  const p = nyParts(d);
  const left = (8 - p.wd) * 86400 - (p.h * 3600 + p.mi * 60 + p.s);
  return Math.max(0, left * 1000);
}
export function resetText(d = new Date()) {
  const s = Math.floor(msToReset(d) / 1000), dd = Math.floor(s / 86400), hh = Math.floor((s % 86400) / 3600), mm = Math.floor((s % 3600) / 60);
  return 'New set in ' + (dd ? dd + 'd ' + hh + 'h' : hh ? hh + 'h ' + mm + 'm' : Math.max(1, mm) + 'm') + ' · Mondays 12:00 AM ET';
}

function rng(seed) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
/** The same 6 challenges for everyone in a given week (one per group). */
export function pickWeek(week) {
  const r = rng('atq-weekly-' + week);
  const order = POOL.map((p, i) => [r(), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const used = new Set(['kills']), kv = POOL.filter(p => p.g === 'kills'); // a zombie-kill challenge every week
  const out = [{ id: kv[Math.floor(r() * kv.length)].id, have: 0, done: false, claimed: false }];
  for (const i of order) { const p = POOL[i]; if (used.has(p.g)) continue; used.add(p.g); out.push({ id: p.id, have: 0, done: false, claimed: false }); if (out.length === WEEK_N) break; }
  return out;
}
export const defOf = id => POOL.find(p => p.id === id) || null;

/** Pretty amounts: distances in miles (feet under 0.1 mi). */
export function fmtAmt(def, v) {
  if (def && def.dist) { const mi = v / MILE; if (mi < 0.1 && v > 0) return Math.round(v / FOOT) + ' ft'; return (mi >= 10 ? mi.toFixed(0) : mi.toFixed(1)) + ' mi'; }
  return String(Math.floor(v));
}
export function fmtProg(def, it) {
  if (def && def.dist) { const need = def.need / MILE; return fmtAmt(def, Math.min(it.have, def.need)) + ' / ' + (need % 1 ? need.toFixed(1) : need) + ' mi'; }
  return Math.min(it.have | 0, def.need) + ' / ' + def.need;
}

export function freshState(week) { return { v: 1, week, items: pickWeek(week), isles: {}, at: Date.now() }; }
/** Safe merge of two weekly states (this device + cloud): newest week wins; within a week progress only goes up and a claim is never undone. */
export function mergeWeekly(a, b) {
  const ok = s => s && typeof s === 'object' && typeof s.week === 'string' && Array.isArray(s.items);
  if (!ok(a)) return ok(b) ? JSON.parse(JSON.stringify(b)) : null;
  if (!ok(b)) return JSON.parse(JSON.stringify(a));
  if (a.week !== b.week) { const w = JSON.parse(JSON.stringify(a.week > b.week ? a : b)); const pt = mergeTitles(a.pt, b.pt); if (pt) w.pt = pt; else delete w.pt; return w; }
  const m = JSON.parse(JSON.stringify(a));
  for (const it of m.items) {
    const o = b.items.find(x => x && x.id === it.id); if (!o) continue;
    it.have = Math.max(+it.have || 0, +o.have || 0); it.done = !!(it.done || o.done); it.claimed = !!(it.claimed || o.claimed);
  }
  m.isles = Object.assign({}, b.isles || {}, a.isles || {});
  m.at = Math.max(+a.at || 0, +b.at || 0);
  if (a.jobs || b.jobs) { m.jobs = {}; for (const k of new Set([...Object.keys(a.jobs || {}), ...Object.keys(b.jobs || {})])) m.jobs[k] = 1; } // AQG-118 town jobs done this week
  if (a.champ || b.champ) m.champ = { claimed: !!((a.champ && a.champ.claimed) || (b.champ && b.champ.claimed)) };
  const pt = mergeTitles(a.pt, b.pt); if (pt) m.pt = pt;
  return m;
}

// ---------- AQG-118: Weekly Champion + player titles (pure) ----------
export const TITLES = [
  { id: 'quiet_survivor', name: 'Quiet Survivor', how: 'Yours from the start', start: true },
  { id: 'deadshot', name: 'Deadshot', how: 'Land 10 headshots', stat: 'headshots', need: 10 },
  { id: 'night_hunter', name: 'Night Hunter', how: 'Survive 2 nights', stat: 'nights', need: 2 },
  { id: 'town_legend', name: 'Town Legend', how: 'Finish 3 town jobs or search 15 containers', any: [['jobs', 3], ['loot', 15]] },
  { id: 'farm_protector', name: 'Farm Protector', how: 'Put down 10 zombies at Keem Family Farm', stat: 'farmKills', need: 10 },
  { id: 'weekly_champion', name: 'Weekly Champion', how: 'Claim the Weekly Champion bonus (finish 3 challenges in one week)', champ: true },
  { id: 'day_one', name: 'Day One Survivor', how: 'Claim the New Player Starter Pack (AQG-120)', welcome: true }, // unlocked by ui/welcomePack.js (grantTitle), never by stats
  { id: 'boss_slayer', name: 'Boss Slayer', how: 'Hit a World Boss in Quiet Falls before it goes down', boss: true, rare: true }, // AQG-142: unlocked by mp/town/worldboss.js (grantTitle), never by stats
  // AQG-SP Survivor Pass gold titles: unlocked only by claiming that pass tier (ui/survivorPass.js grantTitle), never by stats
  { id: 'pass_pioneer', name: 'Pass Pioneer', how: 'Claim Survivor Pass Tier 4', pass: 4 },
  { id: 'zombie_reaper', name: 'Zombie Reaper', how: 'Claim Survivor Pass Tier 8', pass: 8 },
  { id: 'quiet_veteran', name: 'Quiet Veteran', how: 'Claim Survivor Pass Tier 10', pass: 10 },
  { id: 'night_raider', name: 'Night Raider', how: 'Claim Survivor Pass Tier 13', pass: 13 },
  { id: 'undead_hunter', name: 'Undead Hunter', how: 'Claim Survivor Pass Tier 15', pass: 15 },
  { id: 'pass_elite', name: 'Pass Elite', how: 'Claim Survivor Pass Tier 19', pass: 19 },
  { id: 'season_legend', name: 'Season Legend', how: 'Claim Survivor Pass Tier 20', pass: 20 },
  { id: 'ffa_ace', name: 'Free-for-all Ace', how: 'Win 5 Free-for-all matches', ffa: true, need: 5 },
];
TITLES.push(...SEASON_TITLES); // AQG-META Season Pass titles (granted only by claiming that tier)
export const TITLE_BY_ID = Object.fromEntries(TITLES.map(t => [t.id, t]));
/** Display name for a title id ('' when none / unknown). Sanitised, max 20 chars, so remote data can never inject markup. */
export function titleName(id) { const t = id && TITLE_BY_ID[String(id)]; return t ? t.name : ''; }
export function freshTitles() { return { unlocked: ['quiet_survivor'], equipped: 'quiet_survivor', life: {}, champs: 0, eqAt: 0 }; }
/** Fill in a titles block and unlock anything the lifetime stats now qualify for. Returns newly unlocked ids. */
export function syncTitles(pt) {
  const t = pt && typeof pt === 'object' ? pt : freshTitles();
  t.unlocked = Array.isArray(t.unlocked) ? t.unlocked.filter(id => TITLE_BY_ID[id]) : [];
  if (!t.unlocked.includes('quiet_survivor')) t.unlocked.unshift('quiet_survivor');
  t.life = t.life && typeof t.life === 'object' ? t.life : {};
  const got = [];
  for (const d of TITLES) {
    if (t.unlocked.includes(d.id)) continue;
    let ok = false;
    if (d.stat) ok = (+t.life[d.stat] || 0) >= d.need;
    else if (d.any) ok = d.any.some(([k, n]) => (+t.life[k] || 0) >= n);
    else if (d.champ) ok = (+t.champs || 0) >= 1;
    if (ok) { t.unlocked.push(d.id); got.push(d.id); }
  }
  if (t.equipped && !t.unlocked.includes(t.equipped)) t.equipped = 'quiet_survivor';
  if (t.equipped === undefined) t.equipped = 'quiet_survivor';
  return { pt: t, got };
}
/** Title progress text for the Titles tab. */
export function titleProg(d, pt) {
  const L = (pt && pt.life) || {};
  if (d.start) return 'Unlocked';
  if (d.stat) return Math.min(+L[d.stat] || 0, d.need) + ' / ' + d.need;
  if (d.any) return d.any.map(([k, n]) => Math.min(+L[k] || 0, n) + ' / ' + n + (k === 'jobs' ? ' jobs' : ' searches')).join(' · ');
  if (d.champ) return (+(pt && pt.champs) || 0) >= 1 ? 'Unlocked' : 'Not yet';
  if (d.welcome) return 'Claim the Starter Pack';
  if (d.boss) return 'Hit a World Boss before it falls';
  if (d.pass) return 'Survivor Pass Tier ' + d.pass;
  if (d.ffa) return 'Win ' + d.need + ' Free-for-all matches';
  return '';
}
export function mergeTitles(a, b) {
  if (!a && !b) return null;
  const A = a && typeof a === 'object' ? a : freshTitles(), B = b && typeof b === 'object' ? b : freshTitles();
  const m = { unlocked: [...new Set([...(A.unlocked || []), ...(B.unlocked || [])])], life: {}, champs: Math.max(+A.champs || 0, +B.champs || 0) };
  for (const k of new Set([...Object.keys(A.life || {}), ...Object.keys(B.life || {})])) m.life[k] = Math.max(+(A.life || {})[k] || 0, +(B.life || {})[k] || 0);
  const aNewer = (+A.eqAt || 0) >= (+B.eqAt || 0);
  const pick = aNewer ? A : B, other = aNewer ? B : A;
  m.equipped = pick.equipped !== undefined ? pick.equipped : (other.equipped !== undefined ? other.equipped : 'quiet_survivor'); // null = "no title" is a real choice
  m.eqAt = Math.max(+A.eqAt || 0, +B.eqAt || 0);
  return syncTitles(m).pt;
}
