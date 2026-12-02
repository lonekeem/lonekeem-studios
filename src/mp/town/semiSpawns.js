// AQG-99: where the semi rigs are. Cab variants: conv (day cab), sleeper, cabover. Trailers: box, reefer, flat (crates), logs, tanker.
// Rigs at the outpost truck stops are placed in the station's local frame (x along the pumps, z toward the road) so they sit on the new truck lots.
import { GAS_STATIONS } from './gas.js';

const st = id => GAS_STATIONS.find(s => s.id === id);
/** a rig parked in station-local coordinates, cab heading +x(local), trailer behind it */
function atStation(id, lx, lz, o) { const s = st(id), r = s.ry || 0, c = Math.cos(r), n = Math.sin(r);
  return Object.assign({ m: 'semi', x: s.x + lx * c - lz * n, z: s.z + lx * n + lz * c, ry: Math.PI / 2 - r, fuel: .3, lock: 0 }, o); }
const CABS = { red: '#b02a24', blue: '#2b5d9b', white: '#e6e6e0', orange: '#d9772a', green: '#2f6b4a', yellow: '#dfae2a', maroon: '#7a2a3a', teal: '#2a7b7b', slate: '#4a5058', navy: '#1f3a5c' };
const TRS = { white: '#d9dcd8', green: '#46603f', rust: '#8a3a2a', blue: '#2f5f8f', cream: '#dcd7c4', gray: '#8f979c', red: '#a8322c' };

export const SEMI_CARS = [
  // truck stops: three lots (River Gas, Pine Gas, Ridge Gas), three rigs each
  atStation('rivergas', -14, -1.0, { id: 's01', cab: 'sleeper', trailer: 'reefer', tint: CABS.blue, ttint: '#3a74b8' }),
  atStation('rivergas', -33, -1.0, { id: 's02', cab: 'conv', trailer: 'tanker', tint: CABS.white, ttint: '#c0392b', fuel: .6 }),
  atStation('rivergas', -23, -5.4, { id: 's03', cab: 'cabover', trailer: 'box', tint: CABS.orange, ttint: TRS.cream }),
  atStation('pinegas', -14, -1.0, { id: 's04', cab: 'conv', trailer: 'flat', tint: CABS.green, ttint: '#3a74b8' }),
  atStation('pinegas', -33, -1.0, { id: 's05', cab: 'sleeper', trailer: 'box', tint: CABS.maroon, ttint: TRS.white }),
  atStation('pinegas', -23, -5.4, { id: 's06', cab: 'cabover', trailer: 'reefer', tint: CABS.yellow, ttint: '#c0392b' }),
  atStation('ridgegas', -14, -1.0, { id: 's07', cab: 'sleeper', trailer: 'tanker', tint: CABS.red, ttint: '#2b5d9b' }),
  atStation('ridgegas', -33, -1.0, { id: 's08', cab: 'conv', trailer: 'box', tint: CABS.teal, ttint: TRS.blue }),
  atStation('ridgegas', -16, -5.4, { id: 's09', cab: 'cabover', trailer: 'flat', tint: CABS.slate, ttint: '#3a74b8' }),
  // other gas stations: one rig fuelling up / resting by the lot
  atStation('southgas', -14, -1.0, { id: 's10', cab: 'conv', trailer: 'logs', tint: CABS.orange }),
  atStation('quarrygas', -14, -1.0, { id: 's11', cab: 'sleeper', trailer: 'flat', tint: CABS.navy, ttint: '#3a74b8' }),
  atStation('woodsgas', -14, -1.0, { id: 's12', cab: 'conv', trailer: 'logs', tint: CABS.red }),
  // logging camp yard (dirt lots at x -80..-20 and 20..80, z -500..-420)
  { id: 's13', m: 'semi', cab: 'conv', trailer: 'logs', tint: CABS.green, x: -58, z: -462, ry: 0, fuel: .4, lock: 0 },
  { id: 's14', m: 'semi', cab: 'sleeper', trailer: 'logs', tint: CABS.maroon, x: -42, z: -452, ry: .06, fuel: .5, lock: 0 },
  { id: 's15', m: 'semi', cab: 'cabover', trailer: 'flat', tint: CABS.yellow, ttint: '#3a74b8', x: 48, z: -462, ry: Math.PI, fuel: .3, lock: 0 },
  // warehouse yard (Falls Freight) and the street beside it
  { id: 's16', m: 'semi', cab: 'sleeper', trailer: 'box', tint: CABS.blue, ttint: TRS.white, x: 153.5, z: -86.5, ry: Math.PI / 2, fuel: .5, lock: 0 },
  { id: 's17', m: 'semi', cab: 'conv', trailer: 'reefer', tint: CABS.white, ttint: '#3a74b8', x: 150, z: -69.6, ry: -Math.PI / 2, fuel: .5, lock: 0 },
  // roadsides on the highways
  { id: 's18', m: 'semi', cab: 'conv', trailer: 'tanker', tint: CABS.slate, ttint: '#c0392b', x: 222, z: 21.8, ry: Math.PI / 2, fuel: .25, lock: 0 },
  { id: 's19', m: 'semi', cab: 'sleeper', trailer: 'box', tint: CABS.teal, ttint: TRS.rust, x: 75, z: 138.6, ry: Math.PI / 2, fuel: .35, lock: 0 },
  // crashed / abandoned on the highway (jackknifed, off the lane so cars can still pass), low fuel
  { id: 's20', m: 'semi', cab: 'conv', trailer: 'box', tint: CABS.red, ttint: TRS.green, x: 346, z: 22.2, ry: Math.PI / 2 + .12, tOff: -1.05, fuel: .06, lock: 2, wreck: 1 },
  { id: 's21', m: 'semi', cab: 'cabover', trailer: 'flat', tint: CABS.orange, ttint: '#3a74b8', x: 478.4, z: -150, ry: .1, tOff: .95, fuel: .04, lock: 2, wreck: 1 },
  { id: 's22', m: 'semi', cab: 'sleeper', trailer: 'tanker', tint: CABS.white, ttint: '#c0392b', x: 2.8, z: -300, ry: Math.PI + .1, tOff: -.9, fuel: .03, lock: 2, wreck: 1 },
];

// trailers parked on their own (landing gear down): can be hitched to a cab by hand (the hand button near the kingpin)
export const TRAILER_SPAWNS = [
  { id: 't01', kind: 'box', tint: TRS.white, x: 131, z: -97, ry: Math.PI / 2 }, // the "FALLS FREIGHT" trailer at the warehouse (was a static prop)
  { id: 't02', kind: 'logs', x: 66, z: -440, ry: .15 },
  { id: 't03', kind: 'flat', tint: '#3a74b8', x: -70, z: -430, ry: -.1 },
  { id: 't04', kind: 'box', tint: TRS.rust, x: 238, z: 14, ry: Math.PI / 2 },
];
