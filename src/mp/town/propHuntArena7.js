// Prop Hunt stage 7: "Fort Ashgrove" - an abandoned forward operating base (Call-of-Duty-style Prop Hunt map). Lone Keem Studios.
// 56 x 56 m: open-roof hangar with a steel catwalk + jeep, sandbag fighting positions, HESCO line, canvas tents under camo nets, a radio room,
// a two-storey timber watchtower and a motor pool. Same API as buildPropHuntArena (see propHuntArenaKit2.createStage).
import { createStage, KIT_KINDS, P, drawConcrete, drawCorrugated, drawGrime, drawPlate, drawAtlas, decalCells, signCell, text, poly, registerArenaColliders, makeStageProps } from './propHuntArenaKit2.js';
export { registerArenaColliders };
const PI = Math.PI;
const OL = '#5d6534', OD = '#454b27', TAN = '#a8956a';

export const KINDS = {
  crate: KIT_KINDS.crate,
  barrel: KIT_KINDS.barrel,
  tires: KIT_KINDS.tires,
  cone: KIT_KINDS.cone,
  ammobox: { f: [1.0, .5, .45], climb: true, geo: () => { const p = [P.rbox(.96, .38, .46, OL, 0, .23, 0, 0, .03), P.rbox(.98, .07, .48, OD, 0, .43, 0, 0, .02)]; for (const s of [-1, 1]) p.push(P.box(.06, .3, .47, OD, s * .32, .23, 0), P.tor(.07, .012, '#2b2b2b', s * .5, .3, 0, 0, PI / 2, 8, PI)); p.push(P.box(.22, .06, .01, '#e2d38a', -.12, .26, .236), P.box(.12, .03, .01, '#e2d38a', .18, .26, .236)); return p; } },
  jerrycan: { f: [.5, .22, .66], climb: false, geo: () => { const p = [P.rbox(.46, .52, .17, '#ffffff', 0, .27, 0, 0, .03)]; for (const s of [-1, 1]) p.push(P.box(.52, .03, .012, '#ffffff', 0, .27, s * .088, 0, 0, s * .8), P.box(.52, .03, .012, '#ffffff', 0, .27, s * .088, 0, 0, -s * .8)); p.push(P.box(.3, .05, .05, '#2a2a2a', -.05, .58, 0), P.box(.04, .08, .05, '#2a2a2a', -.18, .55, 0), P.box(.04, .08, .05, '#2a2a2a', .08, .55, 0), P.cyl(.035, .035, .07, '#3a3a3a', .16, .57, 0, 8)); return p; } },
  sandbags: { f: [1.8, .7, .78], climb: true, ao: .5, geo: () => { const p = []; const C = ['#b09a6c', '#a38e60', '#bba578', '#9c875b']; let i = 0; for (let row = 0; row < 3; row++) { const n = row === 2 ? 2 : 3, off = row % 2 ? .3 : 0; for (let k = 0; k < n; k++) p.push(P.rbox(.62, .24, .4, C[i++ % 4], -.58 + off + k * .58, .12 + row * .23, (row % 2 ? .04 : -.04), (k - 1) * .06, .1)); } p.push(P.rbox(.6, .22, .38, C[1], 0, .12, .2, .1, .1)); return p; } },
  generator: { f: [1.35, .85, 1.0], climb: true, mat: 'metal', geo: () => { const p = [P.rbox(1.1, .62, .66, OL, 0, .48, 0, 0, .05), P.box(.36, .3, .02, '#1d1d1d', -.25, .5, .335), P.cyl(.05, .05, .04, '#c62828', .2, .55, .34, 8, PI / 2), P.cyl(.04, .04, .32, '#2a2a2a', .42, .95, -.18, 8)]; for (const sx of [-1, 1]) { p.push(P.cyl(.025, .025, .95, '#2e2e2e', sx * .62, .4, .38, 6, 0, 0), P.cyl(.025, .025, .95, '#2e2e2e', sx * .62, .4, -.38, 6)); p.push(P.cyl(.025, .025, .78, '#2e2e2e', sx * .62, .87, 0, 6, PI / 2)); p.push(P.cyl(.025, .025, .78, '#2e2e2e', sx * .62, .05, 0, 6, PI / 2)); } p.push(P.cyl(.025, .025, 1.24, '#2e2e2e', 0, .87, .38, 6, 0, PI / 2), P.cyl(.025, .025, 1.24, '#2e2e2e', 0, .87, -.38, 6, 0, PI / 2)); return p; } },
  radio: { f: [.6, .4, .55], climb: false, mat: 'metal', geo: () => [P.rbox(.56, .4, .36, OD, 0, .2, 0, 0, .03), P.box(.5, .26, .02, '#26291c', 0, .22, .185), P.cyl(.03, .03, .03, '#111', -.15, .28, .2, 8, PI / 2), P.cyl(.03, .03, .03, '#111', -.04, .28, .2, 8, PI / 2), P.box(.16, .06, .01, '#1a1a1a', .14, .27, .196), P.cyl(.006, .01, .9, '#1a1a1a', .22, .85, -.1, 5), P.rbox(.12, .2, .07, '#1d1d1d', -.38, .12, .05, 0, .02), P.box(.4, .04, .05, '#2a2a2a', 0, .42, 0)], glow: () => [P.box(.14, .04, .012, '#8dff6a', .14, .27, .203)] },
  footlocker: { f: [.95, .5, .48], climb: true, geo: () => { const p = [P.rbox(.92, .4, .46, '#ffffff', 0, .21, 0, 0, .025), P.rbox(.94, .08, .48, '#ffffff', 0, .43, 0, 0, .02)]; for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(P.box(.07, .48, .07, '#9a9a9a', sx * .44, .24, sz * .21)); p.push(P.box(.1, .1, .02, '#b8b8b8', 0, .36, .24), P.box(.3, .05, .02, '#d9cf9a', -.22, .2, .235)); return p; } },
  // ---- decor only (not disguisable, still solid) ----
  jeep: { decor: true, f: [1.95, 3.9, 1.95], climb: false, mat: 'metal', geo: () => { const p = [P.rbox(1.8, .55, 3.6, OL, 0, .78, 0, 0, .08), P.rbox(1.7, .3, 1.3, OL, 0, 1.12, 1.1, 0, .06, -.06), P.rbox(1.82, .1, 1.0, OD, 0, .6, 1.7, 0, .03), P.box(1.5, .2, .06, '#1e1e1e', 0, .95, 1.81)];
    for (const sx of [-1, 1]) { p.push(P.cyl(.09, .09, .05, '#f4e9c0', sx * .6, 1.0, 1.82, 10, PI / 2), P.rbox(.32, .14, .9, OD, sx * .88, .95, 1.25, 0, .04), P.rbox(.32, .14, .9, OD, sx * .88, .95, -1.25, 0, .04)); for (const sz of [-1.15, 1.25]) { p.push(P.tor(.3, .13, '#151515', sx * .85, .42, sz, 0, PI / 2, 16), P.cyl(.2, .2, .22, '#3d4024', sx * .85, .42, sz, 10, 0, PI / 2)); } }
    p.push(P.box(1.6, .7, .04, OD, 0, 1.6, .38, 0, -.15), P.box(1.5, .6, .02, '#3c4a50', 0, 1.6, .4, 0, -.15)); for (const sx of [-.72, .72]) p.push(P.cyl(.03, .03, 1.2, '#2a2a2a', sx, 1.6, -.6, 6), P.cyl(.03, .03, 1.1, '#2a2a2a', sx, 2.2, -1.1, 6, PI / 2)); p.push(P.cyl(.03, .03, 1.44, '#2a2a2a', 0, 2.2, -.6, 6, 0, PI / 2));
    for (const sx of [-.42, .42]) p.push(P.rbox(.5, .14, .5, '#3b3221', sx, 1.12, -.15, 0, .05), P.rbox(.5, .5, .12, '#3b3221', sx, 1.38, -.42, 0, .05)); p.push(P.rbox(1.6, .14, .7, '#3b3221', 0, 1.12, -1.15, 0, .05), P.tor(.3, .12, '#151515', 0, 1.0, -1.87, 0, 0, 14), P.box(.3, .25, .06, '#7a1414', .6, .95, -1.81)); return p; } },
  tent: { decor: true, f: [4.4, 6.2, 2.9], climb: false, ao: .3, aoH: 1.2, geo: () => { const C = '#6b6a4a', p = [P.prism([[-2.15, 0], [2.15, 0], [2.15, 1.45], [0, 2.8], [-2.15, 1.45]], 6, C, 0, 0, 0)]; p.push(P.prism([[-.8, 0], [.8, 0], [.8, 1.7], [0, 2.1], [-.8, 1.7]], .05, '#2a2a20', 0, 0, 3.02)); for (const z of [-3, 0, 3]) p.push(P.cyl(.04, .04, 2.95, '#3a3a2a', 0, 1.47, z, 6)); for (let i = 0; i < 6; i++) p.push(P.box(4.36, .05, .04, '#55553c', 0, 1.45, -2.5 + i, 0)); for (const sx of [-1, 1]) for (const z of [-2.6, 0, 2.6]) p.push(P.cyl(.008, .008, 1.4, '#c9b88a', sx * 2.55, .72, z, 4, 0, sx * .45)); return p; } },
  hesco: { decor: true, f: [1.15, 1.15, 1.3], climb: false, ao: .45, geo: () => { const p = [P.rbox(1.06, 1.24, 1.06, '#b39c6e', 0, .62, 0, 0, .06)]; for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) { p.push(P.box(.015, 1.3, .015, '#7a7a72', i * .25, .65, s * .54), P.box(.015, 1.3, .015, '#7a7a72', s * .54, .65, i * .25)); } for (const y of [.05, .45, .85, 1.26]) { p.push(P.box(1.1, .015, .015, '#7a7a72', 0, y, .54), P.box(1.1, .015, .015, '#7a7a72', 0, y, -.54), P.box(.015, .015, 1.1, '#7a7a72', .54, y, 0), P.box(.015, .015, 1.1, '#7a7a72', -.54, y, 0)); } p.push(P.box(1.12, .06, 1.12, '#5e5a4c', 0, 1.27, 0)); return p; } },
  workbench: { decor: true, f: [2.1, .85, 1.75], climb: false, geo: () => { const W = '#7a5a36', M = '#41464b', p = [P.rbox(2.0, .08, .8, W, 0, .9, 0, 0, .02), P.rbox(1.9, .04, .7, W, 0, .3, 0, 0, .01), P.box(2.0, .9, .04, '#8a8070', 0, 1.4, -.38)]; for (const sx of [-.95, .95]) for (const sz of [-.35, .35]) p.push(P.box(.07, .9, .07, M, sx, .45, sz)); p.push(P.rbox(.2, .14, .18, '#244a8a', .7, 1.01, .2, 0, .02), P.rbox(.5, .22, .26, '#b71c1c', -.5, 1.05, .05, 0, .03), P.cyl(.02, .02, .3, '#555', 0, 1.6, -.34, 6, 0, PI / 2), P.box(.06, .3, .02, '#999', -.3, 1.5, -.35), P.box(.25, .04, .02, '#999', .3, 1.62, -.35), P.cyl(.05, .05, .3, '#b0b0b0', .1, 1.0, .1, 8, 0, PI / 2)); return p; } },
  locker: { decor: true, f: [.92, .52, 1.9], climb: false, mat: 'metal', geo: () => { const p = [P.rbox(.9, 1.86, .5, '#5f6b55', 0, .95, 0, 0, .02), P.box(.012, 1.7, .01, '#2a2a2a', 0, .96, .252)]; for (const sx of [-.22, .22]) { for (let i = 0; i < 5; i++) p.push(P.box(.28, .02, .01, '#2e3329', sx, 1.65 - i * .05, .253)); p.push(P.box(.03, .14, .03, '#c0c0c0', sx + (sx > 0 ? -.17 : .17), 1.0, .26)); } p.push(P.box(.92, .06, .52, '#3c4436', 0, .03, 0)); return p; } },
  maptable: { decor: true, f: [2.1, 1.3, .95], climb: true, geo: () => { const p = [P.rbox(2.0, .07, 1.2, '#6b5536', 0, .88, 0, 0, .02), P.box(1.8, .01, 1.0, '#c9c3a6', 0, .92, 0)]; for (const sx of [-.9, .9]) for (const sz of [-.5, .5]) p.push(P.box(.08, .85, .08, '#4a3b26', sx, .43, sz)); p.push(P.box(.5, .01, .3, '#5a7a4a', -.4, .93, .1), P.box(.3, .01, .4, '#8a6a3a', .3, .93, -.2), P.cyl(.04, .04, .1, '#e0c040', .1, .97, .2, 8), P.box(.25, .02, .03, '#202020', -.6, .94, -.3, .5)); return p; } },
  radiodesk: { decor: true, f: [2.3, .85, 1.5], climb: false, mat: 'metal', geo: () => { const p = [P.rbox(2.2, .06, .8, '#54594f', 0, .78, 0, 0, .02)]; for (const sx of [-1.05, 1.05]) p.push(P.box(.06, .78, .76, '#3c4038', sx, .39, 0)); for (let i = 0; i < 3; i++) p.push(P.rbox(.62, .3, .45, OD, -.7 + i * .7, .97, -.12, 0, .03), P.rbox(.6, .26, .42, '#3b3f2c', -.7 + i * .7, 1.26, -.14, 0, .03)); p.push(P.cyl(.008, .012, 1.2, '#1a1a1a', .8, 2.0, -.25, 5), P.rbox(.3, .05, .18, '#222', -.2, .83, .25, 0, .02), P.cap(.05, .08, '#111', .3, .86, .25, 0, PI / 2)); return p; },
    glow: () => { const p = []; for (let i = 0; i < 3; i++) p.push(P.box(.4, .12, .01, i === 1 ? '#ffb24a' : '#8dff6a', -.7 + i * .7, .99, .108), P.box(.3, .08, .01, '#8dff6a', -.7 + i * .7, 1.28, .072)); return p; } },
  flood: { decor: true, f: [.95, .95, 2.7], climb: false, mat: 'metal', geo: () => { const p = [P.cyl(.03, .03, 2.2, '#2a2a2a', 0, 1.15, 0, 6)]; for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; p.push(P.cyl(.02, .02, 1.25, '#2a2a2a', Math.cos(a) * .3, .55, Math.sin(a) * .3, 5, Math.sin(a) * .5, -Math.cos(a) * .5)); } p.push(P.rbox(.7, .45, .28, '#3a3a3a', 0, 2.45, 0, 0, .05), P.box(.8, .05, .05, '#2a2a2a', 0, 2.2, 0)); return p; }, glow: () => [P.box(.6, .36, .02, '#fff6d8', 0, 2.45, .145)] },
};
export const STAGE_INFO = { id: 'military', name: 'Fort Ashgrove', description: 'Abandoned forward operating base: open-roof hangar with a catwalk, sandbag nests, tents, a radio room and a two-storey watchtower.', disguises: Object.keys(KINDS).filter(k => !KINDS[k].decor) };

const signs = [
  signCell(['HUNTERS'], '#2a0d0d', '#ff4a3a', { glow: true, px: .3 }), signCell(['HANGAR', '3'], '#5d6534', '#f1e6c0', { border: '#f1e6c0' }), signCell(['RADIO', 'ROOM'], '#3a3d33', '#f1e6c0', { border: '#c9a227' }), (x, r, S) => { x.fillStyle = '#e8b81e'; x.fillRect(0, 0, S, S); x.fillStyle = '#111'; x.fillRect(0, S * .28, S, S * .44); text(x, 'RESTRICTED', S / 2, S * .42, S * .15, '#e8b81e'); text(x, 'AREA', S / 2, S * .6, S * .15, '#e8b81e'); },
  signCell(['FORT', 'ASHGROVE'], '#2f3a22', '#e8ddb0', { border: '#e8ddb0', sub: 'LONE KEEM STUDIOS' }), signCell(['NO', 'SMOKING'], '#f2f2f2', '#b71c1c', { border: '#b71c1c' }), signCell(['AMMO'], '#5d6534', '#ffe08a', { px: .32 }), signCell(['TOWER', '2'], '#3a3d33', '#f1e6c0'),
  (x, r, S) => { x.fillStyle = '#ffcf7a'; x.fillRect(0, 0, S, S); x.fillStyle = 'rgba(80,40,0,.35)'; x.fillRect(S * .48, 0, S * .04, S); x.fillRect(0, S * .48, S, S * .04); },
  (x, r, S) => { x.fillStyle = '#cfc8a8'; x.fillRect(0, 0, S, S); x.strokeStyle = '#6a7a5a'; x.lineWidth = 2; for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(0, S * (.1 + i * .11)); x.bezierCurveTo(S * .3, S * (.05 + i * .12), S * .6, S * (.2 + i * .1), S, S * (.1 + i * .11)); x.stroke(); } x.fillStyle = '#b71c1c'; poly(x, [[S * .3, S * .3], [S * .4, S * .25], [S * .38, S * .38]], '#b71c1c'); x.fillStyle = '#1e4fa0'; x.fillRect(S * .6, S * .6, S * .12, S * .08); },
  signCell(['MOTOR', 'POOL'], '#3a3d33', '#f1e6c0', { border: '#f1e6c0' }), (x, r, S) => { x.fillStyle = '#5d6534'; x.fillRect(0, 0, S, S); poly(x, Array.from({ length: 10 }, (_, i) => { const a = -PI / 2 + i * PI / 5, rr = i % 2 ? S * .16 : S * .38; return [S / 2 + Math.cos(a) * rr, S / 2 + Math.sin(a) * rr]; }), '#e8ddb0'); },
  (x, r, S) => { x.fillStyle = '#e8b81e'; x.fillRect(0, 0, S, S); poly(x, [[S / 2, S * .12], [S * .9, S * .82], [S * .1, S * .82]], '#111'); poly(x, [[S / 2, S * .25], [S * .8, S * .76], [S * .2, S * .76]], '#e8b81e'); poly(x, [[S * .55, S * .32], [S * .4, S * .55], [S * .52, S * .55], [S * .44, S * .72], [S * .62, S * .48], [S * .5, S * .48]], '#111'); text(x, 'HIGH VOLTAGE', S / 2, S * .92, S * .09, '#111'); },
  signCell(['MESS', 'HALL'], '#3a3d33', '#f1e6c0'), signCell(['EXIT'], '#0d3a1a', '#5dff8a', { glow: true, px: .3 }), signCell(['GATE', 'A'], '#e8b81e', '#111', { border: '#111' }),
];
const CFG = {
  info: STAGE_INFO, half: 28, height: 9, seed: 7007, ground: '#2d2b25', kinds: KINDS,
  textures: {
    floor: { hero: true, draw: drawConcrete({ base: '#66635a', seams: true, cracks: 4, streaks: 4 }) },
    wall: { hero: true, draw: drawConcrete({ base: '#8f8a7c', ties: true, seams: true }) },
    corr: { hero: true, draw: drawCorrugated({ base: '#5f6748' }) },
    plate: { draw: drawPlate({ base: '#8a8e90' }) }, trim: { draw: drawConcrete({ base: '#55524a', cracks: 3 }) },
    grime: { hero: true, draw: drawGrime({ base: '#eceadf' }) }, decals: { hero: true, draw: drawAtlas(decalCells) }, signs: { hero: true, draw: drawAtlas(signs) },
  },
  surfaces: { floor: { uv: .125, rough: .93 }, wall: { uv: .2 }, corr: { uv: .25, rough: .6, metal: .45 }, plate: { uv: .5, rough: .55, metal: .4, glow: .2 }, trim: { uv: .4 }, paint: { rough: .7 }, deck: { uv: .5, rough: .55, metal: .5 }, step: { uv: .5, rough: .55, metal: .5 } },
  cage: { wallKey: 'wall', trimKey: 'trim', signCell: 0 },
};
CFG.textures.deck = CFG.textures.plate; CFG.textures.step = CFG.textures.plate; // same canvas drawn again would waste memory: alias below
delete CFG.textures.deck; delete CFG.textures.step;

function layout(K) {
  const { slab, wall, wallGaps, deck, stairs, place, scatter, decal, wallDecal, sign, pool, detail, D, R, N, HALF } = K;
  const H = HALF;
  slab('floor', -H, H, -H, H, -.05, .004, { ao: 0 });
  for (const [x0, x1, z0, z1] of [[-H - .5, H + .5, -H - .5, -H], [-H - .5, H + .5, H, H + .5], [-H - .5, -H, -H, H], [H, H + .5, -H, H]]) { slab('wall', x0, x1, z0, z1, 0, 5, { aoH: 1.6 }); K.addCol(x0, x1, z0, z1, 5, 'fence'); }
  // perimeter T-wall ribs + wall lamps
  const ribs = []; for (let t = -H + 2; t <= H - 2; t += 4) { ribs.push(P.rbox(.6, 5.3, .4, '#8a8578', t, 2.65, -H + .2, 0, .06), P.rbox(.6, 5.3, .4, '#8a8578', t, 2.65, H - .2, 0, .06), P.rbox(.4, 5.3, .6, '#8a8578', -H + .2, 2.65, t, 0, .06), P.rbox(.4, 5.3, .6, '#8a8578', H - .2, 2.65, t, 0, .06)); }
  detail(ribs, 'prop');
  const lamps = []; for (const [x, z, ry] of [[-14, -H + .45, 0], [14, -H + .45, 0], [0, H - .45, PI], [-12, H - .45, PI], [H - .45, -14, -PI / 2], [H - .45, 2, -PI / 2], [H - .45, 14, -PI / 2], [-H + .45, -14, PI / 2]]) { const dx = Math.sin(ry) * .2, dz = Math.cos(ry) * .2; lamps.push(P.rbox(.5, .22, .3, '#2a2a2a', x, 4.3, z, ry, .04)); detail([P.box(.42, .06, .2, '#fff3c8', x + dx * .4, 4.17, z + dz * .4, ry)], 'glow'); pool(x + dx * 12, z + dz * 12, 4.2, '#ffd9a0'); }
  detail(lamps, 'metal');
  K.cage();
  sign(4, 0, 4.2, -H + .52, 0, 3.4, 3.4); sign(3, -9, 2.2, -H + .52, 0, 1.4, 1.4); sign(3, 9, 2.2, -H + .52, 0, 1.4, 1.4);

  // ---------------- hangar (x -28..-8, z -4..20): corrugated walls, open roof truss skeleton, catwalk on the west wall ----------------
  wall(-H, -4, -8, -4, { h: 7, th: .35, key: 'corr', trim: 'trim' }); wall(-H, 20, -8, 20, { h: 7, th: .35, key: 'corr', trim: 'trim' });
  wall(-8, -4.17, -8, -1, { h: 7, th: .5, key: 'corr', trim: 'trim' }); wall(-8, 17, -8, 20.17, { h: 7, th: .5, key: 'corr', trim: 'trim' });
  const tr = []; for (const x of [-26, -21.5, -17, -12.5, -8.3]) { const span = 24.4, z0 = -4.2, apex = 1.6; const half = span / 2, sl = Math.hypot(half, apex), a = Math.atan2(apex, half);
    tr.push(P.box(.22, .3, span, '#4a4f45', x, 7.0, z0 + half)); for (const s of [-1, 1]) { const g = P.box(.22, .28, sl, '#4a4f45', 0, 0, 0); g.rotateX(s * a); g.translate(x, 7 + apex / 2, z0 + half - s * half / 2); tr.push(g); }
    for (let i = 1; i < 8; i++) { const zz = z0 + i * span / 8, hh = apex * (1 - Math.abs(i - 4) / 4); if (hh > .1) tr.push(P.box(.08, hh, .08, '#4a4f45', x, 7 + hh / 2, zz)); } }
  for (const zz of [-4, 2, 8, 14, 20]) { const y = 7 + 1.6 * (1 - Math.abs(zz - 8) / 12.2) + .2; tr.push(P.box(19.8, .16, .16, '#3e423a', -18, y, zz)); }
  // a few surviving roof sheets near the walls
  for (const [z, s] of [[-2.6, 1], [18.6, -1]]) { const g = P.box(19.6, .05, 2.8, '#5a6146', 0, 0, 0); g.rotateX(s * .13); g.translate(-18, 7.35, z); tr.push(g); }
  detail(tr, 'metal');
  for (const x of [-21.5, -12.5]) for (const z of [2, 14]) { detail([P.cyl(.01, .01, 1.2, '#222', x, 6.4, z, 4), P.lathe([[.05, 5.8], [.38, 5.55], [.36, 5.53], [.04, 5.78]], '#3b3f36', x, 0, z, 14)], 'metal'); detail([P.cyl(.3, .3, .02, '#fff2c4', x, 5.55, z, 12)], 'glow'); pool(x, z, 3.6, '#ffe2b0'); }
  deck(-H, -24.4, -2, 18, 2.6, { key: 'plate', fill: 'corr', rails: ['e', 'n', 's'], railGaps: { e: [[.3, 1.7], [18.3, 19.7]] }, edge: 'trim' });
  stairs(-20.7, -.9, '-x', 1.3, 9, 2.6 / 9, .41, { key: 'plate' }); stairs(-20.7, 16.9, '-x', 1.3, 9, 2.6 / 9, .41, { key: 'plate' });
  sign(1, -9.0, 6.0, -1.5, PI / 2, 2.2, 2.2); sign(6, -24.38, 1.4, 8, PI / 2, 1.2, 1.2); sign(5, -24.38, 1.4, 3, PI / 2, 1.1, 1.1); sign(6, -24.38, 1.4, 13, PI / 2, 1.2, 1.2);
  place('jeep', -15, 7, PI / 2 + .0, { force: true }); place('workbench', -14, -3.0, 0, { force: true }); place('workbench', -20, 19.0, PI, { force: true }); place('generator', -10.5, -2.6, 0, { color: '#ffffff' }); place('flood', -10, 12, 0, { force: true });
  for (const [x, z] of [[-18.5, 1.5], [-11.5, 17.5], [-22, 11.5]]) { place('crate', x, z, 0, { color: '#8a8f5a', sc: 1.1 }); place('crate', x + .1, z, 0, { y: 1.1, color: '#a07a4c', col: false }); }
  for (const [x, z, c] of [[-18, 13.5, '#4b5320'], [-17.3, 14.2, '#4b5320'], [-18.6, 14.4, '#7a2a1a'], [-12, 2, '#2f4f6f'], [-11.3, 2.5, '#c9a227']]) place('barrel', x, z, 0, { color: c });
  for (const [x, z] of [[-26.5, -1.2], [-26.5, 4], [-26.5, 10], [-26.5, 15.5]]) place('ammobox', x, z, PI / 2, { color: '#ffffff' });
  place('footlocker', -25.8, 7, PI / 2, { color: '#5d6534' }); place('radio', -26.6, 12.5, PI / 2, {}); place('jerrycan', -25.8, 1.5, PI / 2, { color: '#5d6534' }); place('jerrycan', -26.6, 6.5, PI / 2, { color: '#7a1a12' });
  for (const [c, x, z, s, r] of [[D.oil, -15, 7, 3.2, .5], [D.oil, -11, -1, 1.6, 2], [D.puddle, -19, 9, 2.4, 1], [D.chevron, -9.5, 8, 2.2, PI / 2], [D.boots, -13, 12, 1.6, .3], [D.crack, -22, 4, 2.6, 1]]) decal(c, x, z, s, r);

  // ---------------- radio room (x 12..24, z -16..-6) ----------------
  wallGaps(12, -16, 24, -16, [], { h: 3.4, key: 'wall', trim: 'trim' }); wallGaps(12, -6, 24, -6, [[5, 6.6]], { h: 3.4, key: 'wall', trim: 'trim' });
  wallGaps(12, -16, 12, -6, [[2.5, 4.1], [7, 8.2]], { h: 3.4, key: 'wall', trim: 'trim', doorH: 2.3 }); wallGaps(24, -16, 24, -6, [], { h: 3.4, key: 'wall', trim: 'trim' });
  sign(2, 17.8, 2.9, -5.83, 0, 1.3, 1.3); sign(8, 11.84, 1.6, -8.4, -PI / 2, 1.0, .9); sign(13, 12.4, 2.9, -15.83, 0, .9, .9);
  place('radiodesk', 22.9, -11, -PI / 2, { force: true }); place('maptable', 17, -11, 0, { force: true }); place('locker', 13, -15.4, 0, { force: true }); place('locker', 14, -15.4, 0, { force: true });
  place('radio', 17.5, -11.2, 0, { y: .95, force: true, color: '#ffffff' }); place('footlocker', 20, -15.3, 0, { color: '#4b5320' }); place('jerrycan', 23.3, -6.6, 0, { color: '#5d6534' }); place('ammobox', 13, -7, 0, {});
  detail([P.cyl(.05, .08, 10, '#3a3a3a', 25.8, 5, -4.2, 6), P.box(.8, .05, .05, '#3a3a3a', 25.8, 9, -4.2), P.box(.05, .05, .8, '#3a3a3a', 25.8, 7.5, -4.2), P.cyl(.01, .01, 8, '#222', 25.0, 4.5, -4.2, 4, 0, .1)], 'metal');
  detail([P.cyl(.1, .1, .1, '#ff2a2a', 25.8, 10.05, -4.2, 6)], 'glow'); pool(18, -11, 3.2, '#9dffb0'); decal(D.holes, 12.17, -10, 1.0, 0);
  wallDecal(D.holes, 12.18, 1.6, -13.5, -PI / 2, 1.2); wallDecal(D.tagA, 24 - .16, 1.4, -9, -PI / 2, 1.6);

  // ---------------- watchtower (deck x 18..23, z 18..23 @ 3.0 m) ----------------
  deck(18, 23, 18, 23, 3.0, { key: 'plate', posts: false, rails: ['n', 'e', 's', 'w'], railGaps: { w: [[.6, 1.9]] }, edge: 'trim' });
  stairs(14.5, 19.25, '+x', 1.15, 11, 3.0 / 11, .32, { key: 'plate' });
  const tw = []; for (const [x, z] of [[18.2, 18.2], [22.8, 18.2], [18.2, 22.8], [22.8, 22.8]]) tw.push(P.rbox(.28, 5.8, .28, '#5a4630', x, 2.9, z, 0, .04)); for (const z of [18.2, 22.8]) { const g = P.box(5.4, .12, .12, '#5a4630', 0, 0, 0); g.rotateZ(.55); g.translate(20.5, 1.45, z); tw.push(g); const g2 = P.box(5.4, .12, .12, '#5a4630', 0, 0, 0); g2.rotateZ(-.55); g2.translate(20.5, 1.45, z); tw.push(g2); }
  for (const x of [18.2, 22.8]) { const g = P.box(.12, .12, 5.4, '#5a4630', 0, 0, 0); g.rotateX(.55); g.translate(x, 1.45, 20.5); tw.push(g); }
  tw.push(P.prism([[-3, 0], [3, 0], [0, 1.0]], 6, '#4a4f3a', 20.5, 5.8, 20.5));
  detail(tw, 'prop'); sign(7, 17.95, 1.6, 21, -PI / 2, 1.0, 1.0); detail([P.box(.5, .3, .2, '#2a2a2a', 20.5, 5.6, 20.5)], 'metal'); detail([P.box(.4, .04, .16, '#fff3c8', 20.5, 5.44, 20.5)], 'glow'); pool(20.5, 20.5, 3.4, '#ffd9a0', 3.0);
  place('sandbags', 20.5, 22.4, 0, { color: '#ffffff' }); place('sandbags', 22.4, 20.3, PI / 2, { color: '#ffffff' }); place('ammobox', 19.0, 22.5, 0, {}); place('radio', 22.4, 18.6, PI, {});

  // ---------------- tents + camo net (east) ----------------
  place('tent', 18.4, 8, 0, { force: true }); place('tent', 24.6, 8, 0, { force: true });
  const net = []; for (const [x, z] of [[4, 12], [12, 12], [4, 20], [12, 20]]) net.push(P.cyl(.05, .05, 3.1, '#3a3528', x, 1.55, z, 6)); net.push(P.box(8.6, .04, 8.6, '#4c5530', 8, 3.1, 16)); for (let i = 0; i < 10; i++) net.push(P.box(1.4, .03, 1.2, R() > .5 ? '#3d4426' : '#5e6338', 4.5 + R() * 7, 3.06, 12.5 + R() * 7, R() * 3));
  detail(net, 'prop'); pool(8, 16, 4.5, '#ffe2b0'); detail([P.cyl(.01, .01, .6, '#222', 8, 2.8, 16, 4), P.lathe([[.04, 2.5], [.25, 2.35], [.03, 2.48]], '#333', 8, 0, 16, 10)], 'metal'); detail([P.cyl(.2, .2, .02, '#fff2c4', 8, 2.36, 16, 10)], 'glow');
  place('maptable', 8, 16, 0, { force: true }); place('footlocker', 5, 13.2, 0, { color: '#5d6534' }); place('ammobox', 11, 19, PI / 2, {}); place('radio', 8.3, 16.2, 0, { y: .95, force: true });

  // ---------------- courtyard: sandbag nests + HESCO line ----------------
  const nest = (cx, cz) => { place('sandbags', cx, cz - 1.6, 0, { color: '#ffffff' }); place('sandbags', cx - 1.55, cz, PI / 2, { color: '#ffffff' }); place('sandbags', cx + 1.55, cz, PI / 2, { color: '#ffffff' }); place('ammobox', cx, cz + .2, 0, {}); };
  nest(-1, 2); nest(4, -10); nest(-3, 13);
  for (const x of [1, 2.15, 3.3, 6.8, 7.95, 9.1, 10.25]) place('hesco', x, 6, 0, { force: true });
  for (const z of [-14, -12.85, -11.7]) place('hesco', -6.5, z, 0, { force: true });
  place('flood', 6, 1, PI, { force: true }); pool(6, 3, 3.6, '#fff0cc'); pool(-10, 14, 3.6, '#fff0cc');

  // ---------------- motor pool (south) ----------------
  slab('paint', -6, 14, 25.5, 25.62, .004, .012, { color: '#c9a227', ao: 0 }); for (let x = -6; x <= 14; x += 5) slab('paint', x - .06, x + .06, 21, 27.5, .004, .012, { color: '#c9a227', ao: 0 });
  sign(10, 4, 3.2, H - .52, PI, 1.8, 1.8); place('jeep', -3.5, 24.5, 0, { force: true }); place('jeep', 6.5, 24.5, PI, { force: true }); place('generator', 11.5, 26.8, 0, { color: '#ffffff' }); place('tires', 1.5, 26.8, 0, {}); place('tires', 12.5, 22.5, 0, {});
  for (const [c, x, z, s, r] of [[D.oil, -3.5, 24, 2.6, 0], [D.oil, 6.5, 25, 2.2, 1], [D.burn, 0, -2, 3.4, 0], [D.crack, 10, -18, 3, 2], [D.manhole, -4, -16, 1.2, 0], [D.drain, 2, 10, 1.1, 0], [D.leaves, -12, 23, 2.5, 1], [D.leaves, 26, -20, 2.5, 2], [D.puddle, 3, 18, 2.6, 0], [D.arrow, 0, -17, 1.6, 0], [D.chevron, 14, 2, 2, 0], [D.litter, -5, -6, 1.5, 0]]) decal(c, x, z, s, r);
  wallDecal(D.tagA, -H + .02, 2.0, 24, PI / 2, 2.4); wallDecal(D.tagB, H - .02, 2.0, -20, -PI / 2, 2.2); wallDecal(D.holes, 9, 1.8, -H + .02, 0, 1.4); sign(15, 24, 2.4, -H + .52, 0, 1.4, 1.4);

  // ---------------- scatter (hiders' bread and butter) ----------------
  const spawnsL = [[-20, -14], [-12, -16], [10, -20], [24, -22], [-16, 2], [-2, 8], [8, -2], [26, 2], [-22, 24], [-10, 24], [14, 14], [2, 20]]; K.spawns(spawnsL);
  scatter('barrel', N(13), ['#4b5320', '#4b5320', '#2f4f6f', '#7a2a1a', '#c9a227', '#5a5a5a']); scatter('crate', N(11), ['#8a8f5a', '#a07a4c', '#7d8450', '#9c8a62']); scatter('ammobox', N(9)); scatter('jerrycan', N(10), ['#5d6534', '#5d6534', '#7a1a12', '#c9a227']);
  scatter('tires', N(6)); scatter('cone', N(10)); scatter('footlocker', N(6), ['#5d6534', '#4b5320', '#2f3a4a']); scatter('sandbags', N(5), ['#ffffff']); scatter('generator', N(2), ['#ffffff']); scatter('radio', N(3));
  return { spawns: spawnsL };
}

/** Build the military base stage. Same API as buildPropHuntArena(scene, { origin, quality }). */
export function buildMilitaryBaseArena(scene, opts = {}) { return createStage(scene, opts, CFG, layout); }
/** Hider disguise meshes that look exactly like this stage's props. */
export function makeMilitaryBaseProps(quality) { return makeStageProps(KINDS, quality, CFG.textures.grime.draw); }
