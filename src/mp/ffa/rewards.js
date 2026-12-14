// FREE-FOR-ALL rewards. EVERY payout for a finished match goes through grantMatchRewards.
// Cash uses the shared wallet (town bag when a match is open, otherwise the story save).
// XP uses career rank (ui/ranks.js addXP). The block at the bottom is the only place to
// also feed Survivor Pass XP, daily challenges, or a future ranked ladder.
import { writeSave } from '../../game/data.js';
import { addXP } from '../../ui/ranks.js';
import { addXp } from '../../ui/survivorPass.js';
import { grantTitle } from '../../ui/weekly.js';
import { reportRankedResult } from '../ranked.js'; // RANKED-HOOK: report only, this file stays the one payout

const CAREER_KEY = 'atq.ffa.career.v1';
const ls = () => { try { return localStorage; } catch (e) { return null; } };

/** Mode cosmetics. Wins are counted inside grantMatchRewards. Not sold in the shop (trophy items). */
export const FFA_COSMETICS = [
  { id: 'ch_ffa_badge', kind: 'badge', name: 'Pit Badge Cap', need: 1, blurb: 'Purple cap. Win 1 Free-for-all.' },
  { id: 'ffa_ace', kind: 'title', name: 'Free-for-all Ace', need: 5, blurb: 'Title. Win 5 Free-for-all matches.' },
  { id: 'ws_ffa', kind: 'skin', name: 'Pit Violet', need: 10, blurb: 'Weapon skin. Win 10 Free-for-all matches.' },
];

function readCareer() {
  try { const d = JSON.parse((ls() && ls().getItem(CAREER_KEY)) || 'null'); if (d && typeof d === 'object') return { wins: d.wins | 0, kills: d.kills | 0 }; } catch (e) { /* ignore */ }
  return { wins: 0, kills: 0 };
}
function writeCareer(c) { try { ls() && ls().setItem(CAREER_KEY, JSON.stringify({ v: 1, wins: c.wins | 0, kills: c.kills | 0 })); } catch (e) { /* ignore */ } }

function liveSave() {
  const s = (typeof window !== 'undefined' && window.__atq && window.__atq.save) || null;
  if (s) { if (!Array.isArray(s.cosmetics)) s.cosmetics = []; return s; }
  return null;
}
function ownCosmetic(id) {
  const s = liveSave(); return !!(s && s.cosmetics.includes(id));
}
function giveCosmetic(id) {
  const s = liveSave(); if (!s || s.cosmetics.includes(id)) return false;
  s.cosmetics = [...new Set([...s.cosmetics, id])];
  try { writeSave(ls() || localStorage, s); } catch (e) { /* save */ }
  return true;
}

function payCash(n) {
  n = Math.max(0, Math.round(n)); if (!n) return 0;
  try {
    const T = window.__mpTown;
    if (T && T.bag && T.bag.give) { T.bag.give('cash', n); T.syncBagToSave && T.syncBagToSave(); return n; }
  } catch (e) { /* town wallet */ }
  const s = liveSave(); if (s) { s.cash = (s.cash | 0) + n; try { writeSave(ls() || localStorage, s); } catch (e) { /* save */ } }
  return n;
}

function payout(kills, mvp, place, won) {
  const p = (mvp || won) ? 1 : (place | 0);
  let cash = 40 + (kills | 0) * 20;
  let xp = 15 + (kills | 0) * 10;
  if (p === 1) { cash += 500; xp += 120; }
  else if (p === 2) { cash += 280; xp += 70; }
  else if (p === 3) { cash += 150; xp += 40; }
  return { cash, xp, place: p };
}

let lastKey = '';
let lastResult = null;

/**
 * Grant one finished match. Call this once. Do not pay cash, XP, or cosmetics anywhere else.
 * @param {{ mode?: string, won?: boolean, kills?: number, mvp?: boolean, place?: number, matchId?: string }} opts
 * place is optional (1 = winner). mvp / won are the 1st-place bonus. Top 3 use place 2 and 3.
 */
export function grantMatchRewards({ mode = 'ffa', won = false, kills = 0, mvp = false, place = 0, matchId = '' } = {}) {
  if (matchId && matchId === lastKey && lastResult) return lastResult;
  kills = Math.max(0, kills | 0);
  const pay = payout(kills, !!mvp, place, !!won);
  const cash = payCash(pay.cash);
  let xp = 0;
  try { const r = addXP(pay.xp, mode + (pay.place === 1 ? '-win' : '')); xp = r ? pay.xp : pay.xp; } catch (e) { xp = 0; }

  const unlocks = [];
  let career = readCareer();
  if (mode === 'ffa') {
    career = { wins: career.wins + (won || mvp || pay.place === 1 ? 1 : 0), kills: career.kills + kills };
    writeCareer(career);
    for (const c of FFA_COSMETICS) {
      if (career.wins < c.need) continue;
      let fresh = false;
      if (c.kind === 'title') {
        try { const g = grantTitle(c.id, false); fresh = !!(g && g.newly); } catch (e) { /* title */ }
      } else fresh = giveCosmetic(c.id);
      if (fresh) unlocks.push({ id: c.id, kind: c.kind, name: c.name });
    }
  }

  const track = FFA_COSMETICS.map(c => ({
    id: c.id, kind: c.kind, name: c.name, blurb: c.blurb, need: c.need,
    have: mode === 'ffa' ? career.wins : 0,
    unlocked: c.kind === 'title' ? career.wins >= c.need : ownCosmetic(c.id),
  }));

  // Integrator hooks — keep every extra reward inside this function.
  // Survivor Pass XP (the pass that is on main today).
  try { addXp(pay.xp, mode); } catch (e) { /* pass */ }
  // Daily challenges: no Free-for-all dailies yet. A future bump goes here.
  // Ranked ladder: career XP above is the ranked track. A separate ladder would go here.

  try { if (mode === 'ffa') reportRankedResult({ mode: 'ffa', won: !!(won || mvp || pay.place === 1), kills, mvp: !!mvp || pay.place === 1 }); } catch (e) { /* ranked */ } /* RANKED-HOOK */
  lastKey = matchId || '';
  lastResult = { mode, won: !!(won || mvp || pay.place === 1), kills, mvp: !!mvp || pay.place === 1, place: pay.place, cash, xp, unlocks, track, wins: career.wins };
  return lastResult;
}
