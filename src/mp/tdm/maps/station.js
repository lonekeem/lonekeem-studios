// TDM map 4 - "Overgrown Station": a highway exit the weeds took back. Gas canopy and shop,
// a motel strip, and a military checkpoint (sandbags, tents, a watchtower). Original layout.
// Lone Keem Studios.
import * as THREE from 'three';
import { createKit, stairRun } from './kit.js';

export const STATION_META = {
  id: 'station', name: 'Overgrown Station', emoji: '⛽',
  blurb: 'Overgrown highway exit. Gas canopy, motel strip, and a checkpoint with a watchtower.',
  tip: 'Red team spawns at the south gate. The watchtower stairs are on the south side of the tower.',
  decks: [[18.3, 16.4, 4.8]],
};
const SIGNS = [
  { text: 'MILE 19', sub: 'FUEL  •  SNACKS', bg: '#c0392b', fg: '#fff6e8', frame: '#fff6e8' },
  { text: 'NO FUEL', sub: 'PUMPS ARE DRY', bg: '#f2f0e6', fg: '#8b1a1a', rust: 1 },
  { text: 'CEDAR MOTEL', sub: 'VACANCY', bg: '#1e3f6e', fg: '#f4efe2', frame: '#e6c56a', rust: .35 },
  { text: 'OFFICE', sub: 'RING THE BELL', bg: '#6b3a2a', fg: '#f8efe4', frame: '#f8efe4' },
  { text: 'CHECKPOINT', sub: 'MILITIA  •  HALT', bg: '#3d4a32', fg: '#f0e6b0', frame: '#c4b56a' },
  { text: 'HALT', sub: 'SHOW YOUR HANDS', bg: '#f0c014', fg: '#1a1a1a', stripe: '#1a1a1a' },
  { text: 'DIESEL', sub: 'PAY INSIDE', bg: '#1a1a1a', fg: '#f0c014', rust: .4 },
  { text: 'ROOMS', sub: 'WEEKLY RATES', bg: '#e7d7b0', fg: '#3a2a1a', frame: '#3a2a1a', rust: .6 },
];

export function buildStationArena(scene, { origin = new THREE.Vector3(), quality = 'auto' } = {}) {
  const K = createKit(scene, { origin, quality, seed: 4419, signs: SIGNS, name: 'tdm-station' });
  const H = K.half, LOW = K.LOW;
  const DECK = 4.8, S = stairRun(DECK);
  const MZ = fn => { fn(1); fn(-1); };

  // ---- ground: grass, the old highway, the lot ----
  K.bx('dirt', -110, 110, -.1, -.05, -110, 110, '#5e5346', { ao: false });
  K.bx('grass', -H, H, -.05, 0, -H, H, '#ffffff', { ao: false });
  K.bx('asphalt', -4.6, 4.6, .005, .03, -H, H, '#ffffff', { ao: false });
  K.bx('asphalt', -28, -8, .005, .025, -14.2, -.2, '#ffffff', { ao: false }); // pump court
  K.bx('concrete', 6.2, 11.2, .0, .04, -18.2, 4.3, '#c9c3b6', { ao: false }); // motel walk
  for (let z = -28; z <= 28; z += 8) K.bx('vc', -.15, .15, .03, .045, z, z + 2.2, '#e8c14a', { ao: false });

  K.bounds(8);
  K.chain(-H + .35, -(H - .25), H - .35, -(H - .25), 2.3);
  K.chain(-H + .35, H - .25, H - .35, H - .25, 2.3);
  K.chain(-(H - .25), -H + .35, -(H - .25), H - .35, 2.3);
  K.chain(H - .25, -H + .35, H - .25, H - .35, 2.3);
  K.skyline(50, 78, LOW ? 8 : 14, ['#6a675f', '#7a6a58', '#5a6058', '#4e5550']);

  // spawn screens across the highway. Walk around either end.
  MZ(s => {
    const z = s * 22.35;
    K.bx('concrete', -24, 24, 0, 3.4, z - .16, z + .16, '#9a907f');
    K.wall(-24, 24, z - .16, z + .16, 3.4, 'screen');
    K.sign(s < 0 ? 4 : 5, 0, 2.35, z + s * .34, 3.6, 1.5, s < 0 ? Math.PI : 0);
    K.lamp(-20, s * 26.4, 0, 5.4);
    K.lamp(20, s * 26.4, Math.PI, 5.4);
  });

  // ---- gas canopy (roof is visual — posts are the only solid) and the shop behind it ----
  K.bx('metal', -26.2, -10.6, 4.25, 4.55, -13.6, -.4, '#c9ccd0', { ao: false });
  K.bx('vc', -26.2, -10.6, 4.05, 4.28, -13.6, -13.35, '#b42318', { ao: false });
  K.sign(0, -18.4, 3.55, -13.7, 3.4, 1.15, 0);
  for (const [x, z] of [[-25.4, -12.8], [-11.4, -12.8], [-25.4, -1.2], [-11.4, -1.2]]) {
    K.cyl('vc', .14, .16, 4.25, x, 0, z, '#d0d3d6', 8);
    K.wall(x - .2, x + .2, z - .2, z + .2, 4.25, 'post');
  }
  // pumps
  for (const z of [-9.2, -4.6]) {
    K.bx('concrete', -18.3, -15.1, 0, .18, z - .7, z + .7, '#b7b2a8');
    K.bx('metal', -17.3, -16.1, .18, 1.35, z - .28, z + .28, '#c0392b');
    K.climb(-18.4, -15.0, z - .75, z + .75, 1.35, 'pump');
    if (!LOW) K.box('vc', -16.7, 1.15, z, .15, .5, .15, '#222', 0, 0, 0, { ao: false });
  }
  K.sign(6, -14.2, 1.5, -8.8, 1.5, .7, Math.PI / 2);
  K.sign(1, -12.2, 2.2, -2.2, 2.2, 1.0, -Math.PI / 2);

  // shop: glass front toward the court (south), door on the east
  K.wallRun('z', -27.1, 1.6, 12.6, 3.4, [], 'plaster', '#e6dcc8', 'shop');
  K.wallRun('z', -15.05, 1.6, 12.6, 3.4, [{ at: 7.2, w: 1.45 }], 'plaster', '#e6dcc8', 'shop');
  K.wallRun('x', 1.6, -27.1, -15.05, 3.4, [], 'plaster', '#e7decc', 'shop');
  K.wallRun('x', 12.6, -27.1, -15.05, 3.4, [], 'plaster', '#e7decc', 'shop');
  K.win(-21, 1.15, 1.6, 2.4, 1.15, 'x', .3);
  K.win(-24.6, 1.75, 1.6, 1.5, 1.15, 'x', .3);
  K.sign(0, -20.5, 2.7, 1.35, 2.8, .85, 0);
  K.bx('wood', -24.6, -22.2, .05, .95, 4.2, 8.6, '#7a5a3c');
  K.climb(-24.6, -22.2, 4.2, 8.6, .95, 'counter');
  K.box('vc', -25.6, .2, 10.2, .7, 1.7, .7, '#d8d4cc');
  K.wall(-25.95, -25.25, 9.85, 10.55, 1.9, 'fridge');
  K.layer('gasshop', -26.8, -15.3, 1.9, 12.3);
  K.bx('roof', -27.4, -14.7, 3.25, 3.5, 1.3, 13, '#6e5a4e', { ao: false });
  K.layer(null);
  K.bush(-13.2, 3.4, .75);
  if (!LOW) K.weeds(-22, 1.2, 5, 1.2);

  // ---- motel strip (one storey). Some doors are open, some are boarded. ----
  const rooms = [[-18, -13.6, true], [-13.6, -9.2, false], [-9.2, -4.8, true], [-4.8, -.4, false], [-.4, 4, true]];
  K.wallRun('z', 25.1, -18, 4, 3.05, [], 'siding', '#d9c7a4', 'motel');
  K.wallRun('x', -18, 11.05, 25.1, 3.05, [], 'siding', '#d9c7a4', 'motel');
  K.wallRun('x', 4, 11.05, 25.1, 3.05, [], 'siding', '#cbb992', 'motel');
  K.wallRun('z', 11.05, -18, 4, 3.05, rooms.filter(r => r[2]).map(r => ({ at: (r[0] + r[1]) / 2, w: 1.25 })), 'siding', '#e6d7b4', 'motel');
  for (const [z0, z1, open] of rooms) {
    if (z1 < 3.9) K.wallRun('x', z1, 11.15, 24.95, 3.05, [], 'plaster', '#e4dccb', 'motel');
    if (!open) K.bx('wood', 10.92, 11.2, .4, 2.15, (z0 + z1) / 2 - .55, (z0 + z1) / 2 + .55, '#6b5138'); // boarded door, solid via the wall run (no gap)
    const bedZ0 = z0 + .45, bedZ1 = z1 - .45;
    if (bedZ1 - bedZ0 > .8) { K.bx('vc', 22.6, 24.5, .2, .55, bedZ0, bedZ1, '#6d4a4a'); K.climb(22.6, 24.5, bedZ0, bedZ1, .55, 'bed'); }
  }
  K.sign(2, 11.2, 2.45, -16.2, 3.2, 1.1, Math.PI / 2);
  K.sign(7, 10.7, 2.15, 2.2, 2.2, .8, Math.PI / 2);
  K.sign(3, 10.75, 1.7, -11.2, 1.6, .6, Math.PI / 2);
  K.layer('motel', 11.4, 24.8, -17.7, 3.7);
  K.bx('roof', 10.7, 25.5, 2.95, 3.2, -18.3, 4.4, '#6a5348', { ao: false });
  K.layer(null);
  K.bush(8.6, -16.8, .7);
  if (!LOW) K.weeds(9.4, -8, 4, .6);
  K.lamp(8.6, -15.2, Math.PI / 2, 4.2);
  K.lamp(8.6, -.2, Math.PI / 2, 4.2);

  // ---- checkpoint: truck across the lanes, sandbag shoulders, tents, watchtower ----
  K.truck(0, 11.6, 0, '#6d7348', { cab: '#3e4a32', text: 4 });
  K.sandbags(-16, 14.6, -6.2, 14.6, 3);
  K.sandbags(6.4, 14.6, 15.2, 14.6, 3);
  K.sandbags(-14, 17.2, -7.5, 18.4, 3);
  K.barrier(-7.2, 9.2, .2, '#6d7348', '#d8d2c4');
  K.barrier(7.2, 9.2, -.15, '#6d7348', '#d8d2c4');
  K.tent(-21.5, 16.2, .15, 5.2, 3.5, '#5c6244');
  K.tent(-16.2, 19.4, -.2, 4.6, 3.4, '#4e5538');
  K.sign(4, -12.5, 1.7, 16.8, 2.4, 1.0, .4);
  K.sign(5, 6.5, 1.55, 13.4, 1.8, .8, .1);

  // watchtower: solid shaft, deck on top, stairs from the south (clear of the motel, which ends at z=4)
  K.bx('wood', 15.6, 21.1, 0, DECK, 13.6, 19.2, '#e4cba6');
  K.bx('wood', 15.45, 21.25, DECK, DECK + .1, 13.45, 19.35, '#d8c4a4', { ao: false });
  K.climb(15.6, 21.1, 13.6, 19.2, DECK, 'deck');
  const endZ = 14.15;
  K.stairs(18.35, endZ - S.len, 'n', 1.7, DECK, 'wood', '#9a7b57');
  const rail = (x0, x1, z0, z1) => { K.bx('vc', x0, x1, DECK, DECK + 1.05, z0, z1, '#5a4636'); K.climb(x0, x1, z0, z1, DECK + 1.05, 'rail'); };
  rail(15.75, 20.95, 18.9, 19.2);
  rail(15.6, 15.95, 13.8, 18.9);
  rail(20.75, 21.1, 13.8, 18.9);
  rail(16.2, 17.3, 13.6, 13.95);
  rail(19.4, 20.9, 13.6, 13.95);
  if (!LOW) {
    K.bx('wood', 16.3, 20.4, DECK + 1.05, DECK + 1.2, 17.6, 18.9, '#6b5340', { ao: false }); // a scrap roof over the back of the platform
    K.box('vc', 20.2, DECK + .4, 17.4, .45, .7, .45, '#3d4a32');
  }
  K.sign(4, 18.3, DECK + 1.5, 19.35, 2.2, .8, 0);

  // overgrown cars and trees — kept off the gates, the tower stairs and the shop door
  const cars = [[-20, -8.2, .4, '#5a6a58'], [-23.5, -5.2, -.6, '#7a5a48'], [7.4, -12.5, .15, '#6a7078'], [-7.2, -2.5, .9, '#8a4e3c'], [7.6, 2.4, -.2, '#4e5964'], [-7.4, 6.8, 1.2, '#6b7350'], [5.6, -19.4, .35, '#a09078']];
  for (const [x, z, ry, col] of cars) K.car(x, z, ry, col, { overgrown: true, rust: true });
  const trees = [[-30, -28, 1.3, 'pine'], [30, -26, 1.2, 'leafy'], [-30, 8, 1.35, 'pine'], [30, 8, 1.15, 'dead'], [-30, 28, 1.4, 'pine'], [30, 27, 1.25, 'leafy'], [-10, 26, 1.1, 'dead'], [12, -26, 1.15, 'leafy'], [-28, 18, 1.05, 'leafy'], [28, -8, 1.2, 'pine']];
  for (const [x, z, s, k] of trees) K.tree(x, z, s, k);
  if (!LOW) {
    K.bush(-8.5, -16, 1);
    K.bush(5.5, 20, .8);
    K.weeds(-26, 6, 6, 1.4);
    K.weeds(26, -18, 5, 1.2);
    K.weeds(0, 20, 5, 1);
    K.rubble(-6, 18, .7, 4);
  }
  // a short picket in front of the motel office, not across a lane
  K.picket(7.2, -17.6, 7.2, -14.2, '#e4ded0');

  const SR = [[-14, -27.2], [-6, -29.2], [2, -27.4], [10, -29.3], [16, -27.6], [0, -30.2]];
  const SB = SR.map(([x, z]) => [x, -z]);
  const ZS = [[18.3, 16.4, DECK], [-18, -6], [14, -8], [-8, 20], [2, 4], [16, -6], [-4, 9], [10, 18]];
  return K.finish({
    meta: STATION_META, spawnsRed: SR, spawnsBlue: SB, zombieSpawns: ZS,
    lanes: [{ name: 'gas lot', x: -18 }, { name: 'highway', x: 0 }, { name: 'motel', x: 16 }],
  });
}
