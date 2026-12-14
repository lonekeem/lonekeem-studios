// Town chill pack (Keem t1270u/t1271u): STREET RACES + FISHING + COOKING for the online multiplayer zombie town.
// One attach point for town.js; the real work lives in townRaces.js, townFishing.js and townChillItems.js (item + recipe tables).
import { attachRaces } from './townRaces.js';
import { attachFishing } from './townFishing.js';
import { ensureCss } from './townChillUi.js';
import { resolveQuality } from '../../game/quality.js';
import { writeSave } from '../../game/data.js';
import { itemOf } from '../../game/cosItems.js';
import { addXP } from '../../ui/ranks.js';
import { addXp } from '../../ui/survivorPass.js';

// Wearable rewards (real Cosmetics Shop items). Winning unlocks them into save.cosmetics.
const COS = {
  race: 'ch_tac_cap',
  raceMvp: 'cj_zip_red',
  fish: 'ch_bucket_tan',
  fishMvp: 'ch_beanie_orange',
  cook: 'ch_beanie_gray',
};

/**
 * ONE reward grant for every chill mode (street race, fishing, cooking).
 * Pays career XP (ranks), Survivor Pass XP, match cash, and a mode cosmetic.
 * Season pass, daily challenges and ranked hook the `atq:matchreward` event.
 * Do not grant XP, match cash or cosmetics anywhere else in this pack.
 * Selling fish at the stand is a shop trade, not a match, so it does not come through here.
 * info: { mode, won, kills, mvp, cash, why }
 */
export function grantMatchRewards(o, info) {
  const mode = String((info && info.mode) || 'race');
  const won = !!(info && info.won);
  const mvp = !!(info && info.mvp);
  const kills = Math.max(0, (info && info.kills) | 0);
  const cash = Math.max(0, Math.round((info && info.cash) || 0));
  let xp = 0;
  if (mode === 'race') xp = 40 + (mvp ? 50 : won ? 20 : 0) + Math.min(20, kills * 2);
  else if (mode === 'fish') xp = mvp ? 28 : 8;
  else if (mode === 'cook') xp = 15;
  const ids = [];
  if (mode === 'race') { ids.push(COS.race); if (mvp) ids.push(COS.raceMvp); }
  else if (mode === 'fish') { ids.push(COS.fish); if (mvp) ids.push(COS.fishMvp); }
  else if (mode === 'cook') ids.push(COS.cook);
  const cosmetics = [];
  try {
    const sv = (typeof window !== 'undefined' && window.__atq && window.__atq.save) || null;
    const have = new Set((sv && sv.cosmetics) || []);
    let changed = false;
    for (const id of ids) {
      const it = itemOf(id); if (!it) continue;
      const fresh = !have.has(id);
      if (fresh && sv) { have.add(id); changed = true; }
      cosmetics.push({ id, name: it.name, fresh });
    }
    if (changed && sv) { sv.cosmetics = [...have]; try { writeSave(localStorage, sv); } catch (e) { /* save */ } }
  } catch (e) { /* cosmetics */ }
  try { if (xp) addXP(xp, 'chill-' + mode); } catch (e) { /* rank */ }
  try { if (xp) addXp(xp, 'chill-' + mode); } catch (e) { /* pass */ }
  if (cash && o && o.payCash) { try { o.payCash(cash, (info && info.why) || mode); } catch (e) { /* wallet */ } }
  const detail = { mode, won, kills, mvp, xp, cash, cosmetics, why: (info && info.why) || '' };
  try { dispatchEvent(new CustomEvent('atq:matchreward', { detail })); } catch (e) { /* hook */ }
  return detail;
}

/** o: { scene, net, me, bag, toast, aud, root, solo, col, heightAt(x,z), getZ(), fires(), save(), payCash(n, why), myName(), feed(html, mine), blocked() } */
export function attachTownChill(o) {
  ensureCss();
  const lowQ = () => { try { return resolveQuality().Q.name === 'low'; } catch (e) { return false; } };
  const grant = (info) => grantMatchRewards(o, info);
  const ctx = Object.assign({ lowQ, grant }, o);
  const RC = attachRaces(ctx); const FS = attachFishing(ctx);
  let w = 0; const warn = (k, e) => { if (w++ < 4) console.warn('[townChill] ' + k, e); };
  return {
    RC, FS,
    acts(px, pz) { const L = []; try { L.push(...RC.acts(px, pz)); } catch (e) { warn('race acts', e); } try { if (!(o.blocked && o.blocked())) L.push(...FS.acts(px, pz)); } catch (e) { warn('fish acts', e); } return L; },
    update(dt) { try { RC.update(dt); } catch (e) { warn('race', e); } try { FS.update(dt); } catch (e) { warn('fish', e); } },
    onEvt(e, from) { try { if (RC.onEvt(e, from)) return true; } catch (er) { warn('race evt', er); } try { if (FS.onEvt(e, from)) return true; } catch (er) { warn('fish evt', er); } return false; },
    mini(g, X, Z2, MS) { try { g.save(); FS.mini(g, X, Z2, MS); RC.mini(g, X, Z2, MS); g.restore(); } catch (e) { warn('mini', e); } },
    onEat(id) { try { FS.onEat(id); } catch (e) { warn('eat', e); } },
    dmgMul() { try { return FS.dmgMul(); } catch (e) { return 1; } },
    dispose() { try { RC.dispose(); } catch (e) { warn('race dispose', e); } try { FS.dispose(); } catch (e) { warn('fish dispose', e); } },
  };
}
