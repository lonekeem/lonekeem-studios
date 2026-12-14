// AQG-139 Achievements & Milestone Trophies — pure logic (no DOM): the trophy list, progress, unlock check and cloud merge.
// State (localStorage atq.ach.v1, rides the cloud save as `ach`): { st: lifetime stats, un: {id: unlockedAt}, cl: {id: claimedAt}, at }
export const ACH_KEY = 'atq.ach.v1';
// stat = lifetime counter that feeds it; need = target. mode = where it counts (panel hint).
import { ACH_EXTRA } from '../game/meta/achList.js'; // AQG-META: 31 extra trophies
export const ACH = [
  { id: 'first_blood', name: 'First Blood', how: 'Take down your first zombie', stat: 'kills', need: 1, reward: 100, mode: 'Any mode' },
  { id: 'sharpshooter', name: 'Sharpshooter', how: 'Land 25 headshots', stat: 'headshots', need: 25, reward: 250, mode: 'Any mode' },
  { id: 'zombie_slayer', name: 'Zombie Slayer', how: 'Take down 100 zombies', stat: 'kills', need: 100, reward: 400, mode: 'Any mode' },
  { id: 'crowd_control', name: 'Crowd Control', how: 'Take down 500 zombies', stat: 'kills', need: 500, reward: 750, mode: 'Any mode' },
  { id: 'night_owl', name: 'Night Owl', how: 'Survive 5 nights', stat: 'nights', need: 5, reward: 350, mode: 'Quiet Falls or Survival' },
  { id: 'scavenger', name: 'Scavenger', how: 'Loot 20 cars, crates or cabinets', stat: 'loot', need: 20, reward: 250, mode: 'Quiet Falls' },
  { id: 'working_hands', name: 'Working Hands', how: 'Finish 5 town jobs', stat: 'jobs', need: 5, reward: 300, mode: 'Quiet Falls' },
  { id: 'home_farm', name: 'Home on the Farm', how: 'Visit Keem Family Farm (Safe Haven)', stat: 'farm', need: 1, reward: 150, mode: 'Quiet Falls' },
  { id: 'supply_runner', name: 'Supply Runner', how: 'Claim a supply drop', stat: 'drops', need: 1, reward: 300, mode: 'Quiet Falls online' },
  { id: 'team_medic', name: 'Team Medic', how: 'Revive a downed clanmate', stat: 'revives', need: 1, reward: 300, mode: 'Quiet Falls online' },
  { id: 'bounty_hunter', name: 'Bounty Hunter', how: 'Claim a Most Wanted bounty', stat: 'bounties', need: 1, reward: 400, mode: 'Quiet Falls online' },
  { id: 'boss_slayer', name: 'Boss Slayer', how: 'Help defeat a World Boss', stat: 'bosses', need: 1, reward: 500, mode: 'Quiet Falls' }
];
ACH.push(...ACH_EXTRA); // AQG-META
export const ACH_BY_ID = Object.fromEntries(ACH.map(a => [a.id, a]));
export const STATS = [...new Set(ACH.map(a => a.stat))];
export const ACH_TOTAL = ACH.reduce((n, a) => n + a.reward, 0);
const num = v => (typeof v === 'number' && isFinite(v) && v > 0 ? v : 0);
export function freshAch() { return { st: {}, un: {}, cl: {}, at: 0 }; }
/** Clean any stored/cloud value into a valid state object. */
export function normAch(a) {
  const d = freshAch(); if (!a || typeof a !== 'object') return d;
  for (const k of STATS) if (a.st && num(a.st[k])) d.st[k] = Math.floor(num(a.st[k]));
  for (const id of Object.keys(ACH_BY_ID)) { if (a.un && num(a.un[id])) d.un[id] = a.un[id]; if (a.cl && num(a.cl[id])) d.cl[id] = a.cl[id]; }
  for (const id of Object.keys(d.cl)) if (!d.un[id]) d.un[id] = d.cl[id]; // a claimed trophy is always unlocked
  d.at = num(a.at); return d;
}
/** Unlock everything the stats now reach. Returns the ids unlocked by this call. */
export function syncAch(d, now = Date.now()) {
  const got = [];
  for (const a of ACH) if (!d.un[a.id] && (d.st[a.stat] || 0) >= a.need) { d.un[a.id] = now; got.push(a.id); }
  return got;
}
export const progOf = (a, d) => Math.min(d.st[a.stat] || 0, a.need);
export const readyIds = d => ACH.filter(a => d.un[a.id] && !d.cl[a.id]).map(a => a.id);
/** Cloud merge: stats only go up, unlocks and claims are never undone (so a trophy can only ever pay once per account). */
export function mergeAch(x, y) {
  if (!x && !y) return null;
  const A = normAch(x), B = normAch(y), m = freshAch();
  for (const k of STATS) { const v = Math.max(A.st[k] || 0, B.st[k] || 0); if (v) m.st[k] = v; }
  for (const id of Object.keys(ACH_BY_ID)) {
    const u = [A.un[id], B.un[id]].filter(Boolean); if (u.length) m.un[id] = Math.min(...u);
    const c = [A.cl[id], B.cl[id]].filter(Boolean); if (c.length) m.cl[id] = Math.min(...c);
  }
  m.at = Math.max(A.at, B.at); syncAch(m, m.at || Date.now());
  return normAch(m);
}
