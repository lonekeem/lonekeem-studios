// AQG-SP Free Survivor Pass (Lone Keem Studios) — pure logic, no DOM: tiers, XP values, rewards, merge.
// 20 tiers, free for everyone. Pass XP comes from playing Story, Survival and Quiet Falls; each tier pays once.
export const PASS_KEY = 'atq.pass.v1';
export const PASS_TIERS = 20;
/** Pass XP per action. Headshots are a bonus on top of the kill. */
export const XP = { kills: 10, headshots: 5, nights: 150, jobs: 60, loot: 5, missions: 150, islandMissions: 50, wave: 40, supply: 120, boss: 300, pvp: 50, horde: 200 };
export const XP_SRC = [
  ['Zombie kill', XP.kills], ['Headshot bonus', XP.headshots], ['Town job', XP.jobs], ['Survive a night', XP.nights],
  ['Supply drop', XP.supply], ['Boss down', XP.boss], ['PvP takedown', XP.pvp], ['Mission', XP.missions], ['Survival wave', XP.wave], ['Search a container', XP.loot],
];
/** XP needed to go from tier n-1 to tier n (escalating). */
export const tierCost = n => 100 + 50 * (n - 1);
/** Total XP needed to reach tier n. */
export const tierAt = n => { let t = 0; for (let i = 1; i <= n; i++) t += tierCost(i); return t; };
export const MAX_XP = tierAt(PASS_TIERS);
// Rewards. cash -> shared wallet; ammo = 9mm/.44 rounds (save.ammo.light / town ammo_light); meds = medkits; title = gold title id (weeklyCore TITLES).
export const REWARDS = [
  null,
  { cash: 200 },
  { ammo: 24, meds: 1 },
  { cash: 300 },
  { title: 'pass_pioneer', meds: 1 },
  { cash: 400 },
  { ammo: 36, meds: 2 },
  { cash: 500 },
  { title: 'zombie_reaper', ammo: 24 },
  { cash: 600 },
  { title: 'quiet_veteran', cash: 750 },
  { ammo: 48, meds: 2 },
  { cash: 900 },
  { title: 'night_raider', meds: 2 },
  { cash: 1000 },
  { title: 'undead_hunter', ammo: 60, meds: 2 },
  { cash: 1250 },
  { ammo: 72, meds: 3 },
  { cash: 1500 },
  { title: 'pass_elite', meds: 3 },
  { title: 'season_legend', cash: 2000, ammo: 96, meds: 3 },
];
export const PASS_TITLES = [
  { id: 'pass_pioneer', name: 'Pass Pioneer', tier: 4 },
  { id: 'zombie_reaper', name: 'Zombie Reaper', tier: 8 },
  { id: 'quiet_veteran', name: 'Quiet Veteran', tier: 10 },
  { id: 'night_raider', name: 'Night Raider', tier: 13 },
  { id: 'undead_hunter', name: 'Undead Hunter', tier: 15 },
  { id: 'pass_elite', name: 'Pass Elite', tier: 19 },
  { id: 'season_legend', name: 'Season Legend', tier: 20 },
];
/** Claim All pays at most this much cash per tap (the cloud-save guard lets a save rise by 3000 at once); the rest stays claimable. */
export const CLAIM_ALL_CASH_CAP = 3000;

export const tierOf = xp => { let t = 0; while (t < PASS_TIERS && xp >= tierAt(t + 1)) t++; return t; };
export function progress(xp) {
  const x = Math.max(0, Math.min(MAX_XP, +xp || 0)); const t = tierOf(x);
  if (t >= PASS_TIERS) return { tier: t, into: tierCost(PASS_TIERS), need: tierCost(PASS_TIERS), pct: 100, max: true };
  const into = x - tierAt(t), need = tierCost(t + 1);
  return { tier: t, into, need, pct: Math.max(0, Math.min(100, Math.floor(into / need * 100))), max: false };
}
export function freshPass() { return { v: 1, xp: 0, claimed: [], at: 0 }; }
const okTier = n => Number.isInteger(n) && n >= 1 && n <= PASS_TIERS;
export function cleanPass(p) {
  const o = p && typeof p === 'object' ? p : {};
  const xp = Math.max(0, Math.min(MAX_XP, Math.floor(+o.xp || 0)));
  const claimed = [...new Set((Array.isArray(o.claimed) ? o.claimed : []).map(Number).filter(okTier))].sort((a, b) => a - b);
  return { v: 1, xp, claimed, at: +o.at || 0, seen: Math.max(0, Math.min(PASS_TIERS, +o.seen || 0)) };
}
/** Merge two pass states (this device + cloud, or pass + save mirror): XP only goes up, a claimed tier stays claimed. */
export function mergePass(a, b) {
  const okA = a && typeof a === 'object', okB = b && typeof b === 'object';
  if (!okA && !okB) return null;
  const A = cleanPass(okA ? a : null), B = cleanPass(okB ? b : null);
  return { v: 1, xp: Math.max(A.xp, B.xp), claimed: [...new Set([...A.claimed, ...B.claimed])].sort((x, y) => x - y), at: Math.max(A.at, B.at), seen: Math.max(A.seen, B.seen) };
}
/** Tiers reached but not claimed yet. */
export const readyTiers = p => { const s = cleanPass(p); const t = tierOf(s.xp); const out = []; for (let i = 1; i <= t; i++) if (!s.claimed.includes(i)) out.push(i); return out; };
export function rewardText(r) {
  if (!r) return '';
  const parts = [];
  if (r.cash) parts.push('$' + r.cash.toLocaleString('en-US'));
  if (r.ammo) parts.push(r.ammo + ' rounds');
  if (r.meds) parts.push(r.meds + ' medkit' + (r.meds > 1 ? 's' : ''));
  if (r.title) { const t = PASS_TITLES.find(x => x.id === r.title); if (t) parts.push('"' + t.name + '" title'); }
  if (r.skin) parts.push(r.skinName || 'skin');
  return parts.join(' + ');
}
