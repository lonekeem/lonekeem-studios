// TDM map 1 - "Ghost Block": an evacuated 1960s suburb at dusk. A street with a turnaround at each end, two facing two-storey houses you can run through,
// fenced backyards, a flat-roof annex behind each house with stairs to a sniper deck, and a wrecked school bus jammed across the middle.
// Original layout (three lanes: west backyards / centre street / east backyards), mirrored north-south AND east-west so both teams get the same map.
// Lone Keem Studios.
import * as THREE from 'three';
import { createKit } from './kit.js';

export const GHOST_BLOCK_META = { id: 'ghostblock', name: 'Ghost Block', emoji: '🏚️', blurb: 'Evacuated suburb street. Two facing houses, a wrecked school bus, rooftop decks.', tip: 'Red team spawns at the south turnaround. Stairs behind each house reach the garage roof.', decks: [[-22.3, 0, 2.8], [22.3, 0, 2.8]] };
const SIGNS = [
  { text: 'PINE HOLLOW', sub: 'A NICE PLACE TO LIVE  •  EST. 1962', bg: '#2f4a3a', fg: '#f3ead2', frame: '#d9c27a' },
  { text: 'QUARANTINE', sub: 'NO ENTRY  •  BY ORDER OF THE STATE', bg: '#f2c230', fg: '#1a1a1a', stripe: '#1a1a1a', rust: .3 },
  { text: 'EVACUATION ROUTE', sub: '→  FOLLOW THE BUSES  →', bg: '#1c4f9c', fg: '#ffffff', frame: '#ffffff' },
  { text: 'SCHOOL BUS', bg: '#1a1a1a', fg: '#f0b323', rust: .2 },
  { text: 'FOR SALE', sub: 'HOLLOW REALTY', bg: '#b3261e', fg: '#ffffff', frame: '#ffffff' },
  { text: 'SLOW', sub: 'CHILDREN AT PLAY', bg: '#f5f1e6', fg: '#1a1a1a', frame: '#1a1a1a' },
  { text: 'DINER', sub: 'OPEN 24 HRS', bg: '#5a1220', fg: '#ff6b81', neon: true, rust: .2 },
  { text: 'STAY INSIDE', sub: 'HELP IS COMING', bg: '#e9e4d8', fg: '#8b1a1a', rust: 1 },
];

export function buildGhostBlockArena(scene, { origin = new THREE.Vector3(), quality = 'auto' } = {}) {
  const K = createKit(scene, { origin, quality, seed: 1962, signs: SIGNS, name: 'tdm-ghostblock' }); const H = K.half, LOW = K.LOW, R = K.R;
  const MZ = fn => { fn(1); fn(-1); }; const M4 = fn => { for (const sx of [1, -1]) for (const sz of [1, -1]) fn(sx, sz); };
  // ---- ground ----
  K.bx('dirt', -110, 110, -.09, -.06, -110, 110, '#6b604f', { ao: false });
  K.bx('grass', -H, H, -.06, 0, -H, H, '#ffffff', { ao: false });
  K.bx('asphalt', -6, 6, -.05, .01, -H, H, '#ffffff', { ao: false });
  MZ(s => { K.put('asphalt', new THREE.CylinderGeometry(10, 10, .06, 28).translate(0, -.02, s * 23.5), '#ffffff', { ao: false }); });
  for (const sx of [-1, 1]) { K.bx('concrete', sx > 0 ? 6 : -8.4, sx > 0 ? 8.4 : -6, 0, .12, -14, 14, '#d8d3c8', { ao: false }); K.bx('concrete', sx > 0 ? 5.9 : -6.1, sx > 0 ? 6.1 : -5.9, 0, .14, -14, 14, '#b9b4aa', { ao: false }); }
  for (let z = -13; z <= 13; z += 3.2) K.bx('vc', -.08, .08, .011, .02, z, z + 1.6, '#e8c14a', { ao: false }); // centre line
  MZ(s => { for (const sx of [-1, 1]) K.bx('concrete', sx * 8.4, sx * 12, 0, .03, -1, 1, '#c9c4b9', { ao: false }); }); // front paths
  // ---- boundary: tall wooden privacy fence east/west, chain-link north/south, quarantine signs ----
  K.bounds(8);
  for (const sx of [-1, 1]) { const x = sx * (H - .1); K.bx('wood', x - .1, x + .1, 0, 2.6, -H, H, '#9b7b58'); for (let z = -H; z <= H; z += 2.4) K.bx('vc', x - .14, x + .14, 0, 2.75, z - .07, z + .07, '#6d5338'); }
  MZ(s => { const z = s * (H - .1); K.chain(-H, z, H, z, 2.8); K.bx('concrete', -H, H, 0, .4, z - .2, z + .2, '#a9a49b'); K.sign(1, -14, 2.0, z - s * .25, 3.2, 1.6, s > 0 ? Math.PI : 0); K.sign(1, 14, 2.0, z - s * .25, 3.2, 1.6, s > 0 ? Math.PI : 0); });
  // backdrop: houses beyond the fences + skyline
  MZ(s => { for (let i = -3; i <= 3; i++) { const x = i * 12 + (R() - .5) * 3, z = s * (40 + R() * 4), w = 8 + R() * 2, d = 7 + R() * 2, h = 3 + (R() < .5 ? 2.8 : 0); const tint = ['#c9b79a', '#9fb2b8', '#c7c0a5', '#b49c8c'][(i + 5) % 4];
    K.bx('siding', x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2, tint); K.prism('roof', x, h, z, w + .6, d + .6, 2, '#6a5c55', 0); if (!LOW) { K.win(x - w / 4, 1.5, z - s * d / 2, 1.1, 1.2, 'x', .02); K.win(x + w / 4, 1.5, z - s * d / 2, 1.1, 1.2, 'x', .02); } } });
  for (const sx of [-1, 1]) for (let i = -2; i <= 2; i++) { const z = i * 13, x = sx * (41 + R() * 4); K.bx('siding', x - 4, x + 4, 0, 5.6, z - 4.5, z + 4.5, ['#b8a68e', '#a8b5a0', '#c4b8a4'][(i + 3) % 3]); K.prism('roof', x, 5.6, z, 9, 8.6, 2.2, '#5f544e', Math.PI / 2); }
  K.skyline(58, 80, 18);
  K.tree(-36, -36, 1.4, 'pine'); K.tree(37, 35, 1.5, 'pine'); K.tree(36, -37, 1.3, 'dead'); K.tree(-37, 36, 1.4, 'pine');

  // ---- the two facing houses + annex decks (mirrored east-west) ----
  const tints = { '-1': '#cfe0e4', '1': '#efe2b8' };
  for (const sx of [-1, 1]) { const X = v => sx * v; const xa = Math.min(X(12), X(20)), xb = Math.max(X(12), X(20)); const front = sx < 0 ? 'e' : 'w', back = sx < 0 ? 'w' : 'e';
    K.house({ x0: xa, x1: xb, z0: -5, z1: 5, tint: tints[sx], roof: sx < 0 ? '#5a4f4a' : '#6b4b3e', doors: [{ side: front, at: 0, w: 1.4 }, { side: 'n', at: X(18), w: 1.3 }, { side: 's', at: X(18), w: 1.3 }],
      wins: [{ side: front, at: 3 }, { side: front, at: -3 }, { side: 'n', at: X(14.2) }, { side: 's', at: X(14.2) }, { side: back, at: 4.1, w: .9 }, { side: back, at: -4.1, w: .9 }], split: { axis: 'z', at: X(16), door: [-.75, .75] }, layer: 'house' + sx });
    // porch steps + mailbox + bushes
    K.bx('wood', Math.min(X(12.13), X(11)), Math.max(X(12.13), X(11)), 0, .16, -1.2, 1.2, '#8a6a48');
    MZ(s => { K.bush(X(10.6), s * 3.3, .9); K.bush(X(10.4), s * 4.9, .8); });
    K.cyl('vc', .05, .05, 1.1, X(8.9), 0, 1.6, '#3a3a3a', 6); K.box('vc', X(8.9), 1.1, 1.6, .5, .3, .25, sx < 0 ? '#2b5fb8' : '#b8352b'); K.wall(X(8.9) - .1, X(8.9) + .1, 1.5, 1.7, 1.4, 'mailbox');
    // interior: front room (living) + back room (kitchen)
    const fx = X(14.4); K.box('vc', fx, .2, 3.2, .9, .45, 2.1, '#7a4a3a'); K.box('vc', X(14.85), .65, 3.2, .22, .5, 2.1, '#6a3e30'); K.climb(Math.min(X(13.95), X(15)), Math.max(X(13.95), X(15)), 2.15, 4.25, .9, 'couch');
    K.box('wood', X(13.6), .2, -3.0, .5, .55, 1.6, '#6b4a2e'); K.box('vc', X(13.62), .75, -3.0, .08, .6, 1.1, '#151515'); K.climb(Math.min(X(13.3), X(13.9)), Math.max(X(13.3), X(13.9)), -3.8, -2.2, .76, 'tv');
    K.box('wood', X(14.6), .2, -.4, 1.0, .42, .6, '#7c5a3a'); K.climb(Math.min(X(14.1), X(15.1)), Math.max(X(14.1), X(15.1)), -.7, -.1, .62, 'table');
    K.box('vc', X(19.35), .2, -3.0, .7, .78, 3.0, '#e6e1d6'); K.box('vc', X(19.35), .98, -3.0, .74, .06, 3.04, '#3a3a3a'); K.climb(Math.min(X(19.0), X(19.73)), Math.max(X(19.0), X(19.73)), -4.5, -1.5, .98, 'counter');
    K.box('vc', X(19.4), .2, 4.1, .7, 1.8, .7, '#d9d9d2'); K.wall(Math.min(X(19.05), X(19.75)), Math.max(X(19.05), X(19.75)), 3.75, 4.45, 2.0, 'fridge');
    K.box('wood', X(19.0), .2, 1.8, 1.0, .58, 1.3, '#8b6b45'); K.climb(Math.min(X(18.5), X(19.5)), Math.max(X(18.5), X(19.5)), 1.15, 2.45, .78, 'table');
    // annex (closed garage, flat roof deck at 2.8 m) behind the house
    const ax0 = Math.min(X(20.13), X(24.5)), ax1 = Math.max(X(20.13), X(24.5)); K.bx('brick', ax0, ax1, 0, 2.8, -3, 3, '#d7c3b5'); K.bx('concrete', ax0 - .05, ax1 + .05, 2.8, 2.86, -3.05, 3.05, '#a5a097', { ao: false }); K.climb(ax0, ax1, -3, 3, 2.8, 'deck');
    const dx = X(24.5) + sx * .02; for (let i = 0; i < 9; i++) K.bx('vc', Math.min(dx, dx + sx * .06), Math.max(dx, dx + sx * .06), .1 + i * .25, .3 + i * .25, -2, 2, i % 2 ? '#8e9499' : '#7d8388', { ao: false }); // roller door
    const rx0 = Math.min(X(24.38), X(24.5)), rx1 = Math.max(X(24.38), X(24.5)); K.bx('vc', rx0, rx1, 2.86, 3.9, -3, 3, '#5d6166'); K.wall(rx0, rx1, -3, 3, 3.9, 'rail');
    MZ(s => { const z0 = s * 2.86, z1 = s * 3.0; const ra = Math.min(X(24.5), X(23.45)), rb = Math.max(X(24.5), X(23.45)), rc = Math.min(X(21.75), X(20.13)), rd = Math.max(X(21.75), X(20.13));
      K.bx('vc', ra, rb, 2.86, 3.9, Math.min(z0, z1), Math.max(z0, z1), '#5d6166'); K.wall(ra, rb, Math.min(z0, z1), Math.max(z0, z1), 3.9, 'rail'); K.bx('vc', rc, rd, 2.86, 3.9, Math.min(z0, z1), Math.max(z0, z1), '#5d6166'); K.wall(rc, rd, Math.min(z0, z1), Math.max(z0, z1), 3.9, 'rail');
      K.stairs(X(22.6), s * 7.64, s > 0 ? 's' : 'n', 1.6, 2.8, 'wood', '#9a7b57'); });
    if (!LOW) { K.box('vc', X(22), 2.86, -1.8, .9, .8, .9, '#6f7a5e'); K.climb(Math.min(X(21.55), X(22.45)), Math.max(X(21.55), X(22.45)), -2.25, -1.35, 3.66, 'ac'); }
  }

  // ---- centre street: wrecked school bus, trucks, cars, barricades ----
  K.bus(0, 0, .42, { rust: true });
  K.car(-3.6, 3.9, .1, '#7c8c6a', { rust: true }); K.car(3.6, -3.9, .1, '#8a5a4a', { rust: true });
  MZ(s => { K.truck(-2.4, s * 19.2, s > 0 ? Math.PI + .06 : .06, '#d8d2c4', { cab: '#3e6e4a', text: 2 }); K.barrier(4.6, s * 18.6, s * .5); K.barrier(4.2, s * 20.8, -s * .3);
    K.car(3.4, s * 12, Math.PI / 2 + s * .25, '#5a6e8a', { rust: true }); K.car(-3.8, s * 9.6, Math.PI / 2 - s * .15, '#a39b8a', { burnt: true });
    K.dumpster(-7.2, s * 15.5, Math.PI / 2, '#3d6b52'); K.crate(7.4, s * 16, 1.1, .3); K.crate(7.3, s * 17.2, 1.0, .1, 0, '#a37d4f');
    for (const sx of [-1, 1]) { K.lamp(sx * 7.6, s * 8, sx < 0 ? 0 : Math.PI); }
    K.pole(-8.1, s * 1.5 + s * 11, 8.5); });
  // ---- yards (each quadrant the same): fences, shed, swing set, junk, trees ----
  M4((sx, sz) => { const X = v => sx * v, Z = v => sz * v;
    // fence line between yard and the turnaround (gaps for the backyard lane and the front yard)
    K.picket(X(31.8), Z(14), X(27.6), Z(14)); K.picket(X(25.2), Z(14), X(13.6), Z(14)); K.picket(X(11.2), Z(14), X(8.6), Z(14));
    K.picket(X(8.6), Z(6.2), X(8.6), Z(14)); // front yard edge
    // shed (solid, roof walkable? no - pitched)
    K.bx('wood', Math.min(X(27.2), X(30.4)), Math.max(X(27.2), X(30.4)), 0, 2.3, Math.min(Z(8.4), Z(11.4)), Math.max(Z(8.4), Z(11.4)), sx < 0 ? '#8c6b4a' : '#7d6a55'); K.prism('roof', X(28.8), 2.3, Z(9.9), 3.6, 3.4, .9, '#5b4d45', Math.PI / 2); K.wall(Math.min(X(27.2), X(30.4)), Math.max(X(27.2), X(30.4)), Math.min(Z(8.4), Z(11.4)), Math.max(Z(8.4), Z(11.4)), 3.2, 'shed');
    K.box('vc', X(27.17), .05, Z(9.9), .04, 1.9, 1.1, '#5a4430', 0, 0, 0, { ao: false });
    K.tree(X(29.6), Z(4.2), 1.05, R() < .5 ? 'dead' : 'leafy'); K.bush(X(26.2), Z(12.4)); K.barrel(X(25.6), Z(6.1), '#7b3b2a'); K.tires(X(30.6), Z(1.3));
    K.crate(X(13.8), Z(9.4), 1.15, .2); K.crate(X(13.9), Z(10.6), 1.0, -.15, 0, '#9a7448'); K.bush(X(9.8), Z(9.0), 1.1);
    // swing-set frame (legs solid, crossbar overhead)
    if (!LOW) { const sxp = X(17.5), szp = Z(9.5); for (const e of [-1.4, 1.4]) { K.box('vc', sxp + e, 0, szp, .07, 2.3, .07, '#a03a2c', 0, .38, 0, { ao: false }); K.box('vc', sxp + e, 0, szp, .07, 2.3, .07, '#a03a2c', 0, -.38, 0, { ao: false }); K.wall(sxp + e - .1, sxp + e + .1, szp - .8, szp + .8, 2.2, 'swing'); } K.cylH('vc', .05, 3, sxp, 2.25, szp, '#8a2e22'); K.box('vc', sxp - .5, .55, szp, .45, .05, .2, '#222'); K.box('vc', sxp + .5, .55, szp, .45, .05, .2, '#222'); }
    else K.wall(X(17.5) - 1.5, X(17.5) + 1.5, Z(9.5) - .1, Z(9.5) + .1, 2.2, 'swing');
    K.car(X(23.5), Z(10.6), sx * .2 + (sz > 0 ? 0 : 0), sx < 0 ? '#6b7a5b' : '#7a5b5b', { overgrown: true });
    K.weeds(X(30), Z(12.5), 6); K.weeds(X(21), Z(4), 5); K.rubble(X(10), Z(12.2), .8, 4);
  });
  // ---- spawn screens across the cul-de-sac so no red spawn can see a blue spawn. Corner gaps (past x ±27) stay open. ----
  MZ(s => {
    const z = s * 22.6;
    K.bx('concrete', -27.2, 27.2, 0, 3.3, z - .16, z + .16, '#e4e0d6');
    K.wall(-27.2, 27.2, z - .16, z + .16, 3.3, 'screen');
  });
  // ---- spawn ends (turnarounds): low walls, sign monuments, planters ----
  MZ(s => { const z = s * 29.2; K.bx('brick', -3.2, 3.2, 0, 1.1, z - .4, z + .4, '#b9876a'); K.sign(0, 0, 2.4, z - s * .45, 4.4, 2.2, s > 0 ? Math.PI : 0); K.wall(-3.2, 3.2, z - .4, z + .4, 3.6, 'monument'); K.bx('vc', -2.2, -1.9, 1.1, 3.5, z - .1, z + .1, '#3a3a3a'); K.bx('vc', 1.9, 2.2, 1.1, 3.5, z - .1, z + .1, '#3a3a3a');
    for (const sx of [-1, 1]) { K.bx('concrete', sx * 9 - 1, sx * 9 + 1, 0, .6, s * 22 - 1, s * 22 + 1, '#9d988f'); K.climb(sx * 9 - 1, sx * 9 + 1, s * 22 - 1, s * 22 + 1, .6, 'planter'); K.bush(sx * 9, s * 22, .9, false); }
    // spawn screens: a wrecked panel van + a billboard wall on each side so nobody can see the other spawn
    for (const sx of [-1, 1]) { const bxp = sx * 16.5, bz = s * 19.5; K.bx('wood', bxp - 3, bxp + 3, 0, 3.4, bz - .15, bz + .15, '#7a6248'); K.sign(sx < 0 ? 4 : 7, bxp, 2.1, bz - s * .2, 5.2, 2.4, s > 0 ? Math.PI : 0); K.sign(sx < 0 ? 5 : 6, bxp, 2.1, bz + s * .2, 5.2, 2.4, s > 0 ? 0 : Math.PI); K.wall(bxp - 3, bxp + 3, bz - .15, bz + .15, 3.4, 'billboard'); }
    K.car(-14.5, s * 25.5, .35, '#4b5563', { rust: true }); K.car(14, s * 26.5, -.25, '#8b7355', { rust: true });
    K.sign(2, -22.5, 2.6, s * 30.8, 3.4, 1.7, s > 0 ? Math.PI : 0);
  });
  const SR = [[-22, -27], [-14.5, -29.5], [-7, -26], [7, -26], [14.5, -29.5], [22, -27], [-25, -30.5], [25, -30.5]];
  const SB = SR.map(([x, z]) => [-x, -z]);
  const ZS = [[-29, -2.5], [29, 2.5], [-26.5, 16.5], [26.5, -16.5], [0, 7.5], [0, -7.5], [-16.5, 13], [16.5, -13]];
  return K.finish({ meta: GHOST_BLOCK_META, spawnsRed: SR, spawnsBlue: SB, zombieSpawns: ZS, lanes: [{ name: 'west yards', x: -26 }, { name: 'street', x: 0 }, { name: 'east yards', x: 26 }] });
}
