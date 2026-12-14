// Prop Hunt stage 5: "Quik Fuel" - an abandoned gas station: a convenience store with snack aisles, glowing drink coolers and a register,
// a stockroom with a loft, and the forecourt with pumps under the canopy. 60 x 60 m, same API as buildPropHuntArena(). Lone Keem Studios.
import * as THREE from 'three';
import { buildKitStage, disguiseInfo, rect, text, drawTiles, drawConcrete, drawAsphalt, drawChainFence, drawPlanks, drawBrickWall, peel, blotches, speckle, noiseFill, stripes } from './propHuntArenaKit.js';

const DISGUISES = ['pump', 'icechest', 'newsbox', 'chiprack', 'oildrum', 'tirepile', 'roadcone', 'bin', 'boxes', 'milkcrates', 'shelfunit', 'menuboard'];
export const STAGE_INFO = { id: 'gas', name: 'Quik Fuel Gas Station', description: 'A dead highway gas station: hide as chip racks and ice chests between the snack aisles and humming coolers, up in the stockroom loft, or out by the pumps.', disguises: disguiseInfo(DISGUISES), half: 30 };

const TEX = {
  storeWall: { hero: true, draw: (x, r) => { rect(x, '#e6e2d6', 0, 0, 512, 512); rect(x, '#c22a2a', 0, 60, 512, 26); rect(x, '#f2c418', 0, 86, 512, 10); const ads = [['COLD', 'DRINKS', '#1e6ab0'], ['HOT', 'COFFEE', '#6a3a1a'], ['LOTTO', 'HERE', '#2a8a3a'], ['CHIPS', '2 FOR 3', '#c26a1a']]; const a = ads[(r() * 4) | 0]; rect(x, a[2], 150, 140, 212, 150); text(x, a[0], 256, 190, 48, '#fff'); text(x, a[1], 256, 248, 40, '#ffe680'); peel(x, r, 10, '#a8a498'); } },
  storefront: { hero: true, draw: (x, r) => { rect(x, '#b8b4a8', 0, 0, 512, 512); rect(x, '#1a2028', 20, 40, 472, 380); const g = x.createLinearGradient(20, 40, 492, 420); g.addColorStop(0, 'rgba(160,190,210,.35)'); g.addColorStop(.5, 'rgba(255,255,255,.05)'); g.addColorStop(1, 'rgba(120,150,170,.3)'); x.fillStyle = g; x.fillRect(20, 40, 472, 380); rect(x, '#8a8a86', 252, 40, 8, 380); rect(x, '#f2c418', 40, 300, 190, 80); text(x, 'ICE', 135, 340, 50, '#1e6ab0'); rect(x, '#fff', 280, 280, 190, 110); text(x, 'OPEN', 375, 335, 54, '#c22a2a'); x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 2; for (let i = 0; i < 5; i++) { const X = 60 + r() * 380, Y = 80 + r() * 160; x.beginPath(); x.moveTo(X, Y); for (let k = 0; k < 6; k++) x.lineTo(X + (r() - .5) * 60, Y + (r() - .5) * 60); x.stroke(); } rect(x, '#7a7670', 0, 420, 512, 92); } },
  stockWall: { draw: (x, r) => { drawBrickWall(x, r, [30, 8, 62], '#6a6862'); } },
  cinderExt: { hero: true, draw: (x, r) => { drawBrickWall(x, r, [36, 10, 70], '#8a8880'); rect(x, '#c22a2a', 0, 40, 512, 40); text(x, 'QUIK FUEL', 256, 60, 34, '#fff'); } },
  fence: { draw: (x, r) => drawChainFence(x, r), grime: .4 },
  storeTile: { tile: 2.4, hero: true, draw: (x, r) => { drawTiles(x, r, '#d8d4c8', '#c8c2b2', 8, '#8a867a'); speckle(x, r, 2000, ['rgba(90,80,60,.25)', 'rgba(30,30,30,.2)'], 512, 512, 2); } },
  forecourt: { tile: 6, draw: (x, r) => { drawConcrete(x, r, '#8c8a84'); blotches(x, r, 10, 'rgba(12,12,14,.5)', 512, 512, 15, 60); } },
  asphalt: { tile: 8, draw: drawAsphalt, grime: .5 },
  planks: { tile: 3, draw: (x, r) => drawPlanks(x, r, 30, 25, 34, 6) },
  canopy: { aspect: .25, draw: (x, r) => { rect(x, '#f2efe6', 0, 0, 512, 128); rect(x, '#c22a2a', 0, 70, 512, 30); rect(x, '#f2c418', 0, 100, 512, 10); for (let i = 0; i < 4; i++) text(x, 'QUIK FUEL', 64 + i * 128, 40, 24, '#c22a2a'); }, grime: .7 },
  gasSign: { hero: true, aspect: 1.4, clean: true, draw: (x, r) => { rect(x, '#20242a', 0, 0, 512, 716); rect(x, '#c22a2a', 16, 16, 480, 200); text(x, 'QUIK', 256, 80, 90, '#fff'); text(x, 'FUEL', 256, 170, 90, '#f2c418'); [['REG', '3.19'], ['PLUS', '3.39'], ['DSL', '3.89']].forEach(([a, b], i) => { rect(x, '#0c0e10', 30, 250 + i * 150, 452, 130); text(x, a, 120, 315 + i * 150, 48, '#fff'); text(x, b, 350, 315 + i * 150, 84, '#ff5a2a'); }); for (let i = 0; i < 6; i++) rect(x, 'rgba(0,0,0,.6)', 260 + r() * 200, 260 + r() * 400, 30 + r() * 40, 60); } },
};

export function buildGasStationArena(scene, opts = {}) {
  return buildKitStage(scene, opts, { id: 'gas', seed: 509, textures: TEX, ground: '#2a2a28', cage: { A: 'cinderExt', B: 'stockWall', floor: 'forecourt' }, layout(S) {
    const { wall, wallGaps, slab, floor, deck, steps, place, scatter, row, glowBox, sign, N, R, reserve, addCol } = S; const P = Math.PI, H = P / 2;
    const SNACK = ['#ffffff', '#ffe0a0', '#d0e8ff']; const CRATE = ['#c62828', '#1565c0', '#f9a825', '#2e7d32'];
    // perimeter
    wall(-30.5, -30.25, 30.5, -30.25, { h: 4.2, th: .5, A: 'fence', tag: 'fence', color: '#3a3e44' }); wall(-30.25, -30.5, -30.25, 4, { h: 4.2, th: .5, A: 'fence', tag: 'fence', color: '#3a3e44' }); wall(30.25, -30.5, 30.25, 30.5, { h: 4.2, th: .5, B: 'fence', tag: 'fence', color: '#3a3e44' });
    wall(-30.25, 4, -30.25, 30.5, { h: 4.2, th: .5, A: 'stockWall', tag: 'fence' }); wall(-30.5, 30.25, 24, 30.25, { h: 4.2, th: .5, B: ['stockWall', 'stockWall', 'storeWall', 'storeWall', 'storeWall', 'storeWall', 'storeWall', 'storeWall', 'storeWall', 'storeWall', 'storeWall'], tag: 'fence' }); wall(24, 30.25, 30.5, 30.25, { h: 4.2, th: .5, B: 'fence', tag: 'fence', color: '#3a3e44' });
    // store shell: x -30..24, z 4..30. front (z = 4) glass storefront outside; doors x -4..-1.4; east wall x = 24 with a side door to the back alley
    wallGaps(-30, 4, 24, 4, [[-4, -1.4]], { h: 4, th: .35, A: ['stockWall', 'storeWall', 'storeWall', 'storeWall', 'storeWall', 'storeWall', 'storeWall', 'storeWall', 'storeWall', 'storeWall', 'storeWall'], B: ['cinderExt', 'cinderExt', 'storefront', 'storefront', 'storefront', 'storefront', 'storefront', 'storefront', 'storefront', 'cinderExt', 'cinderExt'], color: '#6a6862' });
    wallGaps(24, 4, 24, 30, [[20, 22.4]], { h: 4, th: .35, A: 'cinderExt', B: 'storeWall', color: '#6a6862' });
    // stockroom divider (x = -18) with a doorway
    wallGaps(-18, 4, -18, 30, [[9, 11.4]], { h: 3.6, A: 'storeWall', B: 'stockWall' });
    floor(-30, 30, -30, 4, 'asphalt'); floor(-24, 20, -27, -3, 'forecourt'); floor(-30, -18, 4, 30, 'planks'); floor(-18, 24, 4, 30, 'storeTile'); floor(24, 30, 4, 30, 'asphalt');
    // canopy: roof slab at 4.8 m on 4 pillars (pillars are colliders), glowing light panels underneath, branded fascia
    for (const [x, z] of [[-14, -20], [10, -20], [-14, -10], [10, -10]]) { slab(x - .3, x + .3, z - .3, z + .3, 0, 4.8, '#d8d4c8'); addCol(x - .3, x + .3, z - .3, z + .3, 4.8, 'pillar'); }
    slab(-22, 18, -24, -6, 4.8, 5.2, '#e8e4da'); wall(-22, -24, 18, -24, { h: .9, th: .1, y0: 4.6, A: null, B: 'canopy', tag: null, seg: 10, color: '#e8e4da' }); wall(-22, -6, 18, -6, { h: .9, th: .1, y0: 4.6, A: 'canopy', tag: null, seg: 10, color: '#e8e4da' });
    for (const x of [-18, -10, -2, 6, 14]) for (const z of [-20, -15, -10]) glowBox(1.4, .04, .8, '#f4f8ff', x, 4.77, z);
    // pump islands (0.2 m kerbs) + pumps
    for (const z of [-17.5, -12.5]) { deck(-12, 8, z - .7, z + .7, .2, { key: 'forecourt', color: '#9a968c', trim: '#f2c418' }); for (const x of [-9, -3, 3]) place('pump', x, z, z < -15 ? 0 : P, { force: true, y: .2, color: '#ffffff' }); }
    // price sign on a pole by the road
    slab(-27.2, -26.8, -28.2, -27.8, 0, 6, '#3a3a3a'); addCol(-27.2, -26.8, -28.2, -27.8, 6, 'pole'); sign('gasSign', -27, 6.6, -27.75, 0, 2.6, 3.6);
    // fluorescent tubes in the store
    for (const x of [-12, -4, 4, 12, 20]) for (const z of [9, 16, 23]) glowBox(.12, .05, 2.2, '#eef6ff', x, 3.8, z); glowBox(.12, .05, 2.2, '#d8e0e8', -24, 3.4, 16);

    // ---- store: 4 double-sided snack aisles, coolers on the back wall, register counter by the door ----
    for (const z of [11, 15, 19]) for (const x of [-11, -7.8, 3.2, 6.4]) place('gondola', x, z, 0, { force: true, spot: false });
    for (let i = 0; i < 16; i++) place('cooler', -15.5 + i * 1.0, 29.55, P, { force: true, spot: false });
    for (let i = 0; i < 4; i++) place('cooler', 23.4, 11 + i, -H, { force: true, spot: false });
    for (const x of [8.2, 10.2, 12.2]) place('counter', x, 6.4, P, { force: true, spot: false, h: 1.05 }); glowBox(.7, .5, .06, '#8affc0', 10.2, 1.6, 5.4); place('shelfunit', 10.2, 4.55, 0, { force: true, spot: false, sy: .9 });
    for (const [x, z] of [[-14, 7.5], [-1, 13], [1.5, 22.5], [16.5, 12], [16.5, 18], [-5, 23]]) place('chiprack', x, z, (R() * 4 | 0) * H, { color: pick3(R, SNACK) });
    place('icechest', -14.5, 26.5, 0, { force: true }); place('icechest', 20, 26.8, 0, { force: true, color: '#e8f4ff' }); place('newsbox', 2, 5, 0, { force: true }); place('menuboard', -6, 5.2, 0, { force: true });
    scatter('boxes', N(4), [-17, 23, 6, 27]); scatter('bin', N(2), [-17, 23, 6, 27], ['#5a7a5a', '#8a8a8a']); scatter('milkcrates', N(3), [-17, 23, 6, 27], CRATE); scatter('chiprack', N(2), [-17, 23, 6, 27], SNACK);
    // ---- stockroom (x -30..-18) with a 1.2 m loft and a 2.4 m top deck ----
    deck(-30, -22, 18, 30, 1.2, { key: 'planks', color: '#3e3226', trim: '#f2c418' }); steps(-22, 19.2, '-x', 0, 1.2, { key: 'planks', color: '#4a3a2a' });
    deck(-30, -25, 24, 30, 2.4, { key: 'planks', color: '#3a2e22', trim: '#f2c418' }); steps(-25, 25.2, '-x', 1.2, 2.4, { key: 'planks', color: '#4a3a2a' });
    for (const [k, x, z, y] of [['boxes', -29, 19.4, 1.2], ['milkcrates', -27.6, 19.2, 1.2], ['icechest', -29.3, 22.4, 1.2], ['oildrum', -23, 29.3, 1.2], ['boxes', -24, 22, 1.2], ['chiprack', -23.2, 26.6, 1.2],
      ['boxes', -29, 29, 2.4], ['milkcrates', -27, 29.2, 2.4], ['boxes', -26, 25, 2.4], ['newsbox', -29.4, 25.2, 2.4]]) place(k, x, z, k === 'icechest' ? H : k === 'newsbox' ? H : 0, { y, force: true, color: k === 'milkcrates' ? CRATE[(x * 3 | 0) & 3] : '#ffffff' });
    for (const z of [5.2, 7.2, 9.2, 13.2, 15.2]) place('shelfunit', -29.4, z, H, { force: true }); scatter('boxes', N(4), [-29, -19, 5, 17]); scatter('milkcrates', N(3), [-29, -19, 5, 17], CRATE); scatter('oildrum', N(2), [-29, -19, 5, 17], ['#3a5a8a', '#8a3a2a']);
    // ---- forecourt + lot ----
    place('wreck', -6, -15, H, { force: true, spot: false, color: '#3a5a7a' }); place('wreck', 22, -16, 0, { force: true, spot: false, color: '#8a2a2a' }); place('wreck', -22, -8, .2, { force: true, spot: false, color: '#c9b98a' }); place('wreck', 14, -27.6, H, { force: true, spot: false, color: '#4a4a4a' });
    place('icechest', -12, 2.7, 0, { force: true }); place('icechest', 8, 2.7, 0, { force: true, color: '#e8f4ff' }); place('newsbox', 4.6, 2.9, 0, { force: true, color: '#c22a2a' }); place('newsbox', -9, 2.9, 0, { force: true }); place('bin', -6.2, 2.9, 0, { force: true, color: '#3a6a4a' });
    // tanker trailer bed (1.2 m) out the back corner
    deck(22, 29.5, -10, -2, 1.2, { key: 'planks', color: '#2a2c30', trim: '#b8b8b0' }); steps(22, -8.6, '+x', 0, 1.2, { color: '#55504a' });
    for (const [k, x, z] of [['oildrum', 28.8, -9.2], ['oildrum', 27.6, -8.2], ['tirepile', 23, -3], ['boxes', 27, -3], ['milkcrates', 25.4, -9.3]]) place(k, x, z, R() * 3, { y: 1.2, force: true, color: k === 'oildrum' ? '#8a3a2a' : k === 'milkcrates' ? '#1565c0' : '#ffffff' });
    reserve(-5, -.4, -.5, 4);
    scatter('tirepile', N(6), [-29, 29, -29, 3]); scatter('oildrum', N(6), [-29, 29, -29, 3], ['#3a5a8a', '#8a3a2a', '#4a6a3a', '#6a6a6a', '#b8862a']); scatter('roadcone', N(10), [-29, 29, -29, 3]); scatter('bin', N(3), [-29, 29, -29, 3], ['#3a6a4a', '#5a5a5a']);
    scatter('boxes', N(3), [-29, 29, -29, 3]); scatter('milkcrates', N(3), [-29, 29, -29, 3], CRATE); scatter('menuboard', N(1), [-29, 29, -29, 3]); scatter('newsbox', N(1), [-29, 29, -29, 3], ['#2a5fa8']);
    scatter('oildrum', N(3), [24.5, 29.5, 5, 29], ['#6a6a6a', '#8a3a2a']); scatter('tirepile', N(2), [24.5, 29.5, 5, 29]); scatter('bin', N(2), [24.5, 29.5, 5, 29], ['#3a6a4a']);
  } });
}
const pick3 = (R, a) => a[(R() * a.length) | 0];
