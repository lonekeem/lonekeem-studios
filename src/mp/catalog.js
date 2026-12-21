// Character catalog (data only, original designs). Items = base style x fabric pattern / metal / colour, generated from compact tables so
// the catalog scales to thousands of entries without new assets. COUNTS() reports exact numbers for the UI and docs.
import { PATTERNS } from './garments.js';
import { HAIR_X, TOPS_X, JACKETS_X, PANTS_X, SHOES_X, GLOVES_X, HATS_X, BAGS_X, NECKLACES_X } from './styleExtra.js'; // Style Pack
export { PATTERNS };

export const BASES = [ // 4 real Meshy AI Bitmoji models + 4 Classic extra models (8 total selectable bodies)
  { id: 'mp_m1', label: 'Guy', g: 'm' }, { id: 'mp_m2', label: 'Guy 2', g: 'm' }, { id: 'mp_f1', label: 'Girl', g: 'f' }, { id: 'mp_f2', label: 'Girl 2', g: 'f' },
  { id: 'mp_c_m1', label: 'Classic Lean', g: 'm' }, { id: 'mp_c_m2', label: 'Classic Strong', g: 'm' }, { id: 'mp_c_f1', label: 'Classic Slim', g: 'f' }, { id: 'mp_c_f2', label: 'Classic Curvy', g: 'f' },
];
export const ALL_BASE_IDS = BASES.map(b => b.id);
export const isFemaleBase = id => /_f\d*$/.test(String(id || ''));
export const SWATCH = {
  cloth: ['#f2f2f0', '#c9ccd0', '#8a8f98', '#4b4f57', '#17181b', '#7a1f1f', '#c0392b', '#e8743b', '#e9b949', '#d8c68a', '#6b8e3d', '#2f5d3a', '#1f6f78', '#4aa3c7', '#2f5fa8', '#1c2e5c', '#6c4aa5', '#b45fa7', '#e58fb0', '#8b5a3c', '#5b3a24', '#c8a27a', '#3a4a33', '#6a6a52'],
  hair: ['#0b0807', '#1a110b', '#2b1a10', '#3d2a1a', '#5a3b22', '#7a5230', '#9a6b3a', '#b88a4e', '#d4ae6a', '#e8cf94', '#efe2b8', '#8a8a8a', '#d6d6d6', '#a5391f', '#7a1f1f', '#c9481f', '#d83f8f', '#7b3fd8', '#3f6bd8', '#2fbfd0', '#34c26b', '#e8e03a', '#ff7f50', '#101a30'],
  metal: ['#d9b44a', '#cfd3d8', '#e0a98f', '#2a2a2e', '#b8733a', '#e9e3c9'],
  metalName: ['Gold', 'Silver', 'Rose gold', 'Black steel', 'Copper', 'Platinum'],
  gem: ['#e8e8f0', '#cc2a3c', '#2f6fd8', '#2fa860', '#8a3fd0', '#e9a020', '#2fc0c8', '#f07aa8', '#101010', '#f4f1e6', '#f0d060', '#ff5a1f'],
  eye: ['#2b1a10', '#4a2c17', '#6b4423', '#8a6a3a', '#3a6a3a', '#2f7a5a', '#3a7a9a', '#4a86c8', '#7aa0c8', '#8a8f98', '#5a4a8a', '#a53a3a'],
  lip: ['#a85a4a', '#8a4a40', '#6a3a34', '#c0707a', '#b2264a', '#d84a5a', '#e98a8a', '#7a1f3a', '#5a2a55', '#2a1a1a', '#d46a3a', '#e8b0a8'],
  shadow: ['#7a4a8a', '#4a6aa8', '#2f7a6a', '#a8704a', '#b0557a', '#3a3a3a', '#c9a24a', '#8a8f98'],
  tattoo: ['#1c2a3a', '#101010', '#3a1c1c', '#1c3a2a', '#4a2f6a'],
};
// ---- face presets (applied to the face-paint uniforms; sliders then offset them)
export const EYES = [ // [name, w, h, tilt, droop, round] — names must match EYE_SHAPES
  ['Almond', .19, .15, .1, .3, .5], ['Round', .17, .2, 0, .2, 1], ['Wide', .22, .17, 0, .25, .7], ['Narrow', .2, .1, .05, .35, .3], ['Upturned', .19, .15, .35, .3, .5], ['Downturned', .19, .15, -.3, .3, .5],
  ['Hooded', .19, .12, 0, .55, .4], ['Big', .22, .22, 0, .2, .9], ['Sleepy', .19, .12, -.1, .6, .4], ['Cat', .21, .13, .5, .4, .35], ['Small', .15, .12, 0, .25, .6], ['Deep-set', .18, .14, .05, .45, .5],
  ['Monolid', .18, .1, .05, .2, .3], ['Droopy', .19, .13, -.25, .5, .5], ['Sharp', .18, .11, .25, .35, .35], ['Innocent', .2, .2, 0, .15, .95], ['Fierce', .21, .12, .4, .4, .3],
  ['Close-set', .16, .15, .05, .3, .5], ['Far-set', .23, .15, 0, .25, .5], ['Doll', .22, .22, 0, .15, 1], ['Slanted', .19, .12, .45, .35, .4], ['Fox', .21, .11, .4, .35, .35],
];
export const BROWS = [ // [name, arch, tilt, taper, thick, len, density] — names must match BROW_SHAPES
  ['Soft', .5, .15, .5, .075, .62, 1], ['Straight', .1, 0, .3, .08, .66, 1], ['Arched', .9, .25, .6, .06, .62, 1], ['Thick', .4, .1, .4, .13, .66, 1], ['Thin', .5, .15, .6, .035, .62, 1], ['Bushy', .3, .1, .2, .17, .7, 1],
  ['Angled', .75, .45, .5, .08, .62, 1], ['Upswept', .4, .55, .6, .07, .64, 1], ['Flat thick', .05, 0, .2, .13, .68, 1], ['Short', .5, .1, .4, .08, .4, 1], ['Sparse', .5, .15, .5, .06, .62, .55], ['Unibrow', .3, .05, .2, .1, .9, 1],
  ['Rounded', .7, .1, .5, .08, .62, 1], ['High arch', 1.1, .25, .7, .055, .62, 1], ['Feathered', .55, .12, .7, .07, .64, .8], ['Tapered', .6, .18, .85, .055, .62, 1], ['Natural', .45, .1, .45, .085, .63, 1],
  ['S-shape', .85, -.08, .55, .07, .62, 1], ['Flat thin', .05, 0, .5, .035, .64, 1], ['Curved', .75, .2, .5, .075, .63, 1], ['Dramatic', 1.15, .4, .7, .09, .66, 1],
];
export const BROW_SLITS = [
  ['none', 'None', 0, 0], ['oneL', '1 cut left', 1, 1], ['oneR', '1 cut right', 1, -1], ['oneBoth', '1 cut both', 1, 0],
  ['twoL', '2 cuts left', 2, 1], ['twoR', '2 cuts right', 2, -1], ['twoBoth', '2 cuts both', 2, 0],
];
export const EARS = ['Standard', 'Round', 'Pointed', 'Wide', 'Small', 'Long', 'Attached', 'Flared', 'Thick', 'Petite'];
export const NOSES = [['Average', 0, 0, 0, 0], ['Button', -.4, -.5, 0, .5], ['Broad', .6, 0, 0, 0], ['Long', 0, .6, .2, 0], ['Roman', .1, .3, .6, -.1], ['Upturned', -.2, -.2, 0, .6], ['Wide bridge', .4, 0, .4, 0], ['Narrow', -.6, .1, 0, 0], ['Aquiline', .1, .5, .8, -.2], ['Snub', -.5, -.4, -.1, .7], ['Tiny', -.7, -.4, 0, .2], ['Droopy', .15, .3, .1, -.6], ['Hawk', .05, .55, .7, -.35], ['Soft', -.15, -.1, -.1, .3], ['Pointed', -.35, .35, .3, .15], ['Flat', .5, -.3, -.3, -.1], ['Bulbous', .55, .1, -.1, .5], ['Petite', -.5, -.25, 0, .15]]; // [name, width, length, bridge, tip]
export const MOUTHS = [['Neutral', .28, .5, 0], ['Full', .3, .8, 0], ['Thin', .27, .15, 0], ['Smile', .3, .5, .6], ['Wide', .35, .55, .1], ['Small', .22, .55, 0], ['Pouty', .24, .9, -.1], ['Smirk', .28, .5, .3], ['Grin', .35, .55, .9], ['Heart', .24, .9, .2], ['Downturned', .28, .45, -.4], ['Wide grin', .38, .55, .95], ['Open', .3, .55, .3], ['Soft smile', .27, .45, .4], ['Bow', .25, .8, .15], ['Uneven', .28, .5, .15], ['Big', .36, .7, .2], ['Tight', .2, .15, 0], ['Laugh', .36, .6, .85]];
export const MAKEUP = {
  shadow: ['None', 'Soft', 'Smoky', 'Bold'], liner: ['None', 'Thin', 'Wing', 'Heavy'], blush: ['None', 'Light', 'Rosy', 'Strong'], lipstick: ['None', 'Tint', 'Matte', 'Dark'],
  freckles: ['None', 'Light', 'Medium', 'Heavy'], moles: ['None', 'One', 'Two', 'Three'], scars: ['None', 'Eyebrow cut', 'Cheek slash', 'Lip scar', 'Brow-to-eye', 'Stitches'], tattoo: ['None', 'Sleeve', 'Bands', 'Dots', 'Tribal'],
};
// ---- hair (v2: sculpted caps on the analytic head; geometry lives in v2/hair.js STYLES). [id, name, gender m/f/u]
export const HAIR = [
  ['bald', 'Bald', 'u'], ['buzz', 'Buzz cut', 'u'], ['crew', 'Crew cut', 'm'], ['caesar', 'Caesar', 'm'], ['lowfade', 'Low fade', 'm'], ['midfade', 'Mid fade', 'm'], ['highfade', 'High fade', 'm'],
  ['waves', 'Waves', 'u'], ['curlcrop', 'Curly crop', 'u'], ['curlfade', 'Curly top fade', 'm'], ['afro', 'Afro', 'u'], ['afromini', 'Mini afro', 'u'], ['sidepart', 'Side part', 'm'], ['slickback', 'Slick back', 'm'],
  ['quiff', 'Quiff', 'm'], ['pomp', 'Pompadour', 'm'], ['undercut', 'Undercut', 'm'], ['messy', 'Tousled', 'u'], ['spiky', 'Spiky', 'm'], ['mohawk', 'Mohawk', 'u'], ['receding', 'Receding', 'm'], ['bowl', 'Bowl cut', 'u'],
  ['manbun', 'Man bun', 'm'], ['ponylow', 'Low ponytail', 'u'], ['ponyhigh', 'High ponytail', 'f'], ['bunhigh', 'High bun', 'f'], ['bunlow', 'Low bun', 'f'], ['spacebuns', 'Space buns', 'f'], ['afropuffs', 'Afro puffs', 'f'],
  ['pigtails', 'Pigtails', 'f'], ['braids2', 'Two Dutch braids', 'f'], ['braidpony', 'Braided ponytail', 'f'], ['cornrows', 'Cornrows', 'u'], ['bob', 'Bob', 'f'], ['lob', 'Long bob', 'f'], ['pixie', 'Pixie', 'f'],
  ['shoulder', 'Shoulder length', 'u'], ['longstr', 'Long straight', 'f'], ['longwave', 'Long waves', 'f'], ['longcurl', 'Long curls', 'f'], ['curtain', 'Curtain bangs', 'f'], ['dreads', 'Locs', 'u'], ['twists', 'Twists', 'u'],
  ['mullet', 'Mullet', 'u'], ['shag', 'Shag', 'u'], ['wolf', 'Wolf cut', 'u'], ['halfup', 'Half-up', 'f'], ['topknot', 'Top knot', 'u'], ['bantu', 'Bantu knots', 'u'],
  ['curlybob', 'Curly bob', 'f'], ['sidebang', 'Side bangs', 'f'], ['bluntbangs', 'Blunt bangs', 'f'], ['hime', 'Hime cut', 'f'], ['flipbob', 'Flip bob', 'f'], ['pageboy', 'Pageboy', 'u'],
  ['longlocs', 'Long locs', 'u'], ['coils', 'Tight coils', 'u'], ['messybun', 'Messy bun', 'f'], ['fringepony', 'Pony with bangs', 'f'], ['curlypony', 'Curly ponytail', 'f'],
  ['braidedbun', 'Braided bun', 'f'], ['pineapple', 'Pineapple pony', 'f'], ['doublepony', 'Double ponytail', 'f'], ['frenchbraid', 'French braid', 'f'], ['softcurl', 'Soft curls', 'f'], ['layers', 'Long layers', 'f'],
  // AQG-137: 30 more styles [id, name, gender, length s/m/l, new]
  ['flattop', 'High-top flat top', 'm', 's', 1], ['lineup', 'Buzz + line-up', 'm', 's', 1], ['sponge', 'Sponge twists', 'u', 's', 1], ['taperfro', 'Tapered fro', 'u', 's', 1], ['frohawk', 'Frohawk', 'u', 'm', 1],
  ['spikyunder', 'Spiky undercut', 'm', 's', 1], ['frenchcrop', 'French crop', 'm', 's', 1], ['edgar', 'Edgar cut', 'm', 's', 1], ['midpart', 'Middle-part curtains', 'm', 'm', 1], ['surfer', 'Surfer shag', 'u', 'm', 1],
  ['shortlocs', 'Short locs (taper)', 'u', 's', 1], ['freeform', 'Freeform locs', 'u', 'l', 1], ['topbraid', 'Top braid undercut', 'm', 'm', 1], ['cornrowfade', 'Cornrow fade', 'm', 's', 1], ['burstfaux', 'Burst fade faux hawk', 'm', 's', 1],
  ['boxlong', 'Long box braids', 'u', 'l', 1], ['boxpony', 'Box braid ponytail', 'f', 'l', 1], ['fulani', 'Fulani braids', 'f', 'l', 1], ['twistout', 'Twist-out', 'u', 'm', 1], ['silkpress', 'Silk press', 'f', 'l', 1],
  ['aline', 'A-line bob', 'f', 'm', 1], ['feathered', 'Feathered layers', 'f', 'm', 1], ['beachwaves', 'Long beach waves', 'f', 'l', 1], ['ringlets', 'Curly ringlets', 'f', 'l', 1], ['halfbuns', 'Half-up space buns', 'f', 'l', 1],
  ['sidepony', 'Side ponytail', 'f', 'l', 1], ['crownbraid', 'Braided crown', 'f', 'm', 1], ['bubblepony', 'Bubble ponytail', 'f', 'l', 1], ['sidesweep', 'Side-swept waves', 'f', 'l', 1], ['sideshave', 'Side-shave pixie', 'f', 's', 1],
  // AQG-137 v2 (hairstyles v2): Keem's reference sheets — flag 2 = newest. Men's
  ['slickpart', 'Slick side part fade', 'm', 's', 2], ['flowback', 'Swept-back flow', 'm', 'm', 2], ['texcrop', 'Textured crop fade', 'm', 's', 2], ['curlytopmid', 'Curly top mid fade', 'm', 's', 2],
  ['skinline', 'Line-up skin fade', 'm', 's', 2], ['layeredflow', 'Wavy layered flow', 'm', 'm', 2], ['undercutbun', 'Undercut man bun', 'm', 'm', 2], ['curlfringe', 'Curly fringe fade', 'm', 's', 2],
  ['sharpfro', 'Lined-up short Afro', 'm', 's', 2], ['wavymullet', 'Wavy modern mullet', 'm', 'm', 2], ['pompburst', 'Pompadour burst fade', 'm', 's', 2], ['sidetaper', 'Side-swept taper', 'm', 's', 2],
  ['kstyle', 'Two-block curtains', 'm', 'm', 2], ['quiffback', 'Swept-back quiff', 'm', 's', 2], ['messyquiff', 'Messy quiff fade', 'm', 's', 2], ['messymid', 'Messy middle part', 'm', 'm', 2],
  ['waves360', '360 waves', 'm', 's', 2], ['crownlocs', 'Crown locs', 'u', 'm', 2], ['rowsneat', 'Straight-back cornrows', 'u', 's', 2],
  // Women's
  ['curtainblow', 'Curtain-bang blowout', 'f', 'm', 2], ['layeredwaves', 'Long layered waves', 'f', 'l', 2], ['sidebob', 'Side-swept volume bob', 'f', 'm', 2], ['crochet', 'Bouncy crochet curls', 'f', 'm', 2],
  ['sleekbangs', 'Sleek + blunt bangs', 'f', 'l', 2], ['halfknot', 'Half-up top knot', 'f', 'l', 2], ['ponyvol', 'Voluminous high pony', 'f', 'l', 2], ['messytopbun', 'Messy top bun', 'f', 'm', 2],
  ['flipshoulder', 'Flipped shoulder bob', 'f', 'm', 2], ['choppypixie', 'Choppy pixie', 'f', 's', 2], ['bigafro', 'Big round Afro', 'u', 'm', 2], ['bigperm', 'Big curly perm', 'f', 'm', 2],
  ['retrowaves', 'Retro finger waves', 'f', 's', 2], ['lowsidepony', 'Low side ponytail', 'f', 'l', 2],
];
HAIR.push(...HAIR_X); // Style Pack: extra hairstyles (flag 3)
export const HAIR_NEW = HAIR.filter(h => h[4] >= 1); // every v2 style the profile creator lists next to the 21 classic story styles (flag 1 = AQG-137, flag 2 = hairstyles v2)
// AQG-137 v2: length (s/m/l) for the original v2 styles (they predate the length column) so every style can be filtered
const HAIR_LEN0 = { buzz: 's', crew: 's', caesar: 's', lowfade: 's', midfade: 's', highfade: 's', waves: 's', curlcrop: 's', curlfade: 's', afro: 'm', afromini: 's', sidepart: 's', slickback: 's', quiff: 's', pomp: 's', undercut: 's', messy: 's', spiky: 's', mohawk: 's', receding: 's', bowl: 's',
  manbun: 'm', ponylow: 'l', ponyhigh: 'l', bunhigh: 'm', bunlow: 'm', spacebuns: 'm', afropuffs: 'm', pigtails: 'l', braids2: 'l', braidpony: 'l', cornrows: 's', bob: 'm', lob: 'm', pixie: 's', shoulder: 'm', longstr: 'l', longwave: 'l', longcurl: 'l', curtain: 'l', dreads: 'm', twists: 's',
  mullet: 'm', shag: 'm', wolf: 'm', halfup: 'l', topknot: 's', bantu: 's', curlybob: 'm', sidebang: 'l', bluntbangs: 'l', hime: 'l', flipbob: 'm', pageboy: 's', longlocs: 'l', coils: 's', messybun: 'm', fringepony: 'l', curlypony: 'l', braidedbun: 'm', pineapple: 'm', doublepony: 'l', frenchbraid: 'l', softcurl: 'm', layers: 'l' };
export const hairLen = h => h[3] || HAIR_LEN0[h[0]] || 's';
// every hairstyle the creators can show: [id, name, gender m/f/u, length s/m/l, flag] (classic v2 styles included, so the picker has the full range)
export const HAIR_ALL = HAIR.filter(h => h[0] !== 'bald').map(h => [h[0], h[1], h[2], hairLen(h), h[4] || 0]);
export const BEARDS = [ // [id, name, kind]
  ['none', 'None', -1], ['stubble', 'Stubble', -2], ['full', 'Full beard', 1], ['boxed', 'Short boxed', 2], ['lumber', 'Big beard', 11], ['goatee', 'Goatee', 3], ['circle', 'Circle beard', 8], ['soul', 'Soul patch', 4], ['strap', 'Chin strap', 5], ['curtain', 'Chin curtain', 6],
];
export const STACHES = [['none', 'None', -1], ['chevron', 'Chevron', 1], ['pencil', 'Pencil', 2], ['handlebar', 'Handlebar', 3], ['walrus', 'Walrus', 4], ['horseshoe', 'Horseshoe', 5]];
// ---- clothes
// tops: [id, name, g, sleeveEnd, hem, neckTop, neckDepth, neckHalfW, dressLen, turtle, loose, flare, contrastSleeves]
export const TOPS = [
  ['tee', 'T-shirt', 'u', .45, .05, .98, .08, .12, 0, 0, 0, 0, 0], ['longtee', 'Long-sleeve tee', 'u', 1, .05, .98, .08, .12, 0, 0, 0, 0, 0], ['tank', 'Tank top', 'u', 0, .05, .94, .1, .13, 0, 0, 0, 0, 0],
  ['croptank', 'Crop tank', 'f', 0, .33, .94, .12, .14, 0, 0, 0, 0, 0], ['croptee', 'Crop tee', 'f', .45, .3, .98, .1, .14, 0, 0, 0, 0, 0], ['vneck', 'V-neck tee', 'u', .45, .05, .98, .26, .1, 0, 0, 0, 0, 0],
  ['scoop', 'Scoop neck', 'f', .4, .05, .94, .18, .14, 0, 0, 0, 0, 0], ['turtle', 'Turtleneck', 'u', 1, .05, 1.02, 0, 0, 0, 1, 0, 0, 0], ['henley', 'Henley', 'm', 1, .05, .98, .16, .08, 0, 0, 0, 0, 0],
  ['sweat', 'Sweatshirt', 'u', 1, .02, 1.0, .06, .13, 0, 0, .006, 0, 0], ['oversize', 'Oversized tee', 'u', .55, -.08, .98, .08, .14, 0, 0, .008, 0, 0], ['muscle', 'Muscle tee', 'm', .1, .05, .95, .12, .17, 0, 0, 0, 0, 0],
  ['tube', 'Tube top', 'f', 0, .12, .78, 0, .5, 0, 0, 0, 0, 0], ['tunic', 'Long tunic', 'u', .45, .05, .98, .1, .12, .18, 0, .004, .01, 0], ['raglan', 'Baseball tee', 'u', 1, .05, .98, .08, .12, 0, 0, 0, 0, 1],
  ['threeq', '3/4 sleeve', 'u', .7, .05, .98, .1, .13, 0, 0, 0, 0, 0], ['capsl', 'Cap sleeve', 'f', .2, .05, .98, .1, .13, 0, 0, 0, 0, 0], ['sundress', 'Sundress', 'f', 0, .05, .92, .13, .15, .3, 0, 0, .04, 0],
  ['sleevedress', 'Dress sleeves', 'f', .45, .05, .98, .08, .12, .32, 0, 0, .05, 0], ['minidress', 'Mini dress', 'f', .2, .05, .98, .1, .13, .2, 0, 0, .03, 0], ['maxidress', 'Maxi dress', 'f', 0, .05, .92, .11, .14, .85, 0, 0, .07, 0],
  ['bodysuit', 'Bodysuit', 'u', 1, .0, .98, .1, .12, .06, 0, 0, 0, 0], ['jersey', 'Sport jersey', 'u', .25, .0, .96, .14, .15, 0, 0, .005, 0, 0], ['flowy', 'Flowy blouse', 'f', .8, .0, .98, .12, .14, 0, 0, .008, .0, 0],
  ['hoodie', 'Pullover hoodie', 'u', 1, .0, 1.0, .05, .13, 0, 1, .01, 0, 0], ['polo', 'Polo shirt', 'u', .45, .04, .98, .1, .1, 0, 0, 0, 0, 0], ['kurta', 'Kurta', 'u', 1, .05, .98, .12, .12, .32, 0, .002, .03, 0],
  ['peplum', 'Peplum top', 'f', .45, .12, .98, .1, .13, 0, 0, .004, .06, 0], ['wraptop', 'Wrap blouse', 'f', .8, .02, .96, .16, .12, 0, 0, .006, .02, 0],
  ['buttonup', 'Button-up shirt', 'u', 1, .0, .98, .08, .08, 0, 0, .003, 0, 0], ['thermal', 'Thermal long-sleeve', 'u', 1, .04, 1.0, .06, .08, 0, 0, 0, 0, 0],
  ['mockneck', 'Mock neck', 'u', .7, .04, 1.01, 0, 0, 0, 1, 0, 0, 0], ['cowl', 'Cowl neck', 'f', 1, .0, 1.02, .04, .18, 0, 1, .01, 0, 0],
  ['jumper', 'Sweater', 'u', 1, -.02, 1.0, .06, .12, 0, 0, .01, 0, 0], ['sweaterdress', 'Sweater dress', 'f', 1, .0, 1.0, .08, .12, .55, 0, .008, .04, 0],
  ['wrapdress', 'Wrap dress', 'f', .8, .04, .95, .16, .14, .42, 0, .004, .05, 0], ['peasant', 'Peasant blouse', 'f', .7, .0, .96, .14, .16, 0, 0, .01, .02, 0],
  ['camp', 'Camp shirt', 'u', .5, .02, .97, .12, .1, 0, 0, .006, 0, 0], ['ruffle', 'Ruffle top', 'f', .25, .04, .94, .14, .16, 0, 0, .004, .03, 0],
  ['henleyss', 'Short-sleeve henley', 'm', .45, .05, .98, .16, .08, 0, 0, 0, 0, 0], ['dolman', 'Dolman top', 'f', .85, -.04, .98, .1, .14, 0, 0, .016, .02, 0],
  ['shirtdress', 'Shirt dress', 'u', 1, .0, .98, .08, .08, .4, 0, .004, .03, 0], ['polol', 'Long-sleeve polo', 'u', 1, .04, .98, .1, .1, 0, 0, 0, 0, 0],
  ['kimonotop', 'Kimono top', 'u', .85, -.06, .99, .18, .08, .08, 0, .014, .05, 0],
];
// jackets: [id, name, g, sleeveEnd, hem, neckTop, openHalfW, openTop, dressLen, hood/collar(turtle), loose, flare]
export const JACKETS = [
  ['bomber', 'Bomber', 'u', 1, .06, .98, .06, .0, 0, 0, .009, 0], ['denim', 'Denim jacket', 'u', 1, .1, .98, .05, .0, 0, 0, .008, 0], ['biker', 'Biker leather', 'u', 1, .12, .98, .07, .0, 0, 0, .007, 0], ['blazer', 'Blazer', 'u', 1, -.04, .98, .07, .0, 0, 0, .006, 0],
  ['puffer', 'Puffer', 'u', 1, .0, 1.0, .05, .0, 0, 1, .02, 0], ['trench', 'Trench coat', 'u', 1, -.2, .98, .06, .0, .45, 0, .008, .03], ['cardigan', 'Cardigan', 'u', 1, -.08, .98, .07, .0, 0, 0, .008, 0], ['vest', 'Vest', 'u', 0, .02, .98, .07, .0, 0, 0, .008, 0],
  ['parka', 'Parka', 'u', 1, -.12, 1.0, .05, .0, .2, 1, .016, .02], ['windbreaker', 'Windbreaker', 'u', 1, .04, .98, .05, .0, 0, 0, .012, 0], ['zip', 'Zip hoodie', 'u', 1, .0, 1.0, .04, .0, 0, 1, .011, 0], ['varsity', 'Varsity', 'u', 1, .06, .98, .06, .0, 0, 0, .01, 0],
  ['cropjacket', 'Cropped jacket', 'f', 1, .3, .98, .06, .0, 0, 0, .007, 0], ['cropzip', 'Cropped zip hoodie', 'f', 1, .36, .97, .0, .0, 0, 0, .013, 0], ['longcoat', 'Long coat', 'u', 1, -.3, .98, .06, .0, .75, 0, .009, .04], ['shacket', 'Shirt jacket', 'u', 1, -.02, .98, .06, .0, 0, 0, .009, 0], ['poncho', 'Poncho', 'u', .8, -.1, .99, .0, .0, .1, 0, .018, .06],
  ['robe', 'Belted robe', 'u', 1, -.25, .98, .08, .0, .72, 0, .01, .07],
  ['fleece', 'Fleece jacket', 'u', 1, .02, 1.0, .05, .0, 0, 1, .014, 0], ['peacoat', 'Peacoat', 'u', 1, -.14, .98, .05, .0, .2, 0, .01, .015],
  ['raincoat', 'Raincoat', 'u', 1, -.16, 1.0, .04, .0, .28, 1, .012, .02], ['puffervest', 'Puffer vest', 'u', 0, .0, 1.0, .05, .0, 0, 1, .02, 0],
  ['moto', 'Cropped moto', 'f', 1, .28, .98, .07, .0, 0, 0, .007, 0], ['overshirt', 'Overshirt', 'u', 1, -.04, .98, .06, .0, 0, 0, .01, 0],
  ['kimono', 'Kimono jacket', 'u', .85, -.12, .99, .16, .0, .15, 0, .016, .06], ['duster', 'Duster coat', 'u', 1, -.36, .98, .07, .0, .85, 0, .01, .05],
];
// pants / skirts: [id, name, g, legEnd, waist, loose, flare]  (flare is per-leg radial offset, k = x + y * s)
export const PANTS = [
  ['jeans', 'Jeans', 'u', 1, .02, .006, 0, .003], ['skinny', 'Skinny jeans', 'u', 1, .02, .003, 0, 0], ['chino', 'Chinos', 'm', 1, .02, .005, 0, 0], ['cargo', 'Cargo pants', 'u', 1, .0, .014, 0, .004], ['joggers', 'Joggers', 'u', 1, .02, .009, 0, -.002], ['cargojog', 'Cargo joggers', 'u', 1, .02, .022, 0, -.002],
  ['wide', 'Wide-leg', 'u', 1, .06, .007, .02, .028], ['bootcut', 'Bootcut', 'u', 1, .0, .005, .01, .014], ['shorts', 'Shorts', 'u', .42, .02, .007, 0, .004], ['bermuda', 'Bermuda shorts', 'm', .62, .02, .009, 0, .004], ['capri', 'Capri', 'f', .72, .02, .005, 0, 0],
  ['minishorts', 'Mini shorts', 'f', .22, .0, .004, 0, 0], ['leggings', 'Leggings', 'f', 1, .08, .002, 0, 0], ['highjeans', 'High-waist jeans', 'f', 1, .17, .005, 0, .004], ['miniskirt', 'Mini skirt', 'f', .2, .04, .006, .03, .09], ['midiskirt', 'Midi skirt', 'f', .5, .05, .006, .02, .13],
  ['longskirt', 'Long skirt', 'f', .9, .05, .006, .02, .15], ['trackpants', 'Track pants', 'u', 1, .03, .008, 0, .002], ['dresspants', 'Dress pants', 'u', 1, .05, .004, 0, .008], ['overalls', 'Overalls (shorts)', 'u', .42, .38, .01, 0, .004], ['kneeshorts', 'Cycling shorts', 'u', .4, .05, .002, 0, 0],
  ['palazzo', 'Palazzo pants', 'f', 1, .06, .01, .03, .04], ['flarejeans', 'Flare jeans', 'u', 1, .02, .005, .016, .03],
  ['wrapskirt', 'Wrap skirt', 'f', .52, .05, .006, .018, .11],
  ['culottes', 'Culottes', 'f', .68, .05, .01, .016, .02], ['cargoshorts', 'Cargo shorts', 'u', .5, .0, .016, 0, .006],
  ['pleatedskirt', 'Pleated skirt', 'f', .42, .05, .006, .024, .12], ['sweatpants', 'Sweatpants', 'u', 1, .03, .014, 0, -.001],
  ['highwide', 'High-waist wide-leg', 'f', 1, .16, .008, .022, .03], ['skaterskirt', 'Skater skirt', 'f', .28, .04, .006, .04, .12],
];
// shoes: [id, name, g, shaftStart(s), soleY, offset, toeCap, flareAnkle]
export const SHOE_PATTERNS = ['Solid', 'Two-tone', 'Stripes', 'Camo', 'Checker', 'Splatter', 'Flames', 'Stars', 'Glitter'];
export const SHOES = [
  ['sneaker', 'Sneakers', 'u', .985, .03, .013, 1, 0], ['lowtop', 'Low-top canvas', 'u', .985, .014, .006, 1, 0], ['hightop', 'High-tops', 'u', .88, .024, .008, 1, 0], ['runner', 'Runners', 'u', .985, .03, .008, 0, 0],
  ['midtop', 'Mid-tops', 'u', .92, .024, .008, 1, 0], ['slipon', 'Slip-on sneakers', 'u', .985, .016, .007, 0, 0], ['skate', 'Skate shoes', 'u', .985, .02, .012, 1, 0],
  ['basketball', 'Basketball sneakers', 'u', .86, .03, .016, 1, 0], ['dadshoe', 'Dad runners', 'u', .97, .05, .016, 1, 0], ['court', 'Court sneakers', 'u', .985, .012, .006, 1, 0],
  ['sockrun', 'Knit runners', 'u', .985, .022, .006, 0, 0], ['chunky', 'Chunky sneakers', 'u', .97, .045, .012, 1, 0], ['platform', 'Platform sneakers', 'u', .97, .06, .014, 1, 0],
  ['boot', 'Boots', 'u', .72, .02, .008, 0, 0], ['ankleboot', 'Ankle boots', 'u', .9, .02, .007, 0, 0], ['combat', 'Combat boots', 'u', .78, .03, .01, 0, 0],
  ['work', 'Work boots', 'u', .8, .028, .011, 1, 0], ['chelsea', 'Chelsea boots', 'u', .86, .02, .007, 0, 0], ['hiking', 'Hiking boots', 'u', .74, .032, .012, 1, 0],
  ['desert', 'Desert boots', 'u', .84, .02, .008, 0, 0], ['chukka', 'Chukka boots', 'u', .86, .018, .008, 0, 0], ['cowboy', 'Western boots', 'u', .62, .02, .008, 0, 0],
  ['snowboot', 'Snow boots', 'u', .62, .04, .018, 0, 0], ['rain', 'Rain boots', 'u', .6, .018, .01, 0, 0], ['welly', 'Tall rain boots', 'u', .48, .02, .012, 0, 0],
  ['shearling', 'Shearling boots', 'u', .68, .026, .016, 0, 0], ['riding', 'Riding boots', 'f', .48, .014, .007, 0, 0], ['motoboots', 'Moto boots', 'u', .76, .026, .012, 0, 0],
  ['kneeboot', 'Knee boots', 'f', .5, .02, .007, 0, 0], ['thighboot', 'Thigh boots', 'f', .28, .02, .006, 0, 0], ['heelboot', 'Heeled ankle boots', 'f', .86, .02, .008, 0, 0],
  ['loafer', 'Loafers', 'u', .985, .012, .006, 0, 0], ['tassel', 'Tassel loafers', 'u', .985, .012, .006, 0, 0], ['dress', 'Dress shoes', 'm', .985, .012, .006, 1, 0],
  ['oxford', 'Oxfords', 'm', .985, .012, .006, 1, 0], ['derby', 'Derby shoes', 'm', .985, .014, .007, 1, 0], ['monk', 'Monk straps', 'u', .985, .012, .006, 0, 0],
  ['brogue', 'Brogues', 'm', .985, .012, .006, 1, 0], ['boat', 'Boat shoes', 'u', .985, .014, .007, 0, 0], ['espadrille', 'Espadrilles', 'u', .99, .022, .008, 0, 0],
  ['moccasin', 'Moccasins', 'u', .99, .01, .007, 0, 0], ['driving', 'Driving shoes', 'u', .99, .008, .006, 0, 0],
  ['flat', 'Flats', 'f', .995, .008, .005, 0, 0], ['ballet', 'Ballet flats', 'f', .995, .006, .004, 0, 0], ['pointflat', 'Pointed flats', 'f', .995, .008, .005, 0, 0],
  ['maryjane', 'Mary Janes', 'f', .995, .01, .006, 1, 0], ['tstrap', 'T-strap flats', 'f', .995, .01, .006, 0, 0],
  ['pump', 'Pumps', 'f', .995, .01, .005, 0, 0], ['blockheel', 'Block heels', 'f', .995, .012, .006, 0, 0], ['stiletto', 'Stilettos', 'f', .995, .008, .005, 0, 0],
  ['kitten', 'Kitten heels', 'f', .995, .01, .005, 0, 0], ['wedgeheel', 'Wedge heels', 'f', .995, .012, .007, 0, 0], ['platheel', 'Platform heels', 'f', .995, .05, .01, 0, 0],
  ['slides', 'Slides', 'u', .995, .028, .01, 0, 0], ['flipflop', 'Flip-flops', 'u', .995, .014, .008, 0, 0], ['mule', 'Mules', 'u', .99, .022, .012, 1, 0],
  ['sportsand', 'Sport sandals', 'u', .995, .02, .008, 0, 0], ['gladiator', 'Gladiator sandals', 'f', .9, .014, .007, 0, 0], ['wedgesand', 'Wedge sandals', 'f', .995, .014, .008, 0, 0],
  ['platsand', 'Platform sandals', 'f', .995, .048, .01, 0, 0], ['fisherman', 'Fisherman sandals', 'u', .99, .016, .007, 0, 0],
  ['clog', 'Clogs', 'u', .975, .035, .02, 1, 0], ['platclog', 'Platform clogs', 'u', .97, .05, .02, 1, 0],
  ['cleat', 'Cleats', 'u', .985, .02, .01, 1, 0], ['football', 'Mid cleats', 'u', .9, .026, .012, 1, 0], ['trackspike', 'Track spikes', 'u', .985, .016, .009, 1, 0],
  ['slipper', 'Slippers', 'u', .99, .012, .01, 0, 0], ['jazz', 'Jazz shoes', 'u', .99, .008, .005, 0, 0], ['watershoe', 'Water shoes', 'u', .985, .014, .008, 0, 0],
  ['socks', 'Socks only', 'u', .8, .004, .004, 0, 0], ['kneesock', 'Knee socks', 'u', .52, .006, .004, 0, 0],
];
export const GLOVES = [['short', 'Gloves', .98, .005], ['long', 'Long gloves', .55, .005], ['elbow', 'Elbow gloves', .3, .005], ['work', 'Work gloves', .93, .012], ['fingerless', 'Wrist wraps', .93, .006], ['driving', 'Driving gloves', .97, .005], ['winter', 'Winter mitts', .9, .016]];
export const OUTFIT_SLOTS = ['top', 'jacket', 'pants', 'shoes', 'gloves'];
// accessory families: [id, name, family, opts]
const H = (id, name, fam, o = {}) => [id, name, fam, o];
export const HATS = [
  H('capflat', 'Baseball cap', 'cap'), H('capback', 'Backwards cap', 'cap', { back: 1, brim: .09 }), H('capshort', 'Short-brim cap', 'cap', { brim: .05 }), H('caplong', 'Long-brim cap', 'cap', { brim: .13 }), H('beanie', 'Beanie', 'beanie'), H('beanietall', 'Tall slouch beanie', 'beanie', { tall: 1.5 }), H('beaniepom', 'Pom beanie', 'beanie', { pom: 1 }),
  H('bucket', 'Bucket hat', 'bucket'), H('fedora', 'Fedora', 'brimmed', { wide: 1.6, crown: .75, style: 'fedora' }), H('sun', 'Sun hat', 'brimmed', { wide: 2.4, crown: .6, style: 'sun' }), H('cowboy', 'Western hat', 'brimmed', { wide: 2.0, crown: 1.0, style: 'western' }), H('beret', 'Beret', 'beret'),
  H('headband', 'Headband', 'headband'), H('headbandthin', 'Thin headband', 'headband', { thick: .007 }), H('bandana', 'Bandana', 'bandana'), H('hardhat', 'Hard hat', 'hardhat'), H('visor', 'Sun visor', 'visor'), H('crown', 'Crown', 'crown'), H('catears', 'Cat-ear hat', 'ears'), H('hood', 'Hood up', 'hood'), H('helmet', 'Rider helmet', 'helmet'),
  H('wrap', 'Head wrap', 'wrap'),
];
// each hat's own default colours [main, accent]
export const HAT_DEFAULTS = { capflat: ['#2b4a7a', '#f2f2f0'], capback: ['#26272b', '#26272b'], capshort: ['#3d6b45', '#f2f2f0'], caplong: ['#2e2f35', '#d9b44a'], beanie: ['#566a8a', '#d8d6cf'], beanietall: ['#9a4a34', '#e9dcc0'], beaniepom: ['#e4d6b6', '#c9503f'], bucket: ['#c8b78a', '#7a6a48'], fedora: ['#4b4038', '#1b1b1d'], sun: ['#e6d3a0', '#c2503f'], cowboy: ['#8a6238', '#e1cf9f'], beret: ['#6a2c42', '#3b1826'], headband: ['#d9483a', '#f2f2f0'], headbandthin: ['#f2f2f0', '#1a1a1a'], bandana: ['#2a4a8a', '#f2f2f0'], hardhat: ['#f0b400', '#2a2a2e'], visor: ['#f2f2f0', '#2a2a2e'], crown: ['#d9b44a', '#fff'], catears: ['#f1b3c6', '#e24b78'], hood: ['#4b5a4a', '#2c352c'], helmet: ['#2a2b31', '#c23b3b'], hijab: ['#2f5d3a', '#1a3a24'], wrap: ['#c0392b', '#f2e6c8'] };
export const GLASSES_LIST = [];
for (const [sid, sn, o] of [['round', 'Round', { shape: 'round' }], ['square', 'Square', { shape: 'square' }], ['hex', 'Hex', { shape: 'hex' }], ['cat', 'Cat-eye', { shape: 'cat' }], ['oval', 'Oval', { shape: 'oval', w: .03, h: .018 }], ['big', 'Oversized', { shape: 'round', w: .036, h: .034 }], ['avi', 'Aviator', { shape: 'oval', aviator: 1, w: .032, h: .026 }], ['thin', 'Thin square', { shape: 'square', w: .028, h: .015, th: .0022 }]])
  for (const [lid, ln, lo] of [['clear', 'clear', {}], ['dark', 'shades', { dark: 1 }]]) GLASSES_LIST.push(H(sid + lid, sn + ' ' + ln, 'frame', { ...o, ...lo }));
GLASSES_LIST.push(H('goggles', 'Goggles', 'goggles')); // v1.9.28: rebuilt goggles (cups + lenses + strap fitted to the v2 head)
export const EARRINGS = [];
for (const [r, n] of [[.0045, 'Tiny'], [.006, 'Small'], [.008, 'Big']]) { EARRINGS.push(H('stud' + n, n + ' stud', 'stud', { r })); EARRINGS.push(H('gstud' + n, n + ' gem stud', 'stud', { r, gem: 1 })); }
for (const [R, n] of [[.011, 'Tiny'], [.016, 'Small'], [.022, 'Medium'], [.03, 'Large'], [.04, 'Huge']]) EARRINGS.push(H('hoop' + n, n + ' hoop', 'hoop', { R }));
EARRINGS.push(H('hoopthick', 'Thick hoop', 'hoop', { R: .02, t: .0055 }), H('drops', 'Gem drop', 'drop'), H('dropl', 'Long gem drop', 'drop', { len: .055 }), H('cuff', 'Ear cuff', 'cuff'), H('cross', 'Cross dangle', 'cross'), H('chain', 'Chain & stud', 'chain'));
export const PIERCINGS = [
  H('nose', 'Nose stud (left)', 'nose', { side: 1 }), H('noseR', 'Nose stud (right)', 'nose', { side: -1 }),
  H('nosegem', 'Nose gem (left)', 'nose', { side: 1, gem: 1 }), H('nosegemR', 'Nose gem (right)', 'nose', { side: -1, gem: 1 }),
  H('nosedouble', 'Double nostril studs', 'noseDouble'),
  H('nosehigh', 'High nostril stud (left)', 'noseHigh', { side: 1 }), H('nosehighR', 'High nostril stud (right)', 'noseHigh', { side: -1 }),
  H('nosering', 'Nostril hoop (left)', 'noseRing', { side: 1 }), H('noseringR', 'Nostril hoop (right)', 'noseRing', { side: -1 }),
  H('septum', 'Septum ring', 'septum'), H('septumclick', 'Septum clicker', 'septumClick'),
  H('nosebridge', 'Bridge bar', 'noseBridge'),
  H('brow', 'Eyebrow piercing', 'brow', { side: 1 }), H('browR', 'Eyebrow piercing (right)', 'brow', { side: -1 }),
  H('lip', 'Lip ring', 'lip', { side: 1 }), H('lipR', 'Lip ring (right)', 'lip', { side: -1 }),
  H('tragus', 'Tragus stud', 'tragus', { side: 1 }), H('tragusR', 'Tragus stud (right)', 'tragus', { side: -1 }),
];
export const NECKLACES = [];
for (const [dn, d] of [['Short', .06], ['Mid', .12], ['Long', .2]]) for (const [pn, p, t] of [['', '', .0023], [' thick', '', .0045], [' + orb', 'orb', .0025], [' + cross', 'cross', .0025], [' + tag', 'tag', .0025], [' + ring', 'ring', .0025], [' + heart', 'heart', .0025]]) NECKLACES.push(H('chain' + dn + pn.replace(/\W/g, ''), dn + ' chain' + pn, 'chain', { drop: d, pend: p, t }));
NECKLACES.push(H('choker', 'Choker', 'choker'), H('chokerg', 'Gem choker', 'choker', { pend: 1 }), H('pearls', 'Pearl strand', 'pearls'), H('pearlsl', 'Long pearls', 'pearls', { drop: .18 }), H('beads', 'Bead necklace', 'beads'), H('scarf', 'Scarf', 'scarf'), H('lanyard', 'Lanyard', 'lanyard'));
export const WRISTS = [H('band', 'Wristband', 'band'), H('bandw', 'Wide wristband', 'band', { w: .035 }), H('bangle1', 'Bangle', 'bangle', { n: 1 }), H('bangle3', 'Bangle stack', 'bangle', { n: 3 }), H('bangle5', 'Big bangle stack', 'bangle', { n: 5 }), H('watch', 'Watch', 'watch'), H('cuffs', 'Leather cuff', 'cuffs')];
export const RINGS = [H('ring', 'Band ring', 'band'), H('ringgem', 'Gem ring', 'band', { gem: 1 })];
export const BAGS = [H('pack', 'Backpack', 'pack'), H('packbig', 'Hiking pack', 'pack', { h: .46, w: .3, d: .14 }), H('packsmall', 'Small pack', 'small'), H('cross', 'Crossbody bag', 'cross'), H('duffel', 'Duffel', 'duffel'), H('tactical', 'Tactical pack', 'tactical'), H('hiking', 'Hiking pack tall', 'hiking')];
export const BELTS = [H('belt', 'Belt', 'belt'), H('beltwide', 'Wide belt', 'belt', { rx: 1.04 })];
export const MASKS = [['surgical', 'Face mask', 0], ['bandanam', 'Bandana mask', 1], ['gaiter', 'Neck gaiter', 3]]; // v2: balaclava / ski mask removed (could not fit the new head cleanly)
// ---- Style Pack (Dec 2026): extra clothes + accessories, registered into the same tables (ids are additive, old saves unaffected)
TOPS.push(...TOPS_X); JACKETS.push(...JACKETS_X); PANTS.push(...PANTS_X); SHOES.push(...SHOES_X); GLOVES.push(...GLOVES_X); BAGS.push(...BAGS_X); NECKLACES.push(...NECKLACES_X);
for (const h of HATS_X) { HATS.push([h[0], h[1], h[2], h[3]]); HAT_DEFAULTS[h[0]] = h[4]; }
export const SKIN_PRESETS = [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1];

const sw = (k) => SWATCH[k].length;
export function COUNTS() {
  const pat = PATTERNS.length, cl = sw('cloth'), mt = SWATCH.metal.length, hc = sw('hair');
  const tops = TOPS.length, jac = JACKETS.length, pants = PANTS.length, shoes = SHOES.length, gl = GLOVES.length;
  const out = {
    'Hairstyles': { styles: HAIR.length, items: HAIR.length * hc, note: 'x ' + hc + ' preset colours + picker' },
    'Beards': { styles: BEARDS.length, items: BEARDS.length * hc },
    'Mustaches': { styles: STACHES.length, items: STACHES.length * hc },
    'Tops': { styles: tops, items: tops * pat, combos: tops * pat * cl },
    'Jackets': { styles: jac, items: jac * pat, combos: jac * pat * cl },
    'Pants & skirts': { styles: pants, items: pants * pat, combos: pants * pat * cl },
    'Shoes': { styles: shoes, items: shoes * SHOE_PATTERNS.length, combos: shoes * SHOE_PATTERNS.length * cl },
    'Gloves': { styles: gl, items: gl * pat, combos: gl * pat * cl },
    'Hats': { styles: HATS.length, items: HATS.length * pat, combos: HATS.length * pat * cl },
    'Glasses': { styles: GLASSES_LIST.length, items: GLASSES_LIST.length * mt },
    'Masks': { styles: MASKS.length, items: MASKS.length * pat },
    'Earrings (per ear)': { styles: EARRINGS.length, items: EARRINGS.length * mt * 2 },
    'Piercings': { styles: PIERCINGS.length, items: PIERCINGS.length * mt },
    'Necklaces': { styles: NECKLACES.length, items: NECKLACES.length * mt },
    'Wrist & rings': { styles: WRISTS.length + RINGS.length, items: (WRISTS.length + RINGS.length) * mt * 2 },
    'Bags & belts': { styles: BAGS.length + BELTS.length, items: (BAGS.length + BELTS.length) * pat },
  };
  const t = { styles: 0, items: 0 }; for (const k in out) { t.styles += out[k].styles; t.items += out[k].items; } out.TOTAL = t; return out;
}
