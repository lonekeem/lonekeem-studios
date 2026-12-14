// Town "chill" pack (street races, fishing, cooking): fish + meal items, the catch table and the cooking recipes.
// Registers its items into the shared town ITEMS table on import, so bags / the Use button / Safe Trade see them like any other item.
import { ITEMS } from './loot.js';

// rarity -> timing-bar green zone (fraction of the bar) and marker speed (bar widths per second)
export const RARITY = {
  common: { label: 'Common', col: '#cfd6dc', zone: .30, speed: .85 },
  uncommon: { label: 'Uncommon', col: '#5cd67a', zone: .22, speed: 1.05 },
  rare: { label: 'Rare', col: '#4aa8ff', zone: .15, speed: 1.3 },
  legendary: { label: 'Legendary', col: '#ffb43a', zone: .10, speed: 1.6 },
};
// w = catch weight (relative chance) per water type; sell = cash at the Bait & Tackle stand
export const FISH = [
  { id: 'fish_bluegill', n: 'Bluegill', ic: '🐟', r: 'common', sell: 8, kg: .4, w: { river: 40, pond: 46 } },
  { id: 'fish_perch', n: 'Yellow perch', ic: '🐟', r: 'common', sell: 10, kg: .5, w: { river: 32, pond: 30 } },
  { id: 'fish_trout', n: 'Rainbow trout', ic: '🐠', r: 'uncommon', sell: 20, kg: .9, w: { river: 13, pond: 6 } },
  { id: 'fish_bass', n: 'Smallmouth bass', ic: '🐠', r: 'uncommon', sell: 24, kg: 1.1, w: { river: 8, pond: 11 } },
  { id: 'fish_catfish', n: 'Channel catfish', ic: '🐡', r: 'rare', sell: 45, kg: 2, w: { river: 4, pond: 5 } },
  { id: 'fish_salmon', n: 'Atlantic salmon', ic: '🍣', r: 'rare', sell: 60, kg: 2.4, w: { river: 2.6, pond: 0 } },
  { id: 'fish_koi', n: 'Golden koi', ic: '✨', r: 'legendary', sell: 150, kg: 1.4, w: { river: .4, pond: 1 } },
];
export const FISH_BY = Object.fromEntries(FISH.map(f => [f.id, f]));
export const isFish = id => !!FISH_BY[id];
export const RARE_UP = id => { const f = FISH_BY[id]; return !!f && (f.r === 'rare' || f.r === 'legendary'); };

// buffs: regen = +HP per second, tough = less damage taken, lucky = rare+ fish twice as likely
export const BUFFS = {
  regen: { label: 'Regen', ic: '💚', s: 30 },
  tough: { label: 'Tough', ic: '🛡️', s: 60 },
  lucky: { label: 'Lucky', ic: '🍀', s: 180 },
};
export const MEALS = [
  { id: 'meal_grilled', n: 'Grilled fish', ic: '🍢', heal: 25, sell: 18, buffs: [], need: [['fish', 1]], cook: 2, desc: 'Heals 25.' },
  { id: 'meal_stew', n: 'Hearty fish stew', ic: '🍲', heal: 35, sell: 45, buffs: ['regen'], need: [['fish', 1], ['food', 1], ['water', 1]], cook: 3, desc: 'Heals 35, then keeps healing for 30 s.' },
  { id: 'meal_tacos', n: 'Fish tacos', ic: '🌮', heal: 40, sell: 55, buffs: ['tough'], need: [['fish', 2], ['food', 1]], cook: 3, desc: 'Heals 40. You get hurt less for 1 min.' },
  { id: 'meal_platter', n: "Angler's platter", ic: '🍱', heal: 70, sell: 140, buffs: ['regen', 'lucky'], need: [['rarefish', 1], ['meat', 1]], cook: 4, desc: 'Heals 70, keeps healing, and rare fish bite more for 3 min.' },
];
export const MEAL_BY = Object.fromEntries(MEALS.map(m => [m.id, m]));
export const sellPrice = id => (FISH_BY[id] && FISH_BY[id].sell) || (MEAL_BY[id] && MEAL_BY[id].sell) || 0;

for (const f of FISH) if (!ITEMS[f.id]) ITEMS[f.id] = { n: f.n, w: f.kg, ic: f.ic, cat: 'supply', heal: 3, eat: true, raw: true, fish: true };
for (const m of MEALS) if (!ITEMS[m.id]) ITEMS[m.id] = { n: m.n, w: .5, ic: m.ic, cat: 'supply', heal: m.heal, eat: true, meal: true };

/** weighted catch roll for a water type (lucky = rare + legendary weights doubled). r = 0..1 random */
export function rollFish(water, lucky, r = Math.random()) {
  const ws = FISH.map(f => (f.w[water] || 0) * (lucky && (f.r === 'rare' || f.r === 'legendary') ? 2 : 1));
  const tot = ws.reduce((a, b) => a + b, 0); let x = r * tot;
  for (let i = 0; i < FISH.length; i++) { x -= ws[i]; if (x <= 0 && ws[i] > 0) return FISH[i]; }
  return FISH[0];
}
/** which bag items satisfy one ingredient slot, cheapest first */
export function slotItems(bag, kind) {
  if (kind === 'fish') return FISH.filter(f => bag.count(f.id) > 0).sort((a, b) => a.sell - b.sell).map(f => f.id);
  if (kind === 'rarefish') return FISH.filter(f => RARE_UP(f.id) && bag.count(f.id) > 0).sort((a, b) => a.sell - b.sell).map(f => f.id);
  if (kind === 'meat') return ['cooked_venison', 'food'].filter(id => bag.count(id) > 0);
  return bag.count(kind) > 0 ? [kind] : [];
}
/** plan the exact items a recipe would use (null when something is missing) */
export function planRecipe(bag, meal) {
  const used = {}; const left = id => bag.count(id) - (used[id] || 0);
  for (const [kind, n] of meal.need) { let need = n; for (const id of slotItems(bag, kind)) { while (need > 0 && left(id) > 0) { used[id] = (used[id] || 0) + 1; need--; } if (!need) break; } if (need > 0) return null; }
  return used;
}
export const NEED_TXT = { fish: 'fish', rarefish: 'rare fish', meat: 'venison or canned food', food: 'canned food', water: 'water' };
