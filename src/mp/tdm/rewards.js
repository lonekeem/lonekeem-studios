// MARK: grantMatchRewards is the ONLY place a match pays XP, cash and cosmetics.
// Season pass, daily challenges and ranked should listen for `atq:match-rewards`
// (detail: { mode, won, kills, mvp, xp, cash, cosmetics, lines }) and not pay on their own.
// The XP curve matches xpFor() in src/game/data.js (120*lvl + 40*lvl*lvl).

const xpFor = (lvl) => 120 * lvl + 40 * lvl * lvl;

// Mode cosmetics are real wardrobe ids (src/mp/catalog.js) so they can be worn after the match.
const COSMETICS = {
  tdm: [
    { id: 'goggles', name: 'Night watch goggles', when: () => true },
    { id: 'jersey', name: 'Court jersey', when: (o) => !!o.won },
    { id: 'hardhat', name: 'Yard hard hat', when: (o) => !!o.mvp },
  ],
};

/**
 * grantMatchRewards({ mode, won, kills, mvp, save })
 *   save  optional story/town wallet ({ xp, level, cash, cosmetics }). Mutated in place.
 *   returns the receipt the results screen should show.
 */
export function grantMatchRewards({ mode = 'tdm', won = false, kills = 0, mvp = false, save = null } = {}) {
  const k = Math.max(0, Math.min(40, kills | 0));
  const win = !!won, best = !!mvp;
  const xp = 50 + k * 15 + (win ? 100 : 0) + (best ? 60 : 0);
  const cash = 30 + k * 8 + (win ? 75 : 0) + (best ? 45 : 0);
  const owned = new Set(save && Array.isArray(save.cosmetics) ? save.cosmetics : []);
  const cosmetics = [];
  for (const c of COSMETICS[mode] || []) {
    if (!c.when({ won: win, mvp: best, kills: k })) continue;
    if (owned.has(c.id)) continue;
    owned.add(c.id);
    cosmetics.push({ id: c.id, name: c.name });
  }
  let levels = 0;
  if (save) {
    save.xp = (save.xp | 0) + xp;
    save.cash = (save.cash | 0) + cash;
    save.level = save.level || 1;
    let guard = 0;
    while (save.xp >= xpFor(save.level) && guard++ < 40) { save.xp -= xpFor(save.level); save.level++; levels++; }
    if (cosmetics.length) save.cosmetics = [...owned];
  }
  const lines = ['+' + xp + ' XP', '+$' + cash];
  if (win) lines.push('Win bonus');
  if (best) lines.push('MVP bonus');
  for (const c of cosmetics) lines.push('Unlocked: ' + c.name);
  const detail = { mode, won: win, kills: k, mvp: best, xp, cash, levels, cosmetics, lines };
  try {
    if (typeof dispatchEvent === 'function') dispatchEvent(new CustomEvent('atq:match-rewards', { detail }));
    else if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('atq:match-rewards', { detail }));
  } catch (e) { /* no window */ }
  return detail;
}
