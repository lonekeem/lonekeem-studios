// Seasonal events: a different event for every season, switched on by the device's local date (no update needed).
// Data driven: add an event by adding ONE object to EVENTS (first match wins, so list special days before the broad ones).
//   id      unique key (also the ?season=NAME test override)
//   theme   the visual family the town / menu / arena decorators key on: winter | valentine | spring | summer | halloween | fall
//   from,to [month, day] inclusive. A range may wrap the new year (from after to), e.g. new year = [12,31] .. [1,6].
//   banner  small label on the main menu ("WINTER EVENT"); sub = second line
//   fx      menu / town particle kind: snow | confetti | hearts | petals | sparkle | fireflies | bats | leaves
//   pal     festive colours (css hex): used for particles, string lights, ribbons, cosmetics
//   snow    true = snow-covered ground tint in the town
//   fog     0..1 extra mist on the menu (Halloween)
// Nothing here needs three.js, so the title menu can import it without loading the 3D engine.

export const EVENTS = Object.freeze([
  { id: 'christmas',   theme: 'winter',    name: 'Christmas',          banner: 'WINTER EVENT',     sub: 'Christmas',           from: [12, 1],  to: [12, 30], fx: 'snow',     pal: ['#e53935', '#2e9a4b', '#ffd54a', '#ffffff'], snow: true,  accent: 'lights', icon: '\u2744' },
  { id: 'newyear',     theme: 'winter',    name: 'New Year',           banner: 'NEW YEAR EVENT',   sub: 'Happy New Year',      from: [12, 31], to: [1, 6],   fx: 'confetti', pal: ['#ffd54a', '#e8eef5', '#7fb4ff', '#ff6fae'], snow: true,  accent: 'stars',  icon: '\u2728' },
  { id: 'winter',      theme: 'winter',    name: 'Deep Winter',        banner: 'WINTER EVENT',     sub: 'Snow season',         from: [1, 7],   to: [1, 31],  fx: 'snow',     pal: ['#bfe3ff', '#ffffff', '#7fb4ff', '#dfefff'], snow: true,  accent: 'frost',  icon: '\u2744' },
  { id: 'valentine',   theme: 'valentine', name: "Valentine's",        banner: 'VALENTINE EVENT',  sub: "Valentine's Week",    from: [2, 1],   to: [2, 15],  fx: 'hearts',   pal: ['#ff4d79', '#ff9ec0', '#ffffff', '#c2185b'], snow: false, accent: 'hearts', icon: '\u2665' },
  { id: 'easter',      theme: 'spring',    name: 'Spring Bloom',       banner: 'SPRING EVENT',     sub: 'Easter egg season',   from: [3, 15],  to: [4, 30],  fx: 'petals',   pal: ['#ffb3d1', '#c9a7ff', '#fff3a0', '#9be7a8'], snow: false, accent: 'petals', icon: '\u2740' },
  { id: 'july4',       theme: 'summer',    name: 'Summer & July 4th',  banner: 'SUMMER EVENT',     sub: 'July 4th fireworks',  from: [6, 15],  to: [7, 10],  fx: 'sparkle',  pal: ['#e53935', '#ffffff', '#2f6fe0', '#ffd54a'], snow: false, accent: 'sun',    icon: '\u2605' },
  { id: 'summer',      theme: 'summer',    name: 'Summer',             banner: 'SUMMER EVENT',     sub: 'Long sunny days',     from: [7, 11],  to: [8, 31],  fx: 'fireflies',pal: ['#ffe066', '#ffb703', '#8ee06b', '#4cc9f0'], snow: false, accent: 'sun',    icon: '\u2600' },
  { id: 'halloween',   theme: 'halloween', name: 'Halloween',          banner: 'HALLOWEEN EVENT',  sub: 'Spooky season',       from: [10, 1],  to: [11, 1],  fx: 'bats',     pal: ['#ff7a1a', '#8e44ad', '#1b1b1b', '#b6ff4a'], snow: false, accent: 'bats',   icon: '\u{1F383}', fog: 0.6 },
  { id: 'thanksgiving',theme: 'fall',      name: 'Fall & Thanksgiving',banner: 'FALL EVENT',       sub: 'Thanksgiving harvest',from: [11, 2],  to: [11, 30], fx: 'leaves',   pal: ['#d9541e', '#f2a22c', '#a63d12', '#7a8f2a'], snow: false, accent: 'leaves', icon: '\u{1F342}' },
]);

export const NO_SEASON = Object.freeze({ id: 'none', theme: 'none', name: 'No event', banner: '', sub: '', from: null, to: null, fx: 'none', pal: Object.freeze([]), snow: false, accent: 'none', icon: '', active: false });

// url / test names that mean an event: every id, plus a few friendly aliases
const ALIASES = { xmas: 'christmas', winterevent: 'christmas', snow: 'winter', jan: 'winter', january: 'winter', newyears: 'newyear', ny: 'newyear', valentines: 'valentine', hearts: 'valentine', spring: 'easter', april: 'easter', fourth: 'july4', july: 'july4', '4th': 'july4', fall: 'thanksgiving', autumn: 'thanksgiving', harvest: 'thanksgiving', spooky: 'halloween', off: 'none', no: 'none', normal: 'none' };

const md = (m, d) => m * 100 + d;
function inRange(e, m, d) {
  const x = md(m, d), a = md(e.from[0], e.from[1]), b = md(e.to[0], e.to[1]);
  return a <= b ? (x >= a && x <= b) : (x >= a || x <= b);
}
const withActive = e => (e.active === undefined ? Object.assign({}, e, { active: true }) : e);
const CACHE = new Map(); // id -> frozen active record (same object every call, so === works for callers)
function rec(e) { let r = CACHE.get(e.id); if (!r) { r = Object.freeze(withActive(e)); CACHE.set(e.id, r); } return r; }

/** Look an event up by id / alias ('christmas', 'xmas', 'fall', 'none' ...). null when unknown. */
export function getSeasonById(name) {
  if (name == null) return null; const k = String(name).toLowerCase().trim().replace(/[^a-z0-9]/g, ''); if (!k) return null;
  if (k === 'none') return NO_SEASON;
  const id = ALIASES[k] || k; const e = EVENTS.find(v => v.id === id); return e ? rec(e) : null;
}

/** The ?season=NAME test override from the page URL (or null). Only the page URL is read, nothing is stored. */
export function seasonOverride() {
  try { const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '').get('season'); return q ? getSeasonById(q) : null; } catch (e) { return null; }
}

/**
 * The event that is on right now.
 * @param {Date} [date] defaults to now. Uses the DEVICE LOCAL month/day (getMonth/getDate), so players everywhere flip at their own midnight.
 * @param {{override?: boolean}} [opts] override:false ignores ?season= (used by tests of the date table)
 * @returns {object} an EVENTS record (frozen, has .active === true) or NO_SEASON (id 'none', .active === false). Never null.
 */
export function getActiveSeason(date, opts) {
  if (!opts || opts.override !== false) { const o = seasonOverride(); if (o) return o; }
  const d = date instanceof Date && !isNaN(date) ? date : new Date(); const m = d.getMonth() + 1, day = d.getDate();
  for (const e of EVENTS) if (inRange(e, m, day)) return rec(e);
  return NO_SEASON;
}

/** One-line description of the whole date table (docs / debug). */
export function seasonTable() { return EVENTS.map(e => e.id + ': ' + e.from[0] + '/' + e.from[1] + ' - ' + e.to[0] + '/' + e.to[1]).concat(['everything else: none']); }

/** How many seasonal particles / decorations a quality tier gets. q = resolveQuality().Q (or a name 'low' | 'high' | 'auto'). Low gets about a third. */
export function seasonBudget(q) {
  const name = typeof q === 'string' ? q : (q && q.name) || 'high'; const low = name === 'low' || !!(q && q._lowMem);
  return low ? { low: true, menuFx: 30, townFx: 140, lamps: 60, scatter: 0.4 } : { low: false, menuFx: 64, townFx: 340, lamps: 170, scatter: 1 };
}

// ---------------- limited-time cosmetics (event-only paint colours / patterns for the progression system) ----------------
// { id, name, kind: 'color' | 'pattern', color (css) , pattern?: { type, a, b, ... }, season: event id, theme, limited: true }
// pattern types: 'stripes' (diagonal a/b), 'dots' (b dots on a), 'checker', 'camo' (a base + b spots), 'gradient'. The progression UI can render them with swatchCss(); Prop Hunt paints with pattern.a/b.
const COS = {
  christmas: [{ id: 'xmas_candy', name: 'Candy Cane Stripes', kind: 'pattern', color: '#e53935', pattern: { type: 'stripes', a: '#ffffff', b: '#d32f2f', w: 22 } }, { id: 'xmas_pine', name: 'Pine Green', kind: 'color', color: '#1f6f3a' }, { id: 'xmas_gold', name: 'Tinsel Gold', kind: 'color', color: '#f2c14e' }, { id: 'xmas_flake', name: 'Snowflake', kind: 'pattern', color: '#dff1ff', pattern: { type: 'dots', a: '#cfe8ff', b: '#ffffff', w: 14 } }],
  newyear: [{ id: 'ny_gold', name: 'Midnight Gold', kind: 'color', color: '#ffd54a' }, { id: 'ny_confetti', name: 'Confetti', kind: 'pattern', color: '#1b2a49', pattern: { type: 'dots', a: '#1b2a49', b: '#ffd54a', w: 16 } }, { id: 'ny_silver', name: 'Silver Sparkle', kind: 'color', color: '#d7dee8' }],
  winter: [{ id: 'win_ice', name: 'Ice Blue', kind: 'color', color: '#9fd6ff' }, { id: 'win_frost', name: 'Frost', kind: 'pattern', color: '#eaf6ff', pattern: { type: 'camo', a: '#eaf6ff', b: '#b9dcf5', w: 20 } }, { id: 'win_wool', name: 'Knit Wool', kind: 'pattern', color: '#8a3b3b', pattern: { type: 'checker', a: '#8a3b3b', b: '#e8dfd0', w: 16 } }],
  valentine: [{ id: 'val_rose', name: 'Rose Red', kind: 'color', color: '#d81b60' }, { id: 'val_blush', name: 'Blush Pink', kind: 'color', color: '#ffb3cf' }, { id: 'val_hearts', name: 'Love Hearts', kind: 'pattern', color: '#ff7aa8', pattern: { type: 'dots', a: '#ff7aa8', b: '#ffffff', w: 18 } }],
  easter: [{ id: 'spr_egg', name: 'Easter Egg', kind: 'pattern', color: '#c9a7ff', pattern: { type: 'stripes', a: '#c9a7ff', b: '#ffe36e', w: 18 } }, { id: 'spr_mint', name: 'Spring Mint', kind: 'color', color: '#8fe3b6' }, { id: 'spr_petal', name: 'Petal Pink', kind: 'color', color: '#ffbcd6' }, { id: 'spr_meadow', name: 'Meadow', kind: 'pattern', color: '#9be7a8', pattern: { type: 'camo', a: '#9be7a8', b: '#fff3a0', w: 22 } }],
  july4: [{ id: 'j4_flag', name: 'Stars & Stripes', kind: 'pattern', color: '#2f6fe0', pattern: { type: 'stripes', a: '#e53935', b: '#ffffff', w: 20 } }, { id: 'j4_blue', name: 'Firework Blue', kind: 'color', color: '#2f6fe0' }, { id: 'j4_spark', name: 'Sparkler Gold', kind: 'color', color: '#ffd54a' }],
  summer: [{ id: 'sum_sun', name: 'Sunshine', kind: 'color', color: '#ffd23f' }, { id: 'sum_ocean', name: 'Ocean', kind: 'pattern', color: '#4cc9f0', pattern: { type: 'stripes', a: '#4cc9f0', b: '#1b8fc2', w: 24 } }, { id: 'sum_melon', name: 'Watermelon', kind: 'pattern', color: '#ff5d73', pattern: { type: 'dots', a: '#ff5d73', b: '#222', w: 18 } }],
  halloween: [{ id: 'hal_pumpkin', name: 'Pumpkin Patch', kind: 'pattern', color: '#ff7a1a', pattern: { type: 'stripes', a: '#ff7a1a', b: '#d65a00', w: 16 } }, { id: 'hal_witch', name: 'Witch Purple', kind: 'color', color: '#6a2c91' }, { id: 'hal_slime', name: 'Toxic Slime', kind: 'color', color: '#8dff3a' }, { id: 'hal_web', name: 'Cobweb', kind: 'pattern', color: '#25202c', pattern: { type: 'camo', a: '#25202c', b: '#cfc6d8', w: 24 } }],
  thanksgiving: [{ id: 'fall_maple', name: 'Maple Orange', kind: 'color', color: '#d9541e' }, { id: 'fall_leaf', name: 'Autumn Leaves', kind: 'pattern', color: '#a63d12', pattern: { type: 'camo', a: '#a63d12', b: '#f2a22c', w: 22 } }, { id: 'fall_harvest', name: 'Harvest Plaid', kind: 'pattern', color: '#7a4a1e', pattern: { type: 'checker', a: '#7a4a1e', b: '#e0b25c', w: 16 } }],
};
const COS_FROZEN = {}; for (const k of Object.keys(COS)) COS_FROZEN[k] = Object.freeze(COS[k].map(c => Object.freeze(Object.assign({ season: k, limited: true }, c, c.pattern ? { pattern: Object.freeze(c.pattern) } : {}))));

/** Event-only paint colours / patterns. season = an event record, an id string, or omitted (= the active one). [] when no event. Each item is frozen and has .season / .limited = true. */
export function getSeasonalCosmetics(season) {
  const s = season == null ? getActiveSeason() : (typeof season === 'string' ? getSeasonById(season) : season);
  return (s && COS_FROZEN[s.id]) || [];
}

/** Every event cosmetic of every event (the "collection" screen). */
export function allSeasonalCosmetics() { return Object.values(COS_FROZEN).flat(); }

/** A css background for a cosmetic swatch (colour or pattern), for the progression UI. */
export function swatchCss(c) {
  if (!c) return '#888'; const p = c.pattern; if (!p) return c.color;
  const w = p.w || 16;
  if (p.type === 'stripes') return 'repeating-linear-gradient(45deg,' + p.a + ' 0 ' + w / 2 + 'px,' + p.b + ' ' + w / 2 + 'px ' + w + 'px)';
  if (p.type === 'dots') return 'radial-gradient(' + p.b + ' 22%,transparent 24%) 0 0/' + w + 'px ' + w + 'px,' + p.a;
  if (p.type === 'checker') return 'conic-gradient(' + p.a + ' 25%,' + p.b + ' 0 50%,' + p.a + ' 0 75%,' + p.b + ' 0) 0 0/' + w + 'px ' + w + 'px';
  if (p.type === 'camo') return 'radial-gradient(ellipse at 30% 40%,' + p.b + ' 0 28%,transparent 30%),radial-gradient(ellipse at 70% 65%,' + p.b + ' 0 22%,transparent 24%),' + p.a;
  return c.color;
}
