// MATCH REWARDS — the one door every mode uses for cash, XP, the MVP / winner bonus, and mode cosmetics.
// Season pass, daily challenges and ranked hook the `atq:match-rewards` event later. Do not grant match rewards anywhere else.
import { itemOf } from '../game/cosItems.js';
import { writeSave } from '../game/data.js';
import { reportRankedResult } from './ranked.js'; // RANKED-HOOK: report only, this grant stays the one payout

// Infection cosmetics (trophy: true in cosItems.js — won here, never sold).
export const INF_COSMETICS = [
  { id: 'ws_inf_rot', when: 'kill', name: 'Rotbloom' },
  { id: 'cj_inf_horde', when: 'win', name: 'Horde Hoodie' },
  { id: 'ch_inf_zero', when: 'mvp', name: 'Patient Zero Cap' },
];

function earnInfection(c, { won, kills, mvp }) {
  if (c.when === 'win') return !!won;
  if (c.when === 'kill') return (kills | 0) > 0;
  if (c.when === 'mvp') return !!mvp;
  return false;
}

/**
 * Grant one match's rewards. `pay(n)` adds in-game cash. `addXP(n)` adds career XP.
 * Returns { mode, won, kills, mvp, cash, xp, cosmetics: [{ id, name }] }.
 */
export function grantMatchRewards({ mode, won = false, kills = 0, mvp = false, cash = 0, xp = 0, pay, addXP, save } = {}) {
  const out = { mode: mode || '', won: !!won, kills: kills | 0, mvp: !!mvp, cash: 0, xp: 0, cosmetics: [] };
  const n = Math.max(0, Math.round(+cash || 0));
  if (n && pay) { try { pay(n); out.cash = n; } catch (e) { /* wallet */ } }
  const x = Math.max(0, Math.floor(+xp || 0));
  if (x && addXP) { try { addXP(x); out.xp = x; } catch (e) { /* xp */ } }
  if (mode === 'infection' && save) {
    const have = Array.isArray(save.cosmetics) ? save.cosmetics : [];
    const add = [];
    for (const c of INF_COSMETICS) {
      if (!earnInfection(c, out) || have.includes(c.id) || !itemOf(c.id)) continue;
      add.push(c);
    }
    if (add.length) {
      save.cosmetics = [...new Set([...have, ...add.map(c => c.id)])];
      out.cosmetics = add.map(c => ({ id: c.id, name: (itemOf(c.id) && itemOf(c.id).name) || c.name }));
      try { writeSave(localStorage, save); } catch (e) { /* save */ }
    }
  }
  try { dispatchEvent(new CustomEvent('atq:match-rewards', { detail: out })); } catch (e) { /* hook */ }
  if (mode === 'infection') { try { reportRankedResult({ mode: 'infection', won: out.won, kills: out.kills, mvp: out.mvp }); } catch (e) { /* ranked */ } } // RANKED-HOOK
  return out;
}
