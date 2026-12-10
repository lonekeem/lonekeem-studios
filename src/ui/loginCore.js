// AQG-106 Daily Login Rewards — pure logic (no DOM). Lone Keem Studios.
// A 7-day calendar. One claim per LOCAL calendar day. Claim the next local day to keep the streak; miss a whole day and it starts again at Day 1.
// Clock cheating is limited, not impossible (everything is offline): a claim needs a NEW local date after the last claim, the app remembers the latest time it ever saw
// ("hw", merged by max in the cloud save), and setting the clock back below it locks claiming until real time catches up. Pushing the clock forward only pulls claims
// earlier: it can never give more claims over time, because the lock then waits for real time to arrive at that date.
export const LOGIN_KEY = 'atq.login.v1';
export const SLACK_MS = 5 * 60 * 1000;        // a few minutes of clock drift / auto-time correction is fine
export const MAX_LOCK_MS = 45 * 86400 * 1000; // a clock that was absurdly far ahead is treated as a glitch (lock gives up) so nobody is locked out for years

/** Day 1..7. cash / ammo (light = 9mm, shell, rifle) / meds (first-aid kits). Day 7 also unlocks a cosmetic the first time, then pays bigger cash on later weeks. */
export const REWARDS = [
  { day: 1, cash: 100, ammo: { light: 30 }, meds: 0 },
  { day: 2, cash: 150, ammo: {}, meds: 1 },
  { day: 3, cash: 200, ammo: { light: 30, shell: 12 }, meds: 0 },
  { day: 4, cash: 250, ammo: { rifle: 30 }, meds: 1 },
  { day: 5, cash: 300, ammo: { light: 60, shell: 12 }, meds: 0 },
  { day: 6, cash: 400, ammo: { rifle: 40 }, meds: 2 },
  { day: 7, cash: 500, ammo: { light: 60, shell: 12, rifle: 40 }, meds: 2, cosmetic: true, repeatCash: 1000 },
];
export const COSMETIC_IDS = ['skin_week7', 'badge_week7']; // rewardsCatalog.js: unlocked by the loginWeeks stat

const pad = n => String(n).padStart(2, '0');
/** local calendar date, e.g. "2026-12-10" */
export const dayKey = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
export function nextDay(key) { const [y, m, d] = String(key).split('-').map(Number); return dayKey(new Date(y, (m || 1) - 1, (d || 1) + 1, 12).getTime()); }
/** ms until the next local midnight */
export function msToMidnight(t = Date.now()) { const d = new Date(t); return Math.max(0, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - t); }

export const fresh = () => ({ v: 1, last: null, streak: 0, lastAt: 0, hw: 0, wk: 0, total: 0 });
export function norm(s) {
  const o = fresh(); if (!s || typeof s !== 'object') return o;
  if (typeof s.last === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.last)) o.last = s.last;
  for (const k of ['streak', 'lastAt', 'hw', 'wk', 'total']) { const n = +s[k]; o[k] = isFinite(n) && n > 0 ? Math.floor(n) : 0; }
  if (!o.last) { o.streak = 0; } return o;
}
/** remember the latest wall-clock time ever seen */
export function note(st, now = Date.now()) { const s = norm(st); if (now > s.hw && !isLocked(s, now)) s.hw = now; return s; }
export function isLocked(st, now = Date.now()) { const s = norm(st); const ahead = s.hw - now; return ahead > SLACK_MS && ahead <= MAX_LOCK_MS; }

/**
 * What can the player do right now?
 *  { kind:'ready', day, streak, broke }  claim Day `day` (streak = days already in the row, broke = a missed day just reset it)
 *  { kind:'claimed', day, streak, next }  already claimed today (day = the day just claimed; next = ms until tomorrow's claim)
 *  { kind:'clock', until }                device clock set back: claiming waits until real time reaches `until`
 */
export function status(st, now = Date.now()) {
  const s = norm(st);
  if (isLocked(s, now)) return { kind: 'clock', until: s.hw, streak: s.streak, day: s.streak ? ((s.streak - 1) % 7) + 1 : 0 };
  const today = dayKey(now);
  if (s.last && today <= s.last) return { kind: 'claimed', day: ((s.streak - 1) % 7) + 1, streak: s.streak, next: msToMidnight(now) };
  const cont = !!s.last && today === nextDay(s.last);
  const have = cont ? s.streak : 0;
  return { kind: 'ready', day: (have % 7) + 1, streak: have, broke: !!s.last && !cont && s.streak > 0 };
}
/** how many of the 7 calendar cells are ticked (for drawing the popup) */
export function ticked(stat) { if (stat.kind === 'ready') return stat.streak % 7; return stat.streak ? (((stat.streak - 1) % 7) + 1) : 0; }

/** Apply a claim. Returns { state, day, reward, weekDone } or null when nothing can be claimed. `reward.cash` already reflects first-week vs repeat Day 7. */
export function claim(st, now = Date.now()) {
  const s0 = norm(st); const stat = status(s0, now); if (stat.kind !== 'ready') return null;
  const s = Object.assign({}, s0); s.streak = stat.streak + 1; s.last = dayKey(now); s.lastAt = now; s.hw = Math.max(s.hw, now); s.total++;
  const base = REWARDS[stat.day - 1]; const weekDone = stat.day === 7; const repeat = weekDone && s0.wk > 0;
  const reward = { day: stat.day, cash: repeat && base.repeatCash ? base.repeatCash : base.cash, ammo: Object.assign({}, base.ammo), meds: base.meds | 0, cosmetic: !!(weekDone && !repeat && base.cosmetic) };
  if (weekDone) s.wk++;
  return { state: s, day: stat.day, reward, weekDone };
}
/** Safe merge of this device + cloud copy: the later claim wins; the clock high-water mark and the counters only go up (a cloud restore can never undo a claim or the clock lock). */
export function mergeLogin(a, b) {
  const ok = s => s && typeof s === 'object' && (s.last == null || typeof s.last === 'string');
  if (!ok(a)) return ok(b) ? norm(b) : null; if (!ok(b)) return norm(a);
  const x = norm(a), y = norm(b); let win = x;
  if ((y.last || '') > (x.last || '')) win = y; else if (y.last === x.last && (y.streak > x.streak || (y.streak === x.streak && y.lastAt > x.lastAt))) win = y;
  const m = Object.assign({}, win); m.hw = Math.max(x.hw, y.hw); m.wk = Math.max(x.wk, y.wk); m.total = Math.max(x.total, y.total); m.lastAt = Math.max(x.lastAt, y.lastAt); return m;
}
