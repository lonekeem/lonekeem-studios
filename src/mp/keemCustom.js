// Lone Keem's multiplayer look. The default stays the exact v1.9.70 Story Keem mesh
// (skin.keem_story). Once he customizes hair, face, clothes, hats or accessories,
// the saved look is a full modular Avatar dress, still tagged exclusive so his
// voice and "Play as Keem" identity stay. Story mode never reads this file.
import * as K from './look.js';
import { KEEM_SKIN } from './keemStory.js';
import { skinToT } from './storeLook.js';
import * as C from './catalog.js';

export const KEEM_LOOK_KEY = 'atq.mp.keemLook';

const piece = (id, c, p = 0, c2 = '#ffffff', extra = {}) => ({ id, c, c2, p, ...extra });

/** Modular reconstruction used in the creator and when he has customized. Closest match to the v1.9.70 varsity / cap / glasses / jaw beard look. */
export function keemDefaultLook() {
  const L = K.defaultLook('mp_m1');
  L.name = 'Keem';
  L.exclusive = KEEM_SKIN;
  L.skin = { t: skinToT('#6a4430'), u: .15 };
  L.morph = { jaw: .1, faceW: .05 };
  L.eyes = { s: 0, col: '#2a1608', size: .2, space: 0, tilt: 0, lash: 0 };
  L.brows = { s: 3, thick: .2, arch: 0, col: '#0b0806', slit: 0, slitSide: 0 };
  L.nose = { s: 2 };
  L.mouth = { s: 1, full: 0, width: 0, col: null };
  L.ears = { s: 0 };
  L.makeup = { shadow: 0, shadowCol: '#7a4a8a', liner: 0, blush: 0, lip: 0, lipCol: '#b2264a' };
  L.skinx = { freckles: 0, moles: 0, scar: 0, scarSide: 1, tattoo: 0, tattooCol: '#1c2a3a', age: 0 };
  L.hair = { id: 'crew', c: '#0b0806', c2: '#1a1410', hl: .15 };
  L.beard = { id: 'strap', c: '#0b0806', len: .45, dens: .9 };
  L.stache = { id: 'none', c: null, len: .3, dens: .8 };
  L.mask = null;
  L.worn = {
    top: piece('tee', '#f4f3ee'),
    jacket: piece('varsity', '#16161a', 0, '#efe6cf'),
    pants: piece('cargojog', '#a2a6ac'),
    shoes: piece('chunky', '#17171a', 0, '#1b1c1f', { sole: '#1b1c1f' }),
    gloves: null
  };
  L.acc = {
    hat: { id: 'capback', m: 3, g: 0, c: '#26272b', c2: '#26272b', p: 0 },
    glasses: { id: 'thinclear', m: 3, g: 0, c: '#1b1b1d', c2: '#fff', p: 0 },
    earL: null, earR: null, pierce: [], neck: null, wristL: null, wristR: null,
    ringL: null, ringR: null, bag: null, belt: null, chair: null
  };
  L.keemCustom = false;
  return L;
}

export const KEEM_DEFAULT_SEL = {
  outfit: 'varsityB', hair: 'crop', hairColor: '#0b0806', face: 'keem', beard: 'jaw',
  skin: '#6a4430', eyes: '#2a1608', pack: false, glasses: true, build: 1, base: 'mp_m1', parts: {}
};

function low(v) { return String(v || '').toLowerCase(); }
function pieceSig(p) {
  if (!p) return 'none';
  return [p.id || '', low(p.c), low(p.c2), p.p || 0].join(':');
}
function accSig(p) {
  if (!p) return 'none';
  return [p.id || '', p.m ?? '', p.g ?? '', low(p.c), low(p.c2)].join(':');
}

/** True when the modular look still matches the original default (so we keep the exact story mesh). */
export function isDefaultKeemDress(look) {
  if (!look || !look.worn) return true;
  const D = keemDefaultLook();
  if ((look.hair && look.hair.id) !== D.hair.id || low(look.hair && look.hair.c) !== low(D.hair.c)) return false;
  if ((look.beard && look.beard.id) !== D.beard.id) return false;
  if ((look.stache && look.stache.id) !== 'none') return false;
  if ((look.brows && look.brows.s) !== D.brows.s) return false;
  if ((look.eyes && look.eyes.s) !== D.eyes.s || low(look.eyes && look.eyes.col) !== low(D.eyes.col)) return false;
  if (look.skin && D.skin && (Math.abs((look.skin.t || 0) - D.skin.t) > 0.03 || Math.abs((look.skin.u || 0) - (D.skin.u || 0)) > 0.08)) return false;
  if (look.voice && look.voice !== 'jamal') return false;
  const mk = look.makeup || {};
  if ((mk.shadow | 0) || (mk.liner | 0) || (mk.blush | 0) || (mk.lip | 0)) return false;
  if ((look.nose && look.nose.s) !== D.nose.s) return false;
  if ((look.mouth && look.mouth.s) !== D.mouth.s) return false;
  for (const sl of ['top', 'jacket', 'pants', 'shoes']) {
    if (pieceSig(look.worn && look.worn[sl]) !== pieceSig(D.worn[sl])) return false;
  }
  if (look.worn && look.worn.gloves) return false;
  const A = look.acc || {}, B = D.acc;
  if (accSig(A.hat) !== accSig(B.hat)) return false;
  if (accSig(A.glasses) !== accSig(B.glasses)) return false;
  if (A.earL || A.earR || (A.pierce && A.pierce.length) || A.neck || A.bag || A.belt || A.chair) return false;
  if (A.hat && A.hat.id === 'hijab') return false;
  return true;
}

/** True when Play as Keem should spawn the modular Avatar (real clothing / hair / hat swaps). */
export function isKeemCustomLook(look) {
  return !!(look && look.exclusive === KEEM_SKIN && look.keemCustom && look.worn && !isDefaultKeemDress(look));
}

export function loadKeemCustom() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEEM_LOOK_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return null;
    const L = K.normalize(raw);
    L.name = 'Keem';
    L.exclusive = KEEM_SKIN;
    L.keemCustom = true;
    if (L.acc && L.acc.hat && L.acc.hat.id === 'hijab') L.acc.hat = null;
    if (isDefaultKeemDress(L)) return null;
    return L;
  } catch (e) { return null; }
}

export function saveKeemCustom(look) {
  if (!look || isDefaultKeemDress(look)) { clearKeemCustom(); return null; }
  const L = K.normalize(look);
  L.name = 'Keem';
  L.exclusive = KEEM_SKIN;
  L.keemCustom = true;
  if (L.acc && L.acc.hat && L.acc.hat.id === 'hijab') L.acc.hat = null;
  try { localStorage.setItem(KEEM_LOOK_KEY, JSON.stringify(L)); } catch (e) { /* quota */ }
  return L;
}

export function clearKeemCustom() {
  try { localStorage.removeItem(KEEM_LOOK_KEY); } catch (e) { /* ignore */ }
}


const HAIR_REV = { crew: 'crop', curlfade: 'hightop', afro: 'afro', curlcrop: 'curls', afropuffs: 'puffs', braids2: 'braids', cornrows: 'cornrows', dreads: 'locs', waves: 'waves', buzz: 'buzz', pixie: 'pixie', longwave: 'wavy', longcurl: 'curly', messy: 'short', slickback: 'slick', longstr: 'long', manbun: 'bun', ponylow: 'ponytail', mohawk: 'mohawk', receding: 'balding', bald: 'bald' };
const BEARD_REV = { none: 'none', stubble: 'stubble', strap: 'jaw', goatee: 'goatee', full: 'full', boxed: 'boxed', lumber: 'lumber', circle: 'circle', soul: 'soul', curtain: 'curtain' };

/** Story-format sel + catalog parts so the creator highlights what Lone Keem is wearing. */
export function selFromKeemLook(look) {
  const sel = Object.assign({}, KEEM_DEFAULT_SEL, { parts: {} });
  if (!look) return sel;
  if (look.hair) { sel.hair = HAIR_REV[look.hair.id] || (C.HAIR.some(h => h[0] === look.hair.id && h[0] !== 'bald') ? look.hair.id : sel.hair); if (look.hair.c) sel.hairColor = look.hair.c; }
  if (look.beard) sel.beard = BEARD_REV[look.beard.id] || sel.beard;
  sel.glasses = !!(look.acc && look.acc.glasses);
  sel.parts = {};
  if (look.worn) {
    for (const sl of ['top', 'jacket', 'pants', 'shoes', 'gloves']) {
      const p = look.worn[sl];
      sel.parts[sl] = p && p.id ? { id: p.id, c: p.c, c2: p.c2, p: p.p, sole: p.sole } : 'none';
    }
  }
  if (look.acc) {
    for (const sl of ['hat', 'glasses', 'earL', 'earR', 'neck', 'bag', 'belt']) {
      const p = look.acc[sl];
      sel.parts[sl] = p && p.id ? { id: p.id, c: p.c, c2: p.c2, m: p.m, g: p.g } : 'none';
    }
    if (look.acc.pierce && look.acc.pierce.length) sel.parts.pierce = look.acc.pierce.slice();
  }
  return sel;
}
if (typeof window !== 'undefined') window.__atqKeemCustom = { keemDefaultLook, isKeemCustomLook, isDefaultKeemDress, loadKeemCustom, saveKeemCustom, clearKeemCustom, selFromKeemLook, KEEM_LOOK_KEY, KEEM_DEFAULT_SEL };
