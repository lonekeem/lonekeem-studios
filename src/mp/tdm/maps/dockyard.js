// TDM map 3 - "Dockyard": a freight pier. Water and a quay wall on the west, a row of stacked
// containers with stairs up to a catwalk, a crane over the basin, and a warehouse whose north
// office is a solid block with a roof deck. Original layout. Lone Keem Studios.
import * as THREE from 'three';
import { createKit, stairRun } from './kit.js';

export const DOCKYARD_META = {
  id: 'dockyard', name: 'Dockyard', emoji: '⚓',
  blurb: 'Freight pier. Quay wall, stacked containers, a crane, catwalks and a warehouse deck.',
  tip: 'Red team spawns at the south gate. Stairs climb the container catwalk and the warehouse deck.',
  decks: [[4, 0, 5.2], [23.5, 7.4, 3.84]],
};
const SIGNS = [
  { text: 'PIER 4', sub: 'HALE FREIGHT', bg: '#0e3a4a', fg: '#e7f4f2', frame: '#d7b15a' },
  { text: 'HALE FREIGHT', sub: 'NO TRESPASSING', bg: '#8a2a1c', fg: '#f8efe4', frame: '#f8efe4' },
  { text: 'CUSTOMS', sub: 'PAPERS READY', bg: '#1d3f86', fg: '#ffffff', frame: '#ffffff', rust: .3 },
  { text: 'KEEP CLEAR', sub: 'CRANE SWING', bg: '#f0c014', fg: '#1a1a1a', stripe: '#1a1a1a' },
  { text: 'CRANE 2', sub: 'OUT OF ORDER', bg: '#2a2e32', fg: '#f0c014', rust: .5 },
  { text: 'NO SMOKING', sub: 'FUEL ON THE DOCK', bg: '#f2f0e8', fg: '#9a1c1c', frame: '#1a1a1a' },
  { text: 'WAREHOUSE', sub: 'BAY 3', bg: '#3e4a3a', fg: '#f3f0e4', frame: '#d8d2c4' },
  { text: 'COLD STORE', sub: 'KEEP SHUT', bg: '#d8e4ee', fg: '#1a3a4a', frame: '#1a3a4a', rust: .4 },
];

export function buildDockyardArena(scene, { origin = new THREE.Vector3(), quality = 'auto' } = {}) {
  const K = createKit(scene, { origin, quality, seed: 8811, signs: SIGNS, name: 'tdm-dockyard' });
  const H = K.half, LOW = K.LOW;
  const TOP = 5.2, WH = 3.84, ST = stairRun(TOP), SW = stairRun(WH);

  // ---- basin, quay, pier slab ----
  K.bx('dirt', -110, 110, -.2, -.08, -110, 110, '#5c5144', { ao: false });
  K.bx('water', -H, -10.55, -.02, .05, -H, H, '#9fd7e2', { ao: false });
  K.wall(-H - 1, -8, -H - 1, H + 1, 4.5, 'quay');
  K.bx('concrete', -10.5, -8, 0, 1.55, -H, H, '#8f8b84');
  K.bx('concrete', -8.15, -7.7, 1.15, 1.55, -H, H, '#b7b2a8', { ao: false });
  for (let z = -28; z <= 28; z += 7) K.bx('concrete', -14.5, -10.6, -1.3, -.2, z - .35, z + .35, '#7a756e', { ao: false });
  K.bx('concrete', -7.9, H, -.02, .03, -H, H, '#c4bfb4', { ao: false });
  // grated catwalk along the quay (a low step, not a wall)
  K.bx('metal', -7.7, -5.6, .03, .1, -H + 1, H - 1, '#9aa0a4', { ao: false });
  K.climb(-7.7, -5.6, -H + 1, H - 1, .1, 'grate');
  if (!LOW) for (let z = -24; z <= 24; z += 6) K.bx('vc', -6.7, -6.55, .1, .55, z - .08, z + .08, '#5c6166', { ao: false });

  K.bounds(8);
  K.chain(-6, -(H - .25), H - .4, -(H - .25), 2.4);
  K.chain(-6, H - .25, H - .4, H - .25, 2.4);
  K.chain(H - .25, -H + .4, H - .25, H - .4, 2.4);
  K.skyline(52, 80, LOW ? 8 : 14, ['#5e656c', '#6a6258', '#4d555c', '#7d756c']);

  // spawn screens on the pier. The west gap (along the quay) and the east gap are the ways out.
  const MZ = fn => { fn(1); fn(-1); };
  MZ(s => {
    const z = s * 23.05;
    K.bx('concrete', -4, 28, 0, 3.5, z - .18, z + .18, '#a9a49b');
    K.wall(-4, 28, z - .18, z + .18, 3.5, 'screen');
    K.sign(s < 0 ? 0 : 2, 12, 2.4, z + s * .36, 4.4, 1.7, s < 0 ? Math.PI : 0);
    K.lamp(-2.2, s * 26, 0, 5.2);
    K.lamp(26.5, s * 26.2, Math.PI, 5.2);
  });

  // ---- stacked containers: three long boxes, two high, stairs at both ends ----
  const colors = ['#2f6f8a', '#a33b2e', '#c4a15a'];
  for (const z of [-6.15, 0, 6.15]) {
    K.container(4, 0, z, Math.PI / 2, colors[(z + 7) | 0] || colors[0]);
    K.container(4, 2.6, z, Math.PI / 2, colors[((z + 8) / 3) | 0] || colors[1], { col: true });
  }
  // catwalk rails along the long sides, open at the stair landings
  K.climb(2.52, 2.88, -8.5, 8.5, TOP + 1.05, 'rail');
  K.climb(5.12, 5.48, -8.5, 8.5, TOP + 1.05, 'rail');
  K.bx('metal', 2.52, 2.88, TOP, TOP + 1.05, -8.5, 8.5, '#4e545a');
  K.bx('metal', 5.12, 5.48, TOP, TOP + 1.05, -8.5, 8.5, '#4e545a');
  if (!LOW) K.bx('metal', 2.9, 5.1, TOP, TOP + .06, -8.9, 8.9, '#b7bcc0', { ao: false });
  const southEnd = -8.63, northEnd = 8.63;
  K.stairs(4, southEnd - ST.len, 'n', 2.05, TOP, 'metal', '#8d949a');
  K.stairs(4, northEnd + ST.len, 's', 2.05, TOP, 'metal', '#8d949a');
  K.sign(1, 5.7, 2.3, -6.15, 2.6, 1.2, Math.PI / 2);

  // loose containers as cover (one high — not a route up)
  K.container(12.2, 0, -7.2, 0, '#3d6b52');
  K.container(12.2, 0, 8.4, 0, '#8a5a2a');

  // ---- crane (mast and cab are solid; the boom over the water is visual) ----
  K.bx('metal', -5.1, -3.5, 0, 11.5, -1.1, .7, '#d0a322');
  K.wall(-5.1, -3.5, -1.1, .7, 11.5, 'crane');
  K.bx('metal', -5.3, -3.3, 8.2, 10.4, .7, 2.5, '#c4921c');
  K.wall(-5.3, -3.3, .7, 2.5, 10.4, 'crane');
  K.box('metal', -14.2, 10.6, -.15, 20, .42, .5, '#e6c04a', 0, 0, .06, { ao: false });
  K.box('metal', -13, 9.7, -.12, 16, .07, .07, '#6a5430', 0, 0, .06, { ao: false });
  if (!LOW) { K.cyl('vc', .08, .12, 1.2, -5.4, 10.4, 1.5, '#2a2a2a', 6); K.sign(4, -3.35, 6.2, .9, 1.3, .7, Math.PI / 2); }
  K.sign(3, -6.4, 2.3, -8, 2.6, 1.1, 0);

  // ---- warehouse: enterable bay, solid office block with a deck, stairs on the north face ----
  const WHH = 7.15;
  K.wallRun('z', 17.15, -12, 12, WHH, [{ at: 0, w: 4.2 }], 'brick', '#c4b5a4', 'warehouse');
  K.wallRun('z', 29.75, -12, 12, WHH, [], 'brick', '#b7a894', 'warehouse');
  K.wallRun('x', -12, 17.15, 29.75, WHH, [], 'brick', '#c4b5a4', 'warehouse');
  K.wallRun('x', 12, 17.15, 22.15, WHH, [], 'brick', '#c4b5a4', 'warehouse');
  K.wallRun('x', 12, 25.85, 29.75, WHH, [], 'brick', '#c4b5a4', 'warehouse');
  K.bx('brick', 22.15, 25.85, 3.2, WHH, 11.8, 12.2, '#c4b5a4', { ao: false }); // header over the stair slot
  K.sign(6, 16.85, 3.3, -4.2, 3.2, 1.3, -Math.PI / 2);
  K.sign(7, 16.85, 2.6, 6.2, 2.4, 1.0, -Math.PI / 2);
  // office: solid volume, flat deck
  K.bx('concrete', 17.55, 29.45, 0, WH, 4.05, 10.55, '#a8a49c');
  K.bx('concrete', 17.45, 29.55, WH, WH + .1, 3.95, 10.65, '#8f8b84', { ao: false });
  K.climb(17.55, 29.45, 4.05, 10.55, WH, 'deck');
  const rail = (x0, x1, z0, z1) => { K.bx('metal', x0, x1, WH, WH + 1.05, z0, z1, '#5a6066'); K.climb(x0, x1, z0, z1, WH + 1.05, 'rail'); };
  rail(17.7, 22.6, 10.25, 10.55);
  rail(25.4, 29.3, 10.25, 10.55);
  rail(17.7, 29.3, 4.05, 4.35);
  rail(29.15, 29.45, 4.4, 10.2);
  rail(17.55, 17.85, 4.4, 6.35);
  rail(17.55, 17.85, 8.45, 10.2);
  K.stairs(24, 9.85 + SW.len, 's', 2.0, WH, 'metal', '#9aa1a6');
  // roof over the whole shed, hidden while you are inside or on the deck
  K.layer('warehouse', 17.4, 29.6, -11.7, 11.7);
  K.bx('roof', 16.9, 30.1, 6.85, 7.15, -12.3, 12.3, '#c4a48c', { ao: false });
  K.layer(null);
  if (!LOW) { K.win(17.15, 2.2, -6.5, 1.6, 1.15, 'z', .3); K.win(17.15, 2.2, 8.6, 1.4, 1.05, 'z', .3); }
  // bay clutter, clear of the door (z -2.1..2.1 at x=17)
  K.crate(22, -8.2, 1.15, .15);
  K.crate(23.3, -7.4, 1.0, -.2, 0, '#9a7448');
  K.pallets(26.5, -6.5, 5, .2);
  K.barrel(20.5, -5.2, '#2f5d4a');
  K.barrel(21.3, -4.6, '#8a3a2a');
  K.box('wood', 26.8, .2, 1.2, 1.4, .9, 3.2, '#7a5a3a');
  K.climb(26.1, 27.5, -.4, 2.8, 1.1, 'bench');

  // yard clutter off the passages (quay gap x -8..-4, east gap x>28, stairs, door)
  K.barrel(8.5, -14, '#3a4a6a');
  K.crate(9.2, -15.2, 1.05, .4);
  K.dumpster(15.5, -16, .2, '#355e48');
  K.barrier(8, 16.5, .6);
  K.barrier(10.2, 17.6, -.2);
  K.pallets(9, 14.5, 4, .1);
  K.tires(14.5, 15.5, LOW ? 2 : 3);
  if (!LOW) { K.rubble(-5.5, 12, .8, 4); K.weeds(28, 18, 4, .7); }
  K.car(20, -16.5, .4, '#4e5964', { rust: true });
  K.truck(10.5, 19.4, .2, '#d8d2c4', { cab: '#8a2e24', text: 1 });
  MZ(s => { if (!LOW) K.lamp(16, s * 18, s < 0 ? 0 : Math.PI, 6); });

  const SR = [[2, -27.4], [10, -29.1], [18, -27.2], [24, -29.3], [6, -30.1], [14, -30.2]];
  const SB = SR.map(([x, z]) => [x, -z]);
  const ZS = [[4, 0, TOP], [23.5, 7.4, WH], [-5.2, -12], [8, -2], [14, 2], [22, -6], [8.5, 12], [24, -2]];
  return K.finish({
    meta: DOCKYARD_META, spawnsRed: SR, spawnsBlue: SB, zombieSpawns: ZS,
    lanes: [{ name: 'quay', x: -6 }, { name: 'containers', x: 4 }, { name: 'warehouse', x: 23 }],
    water: [[-H, -H, -8, H]],
  });
}
