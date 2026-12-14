// AQG-META Free Season Pass — pure logic (no DOM): 30 tiers per season, season-themed rewards, rollover and cloud merge.
// State (localStorage atq.spass.v1, rides the cloud save as payload.spass):
//   { v, season: 'YYYY-MM-key', theme, xp, claimed: [tier], src: {source: xp}, owned: {colors, patterns, badges}, eq: {color, pattern, badge}, hist: {seasonId: tierReached}, at }
// Rules: the season id only moves FORWARD (a clock set back never rewinds or re-opens an old season); a new season resets xp + claimed;
// owned cosmetics, badges and history are kept forever. Merge: the later season wins; inside the same season xp only goes up and claims never undo.
export const SPASS_KEY = 'atq.spass.v1';
export const TIERS = 30;
export const MAX_GRANT = 2500; // largest single addPassXP call (keeps a bad caller from maxing the pass in one go)
export const CLAIM_ALL_CASH_CAP = 3000; // the cloud-save guard lets a save rise by 3000 at once; the rest stays claimable
/** Suggested XP for other modes (callers may pass any amount). */
export const XP_GUIDE = { kill: 10, headshot: 5, chapter: 400, wave: 40, night: 150, job: 60, horde: 300, boss: 300, phRound: 60, phWin: 120, phCatch: 30, phSurvive: 80, raceWin: 150, login: 50, trophy: 100 };
export const XP_SOURCES = { story: 'Story', survival: 'Survival', town: 'Quiet Falls', prophunt: 'Prop Hunt', login: 'Daily login', achievement: 'Trophies', other: 'Other' };
export const tierCost = n => 150 + 30 * (n - 1);
export const tierAt = n => { let t = 0; for (let i = 1; i <= n; i++) t += tierCost(i); return t; };
export const MAX_XP = tierAt(TIERS);
export const tierOf = xp => { let t = 0; while (t < TIERS && xp >= tierAt(t + 1)) t++; return t; };
/**
 * XP a match should add to the Season Pass. Modes call addPassXP(matchPassXP(info), mode) from their
 * grantMatchRewards({ mode, won, kills, mvp }) — or call onGrantMatchRewards, which does that for them.
 * 10 XP per kill (up to 200 kills), +200 for a win, +150 for MVP. One call never exceeds MAX_GRANT.
 */
export function matchPassXP({ won, kills, mvp } = {}) {
  const k = Math.max(0, Math.min(200, Math.floor(+kills || 0)));
  let xp = k * XP_GUIDE.kill;
  if (won) xp += 200;
  if (mvp) xp += 150;
  return Math.min(MAX_GRANT, Math.max(0, xp));
}
export function progress(xp) {
  const x = Math.max(0, Math.min(MAX_XP, +xp || 0)); const t = tierOf(x);
  if (t >= TIERS) return { tier: t, into: tierCost(TIERS), need: tierCost(TIERS), pct: 100, max: true };
  const into = x - tierAt(t), need = tierCost(t + 1);
  return { tier: t, into, need, pct: Math.max(0, Math.min(100, Math.floor(into / need * 100))), max: false };
}

// ---------- season themes: 6 colors, 6 patterns, 2 titles, 3 badges each ----------
// pattern css = a CSS background used for swatches / the profile banner; id prefix keeps every season's items unique.
export const THEME_ITEMS = {
  winter: {
    colors: [['frost', 'Frost Blue', '#8fd3ff'], ['pine', 'Pine Green', '#1f6b4a'], ['candy', 'Candy Red', '#d8263a'], ['snow', 'Snow White', '#f4f8ff'], ['aurora', 'Aurora Teal', '#2fe0c0'], ['gold', 'Holiday Gold', '#ffcf3f']],
    patterns: [['snowcamo', 'Snow Camo', 'radial-gradient(circle at 20% 30%,#fff 0 12%,transparent 13%),radial-gradient(circle at 70% 60%,#c9d6e3 0 16%,transparent 17%),radial-gradient(circle at 45% 85%,#8a9bb0 0 10%,transparent 11%),#e8eef5'],
      ['candycane', 'Candy Cane', 'repeating-linear-gradient(45deg,#d8263a 0 8px,#fff 8px 16px)'], ['plaid', 'Cabin Plaid', 'repeating-linear-gradient(0deg,#0006 0 6px,transparent 6px 18px),repeating-linear-gradient(90deg,#0006 0 6px,transparent 6px 18px),#a3242b'],
      ['icecrack', 'Ice Crack', 'linear-gradient(115deg,transparent 45%,#fff9 46% 48%,transparent 49%),linear-gradient(35deg,transparent 60%,#fff8 61% 62%,transparent 63%),linear-gradient(#bfe6ff,#5aa9df)'],
      ['flakes', 'Snowflakes', 'radial-gradient(#fff 1.5px,transparent 2px) 0 0/12px 12px,radial-gradient(#fff9 1px,transparent 1.5px) 6px 6px/12px 12px,#2b4a7a'], ['northern', 'Northern Lights', 'linear-gradient(160deg,#081a33,#1c6b6b 45%,#58e0a5 60%,#7a3fb8 85%)']],
    titles: [['season_frostbound', 'Frostbound'], ['season_winter_legend', 'Winter Legend']], badges: [['b_snowflake', 'Snowflake', '❄️'], ['b_snowman', 'Snowman', '⛄'], ['b_winter_crown', 'Winter Crown', '👑']],
  },
  spring: {
    colors: [['blossom', 'Blossom Pink', '#ff9cc8'], ['mint', 'Fresh Mint', '#8ff0c0'], ['sky', 'Rain Sky', '#7fb4ff'], ['lilac', 'Lilac', '#b89cff'], ['sun', 'Daffodil', '#ffe066'], ['moss', 'Moss', '#5c8a3a']],
    patterns: [['floral', 'Floral', 'radial-gradient(circle,#ff9cc8 0 4px,transparent 5px) 0 0/16px 16px,radial-gradient(circle,#fff 0 2px,transparent 3px) 8px 8px/16px 16px,#3a6b3a'],
      ['raindrop', 'Raindrops', 'radial-gradient(ellipse 2px 4px,#cfe6ff 90%,transparent) 0 0/10px 14px,#34506e'], ['gingham', 'Gingham', 'repeating-linear-gradient(0deg,#fff6 0 6px,transparent 6px 12px),repeating-linear-gradient(90deg,#ff9cc866 0 6px,transparent 6px 12px),#fff'],
      ['leafcamo', 'Leaf Camo', 'radial-gradient(circle at 30% 30%,#5c8a3a 0 18%,transparent 19%),radial-gradient(circle at 70% 70%,#8fc35a 0 16%,transparent 17%),#3c5a2a'], ['rainbow', 'Rainbow', 'linear-gradient(90deg,#ff5f6d,#ffc371,#fff36b,#6bff8a,#6bc9ff,#b26bff)'], ['petals', 'Petal Storm', 'conic-gradient(from 45deg,#ff9cc8,#fff,#b89cff,#ff9cc8)']],
    titles: [['season_bloomer', 'Late Bloomer'], ['season_spring_legend', 'Spring Legend']], badges: [['b_blossom', 'Blossom', '🌸'], ['b_rainbow', 'Rainbow', '🌈'], ['b_spring_crown', 'Spring Crown', '👑']],
  },
  summer: {
    colors: [['sunset', 'Sunset Orange', '#ff7a2f'], ['ocean', 'Ocean Blue', '#1f8fff'], ['lime', 'Neon Lime', '#b6ff3b'], ['sand', 'Beach Sand', '#e8cf95'], ['coral', 'Coral', '#ff6f7d'], ['palm', 'Palm Green', '#2fae5a']],
    patterns: [['tiger', 'Tiger Stripe', 'repeating-linear-gradient(70deg,#111 0 5px,transparent 5px 14px),#ff8a1f'], ['hawaii', 'Island Print', 'radial-gradient(circle,#ffd23f 0 4px,transparent 5px) 0 0/18px 18px,radial-gradient(circle,#ff6f7d 0 3px,transparent 4px) 9px 9px/18px 18px,#127a8a'],
      ['waves', 'Waves', 'radial-gradient(circle at 50% 0,transparent 6px,#fff8 7px 8px,transparent 9px) 0 0/16px 10px,#1f8fff'], ['desertcamo', 'Desert Camo', 'radial-gradient(circle at 25% 35%,#b08a55 0 17%,transparent 18%),radial-gradient(circle at 70% 65%,#8a6a3d 0 14%,transparent 15%),#d9c08a'],
      ['firework', 'Fireworks', 'radial-gradient(circle,#ff4d4d 0 2px,transparent 3px) 0 0/14px 14px,radial-gradient(circle,#4dd2ff 0 2px,transparent 3px) 7px 7px/14px 14px,#101830'], ['heatwave', 'Heatwave', 'linear-gradient(180deg,#ffdd55,#ff7a2f 50%,#c4234a)']],
    titles: [['season_sunscorched', 'Sunscorched'], ['season_summer_legend', 'Summer Legend']], badges: [['b_sun', 'Sunshine', '☀️'], ['b_wave', 'Big Wave', '🌊'], ['b_summer_crown', 'Summer Crown', '👑']],
  },
  fall: {
    colors: [['pumpkin', 'Pumpkin', '#ff8c1a'], ['maple', 'Maple Red', '#b8322a'], ['harvest', 'Harvest Gold', '#d9a21b'], ['bark', 'Oak Bark', '#6b4a2b'], ['plum', 'Haunted Plum', '#6a2c8a'], ['olive', 'Field Olive', '#6b7a2b']],
    patterns: [['autumncamo', 'Autumn Camo', 'radial-gradient(circle at 30% 30%,#b8322a 0 16%,transparent 17%),radial-gradient(circle at 70% 60%,#d9a21b 0 15%,transparent 16%),radial-gradient(circle at 40% 80%,#6b4a2b 0 12%,transparent 13%),#4a3a20'],
      ['flannel', 'Flannel', 'repeating-linear-gradient(0deg,#0007 0 5px,transparent 5px 15px),repeating-linear-gradient(90deg,#0007 0 5px,transparent 5px 15px),#b8322a'], ['cobweb', 'Cobweb', 'repeating-radial-gradient(circle at 0 0,transparent 0 9px,#fff5 10px 11px),#151018'],
      ['leaves', 'Falling Leaves', 'radial-gradient(ellipse 4px 6px,#ff8c1a 90%,transparent) 0 0/14px 14px,radial-gradient(ellipse 4px 6px,#b8322a 90%,transparent) 7px 7px/14px 14px,#3a2a18'], ['jack', 'Jack-o-Lantern', 'linear-gradient(#0000 40%,#ffd23f 41% 47%,#0000 48%),#ff8c1a'], ['moonlit', 'Moonlit', 'radial-gradient(circle at 75% 25%,#fff3c4 0 12%,transparent 13%),linear-gradient(#1a1030,#3a2050)']],
    titles: [['season_harvester', 'Harvester'], ['season_fall_legend', 'Fall Legend']], badges: [['b_leaf', 'Maple Leaf', '🍁'], ['b_pumpkin', 'Pumpkin', '🎃'], ['b_fall_crown', 'Fall Crown', '👑']],
  },
};
/** Generic title that every season's Tier 20 gives. */
export const GENERIC_TITLES = [['season_veteran', 'Season Veteran']];
/** Every title the season pass can give (weeklyCore.js adds these to TITLES so the existing title system can equip them). */
export const SEASON_TITLES = [
  ...GENERIC_TITLES.map(([id, name]) => ({ id, name, how: 'Claim Season Pass Tier 20 (any season)', spass: 20 })),
  ...Object.entries(THEME_ITEMS).flatMap(([k, t]) => [{ id: t.titles[0][0], name: t.titles[0][1], how: 'Claim Tier 10 of a ' + k + ' Season Pass', spass: 10 }, { id: t.titles[1][0], name: t.titles[1][1], how: 'Claim Tier 30 of a ' + k + ' Season Pass', spass: 30 }]),
];
const themeOf = t => THEME_ITEMS[t] ? t : 'winter';
const cid = (theme, i) => theme + '_' + THEME_ITEMS[theme].colors[i][0];
const pid = (theme, i) => theme + '_' + THEME_ITEMS[theme].patterns[i][0];
/** Lookup any season cosmetic by id ("winter_frost", "fall_flannel"...). */
export function cosmeticById(id) {
  const s = String(id || ''); const k = s.split('_')[0]; const T = THEME_ITEMS[k]; if (!T) return null; const tail = s.slice(k.length + 1);
  const c = T.colors.find(x => x[0] === tail); if (c) return { kind: 'color', id: s, name: c[1], hex: c[2], theme: k };
  const p = T.patterns.find(x => x[0] === tail); if (p) return { kind: 'pattern', id: s, name: p[1], css: p[2], theme: k };
  return null;
}
export function badgeById(id) { for (const [k, T] of Object.entries(THEME_ITEMS)) { const b = T.badges.find(x => x[0] === id); if (b) return { id, name: b[1], icon: b[2], theme: k }; } return null; }
export function titleNameOf(id) { const t = SEASON_TITLES.find(x => x.id === id); return t ? t.name : ''; }

/** The 30 rewards of a season theme. Index = tier (0 unused). */
export function rewardsFor(themeKey) {
  const th = themeOf(themeKey), T = THEME_ITEMS[th]; const R = [null];
  const cash = [0, 150, 0, 200, 0, 0, 250, 0, 300, 300, 0, 350, 0, 400, 0, 400, 450, 0, 500, 0, 500, 550, 0, 600, 0, 600, 700, 0, 800, 0, 1500];
  for (let n = 1; n <= TIERS; n++) R.push(cash[n] ? { cash: cash[n] } : {});
  [[2, 0], [7, 1], [14, 2], [19, 3], [24, 4], [29, 5]].forEach(([n, i]) => { R[n].color = cid(th, i); });
  [[5, 0], [12, 1], [17, 2], [22, 3], [27, 4], [30, 5]].forEach(([n, i]) => { R[n].pattern = pid(th, i); });
  R[4].badge = T.badges[0][0]; R[15].badge = T.badges[1][0]; R[30].badge = T.badges[2][0];
  R[10].title = T.titles[0][0]; R[20].title = GENERIC_TITLES[0][0]; R[30].title = T.titles[1][0];
  R[10].cash = 300;
  return R;
}
export function rewardText(r) {
  if (!r) return '';
  const parts = [];
  if (r.cash) parts.push('$' + r.cash.toLocaleString('en-US'));
  if (r.color) { const c = cosmeticById(r.color); if (c) parts.push(c.name + ' color'); }
  if (r.pattern) { const p = cosmeticById(r.pattern); if (p) parts.push(p.name + ' pattern'); }
  if (r.title) parts.push('"' + titleNameOf(r.title) + '" title');
  if (r.badge) { const b = badgeById(r.badge); if (b) parts.push(b.name + ' badge'); }
  return parts.join(' + ');
}

// ---------- state ----------
const okTier = n => Number.isInteger(n) && n >= 1 && n <= TIERS;
const okSeason = s => typeof s === 'string' && /^\d{4}-\d{2}-[a-z0-9]{1,24}$/.test(s);
/** "YYYY-MM" of a season id. Same month is the same season window (winter and a later Christmas rename must not wipe XP). */
const ymOf = s => (okSeason(s) ? s.slice(0, 7) : '');
const strs = (a, max = 200) => [...new Set((Array.isArray(a) ? a : []).filter(x => typeof x === 'string' && x.length <= 40))].slice(0, max);
export function freshSP(season) { return { v: 1, season: season && season.id || '', theme: season && season.theme || 'winter', xp: 0, claimed: [], src: {}, owned: { colors: [], patterns: [], badges: [] }, eq: { color: '', pattern: '', badge: '' }, hist: {}, at: 0 }; }
export function cleanSP(p) {
  const o = p && typeof p === 'object' ? p : {}; const d = freshSP();
  d.season = okSeason(o.season) ? o.season : ''; d.theme = THEME_ITEMS[o.theme] ? o.theme : 'winter';
  d.xp = Math.max(0, Math.min(MAX_XP, Math.floor(+o.xp || 0)));
  d.claimed = [...new Set((Array.isArray(o.claimed) ? o.claimed : []).map(Number).filter(okTier))].sort((a, b) => a - b);
  if (o.src && typeof o.src === 'object') for (const k of Object.keys(XP_SOURCES)) { const v = Math.floor(+o.src[k] || 0); if (v > 0) d.src[k] = v; }
  const ow = o.owned || {}; d.owned = { colors: strs(ow.colors).filter(cosmeticById), patterns: strs(ow.patterns).filter(cosmeticById), badges: strs(ow.badges).filter(badgeById) };
  const eq = o.eq || {}; d.eq = { color: d.owned.colors.includes(eq.color) ? eq.color : '', pattern: d.owned.patterns.includes(eq.pattern) ? eq.pattern : '', badge: d.owned.badges.includes(eq.badge) ? eq.badge : '' };
  d.eqAt = +o.eqAt || 0;
  if (o.hist && typeof o.hist === 'object') for (const k of Object.keys(o.hist).slice(0, 80)) if (okSeason(k)) { const v = Math.floor(+o.hist[k] || 0); if (v > 0) d.hist[k] = Math.min(TIERS, v); }
  d.at = +o.at || 0; return d;
}
/** Grant the cosmetics / badges of one reward into the owned lists (titles are granted by the caller through the title system). */
export function grantItems(d, r) {
  if (!r) return;
  if (r.color && !d.owned.colors.includes(r.color)) d.owned.colors.push(r.color);
  if (r.pattern && !d.owned.patterns.includes(r.pattern)) d.owned.patterns.push(r.pattern);
  if (r.badge && !d.owned.badges.includes(r.badge)) d.owned.badges.push(r.badge);
}
/**
 * Move the state to the active season if that season is LATER than the stored one. Returns { state, rolled, carried } where carried lists the
 * reached-but-unclaimed tiers of the old season whose cosmetics / badges / titles were granted automatically (cash is not carried over).
 */
export function rollover(p, season) {
  const d = cleanSP(p);
  if (!season || !okSeason(season.id)) return { state: d, rolled: false, carried: [] };
  if (!d.season) { d.season = season.id; d.theme = themeOf(season.theme); return { state: d, rolled: false, carried: [] }; }
  const ny = ymOf(season.id), oy = ymOf(d.season);
  if (ny < oy) return { state: d, rolled: false, carried: [] }; // the clock went back: never rewind or re-open an old season
  if (ny === oy) {
    // Same month window. A seasons.js rename (winter -> christmas) adopts the new id and does not reset XP.
    if (d.season !== season.id || d.theme !== themeOf(season.theme)) {
      d.season = season.id; d.theme = themeOf(season.theme);
      return { state: d, rolled: false, carried: [], renamed: true };
    }
    return { state: d, rolled: false, carried: [] };
  }
  const t = tierOf(d.xp); if (t > 0) d.hist[d.season] = Math.max(d.hist[d.season] || 0, t);
  const R = rewardsFor(d.theme); const carried = []; const titles = [];
  for (let n = 1; n <= t; n++) if (!d.claimed.includes(n)) { grantItems(d, R[n]); if (R[n].title) titles.push(R[n].title); if (R[n].color || R[n].pattern || R[n].badge || R[n].title) carried.push(n); }
  d.season = season.id; d.theme = themeOf(season.theme); d.xp = 0; d.claimed = []; d.src = {};
  return { state: d, rolled: true, carried, titles };
}
/** Add XP (already clamped by the caller). Returns { state, gained, t0, t1 }. */
export function addXP(p, n, source) {
  const d = cleanSP(p); const g = Math.max(0, Math.min(MAX_GRANT, Math.floor(+n || 0), MAX_XP - d.xp));
  const t0 = tierOf(d.xp); if (g > 0) { d.xp += g; const k = XP_SOURCES[source] ? source : 'other'; d.src[k] = (d.src[k] || 0) + g; }
  return { state: d, gained: g, t0, t1: tierOf(d.xp) };
}
export const readyTiers = p => { const s = cleanSP(p); const t = tierOf(s.xp); const out = []; for (let i = 1; i <= t; i++) if (!s.claimed.includes(i)) out.push(i); return out; };
/** Cloud / tab merge. Later season wins outright for xp + claims; same season: xp max, claims union. Owned items + history always union. */
export function mergeSP(a, b) {
  const okA = a && typeof a === 'object', okB = b && typeof b === 'object';
  if (!okA && !okB) return null; if (!okA) return cleanSP(b); if (!okB) return cleanSP(a);
  const A = cleanSP(a), B = cleanSP(b);
  let m;
  if (ymOf(A.season) !== ymOf(B.season)) { const win = ymOf(A.season) > ymOf(B.season) ? A : B, lose = win === A ? B : A; m = cleanSP(win); const lt = tierOf(lose.xp); if (lose.season && lt) m.hist[lose.season] = Math.max(m.hist[lose.season] || 0, lt); }
  else {
    m = cleanSP(A); m.xp = Math.max(A.xp, B.xp); m.claimed = [...new Set([...A.claimed, ...B.claimed])].sort((x, y) => x - y); for (const k of Object.keys(B.src)) m.src[k] = Math.max(m.src[k] || 0, B.src[k]);
    const idFrom = (+B.at || 0) > (+A.at || 0) ? B : A; if (idFrom.season) { m.season = idFrom.season; m.theme = THEME_ITEMS[idFrom.theme] ? idFrom.theme : m.theme; }
  }
  for (const k of ['colors', 'patterns', 'badges']) m.owned[k] = [...new Set([...A.owned[k], ...B.owned[k]])];
  for (const k of Object.keys(B.hist)) m.hist[k] = Math.max(m.hist[k] || 0, B.hist[k]);
  for (const k of Object.keys(A.hist)) m.hist[k] = Math.max(m.hist[k] || 0, A.hist[k]);
  const eqW = (+B.eqAt || 0) > (+A.eqAt || 0) ? B : A; m.eq = Object.assign({}, eqW.eq); m.eqAt = Math.max(+A.eqAt || 0, +B.eqAt || 0);
  m.at = Math.max(A.at, B.at); return cleanSP(m);
}
