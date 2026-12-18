// Shared bag upgrades: carry-capacity tiers plus style/colour customization.
// Bags are a back accessory only — they never replace a character's body, outfit or face.
// Original cartoon designs, no logos. Cash is shared across modes. Cloud save is the usual atq3_save write.

export const BAG_DEFAULT_CAP = 26;

export const BAG_TIERS = [
  { id: 'daypack', name: 'Daypack', cap: 40, price: 400, desc: 'A sturdy everyday pack. More room for loot, still light on your back.' },
  { id: 'hiking', name: 'Hiking pack', cap: 64, price: 950, desc: 'Tall trail pack. Holds a long run of ammo, food and meds.' },
  { id: 'tactical', name: 'Tactical pack', cap: 100, price: 1900, desc: 'Pouches and straps for a heavy load. Built for long fights.' },
  { id: 'hauler', name: 'Hauler duffel', cap: 160, price: 3500, desc: 'A big carry-all. Almost never leave loot behind.' },
  { id: 'endless', name: 'Endless pack', cap: Infinity, price: 8000, desc: 'The top bag. Holds as much as you can find, for a big price.' },
];

export const BAG_STYLES = [
  { id: 'backpack', name: 'Backpack', catalog: 'pack' },
  { id: 'duffel', name: 'Duffel', catalog: 'duffel' },
  { id: 'tactical', name: 'Tactical', catalog: 'tactical' },
  { id: 'hiking', name: 'Hiking', catalog: 'hiking' },
];

export const BAG_COLORS = [
  { id: 'olive', name: 'Olive', c: '#2e3a2a', c2: '#3a4632' },
  { id: 'black', name: 'Black', c: '#1c1c1f', c2: '#2a2a2e' },
  { id: 'tan', name: 'Tan', c: '#c8a27a', c2: '#8b5a3c' },
  { id: 'navy', name: 'Navy', c: '#1c2e5c', c2: '#2f5fa8' },
  { id: 'rust', name: 'Rust', c: '#8a3a1a', c2: '#5b3a24' },
  { id: 'forest', name: 'Forest', c: '#2f5d3a', c2: '#1a3a22' },
  { id: 'gray', name: 'Gray', c: '#4b4f57', c2: '#8a8f98' },
  { id: 'maroon', name: 'Maroon', c: '#7a1f1f', c2: '#4a1414' },
];

const byId = (list, id) => list.find(x => x.id === id);

export function ownedBagIds(save) {
  const ids = Array.isArray(save && save.bags) ? save.bags.slice() : [];
  if (save && save.bagTier && !ids.includes(save.bagTier)) ids.push(save.bagTier);
  return ids.filter(id => byId(BAG_TIERS, id));
}

export function hasShopBag(save) { return ownedBagIds(save).length > 0; }

export function bestBagTier(save) {
  let best = null;
  for (const id of ownedBagIds(save)) {
    const t = byId(BAG_TIERS, id);
    if (!t) continue;
    if (!best || t.cap > best.cap) best = t;
  }
  return best;
}

export function bagCapOf(save) {
  const t = bestBagTier(save);
  return t ? t.cap : BAG_DEFAULT_CAP;
}

export function bagCapText(cap) {
  if (cap == null) cap = BAG_DEFAULT_CAP;
  if (!Number.isFinite(cap) || cap >= 9000) return '∞';
  return String(cap);
}

export function bagStyleOf(save) {
  return byId(BAG_STYLES, save && save.bagStyle) || BAG_STYLES[0];
}

export function bagColorOf(save) {
  return byId(BAG_COLORS, save && save.bagColor) || BAG_COLORS[0];
}

export const BAG_MATS = [
  { id: 'canvas', name: 'Canvas', r: 0.72, mt: 0.04, trimR: 0.62, trimMt: 0.05 },
  { id: 'nylon', name: 'Nylon', r: 0.40, mt: 0.08, trimR: 0.36, trimMt: 0.10 },
  { id: 'leather', name: 'Leather', r: 0.58, mt: 0.14, trimR: 0.50, trimMt: 0.16 },
  { id: 'ripstop', name: 'Ripstop', r: 0.48, mt: 0.06, trimR: 0.42, trimMt: 0.08 },
];

export const BAG_SAVE_KEYS = ['bags', 'bagTier', 'bagStyle', 'bagColor', 'bagAccent', 'bagMat', 'bagColorHex', 'bagAccentHex', 'bagMatchOutfit'];

export function bagMatOf(save) {
  return byId(BAG_MATS, save && save.bagMat) || BAG_MATS[0];
}

export function bagAccentOf(save) {
  return byId(BAG_COLORS, save && save.bagAccent) || null;
}

function hexOk(v) { return typeof v === 'string' && /^#?[0-9a-fA-F]{3,8}$/.test(v.trim()); }
function normHex(v) {
  let s = String(v || '').trim();
  if (!s.startsWith('#')) s = '#' + s;
  if (s.length === 4) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  return s.toLowerCase();
}
function hexRgb(v) {
  const h = normHex(v).slice(1);
  if (h.length < 6) return null;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function hexDist(a, b) {
  const A = hexRgb(a), B = hexRgb(b);
  if (!A || !B) return 1e9;
  const dr = A[0] - B[0], dg = A[1] - B[1], db = A[2] - B[2];
  return dr * dr + dg * dg + db * db;
}
export function nearestBagColor(hex) {
  let best = BAG_COLORS[0], d = Infinity;
  for (const c of BAG_COLORS) {
    const x = hexDist(hex, c.c);
    if (x < d) { d = x; best = c; }
  }
  return best;
}

/** Resolved main + strap/accent colours, including a "match outfit" custom hex. */
export function bagColorsResolved(save) {
  const base = bagColorOf(save);
  const acc = bagAccentOf(save);
  const c = (save && hexOk(save.bagColorHex) ? normHex(save.bagColorHex) : base.c);
  const c2 = (save && hexOk(save.bagAccentHex) ? normHex(save.bagAccentHex) : (acc ? acc.c : base.c2));
  return { c, c2, colorId: base.id, accentId: acc ? acc.id : null, match: !!(save && save.bagMatchOutfit), mat: bagMatOf(save) };
}

/** Accessory descriptor used by dress() / wearBag() and sent on the player look so peers see it. */
export function shopBagAcc(save, opts = {}) {
  if (!opts.preview && !hasShopBag(save)) return null;
  const style = bagStyleOf(save);
  const col = bagColorsResolved(save);
  return { id: style.catalog, m: 0, g: 0, c: col.c, c2: col.c2, p: 0, style: style.id, color: col.colorId, accent: col.accentId, mat: col.mat.id };
}

export function readSaveBag(save) {
  if (save && typeof save === 'object') return save;
  try { if (typeof window !== 'undefined' && window.__atq && window.__atq.save) return window.__atq.save; } catch (e) { /* ignore */ }
  try { if (typeof localStorage !== 'undefined') return JSON.parse(localStorage.getItem('atq3_save') || 'null'); } catch (e) { /* ignore */ }
  return null;
}

/** Merge the shop bag onto a look copy's acc.bag without changing body, face, outfit or exclusive flags. */
export function withShopBag(look, save) {
  if (!look) return look;
  const bag = shopBagAcc(save || readSaveBag());
  if (!bag) return look;
  look.acc = Object.assign({}, look.acc || {}, { bag });
  return look;
}

/** Record a purchased tier on the shared save. Highest owned cap always applies. */
export function buyBagTier(save, id) {
  const t = byId(BAG_TIERS, id);
  if (!t || !save) return false;
  save.bags = [...new Set([...(save.bags || []), id])];
  save.bagTier = bestBagTier(save).id;
  if (!save.bagStyle) save.bagStyle = 'backpack';
  if (!save.bagColor) save.bagColor = 'olive';
  if (!save.bagMat) save.bagMat = 'canvas';
  return true;
}

export function setBagStyle(save, id) {
  if (!save || !byId(BAG_STYLES, id)) return false;
  save.bagStyle = id;
  return true;
}

export function setBagColor(save, id) {
  if (!save || !byId(BAG_COLORS, id)) return false;
  save.bagColor = id;
  if (save.bagColorHex) delete save.bagColorHex;
  save.bagMatchOutfit = false;
  return true;
}

export function setBagAccent(save, id) {
  if (!save || !byId(BAG_COLORS, id)) return false;
  save.bagAccent = id;
  if (save.bagAccentHex) delete save.bagAccentHex;
  save.bagMatchOutfit = false;
  return true;
}

export function setBagMat(save, id) {
  if (!save || !byId(BAG_MATS, id)) return false;
  save.bagMat = id;
  return true;
}

/** Main + accent colours from the current outfit (jacket/top, then pants). */
export function outfitColorsFromLook(look) {
  const w = (look && look.worn) || {};
  const top = w.jacket || w.top || w.pants || w.shoes;
  const other = (w.jacket && w.top) || w.pants || w.shoes;
  const c = (top && top.c) || '#2e3a2a';
  const c2 = (top && top.c2 && top.c2 !== top.c) ? top.c2 : ((other && other.c) || (top && top.c2) || '#3a4632');
  return { c, c2 };
}

/** Recolour the bag to the current outfit. Uses exact outfit hexes and remembers the nearest swatches. */
export function matchBagToOutfit(save, look) {
  if (!save) return false;
  const { c, c2 } = outfitColorsFromLook(look);
  save.bagColorHex = normHex(c);
  save.bagAccentHex = normHex(c2);
  save.bagColor = nearestBagColor(c).id;
  save.bagAccent = nearestBagColor(c2).id;
  save.bagMatchOutfit = true;
  return true;
}

/** Which fit key to use for a look or avatar: story Keem mesh vs modular base. */
export function bagFitKey(look, av) {
  if (av && av.isKeem && !(av.tpl)) return 'keem_story';
  if (look && look.exclusive === 'skin.keem_story' && !(look.keemCustom || look.worn || (look.acc && look.v))) return 'keem_story';
  const base = (look && look.base) || (av && av.tpl && av.tpl.id) || 'mp_m1';
  if (base && base.startsWith('mp_f')) return 'mp_f1';
  return 'mp_m1';
}
