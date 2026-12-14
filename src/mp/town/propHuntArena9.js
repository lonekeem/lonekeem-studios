// Prop Hunt stage 9: "Lone Pine Motel" - a run-down roadside motel (Call-of-Duty-style Prop Hunt map). Lone Keem Studios.
// 56 x 56 m: a two-floor wing with a wooden walkway + stairs (upper rooms with beds, TVs, nightstands), a ground-floor wing with an office, an ice machine
// alcove, a drained-looking pool with loungers + parasols, a pool house, parked cars, a neon pylon sign and a back lot with dumpsters.
// Same API as buildPropHuntArena (see propHuntArenaKit2.createStage).
import { createStage, KIT_KINDS, P, drawConcrete, drawBrick, drawStucco, drawAsphalt, drawPlanks, drawCarpet, drawCorrugated, drawGrime, drawPlate, drawAtlas, decalCells, signCell, text, poly, registerArenaColliders, makeStageProps } from './propHuntArenaKit2.js';
export { registerArenaColliders };
const PI = Math.PI;

export const KINDS = {
  vending: KIT_KINDS.vending, trash: KIT_KINDS.trash, plant: KIT_KINDS.plant, suitcase: KIT_KINDS.suitcase, cone: KIT_KINDS.cone, tires: KIT_KINDS.tires, lamp: KIT_KINDS.lamp,
  bed: { f: [1.6, 2.1, .8], climb: true, geo: () => [P.rbox(1.56, .3, 2.06, '#5a4630', 0, .2, 0, 0, .03), P.rbox(1.5, .22, 2.0, '#f1ece0', 0, .46, .02, 0, .08), P.rbox(1.52, .08, 1.3, '#8a3a3a', 0, .6, .38, 0, .04), P.rbox(1.58, .7, .08, '#5a4630', 0, .5, -1.02, 0, .03), P.rbox(.62, .12, .36, '#ffffff', -.38, .62, -.76, 0, .05), P.rbox(.62, .12, .36, '#ffffff', .38, .62, -.76, 0, .05), P.rbox(1.58, .4, .06, '#5a4630', 0, .35, 1.02, 0, .02), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => P.box(.07, .1, .07, '#2a2a2a', a * .74, .05, b * .98))] },
  tv: { f: [1.0, .55, .95], climb: false, geo: () => [P.rbox(.95, .5, .5, '#6b5536', 0, .27, 0, 0, .025), P.box(.9, .02, .45, '#4a3a24', 0, .53, 0), P.box(.4, .03, .5, '#2a2a2a', -.25, .12, .0), P.rbox(.6, .48, .42, '#2b2b2b', 0, .79, 0, 0, .04), P.box(.5, .36, .02, '#0b0b0b', 0, .79, .215), P.cyl(.01, .01, .45, '#222', .1, 1.15, -.1, 4, .3, .4), P.cyl(.01, .01, .45, '#222', .22, 1.15, -.1, 4, .3, -.4)], glow: () => [P.box(.46, .32, .01, '#8fd0ff', 0, .79, .222)] },
  nightstand: { f: [.5, .45, .6], climb: false, geo: () => [P.rbox(.46, .56, .4, '#6b5536', 0, .3, 0, 0, .02), P.box(.4, .16, .01, '#4a3a24', 0, .42, .205), P.cyl(.025, .025, .03, '#c9a227', 0, .42, .215, 8, PI / 2), P.box(.4, .16, .01, '#4a3a24', 0, .2, .205), P.cyl(.025, .025, .03, '#c9a227', 0, .2, .215, 8, PI / 2)] },
  chair: { f: [.6, .6, .9], climb: false, geo: () => { const p = [P.rbox(.5, .05, .46, '#b9b49e', 0, .45, 0, 0, .015), P.rbox(.5, .5, .04, '#b9b49e', 0, .75, -.22, 0, .015, -.12)]; for (const x of [-.22, .22]) for (const z of [-.2, .2]) p.push(P.cyl(.015, .015, .45, '#9aa0a4', x, .22, z, 5)); return p; } },
  lounger: { f: [.7, 1.95, .75], climb: true, geo: () => { const p = [P.rbox(.62, .07, 1.2, '#d9d4c0', 0, .38, .35, 0, .02), P.rbox(.62, .07, .8, '#d9d4c0', 0, .6, -.62, 0, .02, -.8)]; for (const x of [-.3, .3]) p.push(P.box(.03, .38, .03, '#9aa0a4', x, .19, .9), P.box(.03, .38, .03, '#9aa0a4', x, .19, -.2), P.box(.03, .04, 1.3, '#9aa0a4', x, .36, .3), P.box(.03, .04, .85, '#9aa0a4', x, .58, -.6, 0, -.8)); return p; } },
  patiotable: { f: [1.9, 1.9, 2.4], round: true, climb: false, geo: () => [P.cyl(.45, .45, .04, '#d9d4c0', 0, .72, 0, 14), P.cyl(.03, .03, 2.2, '#8a8f93', 0, 1.1, 0, 6), P.cyl(.3, .3, .03, '#8a8f93', 0, .03, 0, 10), P.lathe([[0, 2.35], [.9, 2.02], [.95, 1.98], [0, 2.3]], '#ffffff', 0, 0, 0, 12), ...[0, 1, 2, 3].map(i => P.box(.5, .04, .5, '#8a8f93', Math.cos(i * PI / 2) * .8, .45, Math.sin(i * PI / 2) * .8, i * PI / 2))] },
  icemachine: { f: [.95, .75, 1.85], climb: false, mat: 'metal', geo: () => [P.rbox(.9, 1.8, .7, '#2f5f9a', 0, .92, 0, 0, .04), P.box(.7, .5, .02, '#dfe7ee', 0, 1.0, .355), P.box(.6, .24, .02, '#101418', 0, .5, .36), P.box(.7, .36, .02, '#f2f2f2', 0, 1.5, .355), P.box(.84, .04, .72, '#1b3a63', 0, 1.82, 0)], glow: () => [P.box(.5, .22, .01, '#aee8ff', 0, 1.5, .366), P.box(.5, .3, .01, '#bfe8ff', 0, 1.0, .366)] },
  dumpster: { f: [2.4, 1.3, 1.45], climb: false, geo: () => [P.rbox(2.3, 1.1, 1.2, '#ffffff', 0, .76, 0, 0, .04), P.rbox(2.36, .09, 1.26, '#2a2a2a', 0, 1.3, 0, 0, .02), P.box(2.2, .1, .02, '#d4c04a', 0, .9, .61), ...[-1, 1].flatMap(sx => [-1, 1].map(sz => P.cyl(.07, .07, .12, '#111', sx * 1.0, .08, sz * .5, 8, PI / 2)))] },
  // ---- decor ----
  car: { decor: true, f: [2.1, 4.6, 1.5], climb: false, mat: 'metal', geo: () => { const p = [P.rbox(1.9, .5, 4.5, '#ffffff', 0, .55, 0, 0, .12), P.rbox(1.7, .5, 2.3, '#e6e6e6', 0, 1.0, -.15, 0, .15), P.box(1.55, .38, .03, '#1c2830', 0, 1.02, 1.0, 0, -.8), P.box(1.55, .36, .03, '#1c2830', 0, 1.02, -1.3, 0, .7), P.box(.03, .34, 1.8, '#1c2830', .86, 1.02, -.15), P.box(.03, .34, 1.8, '#1c2830', -.86, 1.02, -.15)]; for (const sx of [-1, 1]) for (const z of [-1.4, 1.4]) p.push(P.tor(.28, .1, '#141414', sx * .9, .35, z, 0, PI / 2, 14), P.cyl(.2, .2, .2, '#8a8f93', sx * .9, .35, z, 8, 0, PI / 2)); p.push(P.box(1.9, .1, .1, '#444', 0, .33, 2.27), P.box(1.9, .1, .1, '#444', 0, .33, -2.27), P.box(.4, .12, .02, '#c8d0d4', 0, .7, -2.26)); return p; }, glow: () => [P.box(.3, .12, .02, '#fff3c8', -.65, .65, 2.255), P.box(.3, .12, .02, '#fff3c8', .65, .65, 2.255), P.box(.3, .12, .02, '#ff3a2a', -.65, .65, -2.255), P.box(.3, .12, .02, '#ff3a2a', .65, .65, -2.255)] },
  pylon: { decor: true, f: [1.4, 1.0, 8.2], climb: false, mat: 'metal', geo: () => [P.cyl(.14, .18, 6.2, '#5a5f63', 0, 3.1, 0, 8), P.rbox(2.6, 1.1, .35, '#1d2a33', 0, 6.7, 0, 0, .04), P.rbox(2.2, 1.0, .35, '#2a1d33', 0, 7.7, 0, 0, .04), P.cyl(.5, .5, .1, '#2b2b2b', 0, .05, 0, 10)] },
  streetlamp: { decor: true, f: [.4, .4, 5.4], climb: false, mat: 'metal', geo: () => [P.cyl(.07, .1, 5.0, '#3b3f42', 0, 2.5, 0, 8), P.box(1.0, .08, .08, '#3b3f42', .45, 5.05, 0), P.rbox(.5, .14, .24, '#2a2a2a', .85, 5.0, 0, 0, .04)], glow: () => [P.box(.4, .03, .18, '#fff1c0', .85, 4.92, 0)] },
  desk: { decor: true, f: [2.4, .9, 1.5], climb: false, geo: () => { const p = [P.rbox(2.3, .07, .85, '#6b5536', 0, .78, 0, 0, .02), P.rbox(.6, .74, .8, '#4a4f52', .8, .38, 0, 0, .02), P.rbox(.4, .3, .35, '#222', -.5, .97, -.05, 0, .02), P.box(.38, .24, .01, '#0a0a0a', -.5, .99, .125), P.rbox(.5, .08, .3, '#c9a227', 0, .86, .1, 0, .01)]; for (const sx of [-1.1, .1]) for (const sz of [-.38, .38]) p.push(P.box(.05, .76, .05, '#3a3f44', sx, .38, sz)); p.push(P.box(.5, .5, .06, '#2f2f33', -.5, .8, .85), P.box(1.0, .04, .3, '#8d8a7e', 0, .84, .55)); return p; }, glow: () => [P.box(.34, .2, .01, '#7fd8ff', -.5, .99, .132)] },
};
export const STAGE_INFO = { id: 'motel', name: 'Lone Pine Motel', description: 'Roadside motel: a two-floor walkway with stairs, rooms with beds and TVs, an ice machine, a pool area with loungers and a neon-lit office.', disguises: Object.keys(KINDS).filter(k => !KINDS[k].decor) };

const signs = [
  signCell(['HUNTERS'], '#2a0d0d', '#ff4a3a', { glow: true, px: .3 }),
  (x, r, S) => { x.fillStyle = '#120a1c'; x.fillRect(0, 0, S, S); x.shadowColor = '#ff4fa3'; x.shadowBlur = S * .08; text(x, 'LONE PINE', S / 2, S * .3, S * .2, '#ff7ac0'); x.shadowColor = '#4ff0e0'; text(x, 'MOTEL', S / 2, S * .62, S * .3, '#7ffff0'); x.shadowBlur = 0; x.strokeStyle = '#ff7ac0'; x.lineWidth = 4; x.strokeRect(6, 6, S - 12, S - 12); },
  (x, r, S) => { x.fillStyle = '#1a0a0a'; x.fillRect(0, 0, S, S); x.shadowColor = '#ff2a2a'; x.shadowBlur = S * .08; text(x, 'VACANCY', S / 2, S * .35, S * .2, '#ff5a4a'); text(x, 'NO', S / 2, S * .72, S * .3, '#5a1a14'); x.shadowBlur = 0; },
  signCell(['OFFICE'], '#3a2a1a', '#ffd68a', { border: '#ffd68a', px: .22, glow: true }), signCell(['ICE'], '#1a3a63', '#cfeeff', { border: '#cfeeff', px: .4, glow: true }),
  signCell(['NO', 'LIFEGUARD', 'ON DUTY'], '#f0f0e6', '#c62828', { border: '#c62828', px: .15 }),
  (x, r, S) => { x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, S, S); for (let i = 0; i < 700; i++) { x.fillStyle = r() > .5 ? '#fff' : '#222'; x.fillRect(r() * S, r() * S, 3, 3); } },
  (x, r, S) => { x.fillStyle = '#3a2f22'; x.fillRect(0, 0, S, S); x.fillStyle = '#c9a85a'; x.fillRect(S * .1, S * .1, S * .8, S * .8); x.fillStyle = '#e8d4a0'; x.fillRect(S * .16, S * .16, S * .68, S * .68); x.fillStyle = 'rgba(100,60,20,.3)'; x.fillRect(S * .1, S * .1, S * .08, S * .8); x.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 20; i++) x.fillRect(r() * S, r() * S, 2, 12 + r() * 30); x.fillStyle = '#b32a22'; x.fillRect(S * .45, S * .1, S * .1, S * .8); },
  (x, r, S) => { x.fillStyle = '#5a3a22'; x.fillRect(0, 0, S, S); x.fillStyle = '#6e4a2c'; x.fillRect(S * .08, S * .06, S * .84, S * .9); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 3; x.strokeRect(S * .16, S * .14, S * .68, S * .32); x.strokeRect(S * .16, S * .54, S * .68, S * .36); x.fillStyle = '#d6b45a'; x.beginPath(); x.arc(S * .78, S * .52, S * .035, 0, 7); x.fill(); text(x, '1' + (1 + (r() * 8 | 0)), S / 2, S * .08, S * .1, '#e8d4a0'); },
  signCell(['LONE PINE', 'MOTEL'], '#1d4a3a', '#f4efdc', { border: '#f4efdc', px: .2, sub: 'COLOR TV * POOL' }),
  (x, r, S) => { x.fillStyle = '#e8e2cc'; x.fillRect(0, 0, S, S); x.fillStyle = '#2a6fd8'; x.fillRect(S * .1, S * .1, S * .8, S * .5); x.fillStyle = '#fff'; poly(x, [[S * .1, S * .6], [S * .35, S * .35], [S * .5, S * .5], [S * .7, S * .25], [S * .9, S * .6]], '#fff'); text(x, 'WELCOME', S / 2, S * .8, S * .12, '#222'); },
  (x, r, S) => { x.fillStyle = '#0a2a4a'; x.fillRect(0, 0, S, S); x.fillStyle = '#ffd68a'; x.beginPath(); x.arc(S * .78, S * .25, S * .1, 0, 7); x.fill(); text(x, 'FREE', S / 2, S * .35, S * .2, '#fff'); text(x, 'CABLE TV', S / 2, S * .6, S * .16, '#ff7ac0'); text(x, 'LONE KEEM STUDIOS', S / 2, S * .85, S * .07, '#cfd8dc'); },
  signCell(['NO', 'PARKING'], '#f0f0e6', '#c62828', { border: '#c62828', px: .17 }), signCell(['CHECK', 'IN'], '#2a3a2a', '#ffd68a', { border: '#ffd68a', px: .2 }),
  (x, r, S) => { x.fillStyle = '#8fb5a8'; x.fillRect(0, 0, S, S); x.strokeStyle = '#5a3a22'; x.lineWidth = S * .05; x.strokeRect(S * .04, S * .04, S * .92, S * .92); x.fillStyle = '#d98a3a'; x.beginPath(); x.arc(S * .5, S * .45, S * .18, 0, 7); x.fill(); x.fillStyle = '#2f5f3a'; poly(x, [[S * .1, S * .85], [S * .4, S * .55], [S * .6, S * .7], [S * .9, S * .5], [S * .9, S * .9], [S * .1, S * .9]], '#2f5f3a'); },
];
const CFG = {
  info: STAGE_INFO, half: 28, height: 9, seed: 9009, ground: '#202226', kinds: KINDS,
  textures: {
    asphalt: { hero: true, draw: drawAsphalt({ cracks: 14 }) }, paving: { draw: drawConcrete({ base: '#a7a395', seams: true, cracks: 6, streaks: 8 }) },
    stucco: { hero: true, draw: drawStucco({ base: '#cdb48e', band: '#7a5a3a' }) }, block: { draw: drawBrick({ mortar: '#9a958a', h: 20, l: 52 }) },
    roof: { draw: drawCorrugated({ base: '#6a5a4a' }) }, wood: { draw: drawPlanks({ h: 26, s: 30, l: 34 }) }, carpet: { hero: true, draw: drawCarpet({ base: '#5a2430', c2: '#2f6a66', c3: '#c9a24a' }) },
    trim: { draw: drawConcrete({ base: '#6a645a', cracks: 3 }) }, grime: { hero: true, draw: drawGrime({ base: '#eeeae0' }) }, decals: { hero: true, draw: drawAtlas(decalCells) }, signs: { hero: true, draw: drawAtlas(signs) },
  },
  surfaces: { asphalt: { uv: .125, rough: .95 }, paving: { uv: .25, rough: .8 }, stucco: { uv: .2, rough: .9 }, block: { uv: .25 }, roof: { uv: .3, rough: .55, metal: .4 }, wood: { uv: .4, rough: .85 }, carpet: { uv: .5, rough: 1 }, trim: { uv: .4 }, paint: { rough: .7 } },
  cage: { wallKey: 'block', trimKey: 'trim', signCell: 0 },
};

function layout(K) {
  const { slab, wall, wallGaps, deck, stairs, place, scatter, decal, wallDecal, sign, pool, detail, D, R, N, HALF, addCol, floorAt } = K; const H = HALF;
  slab('asphalt', -H, H, -H, H, -.05, .004, { ao: 0 });
  for (const [x0, x1, z0, z1] of [[-H - .5, H + .5, -H - .5, -H], [-H - .5, H + .5, H, H + .5], [-H - .5, -H, -H, H], [H, H + .5, -H, H]]) { slab('block', x0, x1, z0, z1, 0, 3.4, { aoH: 1.4 }); addCol(x0, x1, z0, z1, 3.4, 'fence'); }
  K.cage();
  // road-side billboard + graffiti on the perimeter
  sign(13, 14, 2.2, -H + .02, 0, 3.6, 2.0);
  // parking stall lines
  for (let x = -8; x <= 10; x += 2.8) slab('paint', x - .05, x + .05, 11, 17, .004, .012, { color: '#d9d4b8', ao: 0 }); slab('paint', -8, 10.1, 16.9, 17.05, .004, .012, { color: '#d9d4b8', ao: 0 });
  for (let x = -8; x <= 10; x += 2.8) slab('paint', x - .05, x + .05, 21, 27, .004, .012, { color: '#d9d4b8', ao: 0 });
  // paving: walkway fronts, pool terrace, alley
  slab('paving', 11.6, 14, 4, 24, .004, .03, { ao: 0, uv: .25 }); slab('paving', 11.6, 28, -1, 4, .004, .03, { ao: 0, uv: .25 }); slab('paving', -27, -8, 1, 22, .004, .035, { ao: 0, uv: .25 });
  // ================= north wing: two floors (upper rooms), stucco block below =================
  deck(14, 22, -17, -1, 3.0, { key: 'carpet', fill: 'stucco', th: .25, edge: 'trim', tag: 'upperfloor' });
  deck(11.6, 14, -17, -1, 3.0, { key: 'wood', posts: false, th: .22, rails: ['w', 'n', 's'], railGaps: { n: [[.3, 2.1]], s: [[.3, 2.1]] }, tag: 'walkway' });
  const posts = []; for (let z = -16.5; z <= -1.4; z += 3.0) posts.push(P.rbox(.2, 2.8, .2, '#5a4630', 11.8, 1.4, z, 0, .02)); posts.push(P.box(2.6, .18, 16.2, '#4a3c2c', 12.9, 5.9, -9), P.box(2.6, .06, 16.2, '#6a5a4a', 12.9, 6.0, -9, 0, 0, .0)); for (let z = -16.5; z <= -1.4; z += 3.0) posts.push(P.rbox(.14, 2.9, .14, '#5a4630', 11.75, 4.45, z, 0, .02)); detail(posts, 'prop');
  stairs(12.8, 2.96, '-z', 2.2, 11, 3.0 / 11, .36, { key: 'wood' }); stairs(12.8, -20.96, '+z', 2.2, 11, 3.0 / 11, .36, { key: 'wood' });
  wallGaps(14, -17, 14, -1, [[1.4, 2.6], [5.4, 6.6], [9.4, 10.6], [13.4, 14.6]], { h: 2.8, th: .22, y0: 3.0, key: 'stucco', trim: 'trim', doorH: 2.2, cap: true });
  wall(22, -17, 22, -1, { h: 2.8, th: .25, y0: 3.0, key: 'stucco', trim: 'trim' }); wall(14, -17, 22, -17, { h: 2.8, th: .22, y0: 3.0, key: 'stucco', trim: 'trim' }); wall(14, -1, 22, -1, { h: 2.8, th: .22, y0: 3.0, key: 'stucco', trim: 'trim' });
  for (const z of [-13, -9, -5]) wallGaps(14, z, 22, z, [], { h: 2.8, th: .18, y0: 3.0, key: 'stucco' });
  for (const [z0, z1] of [[-17, -13], [-9, -5]]) slab('roof', 13.9, 22.1, z0, z1, 5.8, 5.98, { ao: 0, aoH: .1 });
  const upperZ = [-15, -11, -7, -3];
  // ================= south wing: ground floor rooms + office =================
  wallGaps(14, 4, 14, 24, [[1.4, 2.6], [5.4, 6.6], [9.4, 10.6], [15, 16.4]], { h: 3.0, th: .22, key: 'stucco', trim: 'trim', doorH: 2.2 });
  wall(22, 4, 22, 24, { h: 3.0, th: .25, key: 'stucco', trim: 'trim' }); wall(14, 4, 22, 4, { h: 3.0, th: .22, key: 'stucco', trim: 'trim' }); wall(14, 24, 22, 24, { h: 3.0, th: .22, key: 'stucco', trim: 'trim' });
  for (const z of [8, 12]) wallGaps(14, z, 22, z, [], { h: 3.0, th: .18, key: 'stucco' }); wallGaps(14, 16, 22, 16, [[3.4, 4.6]], { h: 3.0, th: .18, key: 'stucco' });
  for (const [z0, z1] of [[4, 8], [12, 16], [16, 24]]) slab('roof', 13.9, 22.1, z0, z1, 3.0, 3.18, { ao: 0, aoH: .1 });
  slab('roof', 11.6, 14.1, 4, 24, 3.1, 3.26, { ao: 0, aoH: .1 }); const can = []; for (let z = 4.4; z <= 23.7; z += 3.2) can.push(P.rbox(.16, 3.1, .16, '#5a4630', 11.7, 1.55, z, 0, .02)); detail(can, 'prop');
  for (const [z0, z1] of [[4, 8], [8, 12], [12, 16], [16, 24]]) slab('carpet', 14.1, 21.9, z0 + .1, z1 - .1, .004, .03, { ao: 0, uv: .5 });
  const lowerZ = [6, 10, 14];
  // door leaves (ajar) + window quads + room-number plates
  const doors = []; for (const [zc, y0] of [[-15, 3], [-11, 3], [-7, 3], [-3, 3], [6, 0], [10, 0], [14, 0]]) { const d = P.box(.05, 2.1, .95, '#6e4a2c', 0, 1.05, 0); d.rotateY(.9); d.translate(14.12, y0, zc - .5); doors.push(d); sign(10, 13.88, y0 + 1.3, zc + 1.9, -PI / 2, .9, 1.1); sign(7, 13.88, y0 + 1.5, zc - 1.2, -PI / 2, 1.0, 1.0); }
  detail(doors, 'prop');
  sign(3, 13.88, 1.8, 20.2, -PI / 2, 1.3, .6, true); sign(14, 13.88, 2.2, 17.4, -PI / 2, 1.0, .5); sign(12, 13.88, 1.2, 22.4, -PI / 2, 1.0, 1.0); sign(7, 13.88, 1.5, 22.7, -PI / 2, .8, .8);
  sign(9, 13.7, 4.6, -9, -PI / 2, 4.6, 1.6); sign(2, 13.9, 6.0, 12, -PI / 2, 1.6, 1.6, true);
  // ice alcove between the wings
  place('icemachine', 21.4, 1.5, -PI / 2, {}); place('vending', 15.5, 3.1, PI, { color: '#e53935' }); sign(4, 21.84, 2.1, 1.5, -PI / 2, .7, .5, true); pool(18, 1.5, 3.6, '#bfe8ff');
  // ================= interiors =================
  const room = (zc, y, up) => { const zz = zc; place('bed', 20.8, zz, -PI / 2, { y, force: true, color: pickC() }); place('nightstand', 21.6, zz - 1.45, -PI / 2, { y, force: true }); place('lamp', 21.6, zz - 1.45, 0, { y: y + .56, force: true, col: false, color: '#ffffff' }); place('tv', 14.95, zz + 1.3, PI / 2, { y, force: true }); place('chair', 17.0, zz - 1.2, PI * .75, { y, force: true, free: true }); if (R() > .4) place('suitcase', 16.5, zz + 1.3, .5, { y, force: true, free: true, color: '#7a2a1a' }); decal(D.smear, 18, zz, 2.2, 1, y); };
  const pickC = () => ['#ffffff', '#f2d9c0', '#d8e6d4', '#e8d0e0'][(R() * 4) | 0];
  for (const zc of upperZ) room(zc, 3.0); for (const zc of lowerZ) room(zc, 0);
  // upper-floor lights + room glow
  for (const zc of upperZ) { detail([P.box(.9, .04, .3, '#fff0c8', 18, 5.72, zc)], 'glow'); pool(18, zc, 2.2, '#ffd9a0', 3.0); } for (const zc of lowerZ) { detail([P.box(.9, .04, .3, '#fff0c8', 18, 2.92, zc)], 'glow'); pool(18, zc, 2.2, '#ffd9a0'); }
  // office
  place('desk', 18, 21.4, 0, { force: true, spot: false }); place('vending', 21.2, 17.2, PI, { color: '#fdd835' }); place('plant', 15.2, 23.2, 0, { force: true }); place('plant', 15.2, 16.8, 0, { force: true, color: '#c8e0a0' }); place('trash', 21.3, 23.2, 0, {});
  detail([P.box(.9, .04, .3, '#fff0c8', 18, 2.92, 20)], 'glow'); pool(18, 20, 2.8, '#ffd9a0');
  // ================= pool area =================
  const rim = []; rim.push(P.rbox(13, .4, .6, '#cfc9b8', -18, .2, 3.7, 0, .04), P.rbox(13, .4, .6, '#cfc9b8', -18, .2, 14.3, 0, .04), P.rbox(.6, .4, 11, '#cfc9b8', -24.2, .2, 9, 0, .04), P.rbox(.6, .4, 11, '#cfc9b8', -11.8, .2, 9, 0, .04)); detail(rim, 'prop');
  detail([P.box(11.8, .06, 9.6, '#2c8fa8', -18, .3, 9)], 'water'); addCol(-24.2, -11.8, 3.4, 14.6, .4, 'pool'); sign(5, -9.5, 1.6, 16.5, 0, 1.2, .9);
  const fence = []; for (let x = -28; x <= -8; x += 2) fence.push(P.cyl(.03, .03, 1.5, '#7a7f84', x, .75, 20, 6)); fence.push(P.box(20, .04, .04, '#7a7f84', -18, 1.45, 20), P.box(20, .04, .04, '#7a7f84', -18, .4, 20)); detail(fence, 'metal');
  for (const [x, z, ry] of [[-22, 1.6, 0], [-19.5, 1.6, 0], [-17, 1.6, 0], [-14.5, 1.6, .1], [-22, 16.8, PI], [-19.5, 16.8, PI]]) place('lounger', x, z, ry, { color: ['#ffffff', '#7fd0d8', '#e8c860'][(R() * 3) | 0] });
  place('patiotable', -9.8, 8, 0, { color: '#ffffff' }); place('patiotable', -9.8, 13, 0, { color: '#e87a7a' }); place('patiotable', -25.6, 19.2, 0, { color: '#ffd05a' });
  // pool house
  wallGaps(-27, 21, -19, 21, [[3, 4.4]], { h: 2.9, th: .22, key: 'stucco', trim: 'trim' }); wall(-27, 21, -27, 27.5, { h: 2.9, th: .22, key: 'stucco', trim: 'trim' }); wall(-19, 21, -19, 27.5, { h: 2.9, th: .22, key: 'stucco', trim: 'trim' }); slab('roof', -27.1, -18.9, 21, 25, 2.9, 3.08, { ao: 0, aoH: .1 });
  place('chair', -26.2, 26.6, 0, { force: true }); place('trash', -19.8, 26.8, 0, { force: true }); place('plant', -26.3, 21.9, 0, { force: true }); detail([P.box(.9, .04, .3, '#fff0c8', -23, 2.82, 24)], 'glow'); pool(-23, 24, 2.8, '#ffd9a0');
  // ================= lot: cars, lamps, sign, back lot =================
  place('car', -3, 14, PI / 2, { color: '#8a9bb0', force: true }); place('car', 2.6, 14, PI / 2, { color: '#a1472f', force: true }); place('car', 7.0, 24, PI / 2, { color: '#d8d8c8', force: true }); place('car', -5.5, 24, PI / 2, { color: '#4a5a4a', force: true });
  place('pylon', 8.5, 4.5, 0, { force: true }); sign(1, 8.5, 6.7, 4.7, 0, 2.5, 1.0, true); sign(1, 8.5, 6.7, 4.3, PI, 2.5, 1.0, true); sign(2, 8.5, 7.7, 4.7, 0, 2.1, .9, true); sign(2, 8.5, 7.7, 4.3, PI, 2.1, .9, true); pool(8.5, 6, 4.2, '#ff8ad0'); pool(8.5, 8, 3.6, '#ff6a5a');
  for (const [x, z, ry] of [[-6, 4, 0], [8, 19, 0], [-12, -10, 0], [20, -22, PI]]) { place('streetlamp', x, z, ry, { force: true }); pool(x + .85 * Math.cos(ry), z, 4.2, '#ffe2b0'); }
  place('dumpster', 26, -4, -PI / 2, { color: '#2e8b4a' }); place('dumpster', 26, 8, -PI / 2, { color: '#1e88e5' }); place('dumpster', 25.8, 20, -PI / 2, { color: '#7a7a7a' });
  for (const [c, x, z, s, r] of [[D.oil, -3, 14.5, 2.4, 0], [D.oil, 7, 24.5, 2.2, 1], [D.puddle, 4, 8, 3.4, 0], [D.puddle, -4, -8, 3.0, 1], [D.crack, 0, 0, 3, 1], [D.crack, -10, 24, 3, 2], [D.manhole, 6, -6, 1.3, 0], [D.drain, 2, 19, 1.1, 0], [D.leaves, 16, -20, 2.5, 1], [D.leaves, 26, 15, 2.5, 0], [D.litter, -5, 6, 1.6, 0], [D.boots, 12.8, -8, 1.6, PI / 2], [D.boots, 12.8, 8, 1.6, PI / 2], [D.arrow, -2, 6, 1.6, PI], [D.burn, 24, 2, 2.4, 0], [D.rust, 26, -12, 2.2, 0]]) decal(c, x, z, s, r);
  wallDecal(D.tagA, -H + .02, 1.8, 8, PI / 2, 2.4); wallDecal(D.tagB, H - .02, 1.6, -22, -PI / 2, 2.2); wallDecal(D.holes, 14, 1.8, H - .02, PI, 1.6); wallDecal(D.tagB, -10, 1.6, -H + .02, 0, 2.2); wallDecal(D.rust, 18.01, 2.2, 3.8, PI, 2.4);
  // ================= scatter =================
  const spawnsL = [[18, -11], [18, -3], [18, 10], [-6, 8], [-4, -10], [-20, 18], [-22, 24], [-17, -4], [-2, 20], [24, 14], [24, -16], [12.8, -8]]; K.spawns(spawnsL);
  scatter('trash', N(6), ['#4c9a63', '#4a6a8a', '#9a9a9a'], { area: [-27, 27, -27, 27] }); scatter('cone', N(10), undefined, { area: [-26, 10, -14, 27] }); scatter('tires', N(5), undefined, { area: [22, 27, -26, 27] }); scatter('suitcase', N(5), ['#8b2d2d', '#2f4f6f', '#5d6534'], { area: [-27, 27, -27, 27] });
  scatter('chair', N(5), ['#ffffff', '#7fd0d8', '#e8c860'], { area: [-27, -8, 0, 21] }); scatter('plant', N(4), ['#ffffff', '#c8e0a0'], { area: [-27, 27, -27, 27] }); scatter('lamp', N(2), undefined, { area: [-26, 10, -14, 27] }); scatter('vending', N(1), ['#ffffff', '#ffd0d0'], { area: [-26, 10, -14, 27] }); scatter('nightstand', N(2), undefined, { area: [22, 27, -26, 27] }); scatter('tv', N(2), undefined, { area: [22, 27, -26, 27] });
  scatter('icemachine', N(1), undefined, { area: [-26, 10, -14, 0] }); scatter('bed', N(1), undefined, { area: [22.4, 27, -26, 27] }); scatter('dumpster', N(1), ['#7a2a1a'], { area: [22.4, 27, -26, 27] }); scatter('lounger', N(1), undefined, { area: [-27, -8, 0, 21] }); scatter('patiotable', N(1), undefined, { area: [-27, -8, 0, 21] });
  return { spawns: spawnsL };
}
export function buildRoadsideMotelArena(scene, opts = {}) { return createStage(scene, opts, CFG, layout); }
export function makeRoadsideMotelProps(quality) { return makeStageProps(KINDS, quality, CFG.textures.grime.draw); }
