// Prop Hunt stage 4: "The Old Miller House" - an abandoned family house: kitchen, living room (sofa, TV, lamps), bedroom, a junk-filled
// split-level attic loft, the garage and an overgrown front yard. 60 x 60 m, same API as buildPropHuntArena(). Lone Keem Studios.
import * as THREE from 'three';
import { buildKitStage, disguiseInfo, rect, text, drawTiles, drawPlanks, drawConcrete, peel, blotches, speckle, noiseFill, cracks, poly } from './propHuntArenaKit.js';

const DISGUISES = ['sofa', 'armchair', 'crttv', 'floorlamp', 'dresser', 'fridge', 'stove', 'dinertable', 'boxes', 'toolchest', 'mower', 'oildrum', 'tirepile', 'bin', 'shelfunit'];
export const STAGE_INFO = { id: 'house', name: 'The Old Miller House', description: 'A creaky family home left in a hurry: blend in with sofas, old TVs and lamps, raid the kitchen, hide in the attic junk or among the tools in the garage.', disguises: disguiseInfo(DISGUISES), half: 30 };

function wallpaper(x, r, base, motif, stripe) { rect(x, base, 0, 0, 512, 512); if (stripe) for (let X = 0; X < 512; X += 32) rect(x, stripe, X, 0, 10, 512); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const X = i * 64 + (j % 2 ? 32 : 0) + 16, Y = j * 64 + 24; x.fillStyle = motif; for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28; x.beginPath(); x.arc(X + Math.cos(a) * 7, Y + Math.sin(a) * 7, 5, 0, 7); x.fill(); } x.fillStyle = 'rgba(80,60,30,.5)'; x.beginPath(); x.arc(X, Y, 3, 0, 7); x.fill(); }
  rect(x, '#5a3e2a', 0, 440, 512, 72); rect(x, '#6e4e36', 0, 440, 512, 8); peel(x, r, 14, '#bcb4a0'); for (let i = 0; i < 4; i++) { const X = r() * 480; poly(x, [[X, 0], [X + 30, 0], [X + 20 + r() * 20, 60 + r() * 80], [X + 5, 40]], 'rgba(190,180,160,.9)'); } }
const TEX = {
  parlor: { hero: true, draw: (x, r) => wallpaper(x, r, '#9aa88a', '#c8b88a', 'rgba(255,255,255,.08)') },
  bedroom: { hero: true, draw: (x, r) => wallpaper(x, r, '#b8a0a0', '#e8d8c8', 'rgba(120,60,70,.18)') },
  hallway: { draw: (x, r) => { wallpaper(x, r, '#c8b890', '#a89060', null); rect(x, '#3a2a1a', 160, 90, 190, 140); rect(x, '#8a9aa8', 172, 102, 166, 116); x.fillStyle = '#4a5a3a'; x.beginPath(); x.moveTo(172, 218); x.lineTo(240, 150); x.lineTo(300, 200); x.lineTo(338, 170); x.lineTo(338, 218); x.fill(); } },
  kitchenW: { draw: (x, r) => { rect(x, '#e8dca8', 0, 0, 512, 512); drawTilesBand(x, r); peel(x, r, 8, '#a8a080'); } },
  siding: { hero: true, draw: (x, r) => { rect(x, '#7f98a8', 0, 0, 512, 512); for (let Y = 0; Y < 512; Y += 32) { const g = x.createLinearGradient(0, Y, 0, Y + 32); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(0,0,0,.25)'); x.fillStyle = g; x.fillRect(0, Y, 512, 32); rect(x, 'rgba(20,30,40,.55)', 0, Y + 30, 512, 2); } peel(x, r, 22, '#c8c4b8'); rect(x, '#e8e4d8', 150, 110, 210, 190); rect(x, '#1a1e24', 165, 125, 180, 160); rect(x, '#e8e4d8', 250, 125, 10, 160); rect(x, '#e8e4d8', 165, 200, 180, 8); rect(x, '#3a2a1a', 130, 110, 18, 190); rect(x, '#3a2a1a', 362, 110, 18, 190); } },
  woodFence: { draw: (x, r) => { const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#5a5048'); g.addColorStop(1, '#3a332c'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); for (let X = 0; X < 512; X += 32) { x.fillStyle = 'hsl(28,' + (18 + r() * 10) + '%,' + (26 + r() * 10) + '%)'; x.fillRect(X + 1, 40 + r() * 20, 30, 472); poly(x, [[X + 1, 50], [X + 16, 20 + r() * 10], [X + 31, 50]], x.fillStyle); } rect(x, '#2a221a', 0, 150, 512, 14); rect(x, '#2a221a', 0, 400, 512, 14); }, grime: 1.2 },
  hardwood: { tile: 3, hero: true, draw: (x, r) => { drawPlanks(x, r, 30, 42, 38, 10); blotches(x, r, 8, 'rgba(30,18,8,.35)', 512, 512, 20, 70); } },
  carpet: { tile: 2.5, draw: (x, r) => { noiseFill(x, r, '#7a6a5a', ['#6a5a4a', '#8a7a6a', '#5a4a3a'], 512, 512, 9000, 2); blotches(x, r, 12, 'rgba(50,34,20,.4)', 512, 512, 20, 90); } },
  lino: { tile: 2, draw: (x, r) => drawTiles(x, r, '#c8c0a0', '#6a7a5a', 8, '#5a564a') },
  garageFloor: { tile: 5, draw: (x, r) => { drawConcrete(x, r, '#7a7874'); blotches(x, r, 8, 'rgba(10,10,12,.5)', 512, 512, 20, 70); } },
  lawn: { tile: 4, draw: (x, r) => { noiseFill(x, r, '#5a5a32', ['#4a5228', '#6a6a3a', '#7a6a40', '#3a4220'], 512, 512, 12000, 3); blotches(x, r, 10, 'rgba(90,70,40,.5)', 512, 512, 30, 90); x.strokeStyle = 'rgba(120,130,70,.5)'; for (let i = 0; i < 900; i++) { const X = r() * 512, Y = r() * 512; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + (r() - .5) * 4, Y - 6 - r() * 8); x.stroke(); } }, grime: .3 },
  drive: { tile: 4, draw: (x, r) => drawConcrete(x, r, '#8a8882'), grime: .4 },
  forsale: { aspect: .75, clean: true, draw: (x, r) => { rect(x, '#f2eee2', 0, 0, 512, 384); rect(x, '#b22222', 0, 0, 512, 90); text(x, 'FOR SALE', 256, 48, 60, '#fff'); text(x, 'AS IS', 256, 170, 64, '#222'); text(x, 'MILLER REALTY', 256, 260, 36, '#1a3a6a'); text(x, '555-0199', 256, 320, 40, '#222'); blotches(x, r, 10, 'rgba(80,60,30,.3)', 512, 384, 20, 60); } },
};
function drawTilesBand(x, r) { for (let i = 0; i < 16; i++) for (let j = 0; j < 7; j++) { x.fillStyle = (i + j) % 2 ? '#f0ead0' : '#d8cfa8'; x.fillRect(i * 32 + 1, 220 + j * 32 + 1, 30, 30); } rect(x, '#8a5a3a', 0, 212, 512, 8); blotches(x, r, 8, 'rgba(120,90,30,.35)', 512, 512, 20, 70); }

export function buildHouseArena(scene, opts = {}) {
  return buildKitStage(scene, opts, { id: 'house', seed: 409, textures: TEX, ground: '#2c2e26', cage: { A: 'woodFence', B: 'woodFence', floor: 'drive', color: '#3a3028' }, layout(S) {
    const { wall, wallGaps, slab, floor, deck, steps, place, scatter, row, glowBox, sign, N, R, reserve } = S; const P = Math.PI, H = P / 2;
    const WOODS = ['#ffffff', '#e8d8c0', '#c8b8a8']; const FAB = ['#8a5a4a', '#5a6a4a', '#6a5a7a', '#9a8a6a', '#4a5a6a', '#a87a5a'];
    // perimeter: wooden privacy fence round the yard, the house's outer walls on the south 2/3 (siding outside is hidden, wallpaper inside)
    wall(-30.5, -30.25, 30.5, -30.25, { h: 3.2, th: .4, A: 'woodFence', tag: 'fence', color: '#3a3028' });
    wall(-30.25, -30.5, -30.25, -14, { h: 3.2, th: .4, A: 'woodFence', tag: 'fence', color: '#3a3028' }); wall(30.25, -30.5, 30.25, -14, { h: 3.2, th: .4, B: 'woodFence', tag: 'fence', color: '#3a3028' });
    wall(-30.25, -14, -30.25, 8, { h: 3.6, th: .5, A: 'parlor', tag: 'fence' }); wall(-30.25, 8, -30.25, 30.5, { h: 3.6, th: .5, A: 'bedroom', tag: 'fence' });
    wall(30.25, -14, 30.25, 8, { h: 3.6, th: .5, B: 'garageW', tag: 'fence' }); wall(30.25, 8, 30.25, 30.5, { h: 3.6, th: .5, B: 'hallway', tag: 'fence' });
    wall(-30.5, 30.25, 0, 30.25, { h: 3.6, th: .5, B: 'bedroom', tag: 'fence' }); wall(0, 30.25, 30.5, 30.25, { h: 3.6, th: .5, B: 'hallway', tag: 'fence' });
    // house front (z = -14): siding outside, front door x -10..-8, garage door opening x 14..26
    wallGaps(-30, -14, 30, -14, [[-11, -8.6], [14, 26]], { h: 3.6, th: .35, A: ['parlor', 'parlor', 'parlor', 'parlor', 'parlor', 'kitchenW', 'kitchenW', 'garageW', 'garageW', 'garageW', 'garageW', 'garageW'], B: 'siding', color: '#55606a' });
    // interior walls (3.2 m) with doorways
    wallGaps(0, -14, 0, 8, [[-4, -2]], { h: 3.4, A: 'kitchenW', B: 'parlor' }); wallGaps(12, -14, 12, 8, [[-2, 0.4]], { h: 3.4, A: 'garageW', B: 'kitchenW' });
    wallGaps(-30, 8, 30, 8, [[-18, -15.8], [4, 6.4], [17, 19.4]], { h: 3.4, A: ['bedroom', 'bedroom', 'bedroom', 'bedroom', 'bedroom', 'bedroom', 'hallway', 'hallway', 'hallway', 'hallway', 'hallway', 'hallway'], B: ['parlor', 'parlor', 'parlor', 'parlor', 'parlor', 'parlor', 'kitchenW', 'kitchenW', 'garageW', 'garageW', 'garageW', 'garageW'] });
    wallGaps(0, 8, 0, 30, [[13, 15.4]], { h: 3.4, A: 'hallway', B: 'bedroom' });
    // floors
    floor(-30, 30, -30, -14, 'lawn'); floor(13.5, 26.5, -30, -14, 'drive'); floor(-11, -8.6, -22, -14, 'drive'); floor(-30, 0, -14, 8, 'hardwood'); floor(0, 12, -14, 8, 'lino'); floor(12, 30, -14, 8, 'garageFloor'); floor(-30, 0, 8, 30, 'carpet'); floor(0, 30, 8, 30, 'hardwood');
    // lights: ceiling-ish fixtures on walls, glowing TV / lamps come from the props
    for (const [x, z, ry] of [[-15, -13.7, 0], [6, -13.7, 0], [21, -13.7, 0], [-15, 29.7, 0], [15, 29.7, 0]]) glowBox(1.4, .06, .08, '#fff0d0', x, 3.0, z, ry); glowBox(.08, .06, 1.4, '#e8f4ff', 29.9, 3.0, -3); glowBox(.5, .5, .05, '#ffe4a0', -9.8, 2.6, -14.25);
    // for-sale sign in the yard
    slab(-20.06, -19.94, -24.06, -23.94, 0, 1.4, '#e8e4d8'); sign('forsale', -20, 1.2, -23.9, 0, 1.2, .9);

    // ---- living room (x -30..0, z -14..8) ----
    place('sofa', -16, -3, 0, { force: true, color: FAB[0] }); place('crttv', -16, 3.4, P, { force: true }); place('armchair', -20.5, -.6, H, { force: true, color: FAB[1] }); place('armchair', -11.5, -.4, -H, { force: true, color: FAB[2] });
    place('floorlamp', -18.4, -3.6, 0, { force: true }); place('floorlamp', -13.6, -3.6, 0, { force: true }); place('floorlamp', -29.4, 7.4, 0, { force: true }); place('dresser', -29.5, -6, H, { force: true, color: '#c8a888' }); place('dresser', -24, 7.4, P, { force: true });
    place('sofa', -27.5, 1, H, { force: true, color: FAB[3] }); place('crttv', -6, 7.4, P, { force: true }); place('sofa', -6, 2.6, 0, { force: true, color: FAB[4] }); place('armchair', -2, -10, -H, { force: true, color: FAB[5] }); place('shelfunit', -24, -13.4, 0, { force: true }); place('shelfunit', -29.4, -11, H, { force: true });
    scatter('boxes', N(4), [-29, -1, -13, 7]); scatter('floorlamp', N(2), [-29, -1, -13, 7]); scatter('bin', N(1), [-29, -1, -13, 7], ['#8a8a8a']);
    // ---- kitchen (x 0..12, z -14..8) ----
    row('fridge', 11.45, -12.6, 0, .86, 2, -H, { force: true, tints: ['#ffffff', '#e8e0c8'] }); row('stove', 11.5, -9.6, 0, .9, 2, -H, { force: true }); place('shelfunit', 6, 7.4, P, { force: true });
    place('dinertable', 5, -2, 0, { force: true, color: '#c8b8a0' }); scatter('boxes', N(2), [1, 11, -13, 7]); scatter('bin', N(2), [1, 11, -13, 7], ['#ffffff', '#5a7a5a']); place('fridge', .6, 6.8, H, { force: true, color: '#e8d8a8' });
    // ---- garage (x 12..30, z -14..8) ----
    place('wreck', 21, -4, 0, { force: true, spot: false, color: '#6a3a2a' }); row('toolchest', 29.5, -12, 0, .9, 4, -H, { force: true, tints: ['#ffffff', '#c8c8c8', '#ffffff', '#3a5aa8'] }); row('shelfunit', 14, 7.4, 1.9, 0, 4, P, { force: true });
    place('mower', 13.2, -10, 0, { force: true }); scatter('oildrum', N(4), [13, 29, -13, 7], ['#3a5a8a', '#8a3a2a', '#4a6a3a']); scatter('tirepile', N(3), [13, 29, -13, 7]); scatter('boxes', N(4), [13, 29, -13, 7]); scatter('toolchest', N(1), [13, 29, -13, 7], ['#ffffff']);
    // ---- bedroom (x -30..0, z 8..30) ----
    place('bed', -24, 27.9, 0, { force: true, spot: false, h: .66 }); place('bed', -11, 27.9, 0, { force: true, spot: false, h: .66 }); place('dresser', -29.45, 20, H, { force: true }); place('dresser', -17.5, 29.5, P, { force: true, color: '#c8a888' }); place('dresser', -4.5, 29.5, P, { force: true });
    place('floorlamp', -27.6, 29.5, 0, { force: true }); place('floorlamp', -14.4, 29.5, 0, { force: true }); place('crttv', -24, 18.2, 0, { force: true }); place('armchair', -6, 15, -H, { force: true, color: FAB[2] });
    scatter('boxes', N(4), [-29, -1, 9, 25]); scatter('floorlamp', N(1), [-29, -1, 9, 25]); scatter('bin', N(1), [-29, -1, 9, 25], ['#c8c8c8']);
    // ---- back hall + split-level attic loft (x 0..30, z 8..30) ----
    deck(4, 30, 18, 30, 1.2, { key: 'hardwood', color: '#4a3424', trim: '#2a1e14' }); steps(8, 18, '+z', 0, 1.2, { key: 'hardwood', color: '#4a3424', w: 2 });
    deck(18, 30, 24, 30, 2.4, { key: 'hardwood', color: '#3e2c1e', trim: '#2a1e14' }); steps(22, 24, '+z', 1.2, 2.4, { key: 'hardwood', color: '#4a3424', w: 2 });
    for (const [k, x, z, y, c] of [['sofa', 13, 29.35, 1.2, FAB[3]], ['boxes', 5, 29, 1.2], ['floorlamp', 6.4, 29.4, 1.2], ['dresser', 9.5, 29.5, 1.2], ['crttv', 16.2, 19, 1.2], ['boxes', 4.8, 19.2, 1.2], ['armchair', 11, 21, 1.2, FAB[1]], ['boxes', 16.2, 23.2, 1.2],
      ['boxes', 19, 29, 2.4], ['floorlamp', 20.4, 29.4, 2.4], ['dresser', 24, 29.5, 2.4, '#c8a888'], ['boxes', 27.8, 29, 2.4], ['armchair', 28.8, 25.5, 2.4, FAB[4]], ['crttv', 26, 25, 2.4], ['oildrum', 19, 25, 2.4, '#6a6a6a']]) place(k, x, z, k === 'sofa' || k === 'dresser' ? P : k === 'armchair' && x > 28 ? -H : 0, { y, force: true, color: c || '#ffffff' });
    scatter('boxes', N(3), [1, 29, 9, 17]); scatter('bin', N(1), [1, 29, 9, 17], ['#8a8a8a']); scatter('shelfunit', N(1), [1, 29, 9, 17]);
    // ---- front yard ----
    reserve(-11.5, -8, -22, -14); reserve(13.5, 26.5, -19, -14);
    place('wreck', 20, -24, 0, { force: true, spot: false, color: '#c9b98a' }); scatter('tirepile', N(3), [-29, 29, -29, -15]); scatter('bin', N(4), [-29, 29, -29, -15], ['#3a6a4a', '#5a5a5a', '#2a4a7a']); scatter('mower', N(2), [-29, 29, -29, -15]);
    scatter('boxes', N(4), [-29, 29, -29, -15]); scatter('oildrum', N(3), [-29, 29, -29, -15], ['#8a3a2a', '#3a5a8a']); scatter('sofa', N(1), [-29, 29, -29, -15], FAB); scatter('armchair', N(2), [-29, 29, -29, -15], FAB); scatter('crttv', N(1), [-29, 29, -29, -15]);
  } });
}
TEX.garageW = { draw: (x, r) => { drawConcrete(x, r, '#9a968e', false); for (let i = 0; i < 6; i++) rect(x, 'rgba(60,50,40,.5)', 0, 70 + i * 70, 512, 3); x.strokeStyle = '#2a2a2a'; x.lineWidth = 3; for (let i = 0; i < 10; i++) { const X = 40 + i * 46, Y = 120 + (i % 3) * 18; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + 6, Y + 50 + r() * 30); x.stroke(); } rect(x, '#6a4a2a', 20, 100, 472, 10); } };
