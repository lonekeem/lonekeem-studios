// v1.9.163 Weekly Challenges — pure logic (no DOM): week key, rotation, units, merge.
// The week runs Monday 00:00 → Sunday 23:59 America/New_York, so every player sees the same set at the same time.
export const MILE = 1609.344; // metres (the town map is in metres)
export const FOOT = 0.3048;
export const WEEK_N = 6;

// group = only one challenge of each group per week. src = which modes feed it (for the panel hint).
export const POOL = [
  { id: 'kills100', g: 'kills', type: 'kills', need: 100, reward: 500, label: 'Put down 100 zombies', src: 'Any mode' },
  { id: 'kills150', g: 'kills', type: 'kills', need: 150, reward: 700, label: 'Put down 150 zombies', src: 'Any mode' },
  { id: 'head30', g: 'head', type: 'headshots', need: 30, reward: 450, label: 'Land 30 headshots', src: 'Any mode' },
  { id: 'head50', g: 'head', type: 'headshots', need: 50, reward: 650, label: 'Land 50 headshots', src: 'Any mode' },
  { id: 'drive5', g: 'drive', type: 'drive', need: 5 * MILE, reward: 400, label: 'Drive 5 miles', src: 'Quiet Falls', dist: 1 },
  { id: 'drive10', g: 'drive', type: 'drive', need: 10 * MILE, reward: 650, label: 'Drive 10 miles', src: 'Quiet Falls', dist: 1 },
  { id: 'clean2', g: 'clean', type: 'cleanDrive', need: 2 * MILE, reward: 500, label: 'Drive 2 miles without a scratch', src: 'One trip · no crashes, no damage', dist: 1 },
  { id: 'clean5', g: 'clean', type: 'cleanDrive', need: 5 * MILE, reward: 1000, label: 'Drive 5 miles without a scratch', src: 'One trip · no crashes, no damage', dist: 1 },
  { id: 'miss3', g: 'mission', type: 'missions', need: 3, reward: 600, label: 'Finish 3 missions', src: 'Co-op or story missions' },
  { id: 'isle2', g: 'mission', type: 'islandMissions', need: 2, reward: 700, label: 'Finish 2 island missions', src: 'Heron, Otter, Gull or Cinder' },
  { id: 'night1', g: 'night', type: 'nights', need: 1, reward: 400, label: 'Survive a night', src: 'Dusk to sunrise, no deaths · Quiet Falls or Survival' },
  { id: 'night2', g: 'night', type: 'nights', need: 2, reward: 650, label: 'Survive 2 nights', src: 'Dusk to sunrise, no deaths · Quiet Falls or Survival' },
  { id: 'isles3', g: 'isles', type: 'islands', need: 3, reward: 350, label: 'Set foot on 3 islands', src: 'Quiet Falls' },
  { id: 'isles4', g: 'isles', type: 'islands', need: 4, reward: 500, label: 'Set foot on all 4 islands', src: 'Quiet Falls' },
  { id: 'dance3', g: 'dance', type: 'dancesOnline', need: 3, reward: 250, label: 'Do 3 dances online', src: 'Dance wheel · online town' },
  { id: 'dance6', g: 'dance', type: 'dancesOnline', need: 6, reward: 400, label: 'Do 6 dances or emotes online', src: 'Dance wheel · online town' },
  { id: 'wave10', g: 'wave', type: 'wave', need: 10, reward: 600, label: 'Reach wave 10 in Survival', src: 'Survival' },
  { id: 'loot25', g: 'loot', type: 'loot', need: 25, reward: 350, label: 'Search 25 cars, crates or cabinets', src: 'Quiet Falls' },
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
  if (a.week !== b.week) return JSON.parse(JSON.stringify(a.week > b.week ? a : b));
  const m = JSON.parse(JSON.stringify(a));
  for (const it of m.items) {
    const o = b.items.find(x => x && x.id === it.id); if (!o) continue;
    it.have = Math.max(+it.have || 0, +o.have || 0); it.done = !!(it.done || o.done); it.claimed = !!(it.claimed || o.claimed);
  }
  m.isles = Object.assign({}, b.isles || {}, a.isles || {});
  m.at = Math.max(+a.at || 0, +b.at || 0);
  return m;
}
