// AQG-129 Most Wanted PvP bounty proof (adapted from tools/daily/bounty_e2e.mjs)
// AQG-105 PvP proof: two private clients (room "test-…" = BroadcastChannel inside this browser only; never the real lobby, no scores posted).
// usage: node tools/pvp/most_wanted_e2e.mjs 852x393 [port]
import { chromium, devices } from 'playwright';
const VP = process.argv[2] || '852x393'; const [W, H] = VP.split('x').map(Number); const PORT = process.argv[3] || 4741;
const OUT = (process.env.OUT || '/home/box/atq-work/atq-bounties-proof/mw-') + VP + '-'; const log = (...a) => console.log('[' + VP + ']', ...a);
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
const room = 'test-mw-' + Date.now().toString(36);
const unhide = p => p.evaluate(() => { document.getElementById('title')?.classList.add('hidden'); document.body.classList.add('mptown'); return true; });
const errs = []; for (const [n, p] of [['A', A], ['B', B]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' || /pvp/.test(m.text())) errs.push(n + ' console: ' + m.text().slice(0, errs.length < 2 ? 1500 : 200)); }); }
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
log('both in room', room, 'errs so far', errs.length);
const setup = () => { const t = window.__mpTown; t.setDay && t.setDay(.5); const Z = t.Z; if (Z && Z.zombies) for (const z of Z.zombies) { z.hp = 0; z.dead = true; z.root.visible = false; } return true; };
await A.evaluate(setup); await B.evaluate(setup); await A.evaluate(() => { window.__MP_DTCAP = .5; }); await B.evaluate(() => { window.__MP_DTCAP = .5; }); // Blue keeps the real clock until its death screen is captured // software GL runs ~2-5 fps here; let game time keep up with real time
// Red: a found pistol + ammo. Blue: banked cash 250, a bought pistol (save.owned), a found revolver, ammo, food, meds.
await A.evaluate(() => { const t = window.__mpTown; t.bag.give('pistol', 1); t.bag.add('ammo_light', 80); t.equipWeapon('pistol'); t.GS.mag.pistol = 12; t.setPos(-6, 21.5); t.me.ry = Math.PI / 2; });
const blueInfo = await B.evaluate(() => { const t = window.__mpTown; const sv = window.__atq && window.__atq.save; if (sv) { sv.owned = Array.from(new Set([...(sv.owned || []), 'pistol'])); } t.bag.give('pistol', 1); t.bag.give('revolver', 1); t.bag.add('ammo_light', 36); t.bag.add('food', 2); t.bag.add('bandage', 2); t.bag.add('medkit', 1); t.bag.items.cash = 250; t.setPos(0, 21.5); t.me.ry = -Math.PI / 2; t.me.hp = 100; return { hasSave: !!sv, owned: sv && sv.owned, bag: JSON.parse(JSON.stringify(t.bag.items)) }; });
log('blue before', JSON.stringify(blueInfo));
await A.waitForTimeout(1500);

// ---------- generic helpers for either shooter ----------
const P = { A, B }; const nameOf = { A: 'QA Red', B: 'QA Blue' };
const aimAt = (who) => P[who].evaluate(() => { const t = window.__mpTown; const AG = t.AG; if (!AG._aimOrig) AG._aimOrig = AG.aimRay; AG.aimRay = function () { const ray = AG._aimOrig.call(AG, 1, true); const r = [...t.remotes.values()].find(r => r.av); const Q = r.av.root.position; ray.origin.set(t.me.x, (t.me.y || 0) + 1.3, t.me.z); ray.direction.set(Q.x - t.me.x, (Q.y + 1.1) - ((t.me.y || 0) + 1.3), Q.z - t.me.z).normalize(); ray.near = 0; return ray; }; const h = t.PV.rayHit(AG.aimRay(), 60); return h ? { t: +h.t.toFixed(2), st: h.st } : null; });
const fire = (who, n) => P[who].evaluate(async (n) => { const t = window.__mpTown; const fr = () => new Promise(r => setTimeout(r, 160)); for (let i = 0; i < n; i++) { t.GS.cd = 0; t.GS.rl = 0; if ((t.GS.mag.pistol || 0) < 2) t.GS.mag.pistol = 12; t.fireGun(); await fr(); } return true; }, n);
const info = (who) => P[who].evaluate(() => { const t = window.__mpTown; const feed = [...document.querySelectorAll('#pvpFeed .pf')].map(d => d.textContent); const peers = [...t.net.peers.values()].map(p => ({ name: p.name, bk: p.s && p.s.bk })); return { hp: Math.round(t.me.hp), dead: t.me.dead, prot: t.me.prot, cash: t.bag.count('cash'), streak: t.PV.streak, myBk: t.PV.myBk(), feed, peers, sent: t.PV.stats.sent, kills: t.PV.stats.kills, net: t.net.rate() }; });
const setFacing = async () => { await A.evaluate(() => { const t = window.__mpTown; t.setPos(-6, 21.5); t.me.ry = Math.PI / 2; t.me.hp = 100; t.setCam && t.setCam(Math.PI / 2, .1); }); await B.evaluate(() => { const t = window.__mpTown; t.setPos(0, 21.5); t.me.ry = -Math.PI / 2; t.me.hp = 100; t.setCam && t.setCam(-Math.PI / 2, .1); }); };
const waitAlive = async (who) => { await P[who].waitForFunction(() => window.__mpTown.me.dead <= 0, null, { timeout: 90000 }); await P[who].waitForFunction(() => !(window.__mpTown.me.prot > 0), null, { timeout: 30000 }).catch(() => {}); };
const kill = async (killer, victim) => { await setFacing(); await P[killer].waitForTimeout(500); let am = null; for (let i = 0; i < 20 && !(am && am.st === 'foe'); i++) { am = await aimAt(killer); if (!(am && am.st === 'foe')) await P[killer].waitForTimeout(500); } log(killer, 'aim', JSON.stringify(am));
  for (let i = 0; i < 14; i++) { await fire(killer, 1); const d = await P[victim].evaluate(() => window.__mpTown.me.dead); if (d > 0) return true; } return false; };
const wait = ms => A.waitForTimeout(ms);
// both clients: tools can shorten the "same victim within 2 min" rule (only 2 players here); the bounty rule itself is unchanged
await A.evaluate(() => { window.__mpTown.PV.BOUNTY.SAME_VICTIM_MS = 0; }); await B.evaluate(() => { window.__mpTown.PV.BOUNTY.SAME_VICTIM_MS = 0; });
await B.evaluate(() => { const t = window.__mpTown; t.equipWeapon('pistol'); t.GS.mag.pistol = 12; t.bag.add('ammo_light', 40); }); await A.evaluate(() => { window.__mpTown.bag.add('ammo_light', 60); });

const R = {};
const pill = p => p.evaluate(() => { const e = document.getElementById('mwPill'); return e ? { on: e.classList.contains('on'), txt: e.textContent, rect: (() => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; })() } : null; });
const toastTxt = p => p.evaluate(() => { const e = document.getElementById('toast'); return e ? e.textContent : ''; });
const badges = p => p.evaluate(() => { const t = window.__mpTown; const out = []; t.scene.traverse(o => { if (o.isSprite && o.name === 'mostWanted') out.push({ vis: o.visible, y: +o.position.y.toFixed(2), mw: o.userData.mw, w: o.material.map.image.width }); }); return out; });
// 1) first takedown: streak 1, not Most Wanted yet
log('errs before step', errs.length); log('kill 1', await kill('A', 'B')); await wait(900);
R.k1 = [await info('A'), await info('B')]; log('after kill 1 A', JSON.stringify(R.k1[0]));
await waitAlive('B');
// 2) second takedown: Red becomes MOST WANTED ($250); Blue gets the lobby alert toast
log('errs before step', errs.length); log('kill 2', await kill('A', 'B')); await wait(400);
R.k2toastA = await toastTxt(A); R.k2pillA = await pill(A); await wait(1100); R.k2 = [await info('A'), await info('B')]; R.k2toastB = await toastTxt(B);
log('after kill 2 A', JSON.stringify(R.k2[0]), 'toastA', R.k2toastA, 'pillA', JSON.stringify(R.k2pillA)); log('after kill 2 B', JSON.stringify(R.k2[1]), 'toastB', R.k2toastB);
await shot(A, B, OUT + '1-red-becomes-most-wanted.png', { wait: 300, pre: () => A.evaluate(() => window.__mpTown.toast("You're MOST WANTED! $250 on your head. Stay alive!", 6)) });
await waitAlive('B');
// 3) third takedown: bounty climbs to $450, Blue's alert says so
log('errs before step', errs.length); log('kill 3', await kill('A', 'B')); await wait(1500);
R.k3 = [await info('A'), await info('B')]; R.k3toastB = await toastTxt(B); log('after kill 3 A', JSON.stringify(R.k3[0])); log('after kill 3 B', JSON.stringify(R.k3[1]), 'toastB', R.k3toastB);
await waitAlive('B'); await setFacing(); await B.waitForTimeout(1500);
R.badgeB = await badges(B); R.pillB = await pill(B); log('blue sees badge', JSON.stringify(R.badgeB), 'pill', JSON.stringify(R.pillB));
await shotB(OUT + '2-blue-sees-most-wanted-badge-minimap-pill.png', { wait: 800 });
// minimap close-up (same frame, cropped) — Red right next to Blue, then far off (rim marker)
const mmRect = await B.evaluate(() => { const c = [...document.querySelectorAll('canvas')].find(c => { const r = c.getBoundingClientRect(); return r.width > 40 && r.width < 140 && Math.abs(r.width - r.height) < 4; }); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
log('minimap rect', JSON.stringify(mmRect)); R.mm = mmRect;
await A.evaluate(() => window.__mpTown.setPos(-6, 2)); await B.waitForTimeout(2500); // ~20 m away so the marker sits clear of Blue's own arrow
if (mmRect) { await freeze(A, true); try { await B.waitForTimeout(800); await B.screenshot({ path: OUT + '3-minimap-bounty-marker-zoom.png', clip: { x: Math.max(0, mmRect.x - 8), y: Math.max(0, mmRect.y - 8), width: mmRect.w + 16, height: mmRect.h + 16 }, scale: 'device' }); } finally { await freeze(A, false); } }
await A.evaluate(() => window.__mpTown.setPos(40, 21.5)); await B.waitForTimeout(2500);
if (mmRect) { await freeze(A, true); try { await B.waitForTimeout(600); await B.screenshot({ path: OUT + '4-minimap-bounty-marker-rim.png', clip: { x: Math.max(0, mmRect.x - 8), y: Math.max(0, mmRect.y - 8), width: mmRect.w + 16, height: mmRect.h + 16 } }); } finally { await freeze(A, false); } }
// 4) guard rails on Blue's side (local events only, nothing sent): a takedown inside Keem Family Farm (Safe Haven) and a clanmate takedown never pay
const bId = await B.evaluate(() => window.__mpTown.net.id); const aId = await A.evaluate(() => window.__mpTown.net.id);
R.guard = await B.evaluate(({ aId }) => { const t = window.__mpTown; const c0 = t.bag.count('cash'), s0 = t.PV.streak;
  t.PV.onEvt({ t: 'pvpbox', id: 'haven-' + Date.now(), x: 590, y: 0, z: -520, items: [], by: t.net.id, vn: 'QA Red', ks: 3 }, aId); const c1 = t.bag.count('cash'), s1 = t.PV.streak, toastHaven = document.getElementById('toast').textContent;
  const p = t.net.peers.get(aId); const old = p.clan; p.clan = t.net.me.clan; t.PV.onEvt({ t: 'pvpbox', id: 'clan-' + Date.now(), x: 0, y: 0, z: 21.5, items: [], by: t.net.id, vn: 'QA Red', ks: 3 }, aId); p.clan = old; const c2 = t.bag.count('cash'), s2 = t.PV.streak;
  t.PV.onEvt({ t: 'pvpbox', id: 'self-' + Date.now(), x: 0, y: 0, z: 21.5, items: [], by: t.net.id, vn: 'QA Blue', ks: 3 }, t.net.id); const c3 = t.bag.count('cash');
  t.PV.stats.kills -= 3; return { c0, c1, c2, c3, s0, s1, s2, toastHaven }; }, { aId });
log('guard rails', JSON.stringify(R.guard));
// 5) Blue takes the MOST WANTED Red down: $450 into Blue's shared wallet, lobby announcement, Red's streak + badge cleared
await A.evaluate(() => { window.__mpTown.bag.items.cash = 120; }); const cashB0 = (await info('B')).cash; const save0 = await B.evaluate(() => window.__atq && window.__atq.save && window.__atq.save.cash);
log('errs before step', errs.length); log('kill 4 (Blue on Red)', await kill('B', 'A')); await wait(300); R.k4toastB = await toastTxt(B); await wait(1500);
R.k4 = [await info('A'), await info('B')]; R.save1 = await B.evaluate(() => window.__atq && window.__atq.save && window.__atq.save.cash);
log('after kill 4 A', JSON.stringify(R.k4[0])); log('after kill 4 B', JSON.stringify(R.k4[1]), 'toastB', R.k4toastB, 'save', save0, '->', R.save1);
await shotB(OUT + '5-blue-claims-bounty-payout.png', { wait: 300, pre: () => B.evaluate((s) => window.__mpTown.toast(s, 6), R.k4toastB) });
await shot(A, B, OUT + '6-red-taken-down-bounty-claimed.png', { wait: 300 });
await waitAlive('A'); await setFacing(); await B.waitForTimeout(2500);
R.badgeAfter = await badges(B); R.pillAfter = await pill(B); log('after payout badge', JSON.stringify(R.badgeAfter), 'pill', JSON.stringify(R.pillAfter));
await shotB(OUT + '7-blue-after-bounty-cleared.png', { wait: 500 });
const rA = await info('A'), rB = await info('B'); log('net rates A', JSON.stringify(rA.net), 'B', JSON.stringify(rB.net));
log('page errors', JSON.stringify(errs.slice(0, 8)));
const bad = []; const chk = (n, c, x) => { if (!c) bad.push(n); log(c ? 'OK  ' : 'FAIL', n, x !== undefined ? JSON.stringify(x) : ''); };
chk('kill 1: streak 1, not Most Wanted', R.k1[0].streak === 1 && R.k1[0].myBk === undefined);
chk('kill 2: Red MOST WANTED (streak 2, bk 2)', R.k2[0].streak === 2 && R.k2[0].myBk === 2);
chk('kill 2: Red toast "You\'re MOST WANTED! $250"', /MOST WANTED! \$250/.test(R.k2toastA), R.k2toastA);
chk('kill 2: Red HUD pill YOU ARE MOST WANTED $250', R.k2pillA && R.k2pillA.on && /YOU ARE MOST WANTED · \$250/.test(R.k2pillA.txt), R.k2pillA);
chk('kill 2: Blue sees bk=2 on Red', R.k2[1].peers.some(p => p.bk === 2));
chk('kill 2: Blue lobby alert toast', /QA Red is MOST WANTED! \$250 bounty/.test(R.k2toastB), R.k2toastB);
chk('kill 2: MOST WANTED line in Blue feed', R.k2[1].feed.some(l => /MOST WANTED.*QA Red.*\$250/.test(l)));
chk('kill 3: bounty climbs to $450 (alert on Blue)', R.k3[0].myBk === 3 && /QA Red's bounty climbed to \$450/.test(R.k3toastB), R.k3toastB);
chk('overhead MOST WANTED badge on Red ($450, 512px canvas)', R.badgeB.length === 1 && R.badgeB[0].vis && R.badgeB[0].mw === 450 && R.badgeB[0].w === 512, R.badgeB);
chk('Blue HUD pill names Red + $450', R.pillB && R.pillB.on && /MOST WANTED: QA Red · \$450/.test(R.pillB.txt), R.pillB);
chk('Safe Haven takedown pays nothing, no streak', R.guard.c1 === R.guard.c0 && R.guard.s1 === R.guard.s0 && /Safe Haven/.test(R.guard.toastHaven), R.guard);
chk('clanmate takedown pays nothing', R.guard.c2 === R.guard.c0 && R.guard.s2 === R.guard.s0);
chk('self takedown pays nothing', R.guard.c3 === R.guard.c0);
chk('Blue collects $450 bounty into wallet', R.k4[1].cash - cashB0 === 450, { before: cashB0, after: R.k4[1].cash });
chk('payout synced into the shared save wallet', R.save1 === R.k4[1].cash, { save0, save1: R.save1 });
chk('BOUNTY CLAIMED toast on Blue', /BOUNTY CLAIMED! .*QA Red.*\+\$450/.test(R.k4toastB), R.k4toastB);
chk('CLAIMED line in Red feed', R.k4[0].feed.some(l => /CLAIMED.*QA Blue.*\$450/.test(l)), R.k4[0].feed);
chk('Red streak reset, badge + pill cleared', R.k4[0].streak === 0 && R.k4[0].myBk === undefined && R.badgeAfter.length === 0 && !(R.pillAfter && R.pillAfter.on));
chk('send rate under 24/s', rA.net.sentPerSec <= 24 && rB.net.sentPerSec <= 24, [rA.net.sentPerSec, rB.net.sentPerSec]);
chk('no page errors', !errs.some(e => /pageerror|TypeError|ReferenceError/.test(e) || /^[AB]: /.test(e)), errs.slice(0, 5));
log(bad.length ? 'FAILED: ' + bad.join(' | ') : 'ALL OK');
await b.close(); process.exit(bad.length ? 1 : 0);
