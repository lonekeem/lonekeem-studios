// Weekend Survival Tournaments: pure helpers (no DOM, no network). Window: Friday 6:00 PM to Sunday 11:59 PM, America/New_York.
// The server (public.tn_submit / tn_top, supabase/migrations/20261213_weekend_tournaments.sql) decides the weekend on its own clock;
// this file only mirrors that window for the countdown, the badge and local tracking.
export const TN_TZ = 'America/New_York';
export const MILESTONE = 50; // weekend kills that unlock the trophy rewards even in a small lobby
export const TOP_N = 3; // finishing rank that unlocks them too
export const TROPHY_IDS = ['ws_champion', 'cj_champion', 'ch_crown'];

let FMT = null;
function parts(ms) {
  if (!FMT) FMT = new Intl.DateTimeFormat('en-US', { timeZone: TN_TZ, hourCycle: 'h23', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const o = {}; for (const p of FMT.formatToParts(new Date(ms))) o[p.type] = p.value;
  const dow = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[o.weekday];
  return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, dow };
}
/** epoch ms of a New York wall-clock time (handles daylight saving). */
export function nyToMs(y, mo, d, h = 0, mi = 0) {
  const want = Date.UTC(y, mo - 1, d, h, mi); let t = want;
  for (let i = 0; i < 3; i++) { const p = parts(t); const seen = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi); t += want - seen; }
  return t;
}
const ymd = (y, mo, d) => { const t = new Date(Date.UTC(y, mo - 1, d)); return t.toISOString().slice(0, 10); };
const addDays = (id, n) => { const t = new Date(id + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const msOfFri = (id, h) => { const [y, mo, d] = id.split('-').map(Number); return nyToMs(y, mo, d, h); };
export const weekEndMs = id => { const m = addDays(id, 3).split('-').map(Number); return nyToMs(m[0], m[1], m[2], 0, 0); }; // Monday 00:00 = Sunday 11:59:59 PM
export const weekStartMs = id => msOfFri(id, 18);

/** { live, week (Friday id while live, else the next one), last (current or most recent finished weekend), startMs, endMs } */
export function weekendAt(ms = Date.now()) {
  const p = parts(ms); const today = ymd(p.y, p.mo, p.d);
  let cur = null;
  if (p.dow === 5 && p.h >= 18) cur = today; else if (p.dow === 6) cur = addDays(today, -1); else if (p.dow === 0) cur = addDays(today, -2);
  if (cur) return { live: true, week: cur, last: cur, startMs: weekStartMs(cur), endMs: weekEndMs(cur) };
  const back = (p.dow - 5 + 7) % 7 || 7; // most recent Friday before today (a Friday before 6 PM points at last week)
  const last = addDays(today, -back); const next = addDays(last, 7);
  return { live: false, week: next, last, startMs: weekStartMs(next), endMs: weekEndMs(next) };
}

/** '13h 04m 09s' / '3d 7h 12m' */
export function fmtLeft(ms) {
  ms = Math.max(0, ms); const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  const p2 = n => String(n).padStart(2, '0');
  return d > 0 ? d + 'd ' + h + 'h ' + p2(m) + 'm' : h > 0 ? h + 'h ' + p2(m) + 'm ' + p2(x) + 's' : m + 'm ' + p2(x) + 's';
}
export function shortLeft(ms) { ms = Math.max(0, ms); const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d > 0 ? d + 'd ' + h + 'h' : h > 0 ? h + 'h ' + m + 'm' : Math.max(1, m) + 'm'; }

/** Local weekend stats. Kills / streak only count while a weekend is live; a new weekend starts from zero. */
export function freshStats(week) { return { week, kills: 0, streak: 0, best: 0, surv: 0, town: 0, deaths: 0 }; }
export function rollStats(st, ms = Date.now()) {
  const W = weekendAt(ms);
  if (!st || typeof st !== 'object') st = freshStats(W.live ? W.week : null);
  if (W.live && st.week !== W.week) { const prev = st.week && (st.kills | 0) > 0 ? st.week : null; st = freshStats(W.week); if (prev) st.prevWeek = prev; }
  return st;
}
export function addKill(st, mode, ms = Date.now()) {
  const W = weekendAt(ms); if (!W.live) return { st: rollStats(st, ms), counted: false };
  st = rollStats(st, ms); st.kills = (st.kills | 0) + 1; st.streak = (st.streak | 0) + 1; st.best = Math.max(st.best | 0, st.streak);
  if (mode === 'surv') st.surv = (st.surv | 0) + 1; else st.town = (st.town | 0) + 1;
  return { st, counted: true };
}
export function addDeath(st, ms = Date.now()) { st = rollStats(st, ms); if (weekendAt(ms).live) { st.streak = 0; st.deaths = (st.deaths | 0) + 1; } return st; }
export const milestoneHit = st => !!st && (st.kills | 0) >= MILESTONE;
