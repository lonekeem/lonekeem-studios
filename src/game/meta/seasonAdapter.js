// AQG-META Season adapter (Lone Keem Studios): which season is it right now?
// Uses the shared seasons module (src/game/seasons.js -> getActiveSeason(date)) when it exists, else a simple local-date fallback.
// import.meta.glob keeps this file building whether or not seasons.js has been merged yet (a missing file just gives {}).
// Direct import.meta.glob so Vite can swap it in. Node (the logic test) has no glob: the catch leaves the local-date fallback.
let MODS = {};
try { MODS = import.meta.glob('../seasons.js', { eager: true }); } catch (e) { MODS = {}; }
const SEASONS_MOD = Object.values(MODS)[0] || null;

/** Season themes the pass knows how to dress (colors, patterns, titles, badge). */
export const THEMES = ['winter', 'spring', 'summer', 'fall'];
const NAMES = { winter: 'Winter Season', spring: 'Spring Season', summer: 'Summer Season', fall: 'Fall Season' };
const ICONS = { winter: '❄️', spring: '🌸', summer: '☀️', fall: '🍂' };
const pad = n => String(n).padStart(2, '0');
const ALIAS = { autumn: 'fall', halloween: 'fall', harvest: 'fall', thanksgiving: 'fall', christmas: 'winter', holiday: 'winter', holidays: 'winter', xmas: 'winter', newyear: 'winter', snow: 'winter', valentine: 'winter', valentines: 'winter', easter: 'spring', bloom: 'spring', beach: 'summer', july4: 'summer', independence: 'summer' };

/** Fallback: meteorological seasons in LOCAL time. Winter = Dec-Feb (the year it starts in December), Spring = Mar-May, Summer = Jun-Aug, Fall = Sep-Nov. */
export function localSeason(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date); const m = d.getMonth(); let y = d.getFullYear();
  let key, sm;
  if (m === 11 || m <= 1) { key = 'winter'; sm = 11; if (m <= 1) y -= 1; } else if (m <= 4) { key = 'spring'; sm = 2; } else if (m <= 7) { key = 'summer'; sm = 5; } else { key = 'fall'; sm = 8; }
  const start = new Date(y, sm, 1), end = new Date(y, sm + 3, 1);
  return { id: y + '-' + pad(sm + 1) + '-' + key, key, theme: key, name: NAMES[key], icon: ICONS[key], start: start.getTime(), end: end.getTime(), src: 'local' };
}
function toTime(v) { if (v == null) return NaN; if (v instanceof Date) return v.getTime(); if (typeof v === 'number') return v; const t = Date.parse(v); return isFinite(t) ? t : NaN; }
/** Normalise whatever getActiveSeason returns (object or string) into { id, key, theme, name, icon, start, end }. id sorts by time ("YYYY-MM-key"). */
export function normSeason(s, date = new Date()) {
  const fb = localSeason(date); if (!s) return fb;
  const o = typeof s === 'string' ? { id: s } : s; if (typeof o !== 'object') return fb;
  const rawKey = String(o.key || o.id || o.theme || o.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  let theme = THEMES.find(k => rawKey.startsWith(k)) || ALIAS[Object.keys(ALIAS).find(k => rawKey.startsWith(k))] || fb.theme;
  const st = toTime(o.start != null ? o.start : o.startDate != null ? o.startDate : o.from);
  const en = toTime(o.end != null ? o.end : o.endDate != null ? o.endDate : o.to);
  const start = isFinite(st) ? st : fb.start; const end = isFinite(en) && en > start ? en : fb.end;
  const sd = new Date(start); const key = (rawKey || theme).slice(0, 24);
  return { id: sd.getFullYear() + '-' + pad(sd.getMonth() + 1) + '-' + key, key, theme, name: String(o.name || o.title || NAMES[theme]).slice(0, 32), icon: o.icon || o.emoji || ICONS[theme], start, end, src: 'seasons.js' };
}
/** The active season for a date (default now). Never throws. */
export function activeSeason(date = new Date()) {
  try { const f = SEASONS_MOD && SEASONS_MOD.getActiveSeason; if (typeof f === 'function') return normSeason(f(date), date); } catch (e) { /* fall back */ }
  return localSeason(date);
}
/** Extra seasonal cosmetics from the seasons module, if it offers any (optional, display only). */
export function seasonalCosmetics(season) {
  try { const f = SEASONS_MOD && SEASONS_MOD.getSeasonalCosmetics; if (typeof f === 'function') return f(season) || null; } catch (e) { /* none */ }
  return null;
}
export const hasSeasonsModule = () => !!(SEASONS_MOD && typeof SEASONS_MOD.getActiveSeason === 'function');
