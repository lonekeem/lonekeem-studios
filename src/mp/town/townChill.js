// Town chill pack (Keem t1270u/t1271u): STREET RACES + FISHING + COOKING for the online multiplayer zombie town.
// One attach point for town.js; the real work lives in townRaces.js, townFishing.js and townChillItems.js (item + recipe tables).
import { attachRaces } from './townRaces.js';
import { attachFishing } from './townFishing.js';
import { ensureCss } from './townChillUi.js';
import { resolveQuality } from '../../game/quality.js';

/** o: { scene, net, me, bag, toast, aud, root, solo, heightAt(x,z), getZ(), fires(), save(), payCash(n, why), myName(), feed(html, mine), blocked() } */
export function attachTownChill(o) {
  ensureCss();
  const lowQ = () => { try { return resolveQuality().Q.name === 'low'; } catch (e) { return false; } };
  const ctx = Object.assign({ lowQ }, o);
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
