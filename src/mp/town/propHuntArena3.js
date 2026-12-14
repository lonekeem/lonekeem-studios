// Prop Hunt stage 3: "Route 9 Diner" - an abandoned roadside diner (booths, counter + stools, jukeboxes, kitchen with fridges) and its
// cracked parking lot with wrecked cars, a box-truck bed and a loading dock. 60 x 60 m, same API as buildPropHuntArena(). Lone Keem Studios.
import * as THREE from 'three';
function drawAsphaltLight(x, r) { drawAsphalt(x, r); x.fillStyle = 'rgba(160,158,150,.32)'; x.fillRect(0, 0, 512, 512); }
import { buildKitStage, disguiseInfo, rect, text, drawTiles, drawBrickWall, drawAsphalt, drawChainFence, drawPlanks, drawConcrete, peel, blotches, speckle, stripes } from './propHuntArenaKit.js';

const DISGUISES = ['stool', 'dinertable', 'booth', 'jukebox', 'fridge', 'menuboard', 'milkcrates', 'stove', 'preptable', 'oildrum', 'tirepile', 'roadcone', 'bin', 'boxes'];
export const STAGE_INFO = { id: 'diner', name: 'Route 9 Diner', description: 'A dusty roadside diner frozen at closing time: hide among the booths, stools and jukeboxes, the greasy kitchen, the storage loft or the wrecked cars out in the lot.', disguises: disguiseInfo(DISGUISES), half: 30 };

const TEX = {
  dinerWall: { hero: true, draw(x, r) { rect(x, '#e4d6b4', 0, 0, 512, 512); for (let i = 0; i < 32; i++) for (let j = 0; j < 13; j++) { x.fillStyle = (i + j) % 2 ? '#8ec7b0' : '#eef0e6'; x.fillRect(i * 16, 300 + j * 16, 15, 15); } rect(x, '#b9bec2', 0, 284, 512, 16); rect(x, 'rgba(255,255,255,.6)', 0, 286, 512, 3);
    rect(x, '#3a2a1a', 52, 70, 150, 110); const g = x.createLinearGradient(0, 78, 0, 172); g.addColorStop(0, '#d89a5a'); g.addColorStop(1, '#6a4a6a'); x.fillStyle = g; x.fillRect(60, 78, 134, 94); rect(x, '#2a1a10', 60, 140, 134, 32); rect(x, '#c22a2a', 80, 120, 40, 22);
    if (r() < .5) { rect(x, '#2a2a2a', 300, 60, 120, 150); rect(x, '#b89a5a', 308, 68, 104, 134); text(x, 'EMPLOYEE', 360, 100, 16, '#3a2a1a'); text(x, 'OF THE', 360, 122, 16, '#3a2a1a'); text(x, 'MONTH', 360, 144, 16, '#3a2a1a'); }
    peel(x, r, 12, '#a8a596'); } },
  dinerMenu: { hero: true, draw(x, r) { rect(x, '#e4d6b4', 0, 0, 512, 512); rect(x, '#2a1c14', 30, 40, 452, 250); rect(x, '#151a18', 42, 52, 428, 226); text(x, 'TODAY\'S MENU', 256, 84, 34, '#ffd36a'); const it = [['HAMBURGER', '2.99'], ['CHEESEBURGER', '3.49'], ['FRIES', '1.49'], ['MILKSHAKE', '1.99'], ['APPLE PIE', '1.79'], ['COFFEE', '.89']]; it.forEach(([a, b], i) => { x.textAlign = 'left'; text(x, a, 170, 124 + i * 25, 20, '#e8efe8'); text(x, b, 400, 124 + i * 25, 20, '#ffd36a'); }); 
    for (let i = 0; i < 32; i++) for (let j = 0; j < 13; j++) { x.fillStyle = (i + j) % 2 ? '#8ec7b0' : '#eef0e6'; x.fillRect(i * 16, 300 + j * 16, 15, 15); } rect(x, '#b9bec2', 0, 284, 512, 16); peel(x, r, 6, '#a8a596'); } },
  kitchenWall: { draw(x, r) { drawTiles(x, r, '#e6e4dc', '#dad8cf', 16, '#8a877e'); blotches(x, r, 10, 'rgba(110,80,30,.35)', 512, 512, 20, 80); } },
  brickExt: { hero: true, draw(x, r) { drawBrickWall(x, r, [10, 40, 30]); rect(x, 'rgba(240,240,230,.85)', 300, 120, 170, 90); text(x, 'NO LOITERING', 385, 165, 22, '#b22222'); } },
  fence: { draw: (x, r) => drawChainFence(x, r), grime: .4 },
  dinerTile: { tile: 2.4, hero: true, draw(x, r) { drawTiles(x, r, '#1c1c1e', '#e8e4da', 8, '#6a665e'); } },
  kitchenTile: { tile: 2, draw(x, r) { drawTiles(x, r, '#7a5a4a', '#6a4c3e', 6, '#3a302a'); blotches(x, r, 10, 'rgba(30,20,10,.35)', 512, 512, 20, 70); } },
  asphalt: { tile: 8, hero: true, draw: (x, r) => drawAsphaltLight(x, r), grime: .5 },
  planks: { tile: 3, draw: (x, r) => drawPlanks(x, r, 26, 30, 30, 6) },
  dock: { tile: 4, draw: (x, r) => drawConcrete(x, r, '#8c8a84') },
  sign: { hero: true, aspect: .3, clean: true, draw(x, r) { rect(x, '#141826', 0, 0, 512, 154); x.strokeStyle = '#c9ced2'; x.lineWidth = 6; x.strokeRect(5, 5, 502, 144); x.shadowColor = '#ff4f9a'; x.shadowBlur = 18; text(x, 'ROUTE 9 DINER', 256, 62, 58, '#ff7ab8', '#ffd0e6', 2); x.shadowColor = '#3ae0ff'; text(x, 'OPEN 24 HRS  *  PIE  *  COFFEE', 256, 118, 24, '#7ef0ff'); x.shadowBlur = 0; for (let i = 0; i < 9; i++) { x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(40 + r() * 430, 30 + r() * 60, 14 + r() * 20, 6); } } },
};

export function buildDinerArena(scene, opts = {}) {
  return buildKitStage(scene, opts, { id: 'diner', seed: 309, textures: TEX, ground: '#262826', cage: { A: 'brickExt', B: 'brickExt', floor: 'dock' }, layout(S) {
    const { wall, wallGaps, slab, floor, deck, steps, place, scatter, row, glowBox, sign, N, R, reserve } = S; const P = Math.PI, H = P / 2;
    // perimeter: chain-link around the lot, diner walls on the south half
    wall(-30.5, -30.25, 30.5, -30.25, { h: 4.5, th: .5, A: 'fence', tag: 'fence', color: '#3a3e44' });
    wall(-30.5, 30.25, 8, 30.25, { h: 4.2, th: .5, B: 'dinerWall', tag: 'fence' }); wall(8, 30.25, 30.5, 30.25, { h: 4.2, th: .5, B: 'kitchenWall', tag: 'fence' });
    wall(-30.25, -30.5, -30.25, 2, { h: 4.5, th: .5, A: 'fence', tag: 'fence', color: '#3a3e44' }); wall(-30.25, 2, -30.25, 30.5, { h: 4.2, th: .5, A: ['dinerWall', 'dinerMenu', 'dinerWall', 'dinerWall', 'dinerMenu', 'dinerWall'], tag: 'fence' });
    wall(30.25, -30.5, 30.25, 2, { h: 4.5, th: .5, B: 'fence', tag: 'fence', color: '#3a3e44' }); wall(30.25, 2, 30.25, 30.5, { h: 4.2, th: .5, B: 'kitchenWall', tag: 'fence' });
    // diner front wall (z = 2): brick outside, diner / kitchen tiles inside; front door x -6..-3.5, kitchen back door x 23.5..25.5
    wallGaps(-30, 2, 8, 2, [[-6.2, -3.4]], { h: 3.8, A: 'dinerWall', B: 'brickExt', color: '#5a3a2e' }); wallGaps(8, 2, 30, 2, [[23.4, 25.6]], { h: 3.8, A: 'kitchenWall', B: 'brickExt', color: '#5a3a2e' });
    // kitchen divider (x = 8) with a swing door and a pass-through window
    wallGaps(8, 2, 8, 30, [[11.4, 13.6], [18, 21]], { h: 3.8, A: 'kitchenWall', B: 'dinerWall', lintel: true }); wall(8, 18, 8, 21, { h: 1.1, A: 'kitchenWall', B: 'dinerWall' });
    // floors
    floor(-30, 30, -30, 2, 'asphalt'); floor(-30, 8, 2, 30, 'dinerTile'); floor(8, 30, 2, 30, 'kitchenTile');
    // parking stall lines + kerb stops
    for (let x = -28; x <= 28; x += 3.2) { if (x > -7.5 && x < -2) continue; slab(x - .06, x + .06, -6.5, -.6, .002, .014, '#d8d2b8'); }
    for (let x = -26.4; x <= 26; x += 3.2) { if (x > -8 && x < -1) continue; if (x > 11 && x < 23) continue; slab(x - .8, x + .8, -1.35, -1.1, 0, .14, '#8a8780'); }
    // neon sign over the door + neon trim along the facade
    slab(-9.6, -9.4, 1.7, 1.85, 0, 5.6, '#2a2a2e'); slab(.1, .3, 1.7, 1.85, 0, 5.6, '#2a2a2e'); sign('sign', -4.75, 4.6, 1.6, P, 9.6, 2.9); glowBox(37.5, .07, .07, '#ff5aa8', -11, 3.7, 1.8); glowBox(21.5, .07, .07, '#3ae0ff', 19, 3.7, 1.8); glowBox(2.4, .1, .08, '#ffe0a0', -4.8, 3.2, 1.8);
    // fluorescent tubes inside
    for (const x of [-26, -18, -10, -2, 5]) { glowBox(1.6, .06, .1, '#eaf4ff', x, 3.5, 29.9); glowBox(1.6, .06, .1, '#eaf4ff', x, 3.5, 2.2); } for (const z of [6, 16, 25]) glowBox(.1, .06, 1.6, '#f4fff0', 29.9, 3.5, z);

    // ---- dining room ----
    const pair = (x, z0, y = 0) => { place('booth', x, z0 + .36, 0, { force: true, y, color: '#ffffff', h: y ? y + 1.15 : undefined }); place('dinertable', x, z0 + 1.45, 0, { force: true, y, color: '#ffffff' }); place('booth', x, z0 + 2.54, P, { force: true, y, color: '#ffffff' }); };
    for (const x of [-27.4, -22.8, -18.2, -13.6, 0.4, 4.8]) pair(x, 2.15);
    // counter (h 1.05: climbable from a stool) + stools + back bar
    for (let i = 0; i < 10; i++) place('counter', -23 + i * 2, 14, P, { force: true, spot: false, h: 1.05 });
    for (let i = 0; i < 20; i++) { if ((i * 7) % 9 === 4) continue; place('stool', -23.5 + i, 12.95, R() * 6, { force: true, color: i % 5 === 2 ? '#d8d0c8' : '#ffffff' }); }
    for (const x of [-21.5, -17.5, -9.5, -5.5]) place('shelfunit', x, 17.2, P, { force: true, spot: false, sy: .8 }); place('fridge', -13.5, 17.1, P, { force: true }); place('fridge', -12.6, 17.1, P, { force: true, color: '#f4ecd8' });
    // raised party corner (0.6 m) with booths, SW
    deck(-30, -19, 23, 30, .6, { key: 'planks', color: '#4a3424', trim: '#c9ced2' }); steps(-24.5, 23, '+z', 0, .6, { key: 'planks', color: '#4a3424', w: 1.4 });
    for (const x of [-27.4, -22.6]) { place('booth', x, 29.45, P, { force: true, y: .6, h: undefined }); place('dinertable', x, 28.36, 0, { force: true, y: .6 }); place('booth', x, 27.27, 0, { force: true, y: .6 }); }
    place('jukebox', -29.4, 24.6, H, { force: true, y: .6 });
    // tables + stools in the back half
    for (const [x, z] of [[-14, 21], [-8.5, 21], [-3, 21], [-14, 26.5], [-8.5, 26.5], [-3, 26.5], [3, 25]]) { place('dinertable', x, z, 0, { force: true }); for (let k = 0; k < 3; k++) { const a = k * 2.1 + R(); place('stool', x + Math.cos(a) * .95, z + Math.sin(a) * .95, a, { margin: .05 }); } }
    place('jukebox', 7.2, 24, -H, { force: true }); place('jukebox', -29.4, 9.5, H, { force: true, color: '#e8d8c8' });
    place('menuboard', -1.6, 8.5, 0, {}); place('menuboard', -8.2, -1.4, 0, { color: '#ffffff' });

    // ---- kitchen ----
    row('fridge', 29.5, 3.2, 0, .86, 5, -H, { force: true, tints: ['#ffffff', '#f4ecd8', '#ffffff', '#e8f0f0', '#ffffff'] }); row('fridge', 29.5, 13.2, 0, .86, 3, -H, { force: true, tints: ['#f4ecd8', '#ffffff', '#ffffff'] });
    row('stove', 8.55, 3.0, 0, .88, 4, H, { force: true }); row('stove', 8.55, 22.2, 0, .88, 4, H, { force: true, color: '#e8e0d0' });
    for (const [x, z] of [[14, 7], [18.5, 7], [14, 12.5], [18.5, 12.5], [14, 18], [18.5, 18]]) place('preptable', x, z, 0, { force: true, h: .92 });
    for (const x of [9.8, 11.7, 13.6, 15.5, 17.4]) place('shelfunit', x, 29.35, P, { force: true, spot: false });
    // storage loft: 1.2 m deck + 2.4 m top shelf deck, stairs from the kitchen floor
    deck(22, 30, 21, 30, 1.2, { key: 'planks', color: '#3e3226', trim: '#8a7a5a' }); steps(22, 23.4, '+x', 0, 1.2, { key: 'planks', color: '#4a3a2a' });
    deck(26, 30, 26, 30, 2.4, { key: 'planks', color: '#3a2e22', trim: '#8a7a5a' }); steps(26, 27.6, '+x', 1.2, 2.4, { key: 'planks', color: '#4a3a2a' });
    for (const [k, x, z, y] of [['boxes', 23.3, 29, 1.2], ['milkcrates', 24.6, 29.2, 1.2], ['oildrum', 23.1, 26.5, 1.2], ['boxes', 25, 22.2, 1.2], ['milkcrates', 28.9, 22.4, 1.2], ['bin', 27.6, 22.3, 1.2], ['boxes', 28.8, 29, 2.4], ['milkcrates', 27.2, 29.2, 2.4], ['boxes', 28.6, 27, 2.4]]) place(k, x, z, R() * 3, { y, force: true, color: k === 'milkcrates' ? ['#c62828', '#1565c0', '#f9a825'][(x * 3 | 0) % 3] : '#ffffff' });
    scatter('milkcrates', N(6), [9, 21, 3, 28], ['#c62828', '#1565c0', '#f9a825', '#2e7d32']); scatter('oildrum', N(3), [9, 29, 3, 20], ['#3a5a8a', '#6a6a6a', '#8a3a2a']); scatter('bin', N(3), [9, 29, 3, 28], ['#5a7a5a', '#8a8a8a']); scatter('boxes', N(4), [9, 21, 3, 28]);

    // ---- parking lot ----
    place('wreck', -19, -12, 0, { force: true, spot: false, color: '#7a8a9a' }); place('wreck', 15, -9.5, H, { force: true, spot: false, color: '#a14a3a' }); place('wreck', 24, -21, .1, { force: true, spot: false, color: '#c9b98a' }); place('wreck', -11, -3.6, 0, { force: true, spot: false, color: '#3a5a4a' }); place('wreck', 5.4, -14, H, { force: true, spot: false, color: '#5a4a6a' }); place('wreck', -24, 6 - 12, 0, { force: true, spot: false, color: '#8a6a3a' });
    // box-truck bed (1.2 m) with junk, NW; loading dock (1.2 m) against the diner, NE
    deck(-29.5, -22.5, -27, -18.5, 1.2, { key: 'planks', color: '#2a2c30', trim: '#b8b8b0' }); steps(-22.5, -20.2, '-x', 0, 1.2, { color: '#55504a' });
    for (const [k, x, z] of [['boxes', -28.4, -26, 0], ['milkcrates', -27, -26.1], ['oildrum', -28.6, -20], ['boxes', -25.2, -25.8], ['tirepile', -24.5, -19.6], ['milkcrates', -26.5, -19.6]]) place(k, x, z, R() * 3, { y: 1.2, force: true, color: k === 'milkcrates' ? '#1565c0' : k === 'oildrum' ? '#8a3a2a' : '#ffffff' });
    deck(12, 22, -2.6, 1.85, 1.2, { key: 'dock', color: '#6a6862', trim: '#d8b830' }); steps(13.4, -2.6, '+z', 0, 1.2, { key: 'dock', color: '#6a6862' });
    for (const [k, x, z] of [['milkcrates', 15.6, 1.2], ['boxes', 17, 1.1], ['oildrum', 18.6, 1.2], ['bin', 21.3, 1.2], ['milkcrates', 20.2, -1.8], ['boxes', 13, .9]]) place(k, x, z, R() * 3, { y: 1.2, force: true, color: k === 'milkcrates' ? '#c62828' : k === 'oildrum' ? '#3a5a8a' : '#ffffff' });
    reserve(-6.6, -3, -3, 2); reserve(22.8, 26.2, -1.2, 2);
    scatter('tirepile', N(5), [-29, 29, -29, -3]); scatter('oildrum', N(6), [-29, 29, -29, -3], ['#3a5a8a', '#8a3a2a', '#4a6a3a', '#6a6a6a', '#b8862a']); scatter('roadcone', N(9), [-29, 29, -29, -1]); scatter('bin', N(4), [-29, 29, -29, -1], ['#3a6a4a', '#5a5a5a', '#2a4a7a']);
    scatter('milkcrates', N(4), [-29, 29, -29, -1], ['#c62828', '#1565c0', '#f9a825']); scatter('boxes', N(4), [-29, 29, -29, -1]); scatter('menuboard', N(2), [-29, 29, -20, -1]);
    scatter('stool', N(3), [-29, 7, 3, 29]); scatter('bin', N(2), [-29, 7, 3, 29], ['#8a8a8a']); scatter('boxes', N(2), [-29, 7, 18, 29]);
  } });
}
