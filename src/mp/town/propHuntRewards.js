// PROP HUNT rewards - the ONLY place Prop Hunt end-of-round payouts grant cash, XP or cosmetics (same idea as src/mp/gungame/rewards.js).
// Keem's rule: every mode pays through one grantMatchRewards({ mode, won, kills, mvp }). Lone Keem Studios.
import { addXP } from '../../ui/ranks.js';

const MVP_XP = 60, MVP_CASH = 150;

/**
 * Pay everything one finished Prop Hunt round gives the local player. Call once per player per round.
 * @param {{ mode?: string, won: boolean, kills?: number, mvp?: boolean, baseCash?: number, prog?: object|null, progInput?: object, payCash?: (n: number, why: string) => void }} o
 *   kills = hunter catches this round. baseCash = the round payout (survive / win / catches). prog = the Prop Hunt progression (XP, levels, locker, streak / first-win bonus).
 * @returns {{ mode, won, mvp, kills, xp, cash, baseCash, progCash, mvpXp, mvpCash, RW, unlocked }}
 */
export function grantMatchRewards(o = {}) {
  const mode = o.mode || 'prophunt';
  const won = !!o.won, mvp = !!o.mvp, kills = Math.max(0, Math.min(20, o.kills | 0));
  const baseCash = Math.max(0, Math.round(+o.baseCash || 0));
  // Prop Hunt progression: its own XP + levels + locker cosmetics (paint jobs, trails, prop finishes), streaks, first win, daily challenges.
  let RW = null; if (o.prog && typeof o.prog.rewardsForRound === 'function') { try { RW = o.prog.rewardsForRound(o.progInput || {}); } catch (e) { console.warn('[ph rewards] progression', e); } }
  const progCash = RW ? Math.max(0, Math.round(+RW.cash || 0)) : 0;
  const mvpXp = mvp ? MVP_XP : 0, mvpCash = mvp ? MVP_CASH : 0;
  const cash = baseCash + progCash + mvpCash;
  const xp = (RW ? Math.max(0, Math.round(+RW.xp || 0)) : 0) + mvpXp;
  if (cash > 0 && typeof o.payCash === 'function') { try { o.payCash(cash, 'Prop Hunt round'); } catch (e) { /* wallet */ } }
  // career rank XP (the same ladder as Story, Survival, Quiet Falls and Gun Game)
  if (xp > 0) { try { addXP(xp, 'Prop Hunt'); } catch (e) { /* rank */ } }
  const unlocked = RW && Array.isArray(RW.ups) ? RW.ups.slice() : [];
  const summary = { mode, won, mvp, kills, xp, cash, baseCash, progCash, mvpXp, mvpCash, RW, unlocked };
  try { if (typeof dispatchEvent === 'function') dispatchEvent(new CustomEvent('atq:matchrewards', { detail: summary })); } catch (e) { /* hook */ }
  return summary;
}
