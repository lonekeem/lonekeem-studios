// AQG-116 two-client proof (host + guest in one PRIVATE test room; BroadcastChannel relayed between two local Chromes; Supabase blocked; never the real lobby).
// Checks: guest sees the host's Night Runners + Brute (kind, hp, banner, minimap), damage from BOTH players is credited, the pot is split by damage, both get paid,
// the whole town sees the announcement, send budget stays under 24 msg/s. node tools/nightboss/e2e2.mjs 852x393 [port]
import fs from 'fs'; import { mk, boot, enter, unhide } from './lib.mjs';
const VP = process.argv[2] || '852x393', PORT = process.argv[3] || 5471; const DIR = process.env.OUT || '/workspace/atq-nightboss-proof/'; fs.mkdirSync(DIR, { recursive: true }); const OUT = DIR + 'e2e-' + VP + '-';
const log = (...a) => console.log('[' + VP + ']', ...a); const brs = []; let A = null, B = null; A = await mk(VP, () => B, brs); B = await mk(VP, () => A, brs);
const errs = []; for (const [n, p] of [['A', A], ['B', B]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/texSubImage2D/.test(m.text())) errs.push(n + ' console: ' + m.text().slice(0, 160)); }); }
let fails = 0; const ok = (n, v, d) => { if (!v) fails++; log(v ? 'OK  ' : 'FAIL', n, d !== undefined ? JSON.stringify(d).slice(0, 500) : ''); };
await Promise.all([boot(A, PORT), boot(B, PORT)]); const room = 'test-nb2-' + Date.now().toString(36);
await enter(A, 'QA Red', room); await A.waitForFunction(() => window.__mpTown && window.__mpTown.NB, null, { timeout: 240000 }); await enter(B, 'QA Blue', room); await B.waitForFunction(() => window.__mpTown && window.__mpTown.NB, null, { timeout: 240000 });
for (let i = 0; i < 60; i++) { const a = await A.evaluate(() => [...window.__mpTown.remotes.values()].some(r => r.av)), b = await B.evaluate(() => [...window.__mpTown.remotes.values()].some(r => r.av)); if (a && b) break; if (i === 59) log('peers never met'); await A.waitForTimeout(1500); }
const who = await Promise.all([A, B].map(p => p.evaluate(() => ({ id: window.__mpTown.net.id, auth: window.__mpTown.Z.authority })))); log('clients', JSON.stringify(who));
const HOST = who[0].auth ? A : B, GUEST = who[0].auth ? B : A; const hid = (who[0].auth ? who[0] : who[1]).id, gid = (who[0].auth ? who[1] : who[0]).id; ok('exactly one zombie host', who[0].auth !== who[1].auth, who);
const setup = (p) => p.evaluate(() => { window.__MP_DTCAP = .5; const t = window.__mpTown; t.setDay(.93); t.Z.killNear(0, 0, 900, 9999); t.Z.setTarget && t.Z.setTarget(0); t.me.hp = 100; t.me.prot = 9999; t.bag.give('pistol', 1); t.bag.add('ammo_light', 60); t.equipWeapon('pistol'); t.setPos(-2, 21.5); t.me.ry = Math.PI / 2; });
await Promise.all([setup(A), setup(B)]); await A.waitForTimeout(1500);
const cash = (p) => p.evaluate(() => ({ c: window.__mpTown.bag.count('cash'), m: window.__mpTown.bag.count('medkit'), g: window.__mpTown.bag.count('grenade'), a: window.__mpTown.bag.count('ammo_light') }));
const c0 = { h: await cash(HOST), g: await cash(GUEST) };
// host starts the Nightfall pack (test hook) with the Brute 14 m ahead; hp 2 players = 1100
await HOST.evaluate(() => window.__mpTown.NB.debug.start({ runners: 2, at: [12, 21.5] }));
let gs = null; for (let i = 0; i < 80; i++) { gs = await GUEST.evaluate(() => { const t = window.__mpTown, N = t.NB, b = N.boss(); return { mode: N.state.mode, sid: N.state.sid, max: N.state.maxHp, kind: b && b.kind, hp: b && b.hp, banner: document.querySelector('#nbBanner.on .nbt')?.textContent, runners: t.Z.zombies.filter(z => z.nrunner && !z.dead).length }; }); if (gs.sid && gs.kind === 'brute' && gs.runners >= 2) break; await A.waitForTimeout(1500); }
log('guest view', JSON.stringify(gs)); ok('guest sees the Nightfall pack (Brute + 2 Night Runners)', gs.mode === 1 && gs.kind === 'brute' && gs.runners >= 2, gs); ok('Brute hp for 2 players = 1100 on both', gs.max === 1100 && gs.hp === 1100, gs);
const gb = await GUEST.evaluate(() => document.querySelector('#nbBanner .nbt')?.textContent); ok('guest got the Nightfall banner', /Nightfall — Runners & a Brute spotted in town!/.test(gb || ''), gb);
await unhide(GUEST); await GUEST.screenshot({ path: OUT + 'guest-sees-pack.png' });
await Promise.all([HOST, GUEST].map(p => p.evaluate(() => { for (const z of window.__mpTown.Z.zombies) if (z.nite) z.speed = .002; })));
// damage: the guest (real hit path -> zh message -> host) lands 40% via Z.hurt; the host lands 40%; then the guest finishes it
const hit = (p, dmg, head = false) => p.evaluate(({ dmg, head }) => { const t = window.__mpTown, b = t.NB.boss(); t.Z.hurt(b, dmg, { x: 1, z: 0 }, { head, player: true }); return b.hp; }, { dmg, head });
for (let i = 0; i < 4; i++) { await hit(GUEST, 110, true); await A.waitForTimeout(300); } await A.waitForTimeout(1500);
const hpHost = await HOST.evaluate(() => window.__mpTown.NB.boss().hp), hpGuest = await GUEST.evaluate(() => window.__mpTown.NB.boss().hp); ok('guest damage reached the host and everyone sees the same hp', Math.abs(hpHost - 660) < 2 && Math.abs(hpGuest - 660) < 25, { hpHost, hpGuest });
for (let i = 0; i < 2; i++) { await hit(HOST, 110, true); await A.waitForTimeout(200); }
const dm = await HOST.evaluate(() => window.__mpTown.NB.boss().dmgBy); log('host damage map', JSON.stringify(dm)); ok('host tracks both players by id', dm && dm[Object.keys(dm).find(k => k !== 'me')] > 0 && dm.me > 0, dm);
await hit(GUEST, 99999, true); await A.waitForTimeout(3500);
const res = {}; for (const [k, p] of [['host', HOST], ['guest', GUEST]]) res[k] = await p.evaluate(() => { const t = window.__mpTown, N = t.NB; return { kid: N.debug.paidKid, banner: document.querySelector('#nbBanner .nbt')?.textContent + ' | ' + document.querySelector('#nbBanner .nbs')?.textContent, feed: [...document.querySelectorAll('#pvpFeed .pf')].map(d => d.textContent), mode: N.state.mode }; });
log('after kill', JSON.stringify(res)); ok('both clients ran the same payout (same kill id)', res.host.kid && res.host.kid === res.guest.kid, [res.host.kid, res.guest.kid]);
ok('town-wide announcement on host and guest', /ARMORED BRUTE DOWN/.test(res.host.banner) && /ARMORED BRUTE DOWN/.test(res.guest.banner), [res.host.banner, res.guest.banner]);
const c1 = { h: await cash(HOST), g: await cash(GUEST) }; const dh = c1.h.c - c0.h.c, dg = c1.g.c - c0.g.c; log('payout host', dh, 'guest', dg);
ok('pot for 2 players = $475, split by damage, both paid', dh > 0 && dg > 0 && dh + dg === 475, { dh, dg }); ok('guest (more damage) earns more than host', dg > dh, { dh, dg });
ok('both got +30 ammo, +1 medkit, +1 grenade', [c1.h.a - c0.h.a, c1.g.a - c0.g.a].every(x => x === 30) && c1.h.m - c0.h.m === 1 && c1.g.m - c0.g.m === 1 && c1.h.g - c0.h.g === 1 && c1.g.g - c0.g.g === 1, { h: c1.h, g: c1.g });
await GUEST.waitForTimeout(500); await unhide(GUEST); await GUEST.screenshot({ path: OUT + 'guest-brute-down.png' });
const rate = await Promise.all([A, B].map(p => p.evaluate(() => ({ r: window.__mpTown.net.rate && window.__mpTown.net.rate(), bw: window.__mpTown.net.bw && window.__mpTown.net.bw() })))); log('net', JSON.stringify(rate)); ok('send rate under 24 msg/s on both', rate.every(x => x.r == null || (typeof x.r === 'number' ? x.r < 24 : true)), rate);
log('errors', JSON.stringify(errs.slice(0, 6))); fs.writeFileSync(OUT + 'results.json', JSON.stringify({ errs: errs.slice(0, 10), fails, dh, dg }, null, 1)); log(fails ? fails + ' FAILED' : 'ALL OK'); await Promise.all(brs.map(b => b.close())); process.exit(fails ? 1 : 0);
