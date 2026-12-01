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

/** Accessory descriptor used by dress() / wearBag() and sent on the player look so peers see it. */
export function shopBagAcc(save) {
  if (!hasShopBag(save)) return null;
  const style = bagStyleOf(save);
  const col = bagColorOf(save);
  return { id: style.catalog, m: 0, g: 0, c: col.c, c2: col.c2, p: 0, style: style.id, color: col.id };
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
  return true;
}

export function setBagStyle(save, id) {
  if (!save || !byId(BAG_STYLES, id) || !hasShopBag(save)) return false;
  save.bagStyle = id;
  return true;
}

export function setBagColor(save, id) {
  if (!save || !byId(BAG_COLORS, id) || !hasShopBag(save)) return false;
  save.bagColor = id;
  return true;
}

/** Which fit key to use for a look or avatar: story Keem mesh vs modular base. */
export function bagFitKey(look, av) {
  if (av && av.isKeem && !(av.tpl)) return 'keem_story';
  if (look && look.exclusive === 'skin.keem_story' && !(look.keemCustom || look.worn || (look.acc && look.v))) return 'keem_story';
  const base = (look && look.base) || (av && av.tpl && av.tpl.id) || 'mp_m1';
  if (base === 'mp_f1') return 'mp_f1';
  return 'mp_m1';
}
