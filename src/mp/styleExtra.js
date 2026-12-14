// Style Pack (Dec 2026): extra hairstyles + clothes + accessories + creator categories. DATA ONLY (no three.js here), registered into the catalog at load.
// Everything is id-based, so saves / multiplayer sync stay the same as the existing items: the look JSON carries ids + colours, and a client that does not know
// an id falls back (hair -> crew, shoes -> sneaker, garments -> hidden), so old saves and old clients keep working.
// HAIR_X rows: [id, name, gender m/f/u, length s/m/l, flag 3 = Style Pack]
export const HAIR_X = [
  ['cornpony', 'Cornrows + high pony', 'u', 'l', 3], ['cornbun', 'Cornrows + top bun', 'u', 'm', 3], ['cornpigs', 'Cornrow pigtails', 'f', 'l', 3], ['cornlow', 'Cornrows + low pony', 'u', 'l', 3],
  ['jumbobox', 'Jumbo box braids', 'u', 'l', 3], ['boxmid', 'Shoulder box braids', 'u', 'm', 3], ['boxbob', 'Box braid bob', 'f', 'm', 3], ['passion', 'Passion twists', 'f', 'l', 3],
  ['locbob', 'Short locs bob', 'u', 'm', 3], ['locsmid', 'Shoulder locs', 'u', 'm', 3], ['longtwist', 'Long twists', 'u', 'm', 3], ['midtwist', 'Medium twists', 'u', 's', 3],
  ['bantufull', 'Bantu knot crown', 'u', 's', 3], ['bantumini', 'Mini bantu knots', 'u', 's', 3], ['bigpuffs', 'Big afro puffs', 'f', 'm', 3], ['bigpuff', 'Big top puff', 'u', 'm', 3],
  ['bunbangs', 'Top bun + bangs', 'f', 'm', 3], ['lowponybangs', 'Low pony + bangs', 'f', 'l', 3], ['pigbangs', 'Pigtails + bangs', 'f', 'l', 3], ['bobblunt', 'Blunt bob', 'f', 'm', 3],
  ['curlylob', 'Curly lob', 'f', 'm', 3], ['slickpony', 'Slick low pony', 'm', 'l', 3], ['barberpart', 'Buzz + hard part', 'm', 's', 3], ['curlytaper', 'Curly taper', 'u', 's', 3],
  ['curlywolf', 'Curly wolf cut', 'u', 'm', 3], ['fadepuff', 'Fade + puff', 'u', 's', 3],
];
// STYLES_X(S): the geometry parameters (same vocabulary as v2/hair.js STYLES). Built from already-tuned parts so every one is crown-covered.
export function STYLES_X(S) { return {
  cornpony: S({ T: .0075, top: 0, side: .9, cornrow: 6, line: 'back', tilt: 25, ex: [['ptail', { at: 'high', len: .34, r: .03 }]] }),
  cornbun: S({ T: .0075, top: 0, side: .9, cornrow: 6, line: 'back', tilt: 30, ex: [['bun', 'top', .055]] }),
  cornpigs: S({ T: .0075, top: 0, side: .85, cornrow: 4, line: 'back', tilt: 20, part: 2, ex: [['ptail', { at: 'pig', el: 12, az: 112, len: .26, r: .024, lift: .022 }]] }),
  cornlow: S({ T: .0075, top: 0, side: .9, cornrow: 6, line: 'back', tilt: 40, ex: [['ptail', { at: 'low', len: .28, r: .026, lift: .02 }]] }),
  jumbobox: S({ T: .005, top: .002, side: 1, line: 'fem', part: 3, tilt: 20, mane: { len: -.42, front: 54, flare: .012, th: .006, earPad: .012, hem: .3 }, ex: [['gstrands', { n: 50, r0: .0128, r1: .0115, kind: 'braid', layer: .008, lenVar: .08, uMax: .93 }], CROWN_BRAIDS_JUMBO] }),
  boxmid: S({ T: .005, top: .002, side: 1, line: 'fem', part: 3, tilt: 20, mane: { len: -.26, front: 54, flare: .012, th: .006, earPad: .012, hem: .3 }, ex: [['gstrands', { n: 96, r0: .0082, r1: .0072, kind: 'braid', layer: .007, lenVar: .08, uMax: .93 }], CROWN_BRAIDS] }),
  boxbob: S({ T: .005, top: .002, side: 1, line: 'fem', part: 3, tilt: 20, mane: { len: -.13, front: 54, flare: .012, th: .006, earPad: .012, hem: .3 }, ex: [['gstrands', { n: 90, r0: .0082, r1: .0074, kind: 'braid', layer: .007, lenVar: .08, uMax: .93 }], CROWN_BRAIDS] }),
  passion: S({ T: .014, top: .012, side: .95, part: 3, line: 'fem', tilt: 20, mane: { len: -.3, front: 58, flare: .03, th: .012, curl: .004, crown: .006, vol: .006 }, ex: [['gstrands', { n: 76, r0: .0068, r1: .0054, kind: 'ring', ring: .01, twist: .8, layer: .01, lenVar: .2, uMin: .2, uMax: .95, len: 1.15 }], CROWN_BRAIDS] }),
  locbob: S({ T: .006, top: .003, side: 1, line: 'low', part: 3, tilt: 20, mane: { len: -.13, front: 60, flare: .016, th: .007 }, ex: [['gstrands', { n: 62, r0: .0112, r1: .0096, rVar: .15, kind: 'loc', layer: .008, lenVar: .2, uMax: .94 }], CROWN_LOCS]}),
  locsmid: S({ T: .006, top: .003, side: 1, line: 'low', part: 3, tilt: 20, mane: { len: -.34, front: 58, flare: .016, th: .007 }, ex: [['gstrands', { n: 64, r0: .011, r1: .0092, rVar: .15, kind: 'loc', layer: .008, lenVar: .18, uMax: .94 }], CROWN_LOCS]}),
  longtwist: S({ T: .007, top: .004, side: .9, line: 'std', locsN: 46, ex: [['locs', .16]] }),
  midtwist: S({ T: .007, top: .004, side: .9, line: 'std', locsN: 44, ex: [['locs', .1]] }),
  bantufull: S({ T: .006, top: .002, side: .85, line: 'low', ex: [['knots', 10, .018]] }),
  bantumini: S({ T: .006, top: .002, side: .85, line: 'low', ex: [['knots', 14, .013]] }),
  bigpuffs: S({ T: .009, top: .006, side: .75, curl: .003, curlN: 26, line: 'back', tilt: 20, ex: [['puffs', .085, 1]] }),
  bigpuff: S({ T: .012, top: .01, side: .8, curl: .005, curlN: 16, line: 'back', tilt: 15, ex: [['ptail', { at: 'high', len: .16, r: .058, curl: 1, lift: .055, tip: .4 }]] }),
  bunbangs: S({ T: .0075, top: .006, side: .75, bangs: .8, line: 'back', tilt: 30, ex: [['bun', 'top', .058]] }),
  lowponybangs: S({ T: .0075, top: .006, side: .75, bangs: .7, locks: 18, lockAmp: .0018, line: 'back', tilt: 40, ex: [['ptail', { at: 'low', len: .28, r: .026, lift: .02 }]] }),
  pigbangs: S({ T: .0075, top: .006, side: .75, bangs: .8, line: 'back', tilt: 20, part: 2, ex: [['ptail', { at: 'pig', el: 12, az: 112, len: .26, r: .024, lift: .022 }]] }),
  bobblunt: S({ T: .011, top: .012, side: .95, bangs: 1, blunt: 1, part: 3, locks: 14, lockAmp: .002, line: 'fem', ears: false, drop: { front: 62, end: -0.12, flare: .01, curve: .5, tipTurn: -.012 } }),
  curlylob: S({ T: .014, top: .016, side: .95, curl: .005, curlN: 18, line: 'fem', ears: false, part: 1, drop: { front: 62, end: -0.19, flare: .026, curve: .45 } }),
  slickpony: S({ T: .0075, top: .01, side: .7, locks: 20, lockAmp: .0016, line: 'back', tilt: 40, ex: [['ptail', { at: 'low', len: .28, r: .026, lift: .02 }]] }),
  barberpart: S({ soft: 1, T: .0034, top: .001, side: 1, locks: 0, line: 'lineup', hlFade: .012, crisp: 1, part: 1 }),
  curlytaper: S({ soft: 1, T: .011, top: .022, side: .25, curl: .007, curlN: 20, line: 'high', fade: .85 }),
  curlywolf: S({ T: .013, top: .024, side: .95, curl: .004, curlN: 16, bangs: .6, line: 'fem', ears: false, part: 1, drop: { sh: .02, front: 48, end: -0.3, flare: .034, curve: .34, wave: .012, waveN: 7 } }),
  fadepuff: S({ soft: 1, T: .03, top: .028, side: .12, curl: .006, curlN: 18, line: 'high', fade: 1, round: .5 }),
}; }

// the locs / dreads crown fix: a dense second set of locs rooted on the crown (parted whorl), so the top of the head is covered by real strands, never a bare smooth cap
export const CROWN_BRAIDS = ['gstrands', { n: 72, r0: .0085, r1: .0076, kind: 'braid', layer: .011, lenVar: .08, uMin: .01, uMax: .55 }]; // box braids rooted on the crown (no smooth bald-looking top)
export const CROWN_BRAIDS_JUMBO = ['gstrands', { n: 40, r0: .0128, r1: .0115, kind: 'braid', layer: .013, lenVar: .08, uMin: .01, uMax: .55 }];
export const CROWN_LOCS = ['gstrands', { n: 90, r0: .0115, r1: .0095, rVar: .15, kind: 'loc', layer: .012, lenVar: .15, uMin: .01, uMax: .55 }];

// ---- clothes. Same row formats as catalog.js TOPS / JACKETS / PANTS / SHOES / GLOVES (shader-cut garments: every row is a distinct silhouette, all colour + pattern tintable)
// tops: [id, name, g, sleeveEnd, hem, neckTop, neckDepth, neckHalfW, dressLen, turtle, loose, flare, contrastSleeves]
export const TOPS_X = [
  ['graphictee', 'Graphic tee', 'u', .45, .05, .98, .08, .12, 0, 0, .002, 0, 0], ['graphictee2', 'Oversized graphic tee', 'u', .55, -.08, .98, .08, .14, 0, 0, .008, 0, 0],
  ['flannel', 'Flannel shirt', 'u', 1, .0, .98, .1, .1, 0, 0, .006, 0, 0], ['flannelss', 'Short-sleeve flannel', 'u', .45, .0, .98, .1, .1, 0, 0, .005, 0, 0],
  ['bighood', 'Oversized hoodie', 'u', 1, -.06, 1.0, .05, .14, 0, 1, .022, 0, 0], ['crophood', 'Cropped hoodie', 'f', 1, .3, 1.0, .05, .13, 0, 1, .012, 0, 0],
  ['hoodiedress', 'Hoodie dress', 'f', 1, .0, 1.0, .05, .13, .32, 1, .014, .04, 0], ['hoodvest', 'Sleeveless hoodie', 'u', 0, .0, 1.0, .06, .14, 0, 1, .01, 0, 0],
  ['combat', 'Combat shirt', 'u', 1, .03, 1.0, .04, .1, 0, 0, .004, 0, 1], ['fbjersey', 'Football jersey', 'u', .3, -.04, .96, .2, .15, 0, 0, .012, 0, 0],
  ['bbjersey', 'Basketball jersey', 'u', 0, -.04, .95, .18, .17, 0, 0, .008, 0, 0], ['longtank', 'Long tank', 'u', 0, -.1, .94, .1, .13, 0, 0, .003, 0, 0],
  ['croplong', 'Cropped long-sleeve', 'f', 1, .3, .98, .08, .12, 0, 0, 0, 0, 0], ['offshoulder', 'Off-shoulder top', 'f', .4, .05, .9, .06, .46, 0, 0, 0, 0, 0],
  ['sporttank', 'Sport tank', 'u', 0, .08, .94, .12, .15, 0, 0, 0, 0, 0],
];
// jackets: [id, name, g, sleeveEnd, hem, neckTop, openHalfW, openTop, dressLen, hood/collar, loose, flare]
export const JACKETS_X = [
  ['track', 'Tracksuit top', 'u', 1, .02, 1.0, .04, .0, 0, 1, .01, 0], ['tacvest', 'Tactical vest', 'u', 0, .0, 1.0, .06, .0, 0, 1, .014, 0],
  ['racer', 'Leather racer jacket', 'u', 1, .1, .98, .07, .0, 0, 1, .008, 0], ['longpuffer', 'Long puffer coat', 'u', 1, -.3, 1.0, .05, .0, .5, 1, .022, .02],
  ['croppuffer', 'Cropped puffer', 'f', 1, .3, 1.0, .05, .0, 0, 1, .02, 0], ['denimvest', 'Denim vest', 'u', 0, .06, .98, .06, .0, 0, 0, .006, 0],
  ['cropbomber', 'Cropped bomber', 'f', 1, .3, .98, .06, .0, 0, 0, .009, 0], ['sherpa', 'Sherpa jacket', 'u', 1, -.02, 1.0, .05, .0, 0, 1, .016, 0],
  ['labcoat', 'Lab coat', 'u', 1, -.3, .98, .06, .0, .65, 0, .01, .03], ['field', 'Field jacket', 'u', 1, -.08, 1.0, .05, .0, .12, 1, .012, .01],
];
// pants / skirts: [id, name, g, legEnd, waist, loose, flare, kneeBulge]
export const PANTS_X = [
  ['overallsl', 'Overalls (full length)', 'u', 1, .38, .01, 0, .004], ['baggyjeans', 'Baggy jeans', 'u', 1, .02, .02, .012, .006], ['parachute', 'Parachute pants', 'u', 1, .03, .026, 0, -.004],
  ['basketshorts', 'Basketball shorts', 'u', .62, .03, .018, 0, .004], ['jorts', 'Jean shorts (long)', 'u', .55, .02, .012, 0, .004], ['denimshorts', 'Denim shorts', 'f', .3, .02, .006, 0, .002],
  ['pencilskirt', 'Pencil skirt', 'f', .55, .08, .004, 0, .01], ['denimskirt', 'Denim skirt', 'f', .32, .04, .006, .05, .12], ['loosecargo', 'Loose cargo pants', 'u', 1, .0, .024, 0, .006],
];
// shoes: [id, name, g, shaftStart, soleY, offset, toeCap, flare]
export const SHOES_X = [
  ['retrohigh', 'Retro high-tops', 'u', .86, .034, .017, 1, 0], ['canvashigh', 'Canvas high-tops', 'u', .87, .016, .007, 1, 0], ['skatehigh', 'Skate high-tops', 'u', .88, .024, .012, 1, 0],
  ['tacboots', 'Tactical boots', 'u', .66, .03, .01, 0, 0], ['timber', 'Tall work boots', 'u', .7, .034, .014, 1, 0], ['wedgesneak', 'Wedge sneakers', 'f', .97, .05, .012, 1, 0],
];
// gloves: [id, name, sleeveStart, offset]
export const GLOVES_X = [['tacgloves', 'Tactical gloves', .95, .008], ['leathergl', 'Leather gloves', .96, .006], ['fleecegl', 'Fleece gloves', .94, .012]];
// hats ([id, name, family, opts, [main, accent]])
export const HATS_X = [
  ['snapback', 'Snapback cap', 'cap', { brim: .075 }, ['#17181b', '#d9483a']], ['trucker', 'Trucker cap', 'cap', { brim: .085 }, ['#f2f2f0', '#2a4a8a']], ['beaniecuff', 'Cuffed beanie', 'beanie', { tall: 1.15 }, ['#8a2f2f', '#d8d6cf']],
  ['beaniebig', 'Slouchy knit beanie', 'beanie', { tall: 1.7 }, ['#4b4f57', '#c9ccd0']], ['bandanared', 'Bandana (red)', 'bandana', {}, ['#b8281f', '#f2f2f0']], ['bucketblk', 'Bucket hat (dark)', 'bucket', {}, ['#17181b', '#4b4f57']],
];
// bags: a chest rig is its own bag family (see accStyle.js)
export const BAGS_X = [['chestrig', 'Chest rig + pouches', 'chestrig', {}], ['schoolpack', 'School backpack', 'pack', { h: .38, w: .28, d: .13 }], ['minipack', 'Mini backpack', 'pack', { h: .28, w: .22, d: .1 }], ['sling', 'Sling bag', 'cross', {}]];
export const NECKLACES_X = [['cuban', 'Cuban chain', 'chain', { drop: .1, pend: '', t: .0055 }], ['cubanlong', 'Long cuban chain', 'chain', { drop: .2, pend: '', t: .0055 }]];
// first-pick defaults: pattern index (PATTERNS_X appended in garments.js) + colours
export const ITEM_DEFAULTS = {
  graphictee: { p: 18, c: '#f2f2f0', c2: '#c0392b' }, graphictee2: { p: 19, c: '#17181b', c2: '#e9b949' }, flannel: { p: 4, c: '#8a2a2a', c2: '#17181b' }, flannelss: { p: 4, c: '#2f5d3a', c2: '#17181b' },
  combat: { p: 5, c: '#6b8e3d', c2: '#3a4a33' }, tacvest: { p: 0, c: '#3a4a33', c2: '#17181b' }, fbjersey: { p: 3, c: '#2f5fa8', c2: '#f2f2f0' }, bbjersey: { p: 0, c: '#c0392b', c2: '#f2f2f0' },
  track: { p: 0, c: '#1c2e5c', c2: '#f2f2f0' }, denimvest: { p: 0, c: '#4a6a9a', c2: '#2f4a7a' }, labcoat: { p: 0, c: '#f2f2f0', c2: '#c9ccd0' }, racer: { p: 0, c: '#17181b', c2: '#c9ccd0' },
};
// creator categories (chips). [label, Set of ids] per slot
const L = (label, ids) => [label, new Set(ids)];
export const CATS = {
  top: [L('Tees', ['tee', 'longtee', 'vneck', 'scoop', 'oversize', 'raglan', 'graphictee', 'graphictee2', 'henley', 'henleyss', 'polo', 'polol', 'camp', 'threeq', 'capsl', 'muscle']), L('Hoodies', ['hoodie', 'bighood', 'crophood', 'hoodiedress', 'hoodvest']), L('Tanks & crops', ['tank', 'croptank', 'croptee', 'tube', 'longtank', 'sporttank', 'croplong', 'offshoulder', 'muscle']), L('Shirts', ['buttonup', 'flannel', 'flannelss', 'combat', 'camp', 'wraptop', 'flowy', 'peasant', 'ruffle', 'peplum']), L('Sweaters', ['sweat', 'jumper', 'turtle', 'mockneck', 'cowl', 'thermal']), L('Jerseys', ['jersey', 'fbjersey', 'bbjersey']), L('Dresses', ['sundress', 'sleevedress', 'minidress', 'maxidress', 'wrapdress', 'sweaterdress', 'shirtdress', 'hoodiedress', 'kurta', 'tunic'])],
  jacket: [L('Coats', ['puffer', 'longpuffer', 'croppuffer', 'parka', 'trench', 'longcoat', 'peacoat', 'duster', 'raincoat', 'labcoat', 'field']), L('Jackets', ['bomber', 'denim', 'biker', 'racer', 'varsity', 'windbreaker', 'track', 'cropbomber', 'cropjacket', 'moto', 'blazer', 'shacket', 'overshirt']), L('Hoodies & fleece', ['zip', 'cropzip', 'fleece', 'sherpa']), L('Vests', ['vest', 'puffervest', 'tacvest', 'denimvest'])],
  pants: [L('Jeans', ['jeans', 'skinny', 'highjeans', 'flarejeans', 'baggyjeans', 'bootcut', 'wide', 'highwide']), L('Cargo & joggers', ['cargo', 'cargojog', 'joggers', 'trackpants', 'sweatpants', 'loosecargo', 'parachute', 'chino', 'dresspants']), L('Shorts', ['shorts', 'bermuda', 'minishorts', 'cargoshorts', 'kneeshorts', 'basketshorts', 'jorts', 'denimshorts', 'capri', 'overalls']), L('Skirts', ['miniskirt', 'midiskirt', 'longskirt', 'wrapskirt', 'pleatedskirt', 'skaterskirt', 'pencilskirt', 'denimskirt']), L('Overalls', ['overalls', 'overallsl'])],
  shoes: [L('Sneakers', ['sneaker', 'lowtop', 'runner', 'slipon', 'skate', 'dadshoe', 'court', 'chunky', 'platform', 'wedgesneak']), L('High-tops', ['hightop', 'midtop', 'basketball', 'retrohigh', 'canvashigh', 'skatehigh']), L('Boots', ['boot', 'ankleboot', 'combat', 'work', 'chelsea', 'hiking', 'desert', 'tacboots', 'timber', 'cowboy', 'snowboot'])],
};
export const ICONS = { top: '\u{1F455}', jacket: '\u{1F9E5}', pants: '\u{1F456}', shoes: '\u{1F45F}', hat: '\u{1F9E2}', bag: '\u{1F392}', gloves: '\u{1F9E4}', hair: '\u2728' };
// hair categories by id pattern; anything unmatched is listed under All / by length
export const HAIR_CATS = [['Braids & locs', /braid|loc|twist|cornrow|corn|fulani|box|rows|passion|dread|topbraid/], ['Curly & coily', /afro|puff|curl|coil|bantu|sponge|fro|perm|crochet|ringlet|wave|twistout|knot/], ['Buns & ponytails', /bun|pony|pig|knot|halfup|pine|bubble/], ['Fades & short', /fade|buzz|crew|caesar|cut|crop|taper|line|flat|part|pixie|mohawk|spiky/]];

export const DET_X = { track: [1, 1, 0, 0], racer: [1, 1, 0, 0], cropbomber: [1, 1, 0, 0], sherpa: [1, 1, 0, 0], longpuffer: [1, 0, 0, 0], croppuffer: [1, 0, 0, 0], tacvest: [1, 0, 0, 0], field: [1, 0, 0, 0], bighood: [0, 1, 0, 0], crophood: [0, 1, 0, 0], hoodiedress: [0, 1, 0, 0], hoodvest: [0, 1, 0, 0], parachute: [0, 0, 1, 1], loosecargo: [0, 1, 0, 0] };
export const HOODED_X = ['bighood', 'crophood', 'hoodiedress', 'hoodvest'];
export const NEW_IDS = new Set([...HAIR_X, ...TOPS_X, ...JACKETS_X, ...PANTS_X, ...SHOES_X, ...GLOVES_X, ...HATS_X, ...BAGS_X, ...NECKLACES_X].map(r => r[0]));
export const PATTERNS_X = ['Print: star', 'Print: slash', 'Print: ring logo', 'Print: chest band', 'Print: heart'];

// v2/shoes.js silhouettes for the new shoe ids (sole, toe roundness, bulk, collar height, detail flag; same fields as SHOE_STYLE)
export const SHOE_STYLE_X = {
  retrohigh: { sole: .03, toe: .95, bulk: .018, col: .07, d: 1, line: 1 }, canvashigh: { sole: .014, toe: .95, bulk: .007, col: .06, d: 3, line: 1 }, skatehigh: { sole: .02, toe: 1, bulk: .016, col: .05, d: 3, line: 1 },
  tacboots: { sole: .024, toe: .9, bulk: .012, col: .2, d: 1 }, timber: { sole: .026, toe: 1, bulk: .016, col: .17, d: 1, line: 1 }, wedgesneak: { sole: .05, toe: .9, bulk: .012, col: .01, d: 1, line: 1 },
};
