// TDM map 2 - "Crossfire Mall": a dead shopping court. The atrium is open to the sky. Solid stock rooms
// on each side carry a deck (the upper floor). Escalators are real steps. Storefronts face the atrium.
// A barricade and a burned-out tram break the long sightline. Original layout. Lone Keem Studios.
import * as THREE from 'three';
import { createKit, stairRun } from './kit.js';

export const MALL_META = {
  id: 'mall', name: 'Crossfire Mall', emoji: '🛍️',
  blurb: 'Dead shopping court. Upper decks over the stock rooms, escalators, a barricade and a burned-out tram.',
  tip: 'Red team spawns at the south doors. Escalators on each side reach the upper deck.',
  decks: [[-20.2, 0, 3.36], [20.2, 0, 3.36]],
};
const SIGNS = [
  { text: 'HARROW COURT', sub: 'SHOPS  •  FOOD  •  TRAM', bg: '#1c3d6e', fg: '#f4efe4', frame: '#e6c56a' },
  { text: 'SOUTH LOT', sub: 'NO OVERNIGHT PARKING', bg: '#16351f', fg: '#e7f2df', frame: '#d8d2c4' },
  { text: 'NORTH LOT', sub: 'NO OVERNIGHT PARKING', bg: '#16351f', fg: '#e7f2df', frame: '#d8d2c4' },
  { text: 'TRAM', sub: 'OUT OF SERVICE', bg: '#7a1e1e', fg: '#f3e6c0', frame: '#f3e6c0', rust: .8 },
  { text: 'CLOSED', sub: 'COME BACK NEVER', bg: '#e8e2d4', fg: '#8b1a1a', rust: 1 },
  { text: 'FOOD HALL', sub: 'HOT SOUP  •  COLD SODA', bg: '#b45309', fg: '#fff7e8', frame: '#fff7e8' },
  { text: 'SHOE HALL', sub: 'SIZES RUN SMALL', bg: '#3f2d5c', fg: '#f3e9ff', frame: '#f3e9ff' },
  { text: 'BOOK NOOK', sub: 'QUIET PLEASE', bg: '#2a3a28', fg: '#f2f0e4', frame: '#d6c48a', rust: .4 },
];

export function buildMallArena(scene, { origin = new THREE.Vector3(), quality = 'auto' } = {}) {
  const K = createKit(scene, { origin, quality, seed: 7041, signs: SIGNS, name: 'tdm-mall' });
  const H = K.half, LOW = K.LOW;
  const DECK = 3.36, S = stairRun(DECK);
  const MZ = fn => { fn(1); fn(-1); };

  // ---- ground: parking lots outside, tile court inside ----
  K.bx('dirt', -110, 110, -.1, -.05, -110, 110, '#6a5e4c', { ao: false });
  K.bx('asphalt', -H, H, -.04, .012, -H, -20.6, '#ffffff', { ao: false });
  K.bx('asphalt', -H, H, -.04, .012, 20.6, H, '#ffffff', { ao: false });
  K.bx('asphalt', -H, -27.4, -.04, .012, -20.6, 20.6, '#ffffff', { ao: false });
  K.bx('asphalt', 27.4, H, -.04, .012, -20.6, 20.6, '#ffffff', { ao: false });
  K.bx('tile', -26.9, 26.9, .012, .045, -19.9, 19.9, '#ffffff', { ao: false });
  K.bx('concrete', -H, H, .0, .03, -23.2, -20.5, '#c9c4b8', { ao: false });
  K.bx('concrete', -H, H, .0, .03, 20.5, 23.2, '#c9c4b8', { ao: false });
  for (let x = -16; x <= 16; x += 4) { K.bx('vc', x, x + 1.3, .02, .035, -26.2, -25.9, '#e8c14a', { ao: false }); K.bx('vc', x, x + 1.3, .02, .035, 25.9, 26.2, '#e8c14a', { ao: false }); }

  // ---- perimeter ----
  K.bounds(8);
  K.chain(-H + .3, -(H - .25), H - .3, -(H - .25), 2.5);
  K.chain(-H + .3, H - .25, H - .3, H - .25, 2.5);
  K.chain(-(H - .25), -H + .3, -(H - .25), H - .3, 2.5);
  K.chain(H - .25, -H + .3, H - .25, H - .3, 2.5);
  K.skyline(50, 78, LOW ? 10 : 16, ['#6e7278', '#7a7168', '#5c6168', '#8a7d72']);

  // spawn screens: a full wall between the lots so the teams cannot see each other. Walk around the ends.
  MZ(s => {
    const z = s * 23.05;
    K.bx('concrete', -26, 26, 0, 3.6, z - .18, z + .18, '#b7b2a8');
    K.wall(-26, 26, z - .18, z + .18, 3.6, 'screen');
    K.sign(s < 0 ? 1 : 2, 0, 2.5, z + s * .36, 4.2, 1.7, s < 0 ? Math.PI : 0);
    K.lamp(-22, s * 26.2, s < 0 ? 0 : Math.PI);
    K.lamp(22, s * 26.2, s < 0 ? Math.PI : 0);
  });

  // ---- mall shell (tall facades). Entrance gaps face the lots. Headers are visual so the door stays open. ----
  const FACE = 6.5;
  MZ(s => {
    const z = s * 20.2;
    K.wallRun('x', z, -27, -3.5, FACE, [], 'plaster', '#e4dccf', 'facade');
    K.wallRun('x', z, 3.5, 27, FACE, [], 'plaster', '#e4dccf', 'facade');
    K.bx('plaster', -3.7, 3.7, 3.15, FACE, z - .2, z + .2, '#d5cdc0', { ao: false });
    K.sign(0, 0, 4.7, z + s * .36, 5.4, 2.1, s < 0 ? Math.PI : 0);
    if (!LOW) { K.win(-12, 4.7, z, 1.6, 1.15, 'x', .3); K.win(12, 4.7, z, 1.6, 1.15, 'x', .3); K.win(-20, 4.7, z, 1.3, 1.05, 'x', .3); K.win(20, 4.7, z, 1.3, 1.05, 'x', .3); }
  });
  K.wallRun('z', -27, -20.2, 20.2, FACE, [], 'plaster', '#ddd4c6', 'facade');
  K.wallRun('z', 27, -20.2, 20.2, FACE, [], 'plaster', '#ddd4c6', 'facade');
  // a few broken roof beams over the atrium (visual only — walking under them is the point)

  // ---- stock rooms: solid from the floor, deck on top. Escalator slot is the east/west edge. ----
  const stock = (sx) => {
    const x0 = sx < 0 ? -26.6 : 14, x1 = sx < 0 ? -14 : 26.6;
    K.bx('concrete', x0, x1, 0, DECK, -7.2, 7.2, sx < 0 ? '#e7e0d4' : '#d5ddd8');
    K.bx('concrete', x0 - .08, x1 + .08, DECK, DECK + .1, -7.35, 7.35, '#9e9890', { ao: false });
    K.climb(x0, x1, -7.2, 7.2, DECK, 'deck');
    // parapet, with a gap where the escalator arrives
    const rail = (xA, xB, zA, zB) => { K.bx('vc', xA, xB, DECK, DECK + 1.05, zA, zB, '#5e6368'); K.climb(xA, xB, zA, zB, DECK + 1.05, 'rail'); };
    rail(x0 + .15, x1 - .15, 6.85, 7.2);
    rail(x0 + .15, x1 - .15, -7.2, -6.85);
    if (sx < 0) { rail(-26.45, -26.15, -6.8, 6.8); rail(-14.35, -14.08, -7.1, -1.45); rail(-14.35, -14.08, 1.45, 7.1); }
    else { rail(26.15, 26.45, -6.8, 6.8); rail(14.08, 14.35, -7.1, -1.45); rail(14.08, 14.35, 1.45, 7.1); }
    // escalator: steps only. Side walls sit just outside the treads.
    const endX = sx < 0 ? -14.55 : 14.55;
    const startX = sx < 0 ? endX + S.len : endX - S.len;
    K.stairs(startX, 0, sx < 0 ? 'w' : 'e', 2.2, DECK, 'metal', '#c5c8cc', { rail: true });
    const xa = Math.min(startX, sx < 0 ? -14.2 : 14.2), xb = Math.max(startX, sx < 0 ? -14.2 : 14.2);
    for (const zs of [-1, 1]) {
      const z0 = zs * 1.16, z1 = zs * 1.42;
      K.bx('metal', xa, xb, 0, DECK + 1.15, z0, z1, '#d5dbe0');
      K.wall(xa, xb, z0, z1, DECK + 1.15, 'escalator');
      if (!LOW) K.bx('window', xa, xb, 1.05, DECK + .55, (z0 + z1) / 2 - .02, (z0 + z1) / 2 + .02, '#ffffff', { ao: false });
    }
    if (!LOW) for (let i = 0; i < S.n; i++) {
      const top = (i + 1) * S.rise, c = (i + .5) * S.run, cx = startX + (sx < 0 ? -1 : 1) * c;
      K.bx('vc', cx - .12, cx + .12, top - .04, top + .02, -1.05, 1.05, '#e0b000', { ao: false });
    }
    K.sign(4, sx * 20.5, DECK + .7, sx < 0 ? 6.5 : -6.5, 2.4, 1.0, sx < 0 ? 0 : Math.PI);
  };
  stock(-1); stock(1);

  // ---- storefronts (enterable). South/north/outer walls are the mall facade. ----
  // zHall is the wall facing the escalator hall. zSeal overlaps the lot facade so the corner has no crack.
  const shop = (side, zHall, zSeal, doorZ, tint, signI, layer) => {
    const west = side < 0;
    const xWall = west ? -9.05 : 9.05, xSeal = west ? -27.35 : 27.35;
    const zLo = Math.min(zHall, zSeal), zHi = Math.max(zHall, zSeal);
    K.wallRun('z', xWall, zLo, zHi, 3.35, [{ at: doorZ, w: 1.55 }], 'plaster', tint, 'shop');
    K.wallRun('x', zHall, Math.min(xWall, xSeal), Math.max(xWall, xSeal), 3.35, [], 'plaster', tint, 'shop');
    const winZ = doorZ + (doorZ > 0 ? -2.4 : 2.4);
    if (winZ > zLo + .8 && winZ < zHi - .8) K.win(xWall, 1.7, winZ, 1.45, 1.2, 'z', .3, '#efe9dc');
    K.sign(signI, xWall + (west ? .22 : -.22), 2.55, doorZ, 2.3, .9, west ? Math.PI / 2 : -Math.PI / 2);
    const cx = west ? -21.5 : 21.5;
    const cz0 = doorZ > 0 ? doorZ - 3.4 : doorZ + 1.2, cz1 = doorZ > 0 ? doorZ - 1.2 : doorZ + 3.4;
    K.bx('wood', cx - .7, cx + .7, .05, .98, Math.min(cz0, cz1), Math.max(cz0, cz1), '#8b6844');
    K.climb(cx - .7, cx + .7, Math.min(cz0, cz1), Math.max(cz0, cz1), .98, 'counter');
    const ix0 = Math.min(xWall, xSeal) + .4, ix1 = Math.max(xWall, xSeal) - .4;
    K.layer(layer, Math.min(ix0, ix1), Math.max(ix0, ix1), zLo + .3, zHi - .3);
    K.bx('plaster', Math.min(xWall, xSeal), Math.max(xWall, xSeal), 3.15, 3.38, zLo, zHi, '#e7e0d4', { ao: false });
    K.layer(null);
    if (!LOW) K.lamp(xWall + (west ? 1.35 : -1.35), doorZ + (doorZ > 0 ? 2.2 : -2.2), west ? Math.PI / 2 : -Math.PI / 2, 3.3);
  };
  shop(-1, -8.85, -20.5, -14.2, '#efe6d6', 5, 'shopSW');
  shop(-1, 8.85, 20.5, 14.2, '#e7efe8', 7, 'shopNW');
  shop(1, -8.85, -20.5, -14.2, '#f0e4d4', 6, 'shopSE');
  shop(1, 8.85, 20.5, 14.2, '#e6e4f0', 4, 'shopNE');

  // ---- atrium: burned tram, barricade, cover ----
  K.bus(0, 5.2, Math.PI / 2, { color: '#b4332c', rust: true });
  if (!LOW) {
    K.cyl('vc', .045, .045, 1.15, .15, 2.95, 8.2, '#2c3136', 5);
    K.box('vc', .15, 4.05, 8.2, .85, .08, .4, '#3a4046');
    for (const z of [2.2, 6.4, 8.8]) K.box('vc', 1.28, .7, z, .05, .9, 1.1, '#1a1614');
    K.sign(3, 1.42, 2.2, 5.2, 2.2, .7, Math.PI / 2);
  }
  // newsstand barricade (solid) plus low barriers you can vault
  K.bx('vc', -1.35, 1.35, 0, 2.55, -10.3, -7.7, '#d9c4a2');
  K.wall(-1.35, 1.35, -10.3, -7.7, 2.55, 'kiosk');
  K.sign(4, 0, 1.65, -10.52, 2.2, 1.05, Math.PI);
  K.barrier(-4.3, -9.1, .15, '#d9d4c8', '#f0c014');
  K.barrier(4.3, -9.1, -.15, '#d9d4c8', '#f0c014');
  K.barrier(-4.6, -7.4, .4);
  K.barrier(4.6, -7.4, -.35);
  // columns
  for (const [x, z] of [[-6.4, -12], [6.4, -12], [-6.4, 12.5], [6.4, 12.5], [-6.4, 1.5], [6.4, 1.5]]) {
    K.bx('concrete', x - .32, x + .32, 0, 3.3, z - .32, z + .32, '#e6e2d8');
    K.wall(x - .32, x + .32, z - .32, z + .32, 3.3, 'column');
  }
  K.crate(-5.2, -15.2, 1.05, .2);
  K.crate(5.4, 15.4, 1.15, -.3, 0, '#9a7448');
  K.dumpster(-6.6, 16.2, 0, '#3d6b52');
  K.dumpster(6.8, -18.4, Math.PI, '#3a4a6a');
  if (!LOW) { K.rubble(3.2, 8.5, .7, 4); K.rubble(-3.4, -4.2, .6, 3); K.barrel(5.8, -14.2, '#8a3a2a'); K.barrel(-5.6, 14.6, '#2f5d4a'); }

  // parking clutter, kept out of the side passages (x beyond ±26 at the screen)
  MZ(s => {
    K.car(-22, s * -25.6, .25, '#5d6a78', { rust: true });
    K.car(22, s * -25.2, -.3, '#8a4a3a', { burnt: true });
    if (!LOW) K.weeds(s * 24, s * -28.4, 4, .8);
  });

  const SR = [[-16, -27.2], [-8, -29.2], [0, -27.4], [8, -29.2], [16, -27.2], [-12, -30.2], [12, -30.2]];
  const SB = SR.map(([x, z]) => [x, -z]);
  const ZS = [[-20.2, 0, DECK], [20.2, 0, DECK], [4.2, 8.2], [-4.2, -13.5], [-18, -14], [18, 14], [0, 16], [3.5, -16]];
  return K.finish({
    meta: MALL_META, spawnsRed: SR, spawnsBlue: SB, zombieSpawns: ZS,
    lanes: [{ name: 'west deck', x: -20 }, { name: 'atrium', x: 0 }, { name: 'east deck', x: 20 }],
  });
}
