// AQG-116 close-up visuals: Night Runner + Armored Brute, one private test client. node tools/nightboss/look.mjs 852x393 [port] [tag]
import { mk, boot, enter, unhide } from './lib.mjs';
const VP = process.argv[2] || '852x393', PORT = process.argv[3] || 5471, TAG = process.argv[4] || ''; const OUT = (process.env.OUT || '/workspace/atq-nightboss-proof/') + VP + '-' + TAG;
const log = (...a) => console.log('[' + VP + ']', ...a); const brs = []; const A = await mk(VP, null, brs);
const errs = []; A.on('pageerror', e => errs.push('pageerror: ' + e.message)); A.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); });
await boot(A, PORT); await enter(A, 'QA Look', 'test-nbl-' + Date.now().toString(36)); await A.waitForFunction(() => window.__mpTown && window.__mpTown.NB, null, { timeout: 240000 });
await A.evaluate(() => { window.__MP_DTCAP = .5; const t = window.__mpTown; t.setDay(.93); t.Z.killNear(0, 0, 900, 9999); t.setPos(-2, 21.5); t.me.ry = Math.PI / 2; t.me.hp = 100; });
await A.evaluate(() => { const t = window.__mpTown, Z = t.Z; Z.setTarget && Z.setTarget(0); const go = (kind, x, o = {}) => { const z = Z.nightSpawn(kind, { at: [x, 21.5], opts: o }); z.speed = .001; z.st = 'chase'; return z; }; window.__b = go('brute', 4.2, { hp: 800, maxHp: 800 }); window.__r1 = go('nrunner', 2.2); window.__r1.root.position.z = 19.4; window.__r2 = go('nrunner', 2.8); window.__r2.root.position.z = 23.6; t.NB.state.sid = window.__b.sid; t.NB.state.maxHp = 800; t.NB.state.mode = 1; t.setCam && t.setCam(Math.PI / 2, .1, 4.5); });
await A.waitForTimeout(6000); await unhide(A); await A.screenshot({ path: OUT + 'look-a.png' }); log('a');
await A.evaluate(() => { const t = window.__mpTown; window.__b.hp = 410; window.__b.root.position.x = 6.5; window.__r1.root.position.x = 3.0; t.setCam && t.setCam(Math.PI / 2, .05, 3.4); });
await A.waitForTimeout(5000); await unhide(A); await A.screenshot({ path: OUT + 'look-b.png' }); log('b');
console.log('errs', JSON.stringify(errs.slice(0, 5))); await Promise.all(brs.map(b => b.close()));
