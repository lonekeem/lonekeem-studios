// Prop Hunt stage 6: "Quiet Falls High" - an abandoned school: a locker-lined hallway, a classroom of desks, a library / science room with a
// stage riser, and the gym with 4-tier bleachers, ball racks and hoops. 60 x 60 m, same API as buildPropHuntArena(). Lone Keem Studios.
import * as THREE from 'three';
import { buildKitStage, disguiseInfo, rect, text, drawTiles, drawPlanks, drawBrickWall, peel, blotches, speckle, noiseFill, stripes } from './propHuntArenaKit.js';

const DISGUISES = ['schooldesk', 'schoolchair', 'teacherdesk', 'locker', 'ballrack', 'gymmats', 'bookcart', 'globe', 'bin', 'boxes', 'roadcone', 'shelfunit'];
export const STAGE_INFO = { id: 'school', name: 'Quiet Falls High', description: 'The school nobody came back to: become a desk in the classroom, a locker in the hallway, or a ball rack under the gym bleachers.', disguises: disguiseInfo(DISGUISES), half: 30 };

function block(x, r, top, bottom, line) { rect(x, top, 0, 0, 512, 512); rect(x, bottom, 0, 300, 512, 212); rect(x, line, 0, 290, 512, 12); x.strokeStyle = 'rgba(0,0,0,.16)'; x.lineWidth = 2; for (let Y = 0; Y < 512; Y += 32) { x.beginPath(); x.moveTo(0, Y); x.lineTo(512, Y); x.stroke(); for (let X = (Y / 32) % 2 ? 0 : 32; X < 512; X += 64) { x.beginPath(); x.moveTo(X, Y); x.lineTo(X, Y + 32); x.stroke(); } } peel(x, r, 10, '#a8a8a0'); }
const TEX = {
  cinder: { hero: true, draw: (x, r) => block(x, r, '#d8d0b8', '#5a7a5a', '#8a2a2a') },
  chalk: { hero: true, draw: (x, r) => { block(x, r, '#d8d0b8', '#5a7a5a', '#8a2a2a'); rect(x, '#6a4a2a', 30, 60, 452, 220); rect(x, '#2a3a32', 40, 70, 432, 200); x.strokeStyle = 'rgba(230,240,230,.75)'; x.lineWidth = 3; x.font = 'italic 30px Georgia, serif'; x.fillStyle = 'rgba(235,240,235,.8)'; x.textAlign = 'left'; x.fillText('2x + 5 = 17', 70, 120); x.fillText('Homework: p. 112', 70, 170); x.fillText('DON\'T LEAVE THE', 70, 220); x.fillStyle = 'rgba(255,120,120,.85)'; x.fillText('BUILDING', 330, 220); for (let i = 0; i < 10; i++) { x.fillStyle = 'rgba(220,230,220,.15)'; x.fillRect(40 + r() * 380, 70 + r() * 180, 60 + r() * 80, 10 + r() * 30); } rect(x, '#8a6a4a', 30, 280, 452, 10); } },
  bulletin: { draw: (x, r) => { block(x, r, '#d8d0b8', '#5a7a5a', '#8a2a2a'); rect(x, '#6a4a2a', 60, 50, 392, 220); noiseFill(x, r, '#b88a58', ['#a87a48', '#c89a68'], 512, 512, 0, 2); rect(x, '#b88a58', 68, 58, 376, 204); speckle(x, r, 800, ['#a07040', '#c8a070'], 512, 512, 2); for (let i = 0; i < 9; i++) { const X = 80 + r() * 300, Y = 66 + r() * 130; x.save(); x.translate(X, Y); x.rotate((r() - .5) * .3); rect(x, ['#f4f0e0', '#ffe680', '#a0d8ff', '#ffb0c0'][i % 4], 0, 0, 70, 60); for (let k = 0; k < 4; k++) rect(x, 'rgba(40,40,60,.5)', 8, 10 + k * 11, 50, 3); x.restore(); } rect(x, '#6a4a2a', 60, 50, 392, 220); rect(x, '#b88a58', 68, 58, 376, 204); for (let i = 0; i < 9; i++) { const X = 80 + r() * 300, Y = 66 + r() * 130; rect(x, ['#f4f0e0', '#ffe680', '#a0d8ff', '#ffb0c0'][i % 4], X, Y, 70, 60); for (let k = 0; k < 4; k++) rect(x, 'rgba(40,40,60,.5)', X + 8, Y + 10 + k * 11, 50, 3); x.fillStyle = '#c22a2a'; x.beginPath(); x.arc(X + 35, Y + 5, 4, 0, 7); x.fill(); } } },
  hallWall: { hero: true, draw: (x, r) => { block(x, r, '#e0d8c0', '#2a4a7a', '#c9a227'); rect(x, '#2a4a7a', 120, 70, 272, 130); text(x, 'GO FALCONS!', 256, 120, 40, '#f2c418'); text(x, 'QUIET FALLS HIGH', 256, 168, 26, '#fff'); } },
  gymWall: { hero: true, draw: (x, r) => { block(x, r, '#e8e0c8', '#c9a227', '#2a4a7a'); rect(x, '#2a4a7a', 60, 60, 392, 150); text(x, 'FALCONS', 256, 120, 70, '#f2c418', '#0a1a3a', 6); text(x, 'STATE CHAMPS 1998', 256, 180, 26, '#fff'); } },
  gymPad: { draw: (x, r) => { rect(x, '#e8e0c8', 0, 0, 512, 512); for (let X = 0; X < 512; X += 128) { rect(x, '#2a4a8a', X + 4, 260, 120, 252); rect(x, 'rgba(255,255,255,.12)', X + 10, 266, 20, 240); } rect(x, '#c9a227', 0, 248, 512, 12); } },
  hallTile: { tile: 2.5, hero: true, draw: (x, r) => { noiseFill(x, r, '#b8b0a0', ['#8a8478', '#d0c8b8', '#6a6458', '#a89880'], 512, 512, 9000, 3); x.strokeStyle = 'rgba(60,56,50,.6)'; x.lineWidth = 2; x.strokeRect(0, 0, 512, 512); blotches(x, r, 8, 'rgba(60,50,40,.3)', 512, 512, 20, 80); } },
  classTile: { tile: 2, draw: (x, r) => drawTiles(x, r, '#d8cca8', '#a8986a', 8, '#7a7260') },
  court: { tile: 28, hero: true, clean: true, draw: (x, r) => { drawPlanks(x, r, 34, 45, 52, 40); x.strokeStyle = '#1a3a7a'; x.lineWidth = 6; x.strokeRect(24, 24, 464, 464); x.beginPath(); x.moveTo(24, 256); x.lineTo(488, 256); x.stroke(); x.beginPath(); x.arc(256, 256, 50, 0, 7); x.stroke(); for (const [Y, s] of [[24, 1], [488, -1]]) { x.strokeRect(196, s > 0 ? Y : Y - 110, 120, 110); x.beginPath(); x.arc(256, Y, 150, s > 0 ? 0 : Math.PI, s > 0 ? Math.PI : 2 * Math.PI); x.stroke(); } x.fillStyle = 'rgba(26,58,122,.35)'; x.beginPath(); x.arc(256, 256, 48, 0, 7); x.fill(); text(x, 'F', 256, 258, 56, '#f2c418', '#1a3a7a', 4); blotches(x, r, 18, 'rgba(40,24,10,.3)', 512, 512, 15, 60); speckle(x, r, 1200, ['rgba(0,0,0,.2)', 'rgba(255,255,255,.08)'], 512, 512, 2); } },
  hardwood: { tile: 3, draw: (x, r) => drawPlanks(x, r, 34, 45, 46, 12) },
  stage: { tile: 3, draw: (x, r) => drawPlanks(x, r, 20, 30, 24, 8) },
  exitSign: { aspect: .5, clean: true, draw: (x, r) => { rect(x, '#200', 0, 0, 512, 256); text(x, 'EXIT', 256, 128, 160, '#ff3a2a'); } },
};

export function buildSchoolArena(scene, opts = {}) {
  return buildKitStage(scene, opts, { id: 'school', seed: 609, textures: TEX, ground: '#2a2c2a', cage: { A: 'hallWall', B: 'cinder', floor: 'hallTile', color: '#4a4a48' }, layout(S) {
    const { wall, wallGaps, slab, floor, deck, steps, raisedStep, place, scatter, row, glowBox, sign, N, R, reserve } = S; const P = Math.PI, H = P / 2;
    const LOCK = ['#3a6ab0', '#3a6ab0', '#c23a2a', '#3a8a5a']; const CHAIR = ['#e8a030', '#3a6ab0', '#c23a2a', '#4a9a5a', '#8a8a8a'];
    // perimeter
    wall(-30.5, -30.25, 30.5, -30.25, { h: 4.4, th: .5, A: 'hallWall', tag: 'fence' }); wall(-30.25, -30.5, -30.25, -14, { h: 4.4, th: .5, A: 'hallWall', tag: 'fence' }); wall(30.25, -30.5, 30.25, -14, { h: 4.4, th: .5, B: 'hallWall', tag: 'fence' });
    wall(-30.25, -14, -30.25, 30.5, { h: 4.4, th: .5, A: ['cinder', 'chalk', 'cinder', 'bulletin', 'cinder', 'bulletin', 'cinder', 'cinder', 'bulletin'], tag: 'fence' });
    wall(30.25, -14, 30.25, 30.5, { h: 7, th: .5, B: 'gymPad', tag: 'fence' }); wall(-30.5, 30.25, 0, 30.25, { h: 4.4, th: .5, B: 'cinder', tag: 'fence' }); wall(0, 30.25, 30.5, 30.25, { h: 7, th: .5, B: ['gymWall', 'gymPad', 'gymWall', 'gymPad', 'gymWall', 'gymPad'], tag: 'fence' });
    // hallway / rooms divider (z = -14) with doors into classroom (x -20..-18) and gym (x 12..16)
    wallGaps(-30, -14, 30, -14, [[-20.4, -18], [-8, -5.6], [12, 16]], { h: 4.4, th: .35, A: ['chalk', 'cinder', 'bulletin', 'cinder', 'cinder', 'gymPad', 'gymWall', 'gymPad', 'gymWall'], B: 'hallWall' });
    // classroom / library divider (z = 8) and the classroom wing / gym wall (x = 2)
    wallGaps(-30, 8, 2, 8, [[-6, -3.6]], { h: 4.4, A: 'bulletin', B: 'cinder' }); wallGaps(2, -14, 2, 30, [[0, 3]], { h: 6, th: .4, A: 'gymPad', B: 'cinder' });
    floor(-30, 30, -30, -14, 'hallTile'); floor(-30, 2, -14, 8, 'classTile'); floor(-30, 2, 8, 30, 'hardwood'); floor(2, 30, 1, 29, 'court', { u0: 2, v0: 29 }); floor(2, 30, -14, 1, 'hardwood'); floor(2, 30, 29, 30, 'hardwood');
    // lights + exit signs
    for (const x of [-24, -12, 0, 12, 24]) glowBox(2, .06, .16, '#eef6ff', x, 3.9, -29.9); for (const z of [-8, 2, 14, 24]) { glowBox(.16, .06, 2, '#eef6ff', -29.9, 3.9, z); glowBox(.16, .06, 2.4, '#f8fbff', 29.9, 6.2, z); } for (const x of [8, 16, 24]) glowBox(2.4, .06, .16, '#f8fbff', x, 6.2, 29.9);
    sign('exitSign', -19.2, 3.9, -14.2, P, .7, .35); sign('exitSign', 14, 3.9, -14.2, P, .7, .35); sign('exitSign', 1.5, 3.4, 1.5, -H, .7, .35);

    // ---- hallway: locker banks along both walls (single lockers you can become sit at the ends of each bank) ----
    for (let x = -28.6; x < 29; x += 1.72) { if (x > -7.5 && x < 7.5) continue; place('lockerbank', x, -29.7, 0, { force: true, spot: false, color: LOCK[((x + 30) / 1.72 | 0) % 4] }); }
    for (let x = -29; x < 29; x += 1.72) { if ((x > -21 && x < -17.4) || (x > -8.6 && x < -5) || (x > 11.2 && x < 16.8)) continue; place('lockerbank', x, -14.45, P, { force: true, spot: false, color: LOCK[((x + 30) / 1.72 | 0) % 4] }); }
    for (const [x, z, ry] of [[-6.95, -29.73, 0], [6.95, -29.73, 0], [-21.4, -14.47, P], [-16.9, -14.47, P], [11, -14.47, P], [17.5, -14.47, P], [-4.5, -14.47, P]]) place('locker', x, z, ry, { force: true, color: '#3a6ab0' });
    scatter('locker', N(3), [-29, 29, -27, -17], LOCK); scatter('bin', N(3), [-29, 29, -28, -16], ['#3a6a4a', '#8a8a8a']); scatter('bookcart', N(2), [-29, 29, -28, -16]); scatter('boxes', N(3), [-29, 29, -28, -16]); scatter('schoolchair', N(3), [-29, 29, -28, -16], CHAIR); scatter('roadcone', N(2), [-29, 29, -28, -16]);
    // ---- classroom (x -30..2, z -14..8) ----
    place('teacherdesk', -22, -11.6, 0, { force: true }); place('globe', -24, -12.4, 0, { force: true, y: 0 }); place('bookcart', -28.8, -6, H, { force: true }); place('shelfunit', -29.4, 0, H, { force: true });
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { if ((i * 3 + j) % 7 === 5) continue; place('schooldesk', -24 + i * 3.6 + (R() - .5) * .3, -6 + j * 3.4 + (R() - .5) * .3, P, { force: true, color: '#ffffff' }); }
    scatter('schoolchair', N(4), [-29, 1, -13, 7], CHAIR); scatter('bin', N(1), [-29, 1, -13, 7], ['#3a6a4a']); scatter('boxes', N(2), [-29, 1, -13, 7]); scatter('globe', N(1), [-29, 1, -13, 7]);
    // ---- library / science room (x -30..2, z 8..30) with a 0.6 + 1.2 m stage riser ----
    deck(-30, -16, 24, 30, .6, { key: 'stage', color: '#3a2a1e', trim: '#8a2a2a' }); deck(-30, -22, 27, 30, 1.2, { key: 'stage', color: '#3a2a1e', trim: '#8a2a2a' });
    steps(-23, 24, '+z', 0, .6, { color: '#3a2a1e', w: 1.4 }); raisedStep(-26.2, -24.6, 26.4, 27, .6, .9, '#3a2a1e'); // walk-up steps: floor -> .3 -> stage .6, and stage .6 -> .9 -> upper stage 1.2
    for (const [k, x, z, y, ry] of [['teacherdesk', -19, 28.9, .6, P], ['globe', -17.4, 25.4, .6, 0], ['schoolchair', -20.5, 25.2, .6, 0], ['bookcart', -25, 25.2, .6, 0], ['boxes', -28.8, 25.2, .6, 0], ['schoolchair', -27, 28.8, 1.2, P], ['boxes', -29.1, 29, 1.2, 0], ['globe', -24.6, 29.2, 1.2, 0], ['bookcart', -23.2, 28.9, 1.2, P]]) place(k, x, z, ry, { y, force: true, color: k === 'schoolchair' ? CHAIR[(x * 7 | 0) & 3] : '#ffffff' });
    for (const x of [-26, -21.5]) for (const z of [11, 15]) place('shelfunit', x, z, 0, { force: true }); for (const z of [10, 13, 16, 19]) place('shelfunit', -29.4, z, H, { force: true });
    for (const [x, z] of [[-12, 14], [-6, 14], [-12, 20], [-6, 20]]) { place('teacherdesk', x, z, 0, { force: true, color: '#e8e8e8' }); place('schoolchair', x - .5, z - 1, 0, { color: pick(R, CHAIR) }); place('schoolchair', x + .5, z + 1, P, { color: pick(R, CHAIR) }); }
    scatter('bookcart', N(2), [-29, 1, 9, 23]); scatter('boxes', N(3), [-29, 1, 9, 29]); scatter('globe', N(2), [-29, 1, 9, 23]); scatter('bin', N(1), [-29, 1, 9, 29], ['#8a8a8a']);
    // ---- gym (x 2..30, z -14..30): 4-tier bleachers on the east side, hoops, ball racks, mats ----
    // bleacher side stairs at the south end (z -12.4..-10): .3 m steps up to every tier so players can walk up
    for (let k = 0; k < 7; k++) { const h = .3 * (k + 1), xa = k < 2 ? 23.2 : k < 4 ? 24.7 : k < 6 ? 26.2 : 27.7; raisedStep(xa, 30, -12.4 + k * .3, -12.1 + k * .3, 0, h, '#8a7a5a'); }
    for (let t = 0; t < 4; t++) { const x0 = 23.2 + t * 1.5, top = .6 * (t + 1); for (let z = -10; z < 26; z += 4) place('bleacher', x0 + .75, z + 2, -H, { force: true, spot: false, y: top - .6, col: false }); S.addCol(x0, 30, -10, 26, top, 'bleacher', { h: top }); }
    S.slab(23.2, 30, -10.05, -10, 0, .02, '#333'); // (floor shadow line)
    place('hoop', 16, 29.4, P, { force: true, spot: false, col: false }); S.addCol(15.9, 16.1, 29.8, 30, 3.6, 'hoop'); place('hoop', 16, -13.4, 0, { force: true, spot: false, col: false }); S.addCol(15.9, 16.1, -14, -13.8, 3.6, 'hoop');
    for (const [x, z] of [[4, -12.8], [7, 29.3], [21.2, 29.3], [3.4, 20]]) place('ballrack', x, z, x < 4 ? H : 0, { force: true, color: '#ffffff' });
    for (const [x, z, y] of [[24, -12, .0], [27, -12.5, 0], [28.8, 28.4, 0], [25.8, 28.4, 0]]) place('gymmats', x, z, 0, { y, force: true, color: '#ffffff' });
    // things up in the bleachers
    for (const [k, x, z, t] of [['ballrack', 29.3, 6, 3], ['boxes', 29, -6, 3], ['gymmats', 28, 16, 2], ['bin', 26.6, 0, 2], ['schoolchair', 25, 20, 1], ['roadcone', 24, -4, 0], ['boxes', 25.4, 10, 1], ['bookcart', 29.25, 22, 3]]) place(k, x, z, k === 'ballrack' || k === 'bookcart' ? H : 0, { y: .6 * (t + 1), force: true, color: k === 'schoolchair' ? '#c23a2a' : '#ffffff' });
    scatter('ballrack', N(1), [4, 22, -12, 28]); scatter('gymmats', N(2), [4, 22, -12, 28]); scatter('roadcone', N(8), [4, 22, -12, 28]); scatter('schoolchair', N(5), [4, 22, -12, 28], CHAIR); scatter('bin', N(1), [4, 22, -12, 28], ['#3a6a4a']); scatter('boxes', N(2), [4, 22, -12, 28]);
  } });
}
const pick = (R, a) => a[(R() * a.length) | 0];
