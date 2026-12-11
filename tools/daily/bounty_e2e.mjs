// AQG-106 kill feed + bounty proof (adapted from tools/pvp/e2e.mjs)
// AQG-105 PvP proof: two private clients (room "test-…" = BroadcastChannel inside this browser only; never the real lobby, no scores posted).
// usage: node tools/daily/bounty_e2e.mjs 852x393 [port]
import { chromium, devices } from 'playwright';
const VP = process.argv[2] || '852x393'; const [W, H] = VP.split('x').map(Number); const PORT = process.argv[3] || 4741;
const OUT = (process.env.OUT || '/workspace/atq-daily-proof/bounty-') + VP + '-'; const log = (...a) => console.log('[' + VP + ']', ...a);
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
const room = 'test-bounty-' + Date.now().toString(36);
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
// 1) Red takes Blue down once: kill feed on both, streak 1, no bounty yet
log('kill 1', await kill('A', 'B')); await wait(900);
R.k1 = [await info('A'), await info('B')]; log('after kill 1 A', JSON.stringify(R.k1[0])); log('after kill 1 B', JSON.stringify(R.k1[1]));
await shot(A, B, OUT + '1-red-killfeed-first-takedown.png', { wait: 500 });
await shotB(OUT + '2-blue-sees-killfeed-and-death.png', { wait: 300 });
await waitAlive('B');
// 1b) Daily Rewards claimed while standing in Quiet Falls: the bag (the wallet in town) gets cash + ammo and syncs into the save
R.lg = await B.evaluate(() => { const t = window.__mpTown; const c0 = t.bag.count('cash'), a0 = t.bag.count('ammo_light'), m0 = t.bag.count('medkit'); const r = window.__atqLogin.claim(); t.syncBagToSave(); return { c0, a0, m0, c1: t.bag.count('cash'), a1: t.bag.count('ammo_light'), m1: t.bag.count('medkit'), saved: window.__atq.save.cash, ok: !!r }; });
log('daily claim inside town', JSON.stringify(R.lg));
await shotB(OUT + '1b-daily-popup-in-town.png', { wait: 300, pre: () => B.evaluate(() => window.__atqLogin.open()) }); await B.evaluate(() => window.__atqLogin.close());
// 2) takedowns 2 and 3: the third puts a bounty on Red
log('kill 2', await kill('A', 'B')); await wait(600); await waitAlive('B');
log('kill 3', await kill('A', 'B')); await wait(1500);
R.k3 = [await info('A'), await info('B')]; log('after kill 3 A', JSON.stringify(R.k3[0])); log('after kill 3 B', JSON.stringify(R.k3[1]));
await shot(A, B, OUT + '3-red-has-bounty-toast.png', { wait: 400 });
await waitAlive('B'); await setFacing(); await B.waitForTimeout(1500);
R.mark = await B.evaluate(() => { const t = window.__mpTown; const out = []; t.scene.traverse(o => { if (o.isSprite && o.material.map && o.renderOrder === 9) out.push({ vis: o.visible, y: o.position.y, parent: o.parent && o.parent.type }); }); return { sprites: out, peers: [...t.net.peers.values()].map(p => p.s && p.s.bk) }; });
log('blue sees bounty marker', JSON.stringify(R.mark));
await shotB(OUT + '4-blue-sees-bounty-marker-and-minimap.png', { wait: 600 });
// minimap crop: close up on Blue's minimap (marker inside the window)
const mm = async (name) => { await freeze(A, true); try { await unhide(B); await B.waitForTimeout(500); const box = await B.evaluate(() => { const r = document.getElementById('mini').getBoundingClientRect(); return { x: r.x - 4, y: r.y - 4, width: r.width + 8, height: r.height + 8 }; }); await B.screenshot({ path: OUT + name, clip: box, timeout: 240000 }); } finally { await freeze(A, false); } };
await mm('5-minimap-bounty-near.png');
// far away: the marker stays on the minimap rim
await B.evaluate(() => { const t = window.__mpTown; t.setPos(0, 21.5 + 260); }); await B.waitForTimeout(1500); await mm('6-minimap-bounty-rim.png');
await B.evaluate(() => { const t = window.__mpTown; t.setPos(0, 21.5); });
// 3) Blue takes down Red (bounty $200 at streak 3): cash + feed + marker gone
const cashB0 = (await info('B')).cash; await waitAlive('B');
log('kill 4 (bounty)', await kill('B', 'A')); await wait(1500);
R.k4 = [await info('A'), await info('B')]; log('after bounty kill A', JSON.stringify(R.k4[0])); log('after bounty kill B', JSON.stringify(R.k4[1]));
log('bounty cash paid to Blue', R.k4[1].cash - cashB0, '(expected 200)');
await shotB(OUT + '7-blue-bounty-payout-toast.png', { wait: 300 });
await shot(A, B, OUT + '8-red-death-feed.png', { wait: 300 });
// 4) third-party feed path (a player who is neither killer nor victim): a synthetic takedown event Blue -> "Ghost"
await A.evaluate(() => { const t = window.__mpTown; const bid = [...t.net.peers.keys()][0]; t.PV.onEvt({ t: 'pvpbox', id: 'ghost-box', x: 0, y: 0, z: 0, items: [], by: bid, vn: 'Ghost Walker' }, 'ghostpeer'); });
await waitAlive('A'); await setFacing(); await A.waitForTimeout(800);
R.third = (await info('A')).feed; log('third-party feed on A', JSON.stringify(R.third));
await shot(A, B, OUT + '9-third-party-feed.png', { wait: 300 });
const rA = await info('A'), rB = await info('B'); log('net rates A', JSON.stringify(rA.net), 'B', JSON.stringify(rB.net));
log('page errors', JSON.stringify(errs.slice(0, 8)));
const bad = []; const chk = (n, c) => { if (!c) bad.push(n); log(c ? 'OK  ' : 'FAIL', n); };
chk('feed has Red took out Blue on A', R.k1[0].feed.some(l => /QA Red took out QA Blue/.test(l)));
chk('feed on B names Red', R.k1[1].feed.some(l => /QA Red took out you/.test(l)));
chk('streak 1 after first kill', R.k1[0].streak === 1 && R.k1[0].myBk === undefined); // AQG-129: Most Wanted starts at 2
chk('streak 3 = bounty', R.k3[0].streak === 3 && R.k3[0].myBk === 3);
chk('Blue sees bk=3 on Red', R.k3[1].peers.some(p => p.bk === 3));
chk('Most Wanted line in the feed on Blue (AQG-129)', R.k3[1].feed.some(l => /MOST WANTED.*QA Red.*\$450/.test(l)));
chk('bounty marker sprite on Red', R.mark.sprites.length >= 1);
chk('bounty paid $450 (AQG-129: 3-kill streak)', R.k4[1].cash - cashB0 === 450);
chk('Red streak reset on death', R.k4[0].streak === 0 && R.k4[0].myBk === undefined);
chk('third-party line', R.third.some(l => /QA Blue took out Ghost Walker/.test(l)));
chk('daily reward claimed in town: +$100 +30 9mm', R.lg.ok && R.lg.c1 - R.lg.c0 === 100 && R.lg.a1 - R.lg.a0 === 30 && R.lg.saved === R.lg.c1, R.lg);
chk('send rate under 24/s', rA.net.sentPerSec <= 24 && rB.net.sentPerSec <= 24);
await b.close(); process.exit(bad.length ? 1 : 0);
