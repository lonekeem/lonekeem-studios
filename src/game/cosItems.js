// AQG-121 Cosmetics & Weapon Skins Shop (Lone Keem Studios). Pure data + save helpers, no DOM / no THREE.
// Bought with the shared wallet (save.cash, the same cash as Story, Survival and Quiet Falls).
// Owned ids ride in save.cosmetics (already a "union" list in the cloud merge, so a purchase is never lost);
// what is worn rides in save.cosEq { s: weapon skin, j: jacket / hoodie, h: hat, p: backpack, d: guard dog } (the newer save decides).
// Online, only these short ids travel: look.cos = { s, j, h, p } inside the existing hello look (no extra stream messages).
// Nothing here changes a character unless the player equipped an item: an empty cosEq leaves every look exactly as it was.

export const SLOTS = [
  { k: 's', tab: 'skins', name: 'Weapon Skins' },
  { k: 'j', tab: 'gear', name: 'Jackets & Hoodies' },
  { k: 'h', tab: 'gear', name: 'Hats & Caps' },
  { k: 'p', tab: 'gear', name: 'Backpacks' },
  { k: 'd', tab: 'dogs', name: 'Guard Dogs' },
];

// Weapon skins. mode: 0 camo blotches, 1 metallic solid with soft wear, 2 carbon weave.
export const SKINS = [
  { id: 'ws_std', slot: 's', name: 'Standard', price: 0, blurb: 'Factory finish. Always yours.', sw: ['#2c2f33', '#16171a', '#c4c8cc'] },
  { id: 'ws_woodland', slot: 's', name: 'Woodland Camo', price: 750, blurb: 'Leaf-green, bark and moss blotches.', sw: ['#4b5a33', '#2a2f1c', '#7a6a42', '#1b1d14'],
    mode: 0, cols: ['#4b5a33', '#6f6440', '#2a321d', '#16180f'], mt: .12, ro: .72, f: 15 },
  { id: 'ws_arctic', slot: 's', name: 'Arctic Camo', price: 900, blurb: 'Snow-white with ice-grey splinters.', sw: ['#e9ecef', '#b9c2c9', '#7d8a94', '#3d4650'],
    mode: 0, cols: ['#e6eaee', '#b8c1c8', '#7c8893', '#3e4751'], mt: .1, ro: .66, f: 17 },
  { id: 'ws_crimson', slot: 's', name: 'Crimson Tactical', price: 1500, blurb: 'Deep red coat with black tactical panels.', sw: ['#9a1b1f', '#5a0f12', '#151516'],
    mode: 0, cols: ['#a01c22', '#7a1418', '#a01c22', '#141416'], mt: .35, ro: .48, f: 10 },
  { id: 'ws_midnight', slot: 's', name: 'Midnight Carbon', price: 2200, blurb: 'Woven carbon fibre with a blue night sheen.', sw: ['#16181d', '#2a3040', '#4a5a7a'],
    mode: 2, cols: ['#14161b', '#2a3142', '#3c4a68', '#0b0c0f'], mt: .45, ro: .36, f: 90 },
  { id: 'ws_gold', slot: 's', name: 'Solid Gold', price: 5000, blurb: 'Polished gold, end to end. Loud and proud.', sw: ['#f2c94c', '#c9a227', '#fff1a8'],
    mode: 1, cols: ['#e8b93a', '#b88a1c', '#ffe58a', '#8a6410'], mt: .95, ro: .22, f: 6, em: '#2a1c02' },  // Weekend Survival Tournament trophy (trophy: true = never for sale; unlocked at the weekend milestone or a Top 3 finish, see src/mp/tournament.js)
  { id: 'ws_champion', slot: 's', name: "Champion's Obsidian-Gold", price: 0, trophy: true, blurb: 'Black obsidian veined with molten gold. Weekend Tournament trophy only.', sw: ['#0b0a0f', '#e9b83a', '#2a2233', '#f6d77a'],
    mode: 1, cols: ['#0b0a0f', '#3a2c12', '#e9b83a', '#0b0a0f'], mt: .88, ro: .26, f: 9, em: '#120c02' },
  { id: 'ws_charge', slot: 's', name: 'Charge Red', price: 0, trophy: true, earn: 'town', blurb: 'Hot red plates. Top damage on a Quiet Falls World Boss.', sw: ['#ff3a1e', '#3a0a06', '#ffb04a'],
    mode: 1, cols: ['#c4140c', '#3a0a06', '#ff5a2e', '#1a0604'], mt: .55, ro: .38, f: 8 },
  { id: 'ws_inf_rot', slot: 's', name: 'Rotbloom', price: 0, trophy: true, from: 'infection', blurb: 'Green rot and drip. Down a zombie in Infection.', sw: ['#3d6b32', '#c6ff6a', '#1a2e14', '#0e1a0c'],
    mode: 0, cols: ['#3f6a34', '#1c2e16', '#b6e86a', '#102010'], mt: .15, ro: .7, f: 14, em: '#14300c' },
  { id: 'ws_ffa', slot: 's', name: 'Pit Violet', price: 0, trophy: true, src: 'ffa', blurb: 'Purple pit finish. Win 10 Free-for-all matches.', sw: ['#7a3cff', '#1a0a33', '#e6c14a'],
    mode: 1, cols: ['#6a2cff', '#1a0a33', '#c9a0ff', '#100818'], mt: .55, ro: .32, f: 8, em: '#1a0830' },
];

// Jackets / hoodies. av = modular character jacket (catalog JACKETS id), sk = Story Keem colour zones (jacket body + sleeves).
export const JACKETS = [
  { id: 'cj_zip_black', slot: 'j', name: 'Shadow Zip Hoodie', price: 600, blurb: 'Soft black zip hoodie with grey drawstrings.', sw: ['#1d1e22', '#6b6f78'],
    av: { id: 'zip', c: '#1d1e22', c2: '#6b6f78', p: 0 }, sk: { jacket: '#1d1e22', sleeves: '#2a2b30' } },
  { id: 'cj_zip_red', slot: 'j', name: 'Ember Red Hoodie', price: 800, blurb: 'Bright red hoodie. Easy for your squad to spot.', sw: ['#b3262d', '#f2ede4'],
    av: { id: 'zip', c: '#b3262d', c2: '#f2ede4', p: 0 }, sk: { jacket: '#b3262d', sleeves: '#b3262d' } },
  { id: 'cj_bomber_olive', slot: 'j', name: 'Olive Flight Bomber', price: 900, blurb: 'Classic bomber cut in field olive with orange lining.', sw: ['#4f5a35', '#d0691a'],
    av: { id: 'bomber', c: '#4f5a35', c2: '#d0691a', p: 0 }, sk: { jacket: '#4f5a35', sleeves: '#4f5a35' } },
  { id: 'cj_puffer_navy', slot: 'j', name: 'Navy Puffer', price: 1200, blurb: 'Quilted puffer for cold Quiet Falls nights.', sw: ['#1e3a7a', '#9fb4d8'],
    av: { id: 'puffer', c: '#1e3a7a', c2: '#9fb4d8', p: 0 }, sk: { jacket: '#1e3a7a', sleeves: '#24438a' } },
  { id: 'cj_camo_jacket', slot: 'j', name: 'Woodland Field Jacket', price: 1500, blurb: 'Camo field jacket to match the Woodland skin.', sw: ['#4b5a33', '#6f6440', '#2a321d'],
    av: { id: 'shacket', c: '#4b5a33', c2: '#2a321d', p: 5 }, sk: { jacket: '#3f4c2b', sleeves: '#6f6440' } },
  { id: 'cj_parka_white', slot: 'j', name: 'Arctic Parka', price: 1800, blurb: 'Snow-white parka with a warm fur-look trim.', sw: ['#e8e6e0', '#b9a98a'],
    av: { id: 'parka', c: '#e8e6e0', c2: '#b9a98a', p: 0 }, sk: { jacket: '#dcdad4', sleeves: '#e8e6e0' } },  { id: 'cj_champion', slot: 'j', name: 'Champion Jacket', price: 0, trophy: true, blurb: 'Black and gold champion bomber. Weekend Tournament trophy only.', sw: ['#141217', '#e0b23c'],
    av: { id: 'bomber', c: '#141217', c2: '#e0b23c', p: 0 }, sk: { jacket: '#141217', sleeves: '#c99a2a' } },
  { id: 'cj_siren', slot: 'j', name: 'Siren Jacket', price: 0, trophy: true, earn: 'town', blurb: 'Hi-vis orange bomber. Most kills in a siren horde.', sw: ['#e25a12', '#1a120c'],
    av: { id: 'bomber', c: '#e25a12', c2: '#1a120c', p: 0 }, sk: { jacket: '#e25a12', sleeves: '#c4140c' } },
  { id: 'cj_inf_horde', slot: 'j', name: 'Horde Hoodie', price: 0, trophy: true, from: 'infection', blurb: 'Toxic green hoodie. Win an Infection round.', sw: ['#1f6b28', '#d6ff9a'],
    av: { id: 'zip', c: '#1f6b28', c2: '#d6ff9a', p: 0 }, sk: { jacket: '#1f6b28', sleeves: '#14381c' } },
];

// Hats. av = modular character hat (catalog HATS id); Story Keem keeps his sculpted cap and it takes the hat colour.
export const HATS = [
  { id: 'ch_beanie_gray', slot: 'h', name: 'Slate Beanie', price: 300, blurb: 'Snug knit beanie in slate grey.', sw: ['#5b6270', '#d8d6cf'],
    av: { id: 'beanie', c: '#5b6270', c2: '#d8d6cf' }, sk: { cap: '#5b6270' } },
  { id: 'ch_beanie_orange', slot: 'h', name: 'Hunter Orange Beanie', price: 400, blurb: 'Blaze orange, so nobody mistakes you for a walker.', sw: ['#e0782a', '#3a2a1a'],
    av: { id: 'beaniepom', c: '#e0782a', c2: '#3a2a1a' }, sk: { cap: '#e0782a' } },
  { id: 'ch_tac_cap', slot: 'h', name: 'Tactical Cap', price: 500, blurb: 'Olive drab cap with a stiff brim.', sw: ['#4b5236', '#2a2e1c'],
    av: { id: 'capflat', c: '#4b5236', c2: '#2a2e1c' }, sk: { cap: '#4b5236' } },
  { id: 'ch_back_cap', slot: 'h', name: 'Crimson Backwards Cap', price: 450, blurb: 'Red cap, worn backwards. Pairs with Crimson Tactical.', sw: ['#a01c22', '#141416'],
    av: { id: 'capback', c: '#a01c22', c2: '#141416' }, sk: { cap: '#a01c22' } },
  { id: 'ch_bucket_tan', slot: 'h', name: 'Desert Bucket Hat', price: 550, blurb: 'Wide soft brim to keep the sun (and rain) off.', sw: ['#c8a27a', '#8b5a3c'],
    av: { id: 'bucket', c: '#c8a27a', c2: '#8b5a3c' }, sk: { cap: '#c8a27a' } },  { id: 'ch_crown', slot: 'h', name: 'Golden Crown', price: 0, trophy: true, blurb: 'A real champion\'s crown. Weekend Tournament trophy only.', sw: ['#e9b83a', '#fff4c2'],
    av: { id: 'crown', c: '#e9b83a', c2: '#fff4c2' }, sk: { cap: '#e9b83a' } },
  { id: 'ch_bounty', slot: 'h', name: 'Bounty Cap', price: 0, trophy: true, earn: 'town', blurb: 'Cedar Plaza bounty cap. Finish a town bounty.', sw: ['#2d7a34', '#efe3c6'],
    av: { id: 'capflat', c: '#2d7a34', c2: '#efe3c6' }, sk: { cap: '#2d7a34' } },
  { id: 'ch_inf_zero', slot: 'h', name: 'Patient Zero Cap', price: 0, trophy: true, from: 'infection', blurb: 'The first zombie\'s cap. Be the Infection MVP.', sw: ['#145c22', '#d6ff6a'],
    av: { id: 'capflat', c: '#145c22', c2: '#d6ff6a' }, sk: { cap: '#145c22' } },
  { id: 'ch_ffa_badge', slot: 'h', name: 'Pit Badge Cap', price: 0, trophy: true, src: 'ffa', blurb: 'Purple cap with a gold badge. Win 1 Free-for-all.', sw: ['#7a3cff', '#e6c14a'],
    av: { id: 'capflat', c: '#7a3cff', c2: '#e6c14a' }, sk: { cap: '#7a3cff' } },
];

// Backpacks: a look-only back accessory (carry capacity still comes from the Armory bag tiers).
export const PACKS = [
  { id: 'cp_scout_camo', slot: 'p', name: 'Scout Camo Pack', price: 800, blurb: 'Woodland day pack with olive straps.', sw: ['#4b5a33', '#2a321d'],
    bag: { id: 'pack', m: 0, g: 0, c: '#4b5a33', c2: '#2a321d', p: 0, style: 'backpack', mat: 'ripstop' } },
  { id: 'cp_tac_black', slot: 'p', name: 'Blackout Tactical Pack', price: 1100, blurb: 'Molle panels and buckles, all in black.', sw: ['#1c1c1f', '#3a3a40'],
    bag: { id: 'tactical', m: 0, g: 0, c: '#1c1c1f', c2: '#3a3a40', p: 0, style: 'tactical', mat: 'nylon' } },
  { id: 'cp_trail_orange', slot: 'p', name: 'Trailblazer Hiking Pack', price: 1300, blurb: 'Tall orange hiking pack with a grey frame.', sw: ['#d0691a', '#4b4f57'],
    bag: { id: 'hiking', m: 0, g: 0, c: '#d0691a', c2: '#4b4f57', p: 0, style: 'hiking', mat: 'nylon' } },
  { id: 'cp_duffel_navy', slot: 'p', name: 'Navy Duffel', price: 900, blurb: 'Roomy navy duffel slung across your back.', sw: ['#1c2e5c', '#c8a27a'],
    bag: { id: 'duffel', m: 0, g: 0, c: '#1c2e5c', c2: '#c8a27a', p: 0, style: 'duffel', mat: 'canvas' } },
];

// Loyal Survivor Dogs: a guard dog companion (game/guardDog.js) in Quiet Falls and Survival. Each tier is genuinely better:
// st.spd run speed (m/s), st.bite damage per bite, st.cd seconds between bites, st.alert sneak-attack bark range (m), st.reach how far from you it will charge (m).
// Online only the id travels (look.cos.d), so other players see your breed running beside you.
export const DOGS = [
  { id: 'gd_shepherd', slot: 'd', name: 'German Shepherd', short: 'Shepherd', breed: 'shepherd', price: 1200, pitch: 1.0, tier: 1, blurb: 'Loyal, sharp ears, classic black saddle.', sw: ['#b9803d', '#1e1813'],
    st: { spd: 7.6, bite: 28, cd: 1.6, alert: 9, reach: 10 } },
  { id: 'gd_husky', slot: 'd', name: 'Husky', short: 'Husky', breed: 'husky', price: 1800, pitch: 1.08, tier: 2, blurb: 'Ice-blue eyes, curled tail, built to run.', sw: ['#6f7782', '#f2f0ea'],
    st: { spd: 8.7, bite: 36, cd: 1.35, alert: 11, reach: 11 } },
  { id: 'gd_golden', slot: 'd', name: 'Golden Retriever', short: 'Goldie', breed: 'golden', price: 2400, pitch: .95, tier: 3, blurb: 'Big heart, bigger bite. Never leaves your side.', sw: ['#dca547', '#f0cf86'],
    st: { spd: 9.4, bite: 46, cd: 1.15, alert: 13, reach: 12.5 } },
  { id: 'gd_tactical', slot: 'd', name: 'Armored Tactical Hound', short: 'Tactical Hound', breed: 'tactical', price: 3500, pitch: .82, tier: 4, blurb: 'Armored K9 vest, red collar light, elite trained.', sw: ['#2c2c30', '#4b5236'],
    st: { spd: 10.6, bite: 62, cd: .9, alert: 16, reach: 14 } },
];
/** Max of each dog stat (for the shop's stat bars). */
export const DOG_MAX = { spd: 10.6, dps: 62 / .9, alert: 16 };

export const ITEMS = [...SKINS, ...JACKETS, ...HATS, ...PACKS, ...DOGS];
export const BY_ID = Object.fromEntries(ITEMS.map(x => [x.id, x]));
export const itemOf = id => (id && Object.prototype.hasOwnProperty.call(BY_ID, id) ? BY_ID[id] : null);

/** Only known ids in their own slot survive (a hand-edited save or a peer's look can't inject anything else). */
export function cleanEq(eq) {
  const out = {}; if (!eq || typeof eq !== 'object') return out;
  for (const { k } of SLOTS) { const it = itemOf(eq[k]); if (it && it.slot === k && !(k === 's' && it.id === 'ws_std')) out[k] = it.id; }
  return out;
}
export function ownsItem(save, id) { const it = itemOf(id); if (!it) return false; if (!it.price && !it.trophy) return true; return !!(save && Array.isArray(save.cosmetics) && save.cosmetics.includes(id)); }
export function equippedOf(save) { return cleanEq(save && save.cosEq); }
/** The short ids that go on the player's look (and to other players). Unowned ids are dropped. */
export function lookCos(save) { const e = equippedOf(save); for (const k of Object.keys(e)) if (!ownsItem(save, e[k])) delete e[k]; return e; }
export function eqSkinId(save) { return lookCos(save).s || 'ws_std'; }

/** Buy (if needed) and equip on the given save. `pay(n)` must take the cash and return true. Returns { ok, why, bought }. */
export function buyAndEquip(save, id, pay) {
  const it = itemOf(id); if (!it || !save) return { ok: false, why: 'unknown' };
  let bought = false;
  if (!ownsItem(save, id)) {
    if (it.trophy) return { ok: false, why: 'trophy' }; // tournament trophies are won, never bought
    if ((it.price | 0) > 0 && !pay(it.price | 0)) return { ok: false, why: 'cash' };
    save.cosmetics = [...new Set([...(Array.isArray(save.cosmetics) ? save.cosmetics : []), id])]; bought = true;
  }
  save.cosEq = Object.assign({}, cleanEq(save.cosEq)); if (it.id === 'ws_std') delete save.cosEq.s; else save.cosEq[it.slot] = it.id;
  save.cosEqAt = Date.now();
  return { ok: true, bought };
}
export function unequipSlot(save, k) { if (!save) return; save.cosEq = Object.assign({}, cleanEq(save.cosEq)); delete save.cosEq[k]; save.cosEqAt = Date.now(); }

const clone = o => JSON.parse(JSON.stringify(o));
/** Look copy with the equipped cosmetics laid over it (jacket / hat / backpack). The input look is never changed.
 *  storyKeem: the sculpted Story Keem model (colour zones instead of swapped pieces). */
export function applyCosLook(look, storyKeem) {
  const c = cleanEq(look && look.cos); if (!look || !Object.keys(c).length) return look;
  const L = clone(look); L.cos = c;
  const j = itemOf(c.j), h = itemOf(c.h), p = itemOf(c.p);
  if (!storyKeem) {
    if (j) { L.worn = Object.assign({}, L.worn || {}); L.worn.jacket = Object.assign({}, j.av); }
    if (h) { L.acc = Object.assign({}, L.acc || {}); L.acc.hat = Object.assign({}, h.av); }
  }
  if (p) { L.acc = Object.assign({}, L.acc || {}); L.acc.bag = Object.assign({}, p.bag); }
  return L;
}
/** Story Keem colour zones for the equipped jacket / hat ({} when none). */
export function cosStoryTints(cos) { const c = cleanEq(cos); const out = {}; const j = itemOf(c.j), h = itemOf(c.h); if (j) Object.assign(out, j.sk); if (h) Object.assign(out, h.sk); return out; }

/** Cloud merge: the copy whose equip changed most recently wins; a missing cosEq never wipes the other copy's. */
export function mergeCosEq(newer, older) {
  const a = newer && newer.cosEq, b = older && older.cosEq;
  if (!b) return { eq: a, at: newer && newer.cosEqAt };
  if (!a) return { eq: b, at: older.cosEqAt };
  return (+(older.cosEqAt) || 0) > (+(newer.cosEqAt) || 0) ? { eq: b, at: older.cosEqAt } : { eq: a, at: newer.cosEqAt };
}
