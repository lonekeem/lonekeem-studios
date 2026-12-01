// Pure tests for bag style/colour/accent/material + match-outfit + cloud merge of owned bags.
import { BAG_STYLES, BAG_COLORS, BAG_MATS, shopBagAcc, setBagStyle, setBagColor, setBagAccent, setBagMat, bagColorsResolved, matchBagToOutfit, buyBagTier, hasShopBag } from '../src/game/bags.js';
import { mergeSave } from '../src/mp/savemerge.js';
import { liftBagColor, liftBagTrim, bagMountSpec } from '../src/mp/bagMesh.js';

const assert = (c, m) => { if (!c) throw new Error(m); };
const save = () => ({ cash: 10000, bags: [], items: [] });

let s = save();
assert(!shopBagAcc(s), 'no bag acc before purchase');
assert(shopBagAcc(s, { preview: true }).id === 'pack', 'preview defaults to backpack/pack');
assert(buyBagTier(s, 'daypack'), 'buy daypack');
assert(hasShopBag(s), 'owned after buy');
const acc0 = shopBagAcc(s);
assert(acc0 && acc0.id === 'pack' && acc0.c === '#2e3a2a' && acc0.c2 === '#3a4632', 'default olive pair');
assert(acc0.mat === 'canvas', 'default canvas');

assert(setBagStyle(s, 'duffel'));
assert(shopBagAcc(s).id === 'duffel', 'style catalog id');
assert(setBagColor(s, 'maroon'));
assert(setBagAccent(s, 'tan'));
let r = bagColorsResolved(s);
assert(r.c === '#7a1f1f' && r.c2 === '#c8a27a' && !r.match, 'independent main+accent');
assert(shopBagAcc(s).c === r.c && shopBagAcc(s).c2 === r.c2, 'acc uses resolved colours');

assert(setBagMat(s, 'leather'));
assert(shopBagAcc(s).mat === 'leather', 'leather mat');

const look = { worn: { jacket: { id: 'j', c: '#1c2e5c', c2: '#d9b44a' }, pants: { id: 'p', c: '#222' } } };
assert(matchBagToOutfit(s, look));
r = bagColorsResolved(s);
assert(r.match, 'match flag');
assert(r.c === '#1c2e5c' && r.c2 === '#d9b44a', 'exact outfit hexes');
assert(s.bagColor === 'navy', 'nearest main swatch navy');

// picking a swatch clears the custom hex / match flag
assert(setBagColor(s, 'black'));
r = bagColorsResolved(s);
assert(!r.match && r.c === '#1c1c1f' && !s.bagColorHex, 'swatch clears custom main');
assert(r.c2 === '#d9b44a', 'accent hex still matched until accent swatch');
assert(setBagAccent(s, 'gray'));
r = bagColorsResolved(s);
assert(r.c2 === '#4b4f57' && !s.bagAccentHex, 'swatch clears custom accent');

// cloud merge: owned bags union, higher cap wins, newer style/colour wins
const older = { cash: 10, bags: ['daypack', 'hiking'], bagTier: 'hiking', bagStyle: 'hiking', bagColor: 'olive' };
const newer = { cash: 50, bags: ['daypack'], bagTier: 'daypack', bagStyle: 'duffel', bagColor: 'maroon', bagAccent: 'tan' };
const m = mergeSave(newer, older);
assert(m.bags.includes('hiking') && m.bags.includes('daypack'), 'union bags');
assert(m.bagTier === 'hiking', 'higher cap tier kept');
assert(m.bagStyle === 'duffel' && m.bagColor === 'maroon', 'newer current style/colour kept');
assert(m.cash === 50, 'newer cash kept when higher');

assert(BAG_STYLES.length === 4 && BAG_COLORS.length === 8 && BAG_MATS.length === 4, 'catalog sizes');

// Swatch colours must be used as-is on the bag (no lift/desaturate).
for (const c of BAG_COLORS) {
  assert(liftBagColor(c.c).toLowerCase() === c.c.toLowerCase(), 'liftBagColor keeps ' + c.id);
  assert(liftBagTrim(c.c2).toLowerCase() === c.c2.toLowerCase(), 'liftBagTrim keeps ' + c.id + ' accent');
}
const ms = bagMountSpec({ c: '#7a1f1f', c2: '#c8a27a', mat: 'leather' });
assert(ms.a.c.toLowerCase() === '#7a1f1f' && ms.a.toneMapped === false && ms.a.mt <= 0.05, 'maroon leather body stays maroon, unmapped, low metal');
assert(ms.b.c.toLowerCase() === '#c8a27a' && ms.b.toneMapped === false, 'tan trim exact');

console.log('test_bags_customize: ALL OK');
