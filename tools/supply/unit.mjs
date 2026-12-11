// AQG-115 unit checks (no browser): loot rolls, compass, zones outside the farm.
import { rollLoot, compass, ZONES, WEAPON_POOL, SD } from '../../src/mp/town/supplyDrop.js';
const FARM_RECT = { x0: 505, x1: 675, z0: -600, z1: -440 }; // same as farm.js FARM_RECT
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const a = rollLoot('abc1', []), b = rollLoot('abc1', []); ok(JSON.stringify(a) === JSON.stringify(b), 'same crate id => same loot');
let lo = 1e9, hi = 0, weapons = new Set(); for (let i = 0; i < 400; i++) { const r = rollLoot('c' + i, []); lo = Math.min(lo, r.cash); hi = Math.max(hi, r.cash); weapons.add(r.weapon); ok.n = 0; }
ok(lo >= 300 && hi <= 600, 'cash within $300-$600 (saw ' + lo + '..' + hi + ')'); ok(weapons.size >= 6, 'weapon variety: ' + [...weapons].join(','));
const r = rollLoot('x9', ['sniper', 'saw']); ok(r.weapon && !['sniper', 'saw'].includes(r.weapon), 'already-owned guns are skipped: ' + r.weapon);
const all = rollLoot('x9', WEAPON_POOL); ok(all.weapon === null && all.cash >= 300, 'owning every pool gun => no gun, still cash + ammo/meds/grenades');
const ids = r.items.map(i => i[0]); ok(['ammo_rifle', 'ammo_light', 'ammo_shell', 'medkit', 'bandage', 'grenade'].every(x => ids.includes(x)), 'ammo + first aid + grenades always present');
ok(compass(0, 10) === 'north' && compass(10, 0) === 'east' && compass(0, -10) === 'south' && compass(-10, 0) === 'west' && compass(7, 7) === 'northeast' && compass(-7, -7) === 'southwest', 'compass +z north, +x east');
const F = FARM_RECT; ok(ZONES.every(z => z.x < F.x0 - 200 || z.x > F.x1 + 200 || z.z > F.z1 + 200 || z.z < F.z0 - 200), 'all ' + ZONES.length + ' zones are far outside the farm safe zone');
ok(SD.MIN_S >= 180 && SD.MAX_S <= 240, 'drop interval 3-4 min'); ok(SD.HOLD_S === 1.5, 'hold 1.5 s');
process.exit(bad ? 1 : 0);
