// AQG-105 PvP proof: two private clients (room "test-…" = BroadcastChannel inside this browser only; never the real lobby, no scores posted).
// usage: node tools/pvp/e2e.mjs 852x393 [port]
import { chromium, devices } from 'playwright';
const VP = process.argv[2] || '852x393'; const [W, H] = VP.split('x').map(Number); const PORT = process.argv[3] || 4741;
const OUT = (process.env.OUT || '/workspace/atq-pvp-proof/') + VP + '-'; const log = (...a) => console.log('[' + VP + ']', ...a);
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
// Red: a found pistol + ammo. Blue: banked cash 250, a bought pistol (save.owned), a found revolver, ammo, food, meds.
await A.evaluate(() => { const t = window.__mpTown; t.bag.give('pistol', 1); t.bag.add('ammo_light', 80); t.equipWeapon('pistol'); t.GS.mag.pistol = 12; t.setPos(-6, 21.5); t.me.ry = Math.PI / 2; });
const blueInfo = await B.evaluate(() => { const t = window.__mpTown; const sv = window.__atq && window.__atq.save; if (sv) { sv.owned = Array.from(new Set([...(sv.owned || []), 'pistol'])); } t.bag.give('pistol', 1); t.bag.give('revolver', 1); t.bag.add('ammo_light', 36); t.bag.add('food', 2); t.bag.add('bandage', 2); t.bag.add('medkit', 1); t.bag.items.cash = 250; t.setPos(0, 21.5); t.me.ry = -Math.PI / 2; t.me.hp = 100; return { hasSave: !!sv, owned: sv && sv.owned, bag: JSON.parse(JSON.stringify(t.bag.items)) }; });
log('blue before', JSON.stringify(blueInfo));
await A.waitForTimeout(1500);
// aim Red at Blue: sweep the camera yaw until the crosshair ray hits Blue
// scripted aim (software GL is too slow to sweep the camera): the crosshair ray is pointed from Red's chest at Blue's chest; firing still runs fireGun -> PvP ray test -> network -> Blue's damage
const aim = () => A.evaluate(() => { const t = window.__mpTown; const AG = t.AG; if (!AG._aimOrig) AG._aimOrig = AG.aimRay; const r = [...t.remotes.values()].find(r => r.av); AG.aimRay = function () { const ray = AG._aimOrig.call(AG, 1, true); const P = r.av.root.position; ray.origin.set(t.me.x, (t.me.y || 0) + 1.3, t.me.z); ray.direction.set(P.x - t.me.x, (P.y + 1.1) - ((t.me.y || 0) + 1.3), P.z - t.me.z).normalize(); ray.near = 0; return ray; }; const h = t.PV.rayHit(AG.aimRay(), 60); return h ? { t: +h.t.toFixed(2), st: h.st, head: h.head } : null; });
const near = async () => { for (let i = 0; i < 40; i++) { const v = await A.evaluate(() => { const t = window.__mpTown; const r = [...t.remotes.values()].find(r => r.av); const P = r.av.root.position; return { me: [+t.me.x.toFixed(1), +t.me.z.toFixed(1)], blue: [+P.x.toFixed(1), +P.y.toFixed(2), +P.z.toFixed(1)], d: Math.hypot(P.x - t.me.x, P.z - t.me.z) }; }); if (v.d < 8) return v; if (i % 5 === 0) log('waiting for blue to be near', JSON.stringify(v)); await A.waitForTimeout(700); } return null; };
log('near', JSON.stringify(await near()));
let am = await aim(); log('aim', JSON.stringify(am));
const shoot = (n) => A.evaluate(async (n) => { const t = window.__mpTown; const fr = () => new Promise(r => setTimeout(r, 160)); let shots = 0; for (let i = 0; i < n; i++) { t.GS.cd = 0; t.GS.rl = 0; if ((t.GS.mag.pistol || 0) < 2) t.GS.mag.pistol = 12; t.fireGun(); shots++; await fr(); } return { shots, last: t.S.lastShot }; }, n);
const hpB = () => B.evaluate(() => ({ hp: Math.round(window.__mpTown.me.hp), dead: window.__mpTown.me.dead, prot: window.__mpTown.me.prot, x: window.__mpTown.me.x, z: window.__mpTown.me.z }));
const r0 = A.evaluate(() => window.__mpTown.net.stats.sent);
let shots = 0; for (let i = 0; i < 12; i++) { const r = await shoot(1); shots += r.shots; const h = await hpB(); if (h.dead > 0) break; if (i === 1) { log('A dom', JSON.stringify(await A.evaluate(() => { const vis = e => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display + '/' + cs.visibility + '/' + cs.opacity + '/' + Math.round(r.width) + 'x' + Math.round(r.height) + '/z' + cs.zIndex; }; const t = window.__mpTown; let lost = null; try { lost = t.gl.getContext().isContextLost(); } catch (e) { lost = String(e); } return { body: document.body.className, kids: [...document.body.children].filter(e => getComputedStyle(e).display !== 'none').map(e => (e.id || e.className || e.tagName).toString().slice(0, 30) + ':' + vis(e)), canv: [...document.querySelectorAll('canvas')].map(c => (c.id || c.className || '') + ':' + c.width + 'x' + c.height + ':' + vis(c)), lost, B: JSON.stringify(window.__mpTown.stats()) }; })));
await shot(A, B, OUT + '1-red-shooting.png'); log('after 2 shots blue hp', h.hp, 'last', JSON.stringify(r.last)); } }
await B.waitForTimeout(400); const dB = await hpB(); log('blue after', shots, 'shots', JSON.stringify(dB));
const deathAt = { x: dB.x, z: dB.z };
await shotB(OUT + '2-blue-taken-down.png', { wait: 400 }); await B.evaluate(() => { window.__MP_DTCAP = .5; });
const boxA = await A.evaluate(() => { const t = window.__mpTown; return [...t.PV.boxes.values()].map(B => ({ id: B.id, x: B.x, z: B.z, items: B.items, vn: B.vn })); });
log('box on red', JSON.stringify(boxA));
await A.waitForTimeout(500); await shot(A, B, OUT + '3-red-sees-loot-box.png');
const blueAfterDeath = await B.evaluate(() => ({ bag: JSON.parse(JSON.stringify(window.__mpTown.bag.items)), deadText: window.__mpTown.deadEl.firstChild.textContent }));
log('blue bag after death', JSON.stringify(blueAfterDeath));
// race: both clients claim the same food at once; host must hand it to exactly one
const race = await Promise.all([A, B].map(p => p.evaluate(() => { const t = window.__mpTown; const B = [...t.PV.boxes.values()][0]; const it = B && B.items.find(k => k.id === 'food'); const before = t.bag.count('food'); if (it) t.PV.take(B, { id: it.id, n: it.n }); return { before, host: t.PV.isHost() }; })));
await A.waitForTimeout(1500);
const raceAfter = await Promise.all([A, B].map(p => p.evaluate(() => window.__mpTown.bag.count('food'))));
log('race', JSON.stringify(race), '->', JSON.stringify(raceAfter));
// respawn
try { await B.waitForFunction(() => window.__mpTown.me.dead <= 0, null, { timeout: 60000 }); } catch (e) { const dbg = await B.evaluate(async () => { let n = 0; const t0 = performance.now(); await new Promise(r => { const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); }); return { raf2s: n, dead: window.__mpTown.me.dead, vis: document.visibilityState }; }); log('respawn stuck', JSON.stringify(dbg), 'errs', JSON.stringify(errs.slice(-6))); await b.close(); process.exit(1); } await B.waitForTimeout(250);
const rB = await hpB(); log('blue respawn', JSON.stringify(rB), 'dist from death', Math.hypot(rB.x - deathAt.x, rB.z - deathAt.z).toFixed(1));
await shotB(OUT + '4-blue-respawned.png', { wait: 300 });
// Red walks to the box and opens it
await A.evaluate(() => { const t = window.__mpTown; const B = [...t.PV.boxes.values()][0]; if (B) { t.setPos(B.x - 3.4, B.z - 1.7); t.me.ry = Math.PI / 2; t.setCam && t.setCam(Math.PI / 2, .22); } }); await shot(A, B, OUT + '4b-red-near-box.png');
const op = await A.evaluate(async () => { const t = window.__mpTown; const B = [...t.PV.boxes.values()][0]; if (!B) return 'no box'; t.setPos(B.x - 1.2, B.z); await new Promise(r => setTimeout(r, 600)); const a = t.gather().find(a => /loot box/i.test(a.label)); if (!a) return 'no action: ' + t.gather().map(a => a.label).join('|'); a.run(); return a.label; });
log('open', op); await A.waitForTimeout(900); await shot(A, B, OUT + '5-red-opens-box.png');
log('take all clicked', await A.evaluate(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent === 'Take all'); if (b) b.click(); return !!b; }));
await A.waitForTimeout(4500);
const after = await A.evaluate(() => { const t = window.__mpTown; return { bag: JSON.parse(JSON.stringify(t.bag.items)), boxes: t.PV.boxes.size, stats: t.PV.stats }; });
const afterB = await B.evaluate(() => ({ boxes: window.__mpTown.PV.boxes.size, bag: JSON.parse(JSON.stringify(window.__mpTown.bag.items)) }));
log('red after take all', JSON.stringify(after), 'blue view', JSON.stringify(afterB));
await shot(A, B, OUT + '6-red-took-loot.png');
// clanmates: Blue joins Red's clan, stands in front of Red again; Red shoots — no damage
await B.evaluate(() => { const t = window.__mpTown; t.net.me.clan = { id: 'qa-clan-red', name: 'Red Test', tag: 'RED' }; t.net.hello(null, true); t.setPos(0, 21.5); t.me.ry = -Math.PI / 2; t.me.hp = 100; });
await A.evaluate(() => { const t = window.__mpTown; t.closePanel(); t.setPos(-6, 21.5); t.me.ry = Math.PI / 2; t.setCam && t.setCam(Math.PI / 2, 0); });
await A.waitForTimeout(3600); // Blue's 3 s spawn protection runs out
log('near2', JSON.stringify(await near())); am = await aim(); log('aim clanmate', JSON.stringify(am));
await shoot(6); await B.waitForTimeout(500);
const forged = await A.evaluate(() => { const t = window.__mpTown; const bid = [...t.net.peers.keys()][0]; const bp = t.net.peers.get(bid); t.net.evt({ t: 'pvph', to: bid, d: 80 }); t.net.evt({ t: 'boom', x: bp.s.x, z: bp.s.z }); return bid; });
await B.waitForTimeout(800);
const cm = await hpB(); const cmStats = await B.evaluate(() => window.__mpTown.PV.stats); const aStats = await A.evaluate(() => window.__mpTown.PV.stats);
log('clanmate hp', JSON.stringify(cm), 'blue stats', JSON.stringify(cmStats), 'red stats', JSON.stringify(aStats));
await shot(A, B, OUT + '7-red-clanmate-no-damage.png', { wait: 900, pre: () => shoot(1) }); await shotB(OUT + '8-blue-clanmate-full-hp.png');
const rate = await A.evaluate(() => window.__mpTown.net.rate()); log('red net rate', JSON.stringify(rate));
log('page errors', JSON.stringify(errs.slice(0, 8)));
await b.close();
