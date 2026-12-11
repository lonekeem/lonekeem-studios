// AQG-116 solo proof: one client in a private test room. node tools/nightboss/solo.mjs 852x393 [port]
import { mk, boot, enter, unhide } from './lib.mjs';
const VP = process.argv[2] || '852x393', PORT = process.argv[3] || 5471; const OUT = (process.env.OUT || '/workspace/atq-nightboss-proof/') + VP + '-';
const log = (...a) => console.log('[' + VP + ']', ...a); const brs = []; const A = await mk(VP, null, brs);
const errs = []; A.on('pageerror', e => errs.push('pageerror: ' + e.message)); A.on('console', m => { if (m.type() === 'error' || /nightboss|Z\]|zed/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
await boot(A, PORT); await enter(A, 'QA Night', 'test-nb-' + Date.now().toString(36)); await A.waitForFunction(() => window.__mpTown && window.__mpTown.NB, null, { timeout: 240000 });
log('in town');
await A.evaluate(() => { window.__MP_DTCAP = .5; const t = window.__mpTown; t.setDay(.9); t.Z.killNear(0, 0, 900, 9999); t.bag.give('pistol', 1); t.bag.add('ammo_light', 60); t.equipWeapon('pistol'); t.setPos(-6, 21.5); t.me.ry = Math.PI / 2; t.setCam && t.setCam(Math.PI / 2, .12); });
await A.waitForTimeout(1500);
await A.evaluate(() => window.__mpTown.NB.debug.start({ runners: 3, at: [8, 21.5] }));
await A.waitForTimeout(2500); await unhide(A); await A.screenshot({ path: OUT + '1-banner.png' }); log('banner shot');
const st = () => A.evaluate(() => { const t = window.__mpTown, N = t.NB, b = N.boss(); return { mode: N.state.mode, sid: N.state.sid, rem: N.state.rem, t: N.state.t, hp: b && b.hp, max: N.state.maxHp, bpos: b && [b.root.position.x, b.root.position.z], runners: N.debug.liveRunners(), zombies: t.Z.zombies.filter(z => !z.dead).map(z => z.kind) }; });
for (let i = 0; i < 40; i++) { const s = await st(); if (s.sid) { log('state', JSON.stringify(s)); break; } await A.waitForTimeout(1500); }
await A.waitForTimeout(3000); await unhide(A); await A.screenshot({ path: OUT + '2-brute.png' }); log('brute shot', JSON.stringify(await st()));
console.log('errs', JSON.stringify(errs.slice(0, 8))); await Promise.all(brs.map(b => b.close()));
