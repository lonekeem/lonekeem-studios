// Match rewards for every online mode, then the ranked report.
//
// Each mode calls grantMatchRewards once, at the real end of a match:
//
//   import { grantMatchRewards as grantModeRewards } from '../mp/matchRewards.js';
//   export function grantMatchRewards(r) {
//     return grantModeRewards({ mode: 'tdm', won: !!r.won, kills: r.kills, mvp: !!r.mvp, deaths: r.deaths });
//   }
//
// Prop Hunt already does this (src/mp/town/propHunt.js). Infection, Team Deathmatch,
// Gun Game and Free-for-all should export the same function with their own mode id.
// You can also call grantModeRewards directly. deaths may be omitted.
//
// That pays cash and career XP for the match, then calls
//   reportRankedResult({ mode, won, kills, mvp, deaths })
// with the same fields. deaths is optional. A rank-up also pays the cash and XP
// in result.bonus (see payRankBonus, called from reportRankedResult).
//
// Modes: prophunt (wired, src/mp/town/propHunt.js), infection, tdm, gungame, ffa.
// Story, Survival, and free-roam Quiet Falls do not call this.
import { RANKED_MODES, reportRankedResult } from './ranked.js';

export const MATCH_CASH = { win: 120, loss: 30, kill: 20, mvp: 80 };
export const MATCH_XP = { win: 36, loss: 10, kill: 6, mvp: 18 };
export const MATCH_KILL_CAP = 8;

/** Cash and career XP for one match. Same numbers in every ranked mode. */
export function matchPayout(input = {}) {
  const k = Math.max(0, Math.min(MATCH_KILL_CAP, Math.floor(+input.kills || 0)));
  const won = !!input.won;
  const mvp = !!input.mvp;
  return {
    cash: (won ? MATCH_CASH.win : MATCH_CASH.loss) + k * MATCH_CASH.kill + (mvp ? MATCH_CASH.mvp : 0),
    xp: (won ? MATCH_XP.win : MATCH_XP.loss) + k * MATCH_XP.kill + (mvp ? MATCH_XP.mvp : 0),
    kills: k,
  };
}

function townApi() {
  try {
    const T = typeof window !== 'undefined' && window.__mpTown;
    return T && document.body.classList.contains('mptown') && T.bag ? T : null;
  } catch (e) { return null; }
}

export function payCash(n) {
  n = Math.floor(+n || 0);
  if (n <= 0 || typeof window === 'undefined') return 0;
  try {
    const T = townApi();
    if (T) {
      T.bag.add('cash', n);
      try { T.syncBagToSave && T.syncBagToSave(); } catch (e) { /* wallet */ }
      return T.bag.count('cash') | 0;
    }
    const live = window.__atq && window.__atq.save;
    if (live) {
      live.cash = (live.cash | 0) + n;
      try { const g = window.__atq.game; if (g && g.save && g.save !== live) g.save.cash = live.cash; } catch (e) { /* ignore */ }
      import('../game/data.js').then(m => m.writeSave(localStorage, live)).catch(() => {});
      return live.cash | 0;
    }
    import('../game/data.js').then(m => {
      const s = m.loadSave(localStorage) || m.defaultSave();
      s.cash = (s.cash | 0) + n;
      m.writeSave(localStorage, s);
    }).catch(() => {});
    return n;
  } catch (e) { return 0; }
}

export function payXp(n) {
  n = Math.floor(+n || 0);
  if (n <= 0 || typeof window === 'undefined') return null;
  import('../ui/ranks.js').then(m => { try { m.addXP(n, 'ranked'); } catch (e) { /* xp */ } }).catch(() => {});
  return { xp: n };
}

/** Rank-up cash and career XP. reportRankedResult calls this when bonus.cash or bonus.xp is set. */
export function payRankBonus(bonus) {
  if (!bonus) return { cash: 0, xp: 0 };
  const cash = Math.max(0, bonus.cash | 0);
  const xp = Math.max(0, bonus.xp | 0);
  if (cash) payCash(cash);
  if (xp) payXp(xp);
  return { cash, xp };
}

/**
 * One call at the end of an online match.
 * input: { mode, won, kills, mvp, deaths? }
 * mode is prophunt | infection | tdm | gungame | ffa.
 */
export function grantMatchRewards(input = {}) {
  if (!input || !RANKED_MODES.includes(input.mode)) return null;
  const match = matchPayout(input);
  payCash(match.cash);
  payXp(match.xp);
  const ranked = reportRankedResult({
    mode: input.mode,
    won: !!input.won,
    kills: input.kills,
    deaths: input.deaths,
    mvp: !!input.mvp,
  });
  const bonus = (ranked && ranked.bonus) || { cash: 0, xp: 0, divisions: 0 };
  return {
    ok: true, mode: input.mode, match, bonus,
    cash: match.cash + (bonus.cash || 0),
    xp: match.xp + (bonus.xp || 0),
    ranked,
  };
}
