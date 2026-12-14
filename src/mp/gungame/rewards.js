// GUN GAME rewards — the ONLY place this mode grants XP, cash or cosmetics.
// The integrator can later feed season pass XP, daily challenges and ranked from the
// marked hook at the bottom. Do not grant those from gunGame.js.
import { addXP } from '../../ui/ranks.js';
import { addStats, getRewards } from '../../ui/rewards.js';
import { BY_ID } from '../../ui/rewardsCatalog.js';
import { reportRankedResult } from '../ranked.js'; // RANKED-HOOK: report only, this file stays the one payout

// Catalog ids (src/ui/rewardsCatalog.js). Thresholds live on those items so the Rewards
// screen and this match screen show the same progress.
const COSMETIC_IDS = ['badge_gungame', 'title_gungame', 'wf_gungame'];

const BASE_XP = 40, BASE_CASH = 100;
const KILL_XP = 18, KILL_CASH = 40;
const WIN_XP = 220, WIN_CASH = 500;
const MVP_XP = 120, MVP_CASH = 280;
const HUM_XP = 12, HUM_CASH = 25;
const KILL_CAP = 40;

function board(stats, fresh) {
  return COSMETIC_IDS.map(id => {
    const it = BY_ID[id];
    const p = it && it.progress ? it.progress(stats || {}) : { have: 0, need: 1, label: '' };
    return { id, name: it ? it.name : id, kind: it ? it.kind : '', have: p.have | 0, need: p.need | 0, label: p.label || '', fresh: !!(fresh && fresh.has(id)) };
  });
}

/**
 * Grant everything a finished match pays. Call once per player per match.
 * @param {{ mode: string, won: boolean, kills: number, mvp: boolean, hums?: number, payCash?: (n: number, why: string) => void }} o
 * @returns {{ mode, won, mvp, kills, xp, cash, winXp, winCash, mvpXp, mvpCash, unlocked, cosmetics }}
 */
export function grantMatchRewards(o = {}) {
  const mode = o.mode || 'gungame';
  const won = !!o.won;
  const mvp = !!o.mvp;
  const kills = Math.max(0, Math.min(KILL_CAP, o.kills | 0));
  const hums = Math.max(0, Math.min(20, o.hums | 0));
  const winXp = won ? WIN_XP : 0, winCash = won ? WIN_CASH : 0;
  const mvpXp = mvp ? MVP_XP : 0, mvpCash = mvp ? MVP_CASH : 0;
  const xp = BASE_XP + kills * KILL_XP + hums * HUM_XP + winXp + mvpXp;
  const cash = BASE_CASH + kills * KILL_CASH + hums * HUM_CASH + winCash + mvpCash;

  // Shared wallet (town bag when payCash is passed, otherwise the career save via addXP's level-up path is separate).
  if (cash > 0 && typeof o.payCash === 'function') {
    try { o.payCash(cash, mode === 'gungame' ? 'Gun Game' : mode); } catch (e) { /* wallet */ }
  }
  // Career rank XP (src/ui/ranks.js addXP — the same ladder as Story, Survival and Quiet Falls).
  try { addXP(xp, 'Gun Game'); } catch (e) { /* rank */ }

  // Mode cosmetics: Gun Game Gold (5 wins), Gun Runner title (1 win), Ladder Badge (10 kills).
  let unlocked = [];
  let cosmetics = board({}, new Set());
  try {
    const before = new Set((getRewards().unlocked) || []);
    const delta = { ggKills: kills };
    if (won) delta.ggWins = 1;
    if (mvp) delta.ggMvps = 1;
    addStats(delta);
    const st = (getRewards().stats) || {};
    const after = getRewards().unlocked || [];
    const fresh = new Set(after.filter(id => COSMETIC_IDS.includes(id) && !before.has(id)));
    unlocked = [...fresh].map(id => { const it = BY_ID[id]; return { id, name: it ? it.name : id, kind: it ? it.kind : '' }; });
    cosmetics = board(st, fresh);
  } catch (e) { /* cosmetics */ }

  const summary = { mode, won, mvp, kills, hums, xp, cash, winXp, winCash, mvpXp, mvpCash, unlocked, cosmetics };

  // INTEGRATOR HOOK — season pass XP, daily challenges and ranked.
  // Add those calls here (or listen for `atq:matchrewards`). This is the only grant site.
  try {
    if (typeof dispatchEvent === 'function') dispatchEvent(new CustomEvent('atq:matchrewards', { detail: summary }));
  } catch (e) { /* hook */ }

  try { if (mode === 'gungame') reportRankedResult({ mode: 'gungame', won, kills, mvp }); } catch (e) { /* ranked */ } /* RANKED-HOOK */
  return summary;
}
