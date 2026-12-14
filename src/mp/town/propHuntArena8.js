// Prop Hunt stage 8: "Dead Line Station" - an abandoned subway station (Call-of-Duty-style Prop Hunt map). Lone Keem Studios.
// 56 x 56 m: two raised tiled platforms either side of a gravel track bed, a walk-in train car, a ticket hall with turnstiles + booth, maintenance and
// staff rooms, a south waiting hall, a partly collapsed ceiling with emissive strip lights. Same API as buildPropHuntArena (see propHuntArenaKit2.createStage).
import { createStage, KIT_KINDS, P, drawConcrete, drawTiles, drawTerrazzo, drawGravel, drawCorrugated, drawGrime, drawPlate, drawAtlas, decalCells, signCell, text, poly, blots, registerArenaColliders, makeStageProps } from './propHuntArenaKit2.js';
export { registerArenaColliders };
const PI = Math.PI;
const TEAL = '#2f6f73', CREAM = '#d9d4c2';

export const KINDS = {
  bench: KIT_KINDS.bench, vending: KIT_KINDS.vending, trash: KIT_KINDS.trash, suitcase: KIT_KINDS.suitcase, crate: KIT_KINDS.crate, barrel: KIT_KINDS.barrel,
  bucket: { f: [.6, .6, .85], round: true, climb: false, geo: () => [P.lathe([[0, 0], [.2, 0], [.24, .02], [.29, .4], [.3, .42], [.28, .44], [.26, .4], [0, .4]], '#e0b21c', 0, 0, 0, 14), P.tor(.27, .012, '#aaaaaa', 0, .4, 0, PI / 2, 0, 14), P.tor(.26, .011, '#9a9a9a', 0, .55, 0, 0, 0, 12, PI), P.cyl(.02, .02, .8, '#7a5a30', .1, .6, -.05, 6, .12, 0), P.cyl(.1, .06, .07, '#d6d2c2', .1, .02, -.05, 8)] },
  wetsign: { f: [.45, .5, .95], climb: false, geo: () => { const p = []; for (const s of [-1, 1]) p.push(P.rbox(.4, .9, .025, '#e0b21c', 0, .46, s * .12, 0, .01, s * -.2), P.box(.18, .3, .03, '#1d1d1d', 0, .56, s * .126 + s * .004, 0, s * -.2), P.box(.12, .12, .03, '#1d1d1d', 0, .3, s * .136, 0, s * -.2)); p.push(P.cyl(.012, .012, .24, '#555', 0, .86, 0, 5, 0, PI / 2)); return p; } },
  turnstile: { f: [.9, 1.0, 1.05], climb: false, mat: 'metal', geo: () => { const p = [P.rbox(.28, .98, .9, '#7d8286', 0, .5, 0, 0, .04), P.box(.3, .06, .94, '#2b2e30', 0, 1.0, 0), P.box(.2, .14, .04, '#1a1a1a', 0, .96, .45), P.cyl(.06, .06, .5, '#b7bcc0', -.26, .72, 0, 8)]; for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; p.push(P.cyl(.016, .016, .46, '#b7bcc0', -.26, .86 + Math.sin(a) * .17, Math.cos(a) * .2, 6, 0, 0)); p.push(P.cyl(.016, .016, .4, '#b7bcc0', -.26 - .1, .86 + Math.sin(a) * .17, Math.cos(a) * .2, 6, 0, PI / 2)); } p.push(P.box(.12, .08, .04, '#2a2a2a', 0, 1.04, -.2)); return p; }, glow: () => [P.box(.1, .03, .012, '#6dff90', 0, .98, .455)] },
  trolley: { f: [1.1, .65, 1.05], climb: true, geo: () => { const p = [P.rbox(1.0, .06, .6, '#4a5156', 0, .26, 0, 0, .02), P.rbox(.06, .6, .6, '#4a5156', -.5, .56, 0, 0, .02)]; for (const x of [-.5, .5]) for (const z of [-.26, .26]) p.push(P.cyl(.07, .07, .05, '#161616', x, .08, z, 8, PI / 2)); p.push(P.rbox(.46, .32, .34, '#8a6a44', .1, .45, 0, .2, .02), P.rbox(.42, .26, .3, '#2f4f6f', -.25, .42, .05, -.1, .03), P.cyl(.014, .014, .62, '#4a5156', -.52, .92, 0, 5, PI / 2, 0), P.cyl(.014, .014, .6, '#4a5156', -.5, .88, 0, 5, 0, PI / 2)); return p; } },
  extinguisher: { f: [.3, .3, .62], round: true, climb: false, geo: () => [P.lathe([[0, 0], [.07, 0], [.095, .04], [.095, .36], [.06, .44], [.03, .47], [0, .47]], '#c62828', 0, 0, 0, 12), P.cyl(.025, .025, .08, '#222', 0, .52, 0, 6), P.box(.12, .03, .03, '#222', .04, .55, 0), P.tor(.06, .008, '#111', .07, .43, 0, 0, 0, 8, PI * 1.4), P.box(.07, .1, .01, '#f2f2f2', 0, .22, .097)] },
  ticketmachine: { f: [.7, .55, 1.6], climb: false, mat: 'metal', geo: () => [P.rbox(.62, 1.5, .5, '#2b4f8c', 0, .78, 0, 0, .04), P.box(.5, .36, .02, '#101418', 0, 1.12, .255), P.box(.3, .1, .06, '#16181a', 0, .78, .27), P.box(.12, .04, .03, '#bdbdbd', .12, .62, .265), P.box(.4, .06, .04, '#d7d7d7', 0, .5, .27), P.box(.5, .03, .06, '#c9a227', 0, 1.43, .24)], glow: () => [P.box(.46, .32, .01, '#7fd8ff', 0, 1.12, .267), P.box(.1, .03, .01, '#7dff9a', -.12, .78, .303)] },
  // ---- decor (solid, not disguisable) ----
  pillar: { decor: true, f: [.7, .7, 5.0], climb: false, ao: .5, aoH: 1.2, geo: () => { const p = [P.rbox(.62, 4.9, .62, '#d3cdb8', 0, 2.5, 0, 0, .04), P.rbox(.8, .22, .8, '#9a9482', 0, .11, 0, 0, .04), P.rbox(.74, .16, .74, '#9a9482', 0, 4.9, 0, 0, .04), P.box(.64, .34, .64, TEAL, 0, 1.2, 0), P.box(.64, .1, .64, '#e8e2cc', 0, 1.42, 0)]; return p; } },
  booth: { decor: true, f: [3.4, 1.7, 2.7], climb: false, geo: () => { const p = [P.rbox(3.2, 1.05, 1.4, '#5b6368', 0, .53, 0, 0, .05), P.rbox(3.3, .08, 1.5, '#2b2f33', 0, 1.08, 0, 0, .02), P.rbox(.08, 1.5, 1.3, '#3a4046', -1.55, 1.8, 0), P.rbox(.08, 1.5, 1.3, '#3a4046', 1.55, 1.8, 0), P.rbox(3.2, .12, 1.4, '#3a4046', 0, 2.62, 0, 0, .03), P.box(3.0, .05, .4, '#8d8a7e', 0, 1.15, .72), P.box(.9, .03, .02, '#c9a227', 0, 1.1, -.69)]; for (const x of [-1.1, 1.1]) p.push(P.box(.9, 1.2, .02, '#3d5560', x, 1.75, .66)); p.push(P.box(.9, 1.3, .06, '#4a4f52', 0, 1.8, .66)); return p; }, glow: () => [P.box(3.0, .3, .02, '#ffd68a', 0, 2.42, .72), P.box(.4, .14, .01, '#ff4a3a', 0, 1.4, .7)] },
  kiosk: { decor: true, f: [2.5, 1.6, 2.6], climb: false, geo: () => { const p = [P.rbox(2.4, 1.0, 1.3, '#a1472f', 0, .5, 0, 0, .05), P.rbox(2.5, .1, 1.4, '#2b2f33', 0, 1.05, 0, 0, .02), P.rbox(2.5, .12, 1.5, '#a1472f', 0, 2.5, 0, 0, .03)]; for (const sx of [-1.15, 1.15]) p.push(P.rbox(.08, 1.4, 1.2, '#7a3622', sx, 1.8, 0)); for (let i = 0; i < 10; i++) p.push(P.box(.2, .3, .02, ['#e53935', '#fdd835', '#1e88e5', '#43a047'][i % 4], -.95 + i * .21, 1.25 + (i % 2) * .5, .62)); p.push(P.box(2.2, .05, .4, '#d6c9a8', 0, 1.1, .8), P.box(2.3, .8, .02, '#d9d1b8', 0, 1.7, -.62)); return p; }, glow: () => [P.box(2.2, .22, .02, '#ffe29a', 0, 2.32, .77)] },
  rubble: { decor: true, f: [2.6, 2.2, 1.05], climb: true, ao: .5, aoH: .8, geo: () => { const r = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(7), p = [], C = ['#8d8a82', '#76736c', '#a09b8f', '#5e5b55']; for (let i = 0; i < 22; i++) { const a = r() * PI * 2, d = r() * .85, h = .15 + (1 - d) * .55; p.push(P.rbox(.3 + r() * .5, h, .3 + r() * .5, C[i % 4], Math.cos(a) * d * 1.1, h / 2 + (1 - d) * .15, Math.sin(a) * d * .9, r() * 3, .02, (r() - .5) * .5, (r() - .5) * .5)); } p.push(P.cyl(.02, .02, 1.2, '#7a3e1a', .3, .8, .2, 5, .4, .9), P.cyl(.02, .02, 1.0, '#7a3e1a', -.4, .7, -.1, 5, -.5, .3)); return p; } },
  shelf: { decor: true, f: [2.0, .6, 1.9], climb: false, geo: () => { const p = []; for (const sx of [-.95, .95]) for (const sz of [-.25, .25]) p.push(P.box(.05, 1.9, .05, '#4d5a68', sx, .95, sz)); const C = ['#8a6a44', '#2f4f6f', '#a1472f', '#5d6534']; for (let i = 0; i < 4; i++) { p.push(P.box(1.9, .04, .55, '#6e7c8a', 0, .15 + i * .55, 0)); for (let k = 0; k < 4; k++) p.push(P.rbox(.35, .28, .4, C[(i + k) % 4], -.6 + k * .42, .33 + i * .55, 0, k * .1, .02)); } return p; } },
  desk: { decor: true, f: [1.8, .8, 1.5], climb: false, geo: () => { const p = [P.rbox(1.7, .06, .75, '#6b5536', 0, .75, 0, 0, .015), P.rbox(.5, .7, .6, '#4a4f52', .55, .35, 0, 0, .02), P.rbox(.4, .3, .35, '#222', -.4, .94, -.05, 0, .02), P.box(.38, .24, .01, '#0a0a0a', -.4, .96, .125)]; for (const sx of [-.8, .1]) for (const sz of [-.33, .33]) p.push(P.box(.05, .72, .05, '#3a3f44', sx, .36, sz)); p.push(P.cyl(.2, .2, .04, '#2f2f33', -.4, .46, .6, 10), P.box(.4, .5, .06, '#2f2f33', -.4, .78, .8)); return p; }, glow: () => [P.box(.34, .2, .01, '#7fd8ff', -.4, .96, .13)] },
};
export const STAGE_INFO = { id: 'subway', name: 'Dead Line Station', description: 'Abandoned subway station: tiled platforms, a train car you can walk inside, turnstiles, vending machines and a half-collapsed ceiling.', disguises: Object.keys(KINDS).filter(k => !KINDS[k].decor) };

const signs = [
  signCell(['HUNTERS'], '#2a0d0d', '#ff4a3a', { glow: true, px: .3 }),
  (x, r, S) => { x.fillStyle = '#12313a'; x.fillRect(0, 0, S, S); x.fillStyle = '#e8e2cc'; x.fillRect(0, S * .1, S, S * .06); x.fillRect(0, S * .84, S, S * .06); text(x, 'DEAD LINE', S / 2, S * .38, S * .22, '#f4efdc'); text(x, 'STATION', S / 2, S * .64, S * .22, '#f4efdc'); x.fillStyle = 'rgba(0,0,0,.2)'; for (let i = 0; i < 40; i++) x.fillRect(r() * S, r() * S, 3, 8); },
  signCell(['PLATFORM', '1'], '#1d5a64', '#f4efdc', { border: '#f4efdc', px: .22 }), signCell(['PLATFORM', '2'], '#7a2a24', '#f4efdc', { border: '#f4efdc', px: .22 }),
  signCell(['EXIT'], '#0d3a1a', '#5dff8a', { glow: true, px: .3 }), signCell(['NO', 'ENTRY'], '#a81d1d', '#ffffff', { border: '#ffffff' }),
  (x, r, S) => { x.fillStyle = '#e8e2cc'; x.fillRect(0, 0, S, S); const L = [['#d83a2a', [[.1, .2], [.4, .2], [.55, .45], [.9, .45]]], ['#2a6fd8', [[.1, .7], [.35, .7], [.5, .45], [.5, .1]]], ['#2fa84a', [[.2, .9], [.4, .6], [.75, .6], [.9, .3]]]]; for (const [c, pts] of L) { x.strokeStyle = c; x.lineWidth = S * .035; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0] * S, p[1] * S) : x.moveTo(p[0] * S, p[1] * S)); x.stroke(); for (const p of pts) { x.fillStyle = '#fff'; x.beginPath(); x.arc(p[0] * S, p[1] * S, S * .03, 0, 7); x.fill(); x.stroke(); } } text(x, 'LINE MAP', S / 2, S * .06, S * .09, '#222'); },
  (x, r, S) => { const g = x.createLinearGradient(0, 0, S, 0); g.addColorStop(0, '#0e1417'); g.addColorStop(.45, '#27333a'); g.addColorStop(.5, '#0b0f11'); g.addColorStop(1, '#222d33'); x.fillStyle = g; x.fillRect(0, 0, S, S); x.fillStyle = 'rgba(255,255,255,.12)'; poly(x, [[0, S], [S * .5, 0], [S * .62, 0], [S * .12, S]], 'rgba(255,255,255,.1)'); x.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 20; i++) x.fillRect(r() * S, r() * S, 2, 14 + r() * 40); x.strokeStyle = '#3a3f42'; x.lineWidth = S * .04; x.strokeRect(0, 0, S, S); },
  (x, r, S) => { x.fillStyle = '#000'; x.fillRect(0, 0, S, S); const g = x.createRadialGradient(S / 2, S / 2, S * .1, S / 2, S / 2, S * .55); g.addColorStop(0, '#000'); g.addColorStop(1, '#2a2b2c'); x.fillStyle = g; x.fillRect(0, 0, S, S); x.strokeStyle = '#4a4d4f'; x.lineWidth = S * .05; x.strokeRect(S * .03, S * .03, S * .94, S * .94); },
  signCell(['TICKETS'], '#12313a', '#ffd68a', { glow: true, px: .26 }), signCell(['STAFF', 'ONLY'], '#e8b81e', '#111', { border: '#111' }),
  (x, r, S) => { const g = x.createLinearGradient(0, 0, S, S); g.addColorStop(0, '#ff7eb6'); g.addColorStop(1, '#5b2a86'); x.fillStyle = g; x.fillRect(0, 0, S, S); x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(S * .5, S * .38, S * .2, 0, 7); x.fill(); text(x, 'GLOW', S / 2, S * .7, S * .16, '#fff'); text(x, 'PERFUME', S / 2, S * .85, S * .1, '#fff'); x.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 30; i++) x.fillRect(r() * S, r() * S, 2, 10 + r() * 30); },
  (x, r, S) => { x.fillStyle = '#0f1a2b'; x.fillRect(0, 0, S, S); x.fillStyle = '#ffcf3a'; poly(x, [[S * .1, S * .6], [S * .4, S * .3], [S * .6, S * .5], [S * .8, S * .35], [S * .9, S * .6]], '#ffcf3a'); text(x, 'NIGHT OF', S / 2, S * .15, S * .11, '#fff'); text(x, 'THE DEAD', S / 2, S * .25, S * .11, '#e53935'); text(x, 'LONE KEEM STUDIOS', S / 2, S * .88, S * .07, '#cfd8dc'); },
  (x, r, S) => { x.fillStyle = '#0b0b0b'; x.fillRect(0, 0, S, S); text(x, 'NEXT TRAIN', S / 2, S * .2, S * .12, '#ffb24a'); text(x, '--:--', S / 2, S * .5, S * .22, '#ffb24a'); text(x, 'DELAYED', S / 2, S * .8, S * .13, '#ff4a3a'); x.strokeStyle = '#3a3a3a'; x.lineWidth = 4; x.strokeRect(2, 2, S - 4, S - 4); },
  (x, r, S) => { x.fillStyle = '#e8b81e'; x.fillRect(0, 0, S, S); text(x, 'MIND', S / 2, S * .3, S * .22, '#111'); text(x, 'THE GAP', S / 2, S * .62, S * .2, '#111'); x.fillStyle = '#111'; x.fillRect(0, S * .78, S, S * .08); },
  (x, r, S) => { x.fillStyle = '#e8e2cc'; x.beginPath(); x.arc(S / 2, S / 2, S * .46, 0, 7); x.fill(); x.strokeStyle = '#222'; x.lineWidth = S * .04; x.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; x.beginPath(); x.moveTo(S / 2 + Math.cos(a) * S * .38, S / 2 + Math.sin(a) * S * .38); x.lineTo(S / 2 + Math.cos(a) * S * .43, S / 2 + Math.sin(a) * S * .43); x.stroke(); } x.lineWidth = S * .03; x.beginPath(); x.moveTo(S / 2, S / 2); x.lineTo(S * .5, S * .2); x.moveTo(S / 2, S / 2); x.lineTo(S * .7, S * .6); x.stroke(); },
];
const CFG = {
  info: STAGE_INFO, half: 28, height: 6, seed: 8008, ground: '#1d1f22', kinds: KINDS,
  textures: {
    floor: { hero: true, draw: drawTerrazzo({ base: '#a9a392' }) }, plat: { hero: true, draw: drawTerrazzo({ base: '#8f8a7a', line: 'rgba(40,36,30,.6)' }) },
    tile: { hero: true, draw: drawTiles({ color: '#cbc7b4', band: [192, 288], bandColor: '#2f6f73', dirt: .4 }) },
    ceil: { draw: drawConcrete({ base: '#6f6c63', cracks: 5, streaks: 12, seams: true }) }, gravel: { draw: drawGravel({}) },
    plate: { draw: drawPlate({ base: '#8a8f93' }) }, trim: { draw: drawConcrete({ base: '#55524a', cracks: 3 }) }, train: { hero: true, draw: drawCorrugated({ base: '#9aa3a8', period: 64 }) },
    grime: { hero: true, draw: drawGrime({ base: '#eceadf' }) }, decals: { hero: true, draw: drawAtlas(decalCells) }, signs: { hero: true, draw: drawAtlas(signs) },
  },
  surfaces: { floor: { uv: .25, rough: .55, metal: .08 }, plat: { uv: .25, rough: .6, metal: .05 }, tile: { uv: .25, rough: .35, metal: .1 }, ceil: { uv: .125, glow: .5 }, gravel: { uv: .5, rough: 1 }, plate: { uv: .5, rough: .55, metal: .4, glow: .22 }, trim: { uv: .4 }, train: { uv: .25, rough: .55, metal: .3, glow: .3 }, paint: { rough: .6 }, step: { uv: .5, rough: .5, metal: .4 } },
  cage: { wallKey: 'tile', trimKey: 'trim', signCell: 0 },
};
// aliases: 'step' (stairs) and 'deck' use the plate canvas, no second texture
CFG.textures.step = CFG.textures.plate; delete CFG.textures.step;

function layout(K) {
  const { slab, wall, wallGaps, deck, stairs, place, scatter, decal, wallDecal, sign, pool, detail, D, R, N, HALF, addCol } = K; const H = HALF;
  slab('floor', -H, H, -H, H, -.05, .004, { ao: 0 });
  for (const [x0, x1, z0, z1] of [[-H - .5, H + .5, -H - .5, -H], [-H - .5, H + .5, H, H + .5], [-H - .5, -H, -H, H], [H, H + .5, -H, H]]) { slab('tile', x0, x1, z0, z1, 0, 5.4, { aoH: 1.8 }); addCol(x0, x1, z0, z1, 5.4, 'fence'); }
  K.cage();
  // ---- ceiling with collapsed gaps + emissive strip lights ----
  for (const [x0, x1, z0, z1] of [[-26, -9, -15, 20], [-3, 10, -15, 3], [-3, 10, 8.4, 20], [15, 26, -15, 20]]) slab('ceil', x0, x1, z0, z1, 5.0, 5.35, { ao: 0, aoH: .1 });
  const lights = [], beams = []; for (const [x, z] of [[-22, -9], [-15, -9], [-22, 15], [-15, 15], [19, -9], [22, 9], [19, 15], [5, -9], [5, 15], [-12, 5], [2, 5], [19, 5]]) { lights.push(P.box(2.6, .05, .35, '#fff0c0', x, 4.95, z)); pool(x, z, 3.8, '#e8ffe0'); beams.push(P.box(2.8, .1, .5, '#2c2e30', x, 5.0, z)); }
  detail(lights, 'glow'); detail(beams, 'metal');
  // ---- track bed (gravel, sleepers, rails, third rail) ----
  slab('gravel', -H, H, 0, 9, .004, .09, { ao: 0, uv: .5 });
  const rails = [], sleepers = []; for (const zc of [1.9, 6.9]) { for (const s of [-1, 1]) rails.push(P.rbox(2 * H, .16, .08, '#6d4a2c', 0, .17, zc + s * .72, 0, .02), P.box(2 * H, .03, .14, '#8a8c8d', 0, .27, zc + s * .72)); for (let x = -H + .4; x < H; x += .78) sleepers.push(P.box(.24, .12, 2.5, '#3b2c20', x, .13, zc)); }
  rails.push(P.box(2 * H, .08, .22, '#2a2a2a', 0, .24, 3.7), P.box(2 * H, .03, .06, '#c9a227', 0, .3, 3.64), P.box(2 * H, .08, .22, '#2a2a2a', 0, .24, 8.7));
  detail(rails, 'metal'); detail(sleepers, 'prop');
  // tunnel mouths in the east/west walls
  for (const [x, ry] of [[-H + .02, PI / 2], [H - .02, -PI / 2]]) for (const zc of [1.9, 6.9]) sign(8, x, 1.9, zc, ry, 3.2, 3.6);
  // ---- platforms (y = 1.0): north z -15..0, south z 9..20; yellow tactile edges ----
  deck(-26, 26, -15, 0, 1.0, { key: 'plat', fill: 'tile', th: .25, rails: ['n'], railGaps: { n: [[7.6, 10.4], [41.6, 44.4]] }, edge: 'trim' });
  deck(-26, 26, 9, 20, 1.0, { key: 'plat', fill: 'tile', th: .25, rails: ['s'], railGaps: { s: [[7.6, 10.4], [41.6, 44.4]] }, edge: 'trim' });
  slab('paint', -26, 26, -.95, -.5, .998, 1.012, { color: '#d6a81d', ao: 0 }); slab('paint', -26, 26, 9.5, 9.95, .998, 1.012, { color: '#d6a81d', ao: 0 });
  stairs(-18, -17.4, '+z', 2.4, 4, .25, .6, { key: 'plat' }); stairs(18, -17.4, '+z', 2.4, 4, .25, .6, { key: 'plat' }); stairs(-18, 22.4, '-z', 2.4, 4, .25, .6, { key: 'plat' }); stairs(18, 22.4, '-z', 2.4, 4, .25, .6, { key: 'plat' });
  // ---- the train car (x -14..4): floor on the platform level, closed ends, 3 doors, windows, bench seats ----
  deck(-14, 4, 0, 3.5, 1.0, { key: 'plate', posts: false, th: .1, tag: 'train' });
  slab('plate', -14, 4, .5, 3.3, .35, .9, { color: '#2b2e30', ao: 0 });
  const bog = []; for (const x of [-11, -8.4, .6, 3.0]) for (const z of [1.1, 2.7]) bog.push(P.cyl(.42, .42, .12, '#1b1b1c', x, .45, z, 14, PI / 2), P.cyl(.16, .16, .14, '#55595b', x, .45, z, 8, PI / 2)); detail(bog, 'metal');
  wallGaps(-14, .5, 4, .5, [[2, 3.4], [8, 9.4], [14, 15.4]], { h: 2.5, th: .16, y0: 1.0, key: 'train', tag: 'train', doorH: 2.4 }); wall(-14, 3.3, 4, 3.3, { h: 2.5, th: .16, y0: 1.0, key: 'train', tag: 'train' });
  wall(-14, .5, -14, 3.3, { h: 2.5, th: .18, y0: 1.0, key: 'train', tag: 'train' }); wall(4, .5, 4, 3.3, { h: 2.5, th: .18, y0: 1.0, key: 'train', tag: 'train' });
  slab('train', -14.1, 4.1, .38, 3.42, 3.5, 3.72, { ao: 0, color: '#c9cfd2' }); slab('paint', -14.1, 4.1, .405, .43, 1.4, 1.75, { color: '#b32a22', ao: 0 }); slab('paint', -14.1, 4.1, 3.37, 3.395, 1.4, 1.75, { color: '#b32a22', ao: 0 });
  for (const x of [-12.6, -10.6, -7.6, -5.6, -3.2, -1.2, .4, 2.4]) { sign(7, x + 0, 2.45, .415, PI, 1.6, 1.0); sign(7, x, 2.45, .585, 0, 1.6, 1.0); sign(7, x, 2.45, 3.385, 0, 1.6, 1.0); sign(7, x, 2.45, 3.215, PI, 1.6, 1.0); }
  detail([P.box(.04, .22, .5, '#fff3c8', 4.12, 1.9, 1.1), P.box(.04, .22, .5, '#fff3c8', 4.12, 1.9, 2.7), P.box(.04, .6, 1.4, '#c62828', 4.1, 1.55, 1.9)], 'glow');
  for (let x = -12.6; x < 4; x += 3.6) { detail([P.cyl(.02, .02, 2.45, '#b7bcc0', x, 2.2, 1.9, 6)], 'metal'); } detail([P.box(17.6, .05, .5, '#fff0c0', -5, 3.46, 1.9)], 'glow');
  for (const x of [-9, -3, 2.6]) { place('bench', x, 3.0, 0, { force: true }); place('bench', x, .98, PI, { force: true, spot: false }); }
  place('suitcase', -4.4, 1.7, .6, { color: '#8b2d2d' }); place('trash', 3.4, .95, 0, { color: '#4c9a63' });
  pool(-5, 1.9, 5, '#e8ffe0', 1.0);
  // ---- platform dressing ----
  for (const px of [-21, -14, -7, 0, 7, 14, 21]) { place('pillar', px, -7, 0, { force: true }); place('pillar', px, 15, 0, { force: true }); }
  sign(1, -21, 3.2, -7.31, PI, 1.5, 1.5); sign(2, -14, 3.2, -7.31, PI, 1.2, 1.2); sign(14, -7, 2.4, -7.31, PI, 1.0, 1.0); sign(13, 0, 3.2, -7.31, PI, 1.2, 1.2); sign(11, 7, 2.2, -7.31, PI, 1.2, 1.5); sign(6, 14, 2.4, -7.31, PI, 1.2, 1.2); sign(15, 21, 3.4, -7.31, PI, .8, .8);
  sign(1, -21, 3.2, 15.31, 0, 1.5, 1.5); sign(3, -14, 3.2, 15.31, 0, 1.2, 1.2); sign(12, -7, 2.2, 15.31, 0, 1.2, 1.5); sign(13, 0, 3.2, 15.31, 0, 1.2, 1.2); sign(14, 7, 2.4, 15.31, 0, 1.0, 1.0); sign(11, 14, 2.2, 15.31, 0, 1.2, 1.5); sign(4, 21, 3.4, 15.31, 0, 1.2, .9, true);
  sign(5, 18, 3.4, 20.1, 0, 1.0, 1.0); sign(4, -18, 3.4, -14.9, PI, 1.2, .9, true);
  place('vending', -24.6, -9.6, PI / 2 * 0 + 0, { force: true }); place('vending', 24.5, -2.6, PI, { color: '#ffffff' }); place('vending', -3.6, 19.3, PI, { color: '#ffe0a0' }); place('vending', 8.5, -14.3, 0, { color: '#e53935' });
  place('trolley', -10, -3, .3, { free: true }); place('extinguisher', 8.2, -6.7, 0, {}); place('extinguisher', -1.2, 14.6, PI, {}); place('wetsign', 12, -3.5, .4, { free: true }); place('wetsign', -17, 12, 1.2, { free: true });
  // ---- ticket hall (north), maintenance room (NW), staff room (NE) ----
  wallGaps(-28, -18, -16, -18, [[4, 5.4]], { h: 3.6, th: .3, key: 'tile', trim: 'trim' }); wallGaps(-16, -28, -16, -18, [[2.4, 3.8]], { h: 3.6, th: .3, key: 'tile', trim: 'trim' });
  wallGaps(16, -18, 28, -18, [[6, 7.4]], { h: 3.6, th: .3, key: 'tile', trim: 'trim' }); wallGaps(16, -28, 16, -18, [[2.4, 3.8]], { h: 3.6, th: .3, key: 'tile', trim: 'trim' });
  sign(10, -23.2, 2.4, -17.82, 0, .9, .9); sign(10, 25.7, 2.4, -17.82, 0, .9, .9); sign(9, 0, 4.6, -H + .02, 0, 3.2, 1.0, true);
  place('booth', 12, -25, PI, { force: true }); place('booth', -12, -25, PI, { force: true }); place('kiosk', 11.5, -17.1, 0, { force: true });
  for (const x of [-9.6, -8.4, -7.2]) place('turnstile', x, -17.2, PI / 2, {}); for (const x of [7.2, 8.4, 9.6]) place('turnstile', x, -15.9, PI / 2, {});
  place('ticketmachine', -23, -27.2, 0, {}); place('ticketmachine', 20, -27.2, 0, {}); place('ticketmachine', -10, -27.4, 0, {}); place('bench', 1, -16.5, 0, { force: true, spot: false });
  place('shelf', -26.5, -22, PI / 2, { force: true }); place('shelf', -20, -27.4, 0, { force: true }); place('desk', 24, -22, PI, { force: true }); place('desk', 19, -26, 0, { force: true });
  for (const [k, x, z, c] of [['barrel', -25, -26, '#4a6a8a'], ['barrel', -24.2, -25.4, '#7a2a1a'], ['bucket', -23, -20.4, '#ffffff'], ['crate', -25, -19.2, '#ffffff'], ['crate', 26.4, -25.8, '#ffffff'], ['trolley', 21, -20, '#ffffff'], ['bucket', 18, -20.5, '#ffffff'], ['extinguisher', 26.8, -20, '#ffffff']]) place(k, x, z, k === 'trolley' ? PI / 2 : .3, { free: true, color: c });
  detail([P.box(.5, .22, .3, '#2a2a2a', -26.5, 3.4, -18.3)], 'metal'); detail([P.box(.8, .06, .2, '#fff0c0', -22, 3.5, -22), P.box(.8, .06, .2, '#fff0c0', 21, 3.5, -22)], 'glow'); pool(-22, -22, 3.4, '#ffe6b0'); pool(21, -22, 3.4, '#ffe6b0'); pool(0, -17, 4.4, '#e8ffe0'); pool(-12, -22, 3.2, '#ffe6b0'); pool(12, -22, 3.2, '#ffe6b0');
  // ---- south waiting hall + collapsed rubble ----
  place('rubble', 4.5, 5.5, 0, { force: true, y: .09 }); place('rubble', -20, 24.5, 1, { force: true }); place('rubble', 20.5, 25, 2, { force: true });
  place('kiosk', -4, 25.6, PI, { force: true }); place('booth', 6, 26, PI, { force: true });
  detail([P.box(.9, .05, .3, '#fff0c0', 0, 3.5, 24), P.box(.9, .05, .3, '#fff0c0', -20, 3.5, 22)], 'glow'); pool(0, 24, 4, '#ffe6b0'); pool(-20, 23, 3.6, '#ffe6b0'); pool(18, 24, 3.6, '#ffe6b0');
  // ---- grime ----
  for (const [c, x, z, s, r] of [[D.oil, 3, 5, 2.4, .3], [D.puddle, -10, 5, 3.4, 0], [D.puddle, 12, 7, 2.8, 1], [D.crack, -14, -10, 2.6, 1], [D.crack, 14, 12, 2.6, 0], [D.litter, -6, -4, 1.6, 0], [D.litter, 8, 17, 1.6, 2], [D.leaves, 20, 24, 2.6, 1], [D.leaves, -22, 26, 2.6, 0], [D.drain, -2, 23, 1.0, 0], [D.boots, -2, -11, 1.6, 1.8], [D.smear, 10, -12, 2.6, 0], [D.puddle, -3, -22, 2.6, 0], [D.rust, 22, -22, 2.0, 0], [D.oil, 0, 24.6, 2.0, 1], [D.burn, -14, 12, 2.0, 0]]) decal(c, x, z, s, r);
  wallDecal(D.tagA, -H + .02, 2.0, 24, PI / 2, 2.6); wallDecal(D.tagB, H - .02, 2.0, 12, -PI / 2, 2.6); wallDecal(D.holes, 8, 1.7, H - .02, PI, 1.8); wallDecal(D.crack, -8, 2.4, H - .02, PI, 2.6); wallDecal(D.tagB, -5, 1.6, -H + .02, 0, 2.2);
  // ---- scatter ----
  const spawnsL = [[-24, -22], [-20, -9], [0, -5], [20, -9], [-20, 5.5], [14, 6], [-2, 2], [-22, 15], [6, 14], [22, 16], [-12, 25], [12, 22]]; K.spawns(spawnsL);
  const plat = [[-25, 25, -14.5, -.5], [-25, 25, 9.5, 19.5]];
  for (const a of plat) { scatter('suitcase', N(3), ['#8b2d2d', '#2f4f6f', '#5d6534', '#7a6a4a'], { area: a }); scatter('trash', N(3), ['#4c9a63', '#4a6a8a', '#9a9a9a'], { area: a }); scatter('bench', N(3), ['#ffffff', '#c9b88a'], { area: a }); scatter('crate', N(2), ['#a07a4c', '#8a8f5a'], { area: a }); scatter('wetsign', N(1), undefined, { area: a }); scatter('bucket', N(1), ['#ffffff', '#4a7ab8'], { area: a }); scatter('barrel', N(1), ['#4a6a8a', '#7a2a1a'], { area: a }); }
  scatter('trash', N(3), ['#4c9a63', '#9a9a9a'], { area: [-26, 26, 21, 27] }); scatter('suitcase', N(3), ['#8b2d2d', '#2f4f6f'], { area: [-26, 26, 21, 27] }); scatter('bench', N(3), ['#ffffff', '#c9b88a'], { area: [-26, 26, 21, 27] }); scatter('bucket', N(2), ['#ffffff'], { area: [-26, 26, 21, 27] }); scatter('crate', N(3), ['#a07a4c'], { area: [-26, 26, 21, 27] }); scatter('barrel', N(2), ['#4a6a8a', '#7a2a1a'], { area: [-26, 26, 21, 27] }); scatter('turnstile', N(1), undefined, { area: [-26, 26, 21, 27] }); scatter('ticketmachine', N(1), undefined, { area: [-26, 26, 21, 27] }); scatter('trolley', N(1), undefined, { area: [-26, 26, 21, 27] }); scatter('extinguisher', N(2), undefined, { area: [-26, 26, 21, 27] });
  scatter('crate', N(3), ['#a07a4c', '#8a8f5a'], { area: [-26, 26, -27, -19] }); scatter('barrel', N(3), ['#4a6a8a', '#7a2a1a', '#5a5a5a'], { area: [-26, 26, -27, -19] });
  return { spawns: spawnsL };
}
export function buildSubwayStationArena(scene, opts = {}) { return createStage(scene, opts, CFG, layout); }
export function makeSubwayStationProps(quality) { return makeStageProps(KINDS, quality, CFG.textures.grime.draw); }
