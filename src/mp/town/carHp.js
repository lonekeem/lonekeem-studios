// AQG-153 car health model (pure, no THREE). Car.hp stays a 0-100 percentage (crash wear, delivery truck and the HUD all use it);
// each vehicle just has a different "max HP" toughness, so the same zombie hit takes fewer percent off a pickup or a semi.
const HEAVY = new Set(['truck', 'suv', 'suv-luxury', 'van', 'ambulance', 'boxtruck', 'military']);
/** sedan / coupe / hatch / taxi / police / sports ~100, pickup / SUV / van ~130, semi 180 */
export function maxHpOf(car) { if (!car) return 100; if (car.heavy || car.kind === 'semi') return 180; return HEAVY.has(car.kind) ? 130 : 100; }
/** apply `raw` absolute damage (in max-HP units) to a car; returns the raw amount really taken. hp (percent) never goes below 0. */
export function wearCar(car, raw) { if (!car || !(raw > 0) || car.hp <= 0) return 0; const m = maxHpOf(car), before = car.hp; car.hp = Math.max(0, car.hp - raw * 100 / m); return (before - car.hp) * m / 100; }
export const hpAbs = (car) => Math.round(((car && car.hp) || 0) * maxHpOf(car) / 100 * 10) / 10;
/** distance from (x,z) to the car's oriented hull rectangle (0 when inside), so zombies hit doors / hood instead of having to reach the centre */
export function hullDist(car, x, z) { const s = Math.sin(car.ry), c = Math.cos(car.ry), dx = x - car.x, dz = z - car.z, fwd = dx * s + dz * c, side = dx * c - dz * s, hl = (car.L || 4.5) / 2, hw = car.rad || 1; return Math.hypot(Math.max(0, Math.abs(fwd) - hl), Math.max(0, Math.abs(side) - hw)); }
/** the driven car a player stands in (driver or passenger), or null */
export function drivenCarOf(cars, p) { if (!p || !p.drv || !cars) return null; let best = null, bd = 1e9; for (const k of cars) { if (!k.driver || k.hp <= 0) continue; const d = Math.hypot(k.x - p.x, k.z - p.z); if (d < (k.L || 4.5) / 2 + 1.8 && d < bd) { bd = d; best = k; } } return best; }
