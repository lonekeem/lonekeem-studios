// AQG-117 revive proof (based on the AQG-105 harness): two private clients (room "test-…" = BroadcastChannel inside this browser only; never the real lobby, no scores posted).
// usage: node tools/pvp/e2e.mjs 852x393 [port]
import { chromium, devices } from 'playwright';
const VP = process.argv[2] || '852x393'; const [W, H] = VP.split('x').map(Number); const PORT = process.argv[3] || 4741;
const OUT = (process.env.OUT || '/workspace/atq-revive-pose-proof/') + VP + '-'; const log = (...a) => console.log('[' + VP + ']', ...a);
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
await enter(B, 'QA Blue', { id: 'qa-clan-red', name: 'Red Test', tag: 'RED' }); await B.waitForFunction(() => window.__mpTown && window.__mpTown.PV, null, { timeout: 240000 });
const peerState = p => p.evaluate(() => { const t = window.__mpTown; return { peers: t.peers(), remotes: [...t.remotes.values()].map(r => ({ id: r.id, av: !!r.av, name: r.name })), id: t.net.id, rate: t.net.rate() }; });
for (let i = 0; i < 60; i++) { const a = await peerState(A), bb = await peerState(B); if (i % 10 === 0) log('peers', JSON.stringify(a), JSON.stringify(bb)); if (a.remotes.some(r => r.av) && bb.remotes.some(r => r.av)) break; if (i === 59) { log('peers never met; errors', JSON.stringify(errs.slice(0, 10))); await shot(A, B, OUT + 'dbg-A.png');  await b.close(); process.exit(1); } await A.waitForTimeout(2000); }
log('both in room', room);
const setup = () => { const t = window.__mpTown; t.setDay && t.setDay(.5); const Z = t.Z; if (Z && Z.zombies) for (const z of Z.zombies) { z.hp = 0; z.dead = true; z.root.visible = false; } return true; };
const setup2 = () => { const t = window.__mpTown; t.setDay && t.setDay(.5); const Z = t.Z; if (Z && Z.zombies) for (const z of Z.zombies) { z.hp = 0; z.dead = true; z.root.visible = false; } window.__MP_DTCAP = .5; return true; };
await A.evaluate(setup2); await B.evaluate(setup2);
const T = {}; const ok = (name, cond, extra) => { T[name] = !!cond; log((cond ? 'PASS ' : 'FAIL ') + name, extra === undefined ? '' : JSON.stringify(extra)); };
const place = async () => { await A.evaluate(() => { const t = window.__mpTown; t.setPos(0, 21.5); t.me.ry = Math.PI / 2; t.me.prot = 0; t.me.hp = 100; }); await B.evaluate(() => { const t = window.__mpTown; t.setPos(1.6, 21.5); t.me.ry = -Math.PI / 2; t.me.prot = 0; t.me.hp = 100; }); await A.waitForTimeout(1800); };
const st = p => p.evaluate(() => { const t = window.__mpTown; const u = document.getElementById('rvDown'); return { dead: +t.me.dead.toFixed(2), hp: Math.round(t.me.hp), prot: +t.me.prot.toFixed(2), down: t.RV.isDown(), ui: !!(u && u.classList.contains('on')), boxes: t.PV.boxes.size, bag: JSON.stringify(t.bag.items), deadShown: getComputedStyle(t.deadEl).display, f: (t.net.peers.size ? 1 : 0) }; });
const peerFlags = p => p.evaluate(() => { const q = [...window.__mpTown.net.peers.values()][0]; return q && q.s ? q.s.f | 0 : -1; });
const probe = p => p.evaluate(() => { const t = window.__mpTown; const f = av => { if (!av) return null; const P = av.motion; const hips = P && P.bone && P.bone('DEF-hips'), head = P && P.bone && P.bone('DEF-head'); const w = new (hips.position.constructor)(); const o = {}; if (hips) { hips.getWorldPosition(w); o.hips = [w.x, w.y, w.z].map(n => +n.toFixed(2)); } if (head) { head.getWorldPosition(w); o.head = [w.x, w.y, w.z].map(n => +n.toFixed(2)); } return Object.assign(o, { y: +av.root.position.y.toFixed(2), rx: +av.root.rotation.x.toFixed(2), ry: +av.root.rotation.y.toFixed(2), cur: P && P.curName, down: P && P._down, held: P && P._deadHeld, dead: P && P.dead, vis: av.root.visible }); };
  const r = [...t.remotes.values()][0]; return { me: f(t.me.av), remote: f(r && r.av) }; });


const place2 = async () => { await A.evaluate(() => { const t = window.__mpTown; t.setPos(0.3, 19.7); t.me.ry = Math.PI / 2; t.me.prot = 0; t.me.hp = 100; }); await B.evaluate(() => { const t = window.__mpTown; t.setPos(1.6, 21.5); t.me.ry = -Math.PI / 2; t.me.prot = 0; t.me.hp = 100; }); await A.waitForTimeout(1800); };
const lying = o => o && o.held && o.hips[1] < .3 && o.head[1] < .35 && Math.abs(o.hips[1] - o.head[1]) < .35;
const standing = o => o && !o.held && !o.dead && o.hips[1] > .6 && o.head[1] > 1.2 && Math.abs(o.rx) < .01;
await place2();
await B.evaluate(() => { window.__mpTown.RV.RV.DOWN_T = 90; window.__mpTown.hurt(100); });
await B.waitForFunction(() => window.__mpTown.me.av.motion._deadHeld, null, { timeout: 60000 }); await A.waitForFunction(() => [...window.__mpTown.remotes.values()][0].av.motion._deadHeld, null, { timeout: 60000 }); await B.waitForTimeout(800);
let pb = await probe(B), pa = await probe(A); log('downed B', JSON.stringify(pb)); log('downed A', JSON.stringify(pa));
ok('S1 local downed player lies on the ground (held pose, hips+head < .35 m)', lying(pb.me), pb.me);
ok('S1 remote downed player lies on the ground for the clanmate', lying(pa.remote), pa.remote);
ok('S1 clanmate stays standing', standing(pa.me), pa.me);
const cross = await A.evaluate(() => { const t = window.__mpTown; const s = [...t.RV.tags.values()][0]; return s ? [s.position.x, s.position.y, s.position.z].map(n => +n.toFixed(2)) : null; });
ok('S1 green cross floats just above the body (y 0.8..1.5, over the hips)', cross && cross[1] > .8 && cross[1] < 1.5 && Math.hypot(cross[0] - pa.remote.hips[0], cross[2] - pa.remote.hips[2]) < .1, { cross, hips: pa.remote.hips });
await shot(B, A, OUT + 'p1-B-own-view-downed.png', { wait: 400 });
await shot(A, B, OUT + 'p2-A-sees-downed-clanmate.png', { wait: 400 });
// hold E to revive; screenshot mid-hold
await A.keyboard.down('KeyE'); let mid = false; for (let i = 0; i < 60; i++) { const h = await A.evaluate(() => { const b = document.getElementById('rvHold'); return { on: !!(b && b.classList.contains('on')), w: b && b.firstChild ? b.firstChild.style.width : '' }; }); if (h.on && !mid && parseInt(h.w) > 30 && parseInt(h.w) < 90) { mid = true; await shot(A, B, OUT + 'p3-A-reviving-hold.png', { wait: 100 }); } if (!(await B.evaluate(() => window.__mpTown.RV.isDown()))) break; await A.waitForTimeout(250); } await A.keyboard.up('KeyE');
ok('S1 hold-to-revive mid screenshot taken', mid);
await B.waitForTimeout(900); pb = await probe(B); pa = await probe(A); log('revived B', JSON.stringify(pb)); log('revived A', JSON.stringify(pa));
const hp = await B.evaluate(() => Math.round(window.__mpTown.me.hp)); ok('S1 revived at ~45 HP', hp >= 44 && hp <= 46, hp);
ok('S1 revived: local avatar standing again (hips/head height, no tilt, idle clip)', standing(pb.me) && /Idle/.test(pb.me.cur || ''), pb.me);
ok('S1 revived: clanmate sees them standing again', standing(pa.remote), pa.remote);
await shot(B, A, OUT + 'p4-B-revived-standing.png', { wait: 500 });
await shot(A, B, OUT + 'p5-A-sees-revived-standing.png', { wait: 300 });
// walk after revive: no lingering offset
await B.keyboard.down('KeyW'); await B.waitForTimeout(1200); await B.keyboard.up('KeyW'); pb = await probe(B); ok('S1 walks normally after revive (standing, no held pose)', standing(pb.me), pb.me);
// ---- Give Up: stays on the ground (no pop upright), then normal death
await place2(); await B.evaluate(() => { window.__mpTown.me.prot = 0; window.__mpTown.hurt(100); }); await B.waitForFunction(() => window.__mpTown.me.av.motion._deadHeld, null, { timeout: 60000 }); await B.waitForTimeout(500);
pb = await probe(B); ok('S2 downed again, lying', lying(pb.me), pb.me);
const samples = []; await B.evaluate(() => { window.__hs = []; window.__hsI = setInterval(() => { const P = window.__mpTown.me.av.motion; const h = P.bone('DEF-head'); const w = new h.position.constructor(); h.getWorldPosition(w); window.__hs.push(+w.y.toFixed(2)); }, 50); });
await B.evaluate(() => document.querySelector('#rvDown button').click()); await B.waitForTimeout(1500);
const hs = await B.evaluate(() => { clearInterval(window.__hsI); return window.__hs; }); const st2 = await B.evaluate(() => ({ down: window.__mpTown.RV.isDown(), dead: window.__mpTown.me.dead })); pb = await probe(B);
ok('S2 Give Up -> normal death, never pops upright (head max y < .35 throughout)', !st2.down && st2.dead > 0 && Math.max(...hs) < .35 && lying(pb.me), { st2, maxHead: Math.max(...hs), n: hs.length });
await shot(B, A, OUT + 'p6-B-giveup-death.png', { wait: 200 });
await B.waitForFunction(() => window.__mpTown.me.dead <= 0, null, { timeout: 60000 }).catch(() => {}); await B.waitForTimeout(1500); pb = await probe(B); ok('S2 respawned standing cleanly after death', standing(pb.me), pb.me);
log('RESULT', Object.values(T).every(Boolean) ? 'ALL PASS' : 'FAILURES: ' + Object.entries(T).filter(([k, v]) => !v).map(([k]) => k).join(' | '));
await b.close();
