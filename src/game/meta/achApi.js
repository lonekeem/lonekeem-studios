// AQG-META Achievements API (Lone Keem Studios): unlockAchievement(id) / progressAchievement(id, n) for every mode, plus the event hooks that feed
// the 31 extra trophies (43 with the original 12) and Season Pass XP from horde nights, story chapters, daily logins and Prop Hunt rounds.
// Trophies, the "Trophy Unlocked!" toast, the panel and the cloud merge all stay in ui/achievements.js + ui/achCore.js (reused, not duplicated).
import { achBump, getAch, renderAch, trophyToast } from '../../ui/achievements.js';
import { ACH, ACH_BY_ID, ACH_KEY, normAch } from '../../ui/achCore.js';
import { loadSave } from '../data.js';
import { MAX_STATS } from './achList.js';
import { addPassXP } from './seasonPass.js';
import { XP_GUIDE } from './passCore.js';

const LSo = () => { try { return localStorage; } catch (e) { return { getItem: () => null, setItem: () => {}, removeItem: () => {} }; } };
const statUsers = stat => ACH.filter(a => a.stat === stat).length;

/** Add n toward an achievement (for "highest reached" trophies, n is the new value). Returns the ids that unlocked. */
export function progressAchievement(id, n = 1) {
  const a = ACH_BY_ID[id]; if (!a) return [];
  if (MAX_STATS.includes(a.stat)) return achBump(a.stat, 0, { max: Math.floor(+n || 0) });
  return achBump(a.stat, Math.max(0, Math.floor(+n || 0)));
}
/** Unlock an achievement now (toast + claimable reward). Stats shared with other trophies are not inflated. Returns true if it newly unlocked. */
export function unlockAchievement(id) {
  const a = ACH_BY_ID[id]; if (!a) return false;
  const d0 = getAch(); if (d0.un[id]) return false;
  if (statUsers(a.stat) === 1 || MAX_STATS.includes(a.stat)) { if ((d0.st[a.stat] || 0) < a.need) { const got = achBump(a.stat, 0, { max: a.need }); if (got.includes(id)) return true; } }
  const d = getAch(); if (d.un[id]) return true;
  d.un[id] = Date.now(); d.at = Date.now(); try { LSo().setItem(ACH_KEY, JSON.stringify(normAch(d))); } catch (e) { /* ls */ }
  try { trophyToast(id); } catch (e) { /* toast */ } try { renderAch(); } catch (e) { /* panel */ } return true;
}
export const achievementList = () => ACH.map(a => ({ id: a.id, name: a.name, how: a.how, mode: a.mode, need: a.need, reward: a.reward }));

/** One-time catch-up from what the game already knows (chapters finished, login streak). Safe to call any time: max-only. */
export function backfillMeta() {
  try { const s = loadSave(LSo()); if (s) { const fin = Math.max(0, (s.maxCh | 0) - 1); if (fin > 0) achBump('chapters', 0, { max: fin }); } } catch (e) { /* save */ }
  try { const L = JSON.parse(LSo().getItem('atq.login.v1') || 'null'); if (L) { if (L.total > 0) achBump('loginDays', 0, { max: L.total | 0 }); if (L.streak > 0) achBump('loginStreak', 0, { max: L.streak | 0 }); } } catch (e) { /* login */ }
}

let hooked = false;
export function installAchHooks() {
  if (hooked) return; hooked = true;
  // horde night survived (mp/town/horde.js already dispatches this)
  addEventListener('atq:horde', () => { achBump('hordes', 1); addPassXP(XP_GUIDE.horde, 'town'); });
  // story chapter finished (hook in main.js)
  addEventListener('atq:chapter', ev => { const ch = +((ev && ev.detail && ev.detail.ch) || 0); if (ch > 0) achBump('chapters', 0, { max: ch }); addPassXP(XP_GUIDE.chapter, 'story'); });
  // daily login claimed (hook in ui/loginDaily.js)
  addEventListener('atq:login', ev => { const x = (ev && ev.detail) || {}; if (x.streak) achBump('loginStreak', 0, { max: x.streak }); if (x.total) achBump('loginDays', 0, { max: x.total }); addPassXP(XP_GUIDE.login + 10 * Math.min(7, +x.day || 1), 'login'); });
  // Prop Hunt round over (hook in mp/town/propHunt.js showResults): { team: 'H'|'S', win: bool, survived: bool, catches: n }
  addEventListener('atq:prophunt', ev => {
    const x = (ev && ev.detail) || {}; const c = Math.max(0, Math.min(20, +x.catches || 0));
    achBump('phRounds', 1); if (x.win) achBump('phWins', 1); if (c) achBump('phCatches', c); if (x.survived) achBump('phSurvived', 1);
    addPassXP(XP_GUIDE.phRound + (x.win ? XP_GUIDE.phWin : 0) + c * XP_GUIDE.phCatch + (x.survived ? XP_GUIDE.phSurvive : 0), 'prophunt');
  });
  // street race won (for the races worker: dispatch 'atq:race' { win: true } or 'atq:stat' { type: 'raceWins', n: 1 })
  addEventListener('atq:race', ev => { if (ev && ev.detail && ev.detail.win) { achBump('raceWins', 1); addPassXP(XP_GUIDE.raceWin, 'town'); } });
}
