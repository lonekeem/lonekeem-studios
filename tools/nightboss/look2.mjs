// AQG-116 close-ups of the new zombies at an open spot (no parked cars). node tools/nightboss/look2.mjs 852x393 [port]
import { mk, boot, enter, unhide } from './lib.mjs';
const VP = process.argv[2] || '852x393', PORT = process.argv[3] || 5471; const OUT = (process.env.OUT || '/workspace/atq-nightboss-proof/') + VP + '-';
const log = (...a) => console.log('[' + VP + ']', ...a); const brs = []; const A = await mk(VP, null, brs);
const errs = []; A.on('pageerror', e => errs.push('pageerror: ' + e.message));
await boot(A, PORT); await enter(A, 'QA Look', 'test-nbl-' + Date.now().toString(36)); await A.waitForFunction(() => window.__mpTown && window.__mpTown.NB, null, { timeout: 240000 });
const spot = await A.evaluate(() => { const t = window.__mpTown, W = t.W; window.__MP_DTCAP = .5; t.setDay(.93); t.Z.killNear(0, 0, 900, 9999); t.Z.setTarget && t.Z.setTarget(0); t.NB.debug.start({ runners: 0, boss: false }); t.NB.state.mode = 2;
  const cars = (W.cars || []).map(c => [c.x, c.z]); let best = null; for (let z of [-72, -24, 24, 72]) for (let x = -120; x <= 120; x += 6) { const p = [x, z]; if (cars.some(c => Math.hypot(c[0] - x, c[1] - z) < 16)) continue; if (W.col.hit(x, z, 2.5) || W.col.hit(x + 8, z, 2.5) || W.col.hit(x - 6, z, 2.5)) continue; best = best || p; } return best; }); log('spot', JSON.stringify(spot)); const [sx, sz] = spot;
await A.evaluate(({ sx, sz }) => { const t = window.__mpTown, Z = t.Z; t.me.hp = 100; t.me.prot = 9999; t.setPos(sx, sz); t.me.ry = Math.PI / 2;
  const go = (kind, dx, dz, o = {}) => { const z = Z.nightSpawn(kind, { at: [sx + dx, sz + dz], opts: o }); z.speed = .001; z.root.rotation.y = -Math.PI / 2 + .35; return z; };
  window.__b = go('brute', 6.0, 0, { hp: 800, maxHp: 800 }); window.__r1 = go('nrunner', 3.4, -1.7); window.__r2 = go('nrunner', 3.6, 1.8); window.__b.root.rotation.y = -Math.PI / 2 - .5; t.NB.state.sid = window.__b.sid; t.NB.state.maxHp = 800; t.setCam && t.setCam(Math.PI / 2, .12, 4.2); }, { sx, sz });
await A.waitForTimeout(6000); await unhide(A); await A.screenshot({ path: OUT + 'closeup-a-front.png' }); log('a');
// camera behind the Brute (its back plate), then the side
await A.evaluate(({ sx, sz }) => { const t = window.__mpTown; t.setPos(sx + 11, sz); t.me.ry = -Math.PI / 2; window.__b.root.rotation.y = -Math.PI / 2; t.setCam && t.setCam(-Math.PI / 2, .1, 4.2); }, { sx, sz });
await A.waitForTimeout(6000); await unhide(A); await A.screenshot({ path: OUT + 'closeup-b-back.png' }); log('b');
await A.evaluate(({ sx, sz }) => { const t = window.__mpTown; t.setPos(sx + 6, sz - 7.5); t.me.ry = 0; t.setCam && t.setCam(0, .1, 4.0); window.__b.root.rotation.y = Math.PI / 2 ; }, { sx, sz });
await A.waitForTimeout(6000); await unhide(A); await A.screenshot({ path: OUT + 'closeup-c-side.png' }); log('c');
console.log('errs', JSON.stringify(errs.slice(0, 5))); await Promise.all(brs.map(b => b.close()));
