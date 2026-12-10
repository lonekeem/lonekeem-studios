// AQG-106 PvP-vs-vehicles proof (based on the AQG-105 harness): two private clients (room "test-…" = BroadcastChannel inside this browser only; never the real lobby, no scores posted).
// usage: node tools/pvp/e2e.mjs 852x393 [port]
import { chromium, devices } from 'playwright';
const VP = process.argv[2] || '852x393'; const [W, H] = VP.split('x').map(Number); const PORT = process.argv[3] || 4741;
const OUT = (process.env.OUT || '/workspace/atq-fixes-proof/') + VP + '-'; const log = (...a) => console.log('[' + VP + ']', ...a);
// Two separate Chrome instances (one software-GL context each); their BroadcastChannel traffic is relayed here, so the room stays private to this test.
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-features=ServiceWorker', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'];
const INIT = () => { const at = Date.now() - 86400000; if (!sessionStorage.getItem('i')) { sessionStorage.setItem('i', 1); localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', music: 0, hudv2: false, ctlRev: 3 })); localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.town.tut', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at, birthSetAt: at })); localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'QA Proof', createdAt: at, updatedAt: at })); }
  const bcs = []; window.BroadcastChannel = class { constructor(n) { this.name = String(n); this.onmessage = null; this._l = []; bcs.push(this); } postMessage(d) { if (!this.closed && window.__relayOut) window.__relayOut(this.name, JSON.stringify(d)); } close() { this.closed = true; } addEventListener(t, f) { if (t === 'message') this._l.push(f); } removeEventListener(t, f) { this._l = this._l.filter(x => x !== f); } };
  window.__relayIn = (n, str) => { const d = JSON.parse(str); for (const c of bcs) if (!c.closed && c.name === n) { const ev = { data: d }; try { c.onmessage && c.onmessage(ev); } catch (e) { console.error(e); } for (const f of c._l) try { f(ev); } catch (e) { console.error(e); } } }; };
let A = null, B = null; const brs = [];
const mk = async (other) => { const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ARGS }); brs.push(br); const ctx = await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent, serviceWorkers: 'block' });
  await ctx.route(/supabase\.co/, r => r.abort()); // nothing leaves the box: no lobby, no leaderboard, no realtime
  await ctx.exposeFunction('__relayOut', (n, str) => { const o = other(); if (o) o.evaluate(([n, str]) => window.__relayIn && window.__relayIn(n, str), [n, str]).catch(() => {}); });
  await ctx.addInitScript(INIT); return ctx.newPage(); };
A = await mk(() => B); B = await mk(() => A);
const b = { close: () => Promise.all(brs.map(x => x.close())) };
const room = 'test-pvp-' + Date.now().toString(36);
const unhide = p => p.evaluate(() => { document.getElementById('title')?.classList.add('hidden'); document.body.classList.add('mptown'); return true; });
const errs = []; for (const [n, p] of [['A', A], ['B', B]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' || /pvp/.test(m.text())) errs.push(n + ' console: ' + m.text().slice(0, 200)); }); }
const cdp = new Map(); const freeze = async (p, on) => { if (!cdp.has(p)) cdp.set(p, await p.context().newCDPSession(p)); await cdp.get(p).send('Page.setWebLifecycleState', { state: on ? 'frozen' : 'active' }); };
// the box is CPU-starved (software GL): freeze the other client while one takes its picture
const shot = async (p, other, path, o = {}) => { await freeze(other, true); try { await unhide(p); if (o.pre) await o.pre(); await p.waitForTimeout(o.wait ?? 3000); await p.screenshot({ timeout: 240000, path }); } finally { await freeze(other, false); } for (let i = 0; i < 30; i++) { const ok = await Promise.all([A, B].map(q => q.evaluate(() => window.__mpTown && window.__mpTown.peers() >= 1).catch(() => true))); if (ok.every(Boolean)) break; await A.waitForTimeout(1000); } await A.waitForTimeout(3000); }; // a long freeze can make the other client drop it; wait until they see each other again
const shotB = (path, o) => shot(B, A, path, o);
await Promise.all([A, B].map(p => p.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'domcontentloaded', timeout: 180000 })));
// let the app finish booting (intro -> title) BEFORE joining, otherwise the boot brings the title back over the town
for (const p of [A, B]) await p.waitForFunction(() => { const t = document.getElementById('title'); return t && getComputedStyle(t).display !== 'none' && !t.classList.contains('hidden'); }, null, { timeout: 240000 }).catch(() => log('title wait timed out'));
await A.waitForTimeout(3000);
const enter = (p, name, clan) => p.evaluate(async ({ room, name, clan }) => { document.getElementById('gateSkip')?.click(); document.getElementById('title')?.classList.add('hidden'); document.body.classList.add('mptown'); const Kc = await import('/src/mp/keemCustom.js'); const L = Kc.keemDefaultLook(); L.keemCustom = true; L.name = name; const tw = await import('/src/mp/town/town.js'); tw.enterTown({ look: L, room, clan, onExit: () => {} }); }, { room, name, clan });
await enter(A, 'QA Red', { id: 'qa-clan-red', name: 'Red Test', tag: 'RED' }); await A.waitForFunction(() => window.__mpTown && window.__mpTown.PV, null, { timeout: 240000 });
await enter(B, 'QA Blue', { id: 'qa-clan-blue', name: 'Blue Test', tag: 'BLU' }); await B.waitForFunction(() => window.__mpTown && window.__mpTown.PV, null, { timeout: 240000 });
const peerState = p => p.evaluate(() => { const t = window.__mpTown; return { peers: t.peers(), remotes: [...t.remotes.values()].map(r => ({ id: r.id, av: !!r.av, name: r.name })), id: t.net.id, rate: t.net.rate() }; });
for (let i = 0; i < 60; i++) { const a = await peerState(A), bb = await peerState(B); if (i % 10 === 0) log('peers', JSON.stringify(a), JSON.stringify(bb)); if (a.remotes.some(r => r.av) && bb.remotes.some(r => r.av)) break; if (i === 59) { log('peers never met; errors', JSON.stringify(errs.slice(0, 10))); await shot(A, B, OUT + 'dbg-A.png');  await b.close(); process.exit(1); } await A.waitForTimeout(2000); }
log('both in room', room);
const setup = () => { const t = window.__mpTown; t.setDay && t.setDay(.5); const Z = t.Z; if (Z && Z.zombies) for (const z of Z.zombies) { z.hp = 0; z.dead = true; z.root.visible = false; } return true; };
await A.evaluate(setup); await B.evaluate(setup); await A.evaluate(() => { window.__MP_DTCAP = .5; }); await B.evaluate(() => { window.__MP_DTCAP = .05; }); // Blue keeps the real clock until its death screen is captured // software GL runs ~2-5 fps here; let game time keep up with real time
// ---- scenario: Blue DRIVES a car on an open road; Red (different clan) shoots it, then throws a grenade; then clanmate and farm-safe-zone checks ----
await A.evaluate(() => { const t = window.__mpTown; t.bag.give('pistol', 1); t.bag.add('ammo_light', 120); t.bag.add('grenade', 3); t.equipWeapon('pistol'); t.GS.mag.pistol = 12; t.setPos(-6, 21.5); t.me.ry = Math.PI / 2; });
const carInfo = await B.evaluate(() => { const t = window.__mpTown; const c = t.cars().find(k => !k.driver && k.hp > 0 && !k.heavy && k.kind !== 'semi'); t.setPos(c.x + 2.2, c.z); t.enter(c); c.x = 0; c.z = 21.5; c.ry = 0; c.v = 0; c.sync && c.sync(); t.setPos(0, 21.5); t.me.hp = 100; t.me.prot = 0; return { id: c.id, kind: c.kind, drv: !!t.me.drv, hp: c.hp, L: c.L }; });
log('blue car', JSON.stringify(carInfo));
for (let i = 0; i < 60; i++) { const ok = await A.evaluate(() => { const t = window.__mpTown; const r = [...t.remotes.values()].find(r => r.av); return !!(r && r.car && Math.hypot(r.x - 0, r.z - 21.5) < 3.5); }); if (ok) break; await A.waitForTimeout(1000); }
await A.waitForTimeout(1500);
const seen = await A.evaluate(() => { const t = window.__mpTown; const r = [...t.remotes.values()].find(r => r.av); return r ? { drv: r.drv, ride: r.ride, car: !!r.car, x: +r.x.toFixed(2), y: +(r.y || 0).toFixed(2), z: +r.z.toFixed(2), carId: r.car && r.car.id } : null; });
log('red sees blue as', JSON.stringify(seen));
const hpB = () => B.evaluate(() => { const t = window.__mpTown, c = t.me.drv; return { hp: Math.round(t.me.hp), dead: t.me.dead, prot: t.me.prot, carHp: c ? Math.round(c.hp) : null, x: +t.me.x.toFixed(1), z: +t.me.z.toFixed(1) }; });
// scripted aim at Blue's seat (chest height or head height), real fireGun -> PvP ray test -> network -> Blue's damage
const aimAt = (dy) => A.evaluate((dy) => { const t = window.__mpTown; const AG = t.AG; if (!AG._aimOrig) AG._aimOrig = AG.aimRay; const r = [...t.remotes.values()].find(r => r.av); AG.aimRay = function () { const ray = AG._aimOrig.call(AG, 1, true); ray.origin.set(t.me.x, (t.me.y || 0) + 1.3, t.me.z); ray.direction.set(r.x - t.me.x, (r.y || 0) + dy - ((t.me.y || 0) + 1.3), r.z - t.me.z).normalize(); ray.near = 0; return ray; }; const h = t.PV.rayHit(AG.aimRay(), 60, 60); return h ? { t: +h.t.toFixed(2), st: h.st, head: h.head, mul: h.mul, car: !!h.car } : null; }, dy);
const shoot = (n) => A.evaluate(async (n) => { const t = window.__mpTown; const fr = () => new Promise(r => setTimeout(r, 160)); let shots = 0; for (let i = 0; i < n; i++) { t.GS.cd = 0; t.GS.rl = 0; if ((t.GS.mag.pistol || 0) < 2) t.GS.mag.pistol = 12; t.fireGun(); shots++; await fr(); } return { shots, last: t.S.lastShot }; }, n);
let am = await aimAt(.45); log('aim body', JSON.stringify(am));
const r0 = await A.evaluate(() => window.__mpTown.net.stats.sent);
const hb0 = await hpB(); log('blue before', JSON.stringify(hb0));
const s1 = await shoot(1); await B.waitForTimeout(500); const hb1 = await hpB(); log('1 body shot ->', JSON.stringify(hb1), 'dmg', hb0.hp - hb1.hp, 'car dmg', (hb0.carHp - hb1.carHp));
await shot(A, B, OUT + 'cars-1-red-shoots-driver.png', { wait: 500, pre: () => shoot(1) });
await B.waitForTimeout(500); const hb2 = await hpB(); log('blue after 2nd body shot', JSON.stringify(hb2));
await shotB(OUT + 'cars-2-blue-driving-hit.png', { wait: 300 });
// head / window shot
await B.evaluate(() => { const t = window.__mpTown; t.me.hp = 100; t.me.prot = 0; }); for (const dy of [.55, .75, .95, 1.1, 1.25]) { am = await aimAt(dy); log('aim head try', dy, JSON.stringify(am)); if (am && am.head) break; } const hh0 = await hpB(); await shoot(1); await B.waitForTimeout(500); const hh1 = await hpB(); log('1 head/window shot ->', JSON.stringify(hh1), 'dmg', hh0.hp - hh1.hp);
const rate = await A.evaluate(() => window.__mpTown.net.rate()); log('red net rate while shooting', JSON.stringify(rate));
// grenade: Red stands ~13 m west of the car and throws it east; blast hurts the driver (75%) and dents the car
await B.evaluate(() => { const t = window.__mpTown; t.me.hp = 100; t.me.prot = 0; });
await A.evaluate(() => { const t = window.__mpTown; t.setPos(-12.8, 21.5); t.me.ry = Math.PI / 2; t.setCam && t.setCam(Math.PI / 2, .2); }); await A.waitForTimeout(1800);
const hg0 = await hpB(); await A.evaluate(() => { window.__MP_DTCAP = .05; window.__mpTown.throwGren(); });
let hg1 = hg0; for (let i = 0; i < 60; i++) { await B.waitForTimeout(700); hg1 = await hpB(); if (hg1.hp < hg0.hp || hg1.dead > 0) break; }
const boom = await A.evaluate(() => window.__mpTown.S.lastBoom); log('grenade blast', JSON.stringify(boom), 'blue', JSON.stringify(hg1), 'dmg', hg0.hp - hg1.hp, 'car dmg', hg0.carHp - hg1.carHp);
await shot(A, B, OUT + 'cars-3-grenade-on-car.png', { wait: 200 }); await A.evaluate(() => { window.__MP_DTCAP = .5; });
// clanmate in a car: no damage
await B.evaluate(() => { const t = window.__mpTown; t.net.me.clan = { id: 'qa-clan-red', name: 'Red Test', tag: 'RED' }; t.net.hello(null, true); t.me.hp = 100; t.me.prot = 0; });
await A.evaluate(() => { const t = window.__mpTown; t.net.me.clan = { id: 'qa-clan-red', name: 'Red Test', tag: 'RED' }; t.net.hello(null, true); t.setPos(-6, 21.5); t.me.ry = Math.PI / 2; });
await A.waitForTimeout(2500); am = await aimAt(.45); log('aim clanmate in car', JSON.stringify(am)); const hc0 = await hpB(); await shoot(5); await B.waitForTimeout(600); const hc1 = await hpB();
await A.evaluate(() => { const t = window.__mpTown; const bid = [...t.net.peers.keys()][0]; const bp = t.net.peers.get(bid); t.net.evt({ t: 'pvph', to: bid, d: 80 }); t.net.evt({ t: 'boom', x: bp.s.x, z: bp.s.z }); }); await B.waitForTimeout(800); const hc2 = await hpB();
log('clanmate in car: before', JSON.stringify(hc0), 'after 5 shots', JSON.stringify(hc1), 'after forged hit + blast', JSON.stringify(hc2), 'blue stats', JSON.stringify(await B.evaluate(() => window.__mpTown.PV.stats)));
await shot(A, B, OUT + 'cars-4-clanmate-no-damage.png', { wait: 500, pre: () => shoot(1) });
// farm safe zone: different clan again, Blue parks inside the farm
await B.evaluate(() => { const t = window.__mpTown; t.net.me.clan = { id: 'qa-clan-blue', name: 'Blue Test', tag: 'BLU' }; t.net.hello(null, true); });
await A.evaluate(() => { const t = window.__mpTown; t.net.me.clan = { id: 'qa-clan-red', name: 'Red Test', tag: 'RED' }; t.net.hello(null, true); });
const farm = await B.evaluate(() => { const t = window.__mpTown; const F = t.FARM; let p = null; for (const [x, z] of [[590, -440], [585, -430], [600, -445], [575, -450]]) if (F && F.safeAt(x, z)) { p = [x, z]; break; } if (!p) return null; const c = t.me.drv; c.x = p[0]; c.z = p[1]; c.ry = 0; c.v = 0; c.sync && c.sync(); t.setPos(p[0], p[1]); t.me.hp = 100; t.me.prot = 0; return { p, safe: F.safeAt(p[0], p[1]) }; });
log('farm spot', JSON.stringify(farm));
if (farm) { await A.evaluate(([p]) => { const t = window.__mpTown; t.setPos(p[0] - 6, p[1]); t.me.ry = Math.PI / 2; }, [farm.p]); await A.waitForTimeout(3500); am = await aimAt(.45); log('aim in farm', JSON.stringify(am)); const hf0 = await hpB(); await shoot(5); await B.waitForTimeout(800); const hf1 = await hpB(); log('farm safe zone: before', JSON.stringify(hf0), 'after 5 shots', JSON.stringify(hf1)); }
log('page errors', JSON.stringify(errs.slice(0, 8)));
await b.close();
