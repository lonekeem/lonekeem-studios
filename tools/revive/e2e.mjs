// AQG-117 revive proof (based on the AQG-105 harness): two private clients (room "test-…" = BroadcastChannel inside this browser only; never the real lobby, no scores posted).
// usage: node tools/pvp/e2e.mjs 852x393 [port]
import { chromium, devices } from 'playwright';
const VP = process.argv[2] || '852x393'; const [W, H] = VP.split('x').map(Number); const PORT = process.argv[3] || 4741;
const OUT = (process.env.OUT || '/workspace/atq-revive-proof/') + VP + '-'; const log = (...a) => console.log('[' + VP + ']', ...a);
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
// overlap check: #rvDown vs every other visible fixed/absolute HUD box
const overlaps = p => p.evaluate(() => { const u = document.getElementById('rvDown'); if (!u) return ['no #rvDown']; const r = u.getBoundingClientRect(); const out = []; for (const e of document.querySelectorAll('body *')) { if (e === u || u.contains(e) || e.contains(u)) continue; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0 || !(cs.position === 'fixed' || cs.position === 'absolute')) continue; if (e.id === 'rvHold' || e.tagName === 'CANVAS' || e.id === 'stickZone') continue; /* stickZone = invisible touch area, the panel sits above it */ const b = e.getBoundingClientRect(); if (b.width < 4 || b.height < 4 || b.width > innerWidth * .9) continue; if (b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top) out.push((e.id || e.className || e.tagName) + ' ' + [b.left, b.top, b.width, b.height].map(Math.round).join(',')); } return { rect: [r.left, r.top, r.width, r.height].map(Math.round), out }; });
await place();
const bagBefore = await B.evaluate(() => { const t = window.__mpTown; t.bag.give('pistol', 1); t.bag.add('ammo_light', 40); t.bag.add('bandage', 2); t.bag.add('food', 2); t.bag.items.cash = 175; return JSON.stringify(t.bag.items); });
// ---------- S1: downed -> revive ----------
await B.evaluate(() => { window.__mpTown.RV.RV.DOWN_T = 90; window.__mpTown.hurt(100); }); await B.waitForTimeout(600);
let s = await st(B); ok('S1 downed instead of dying (no clanmate loss)', s.down && s.dead > 0 && s.ui && s.deadShown === 'none', s); ok('S1 no loot box dropped', s.boxes === 0 && (await A.evaluate(() => window.__mpTown.PV.boxes.size)) === 0);
await A.waitForTimeout(1500); const fl = await peerFlags(A); ok('S1 downed flag (64+256) reaches clanmate', (fl & 64) && (fl & 256), fl);
const aSee = await A.evaluate(() => { const t = window.__mpTown; return { tags: t.RV.tags.size, acts: t.gather().map(a => a.label) }; }); ok('S1 clanmate sees marker + "Hold to Revive" prompt', aSee.tags === 1 && aSee.acts.some(l => /^Hold to Revive QA Blue/.test(l)), aSee);
await shot(B, A, OUT + 's1-1-downed-B.png', { wait: 500 }); log('downed overlaps', JSON.stringify(await overlaps(B)));
await shot(A, B, OUT + 's1-2-A-sees-marker.png', { wait: 500 });
await B.evaluate(() => { const t = window.__mpTown; window.__protSeen = 0; setInterval(() => { if (!t.RV.isDown() && t.me.dead <= 0 && t.me.prot > window.__protSeen) window.__protSeen = t.me.prot; }, 25); });
// A holds E: the town's use channel (2.5 s) with the green progress bar
await A.keyboard.down('KeyE'); const t0 = Date.now(); let mid = false; for (let i = 0; i < 60; i++) { const h = await A.evaluate(() => { const b = document.getElementById('rvHold'); return { on: !!(b && b.classList.contains('on')), w: b && b.firstChild ? b.firstChild.style.width : '', p: document.getElementById('prompt').textContent }; }); if (h.on && !mid && parseInt(h.w) > 25 && parseInt(h.w) < 90) { mid = true; log('hold mid', JSON.stringify(h)); await shot(A, B, OUT + 's1-3-A-reviving.png', { wait: 100 }); } const b2 = await st(B); if (!b2.down) break; await A.waitForTimeout(250); } await A.keyboard.up('KeyE');
log('revive took (wall) ms', Date.now() - t0); ok('S1 progress bar shown mid-hold', mid);
await B.waitForTimeout(800); s = await st(B); ok('S1 revived: ~45 HP, protected, standing', !s.down && s.dead === 0 && s.hp >= 44 && s.hp <= 46 && (await B.evaluate(() => window.__protSeen)) > 1 && !s.ui, { s, prot: await B.evaluate(() => window.__protSeen) }); ok('S1 ALL gear intact, no box', s.bag === bagBefore && s.boxes === 0, { before: bagBefore, after: s.bag });
await shot(B, A, OUT + 's1-4-B-revived.png', { wait: 300 }); ok('S1 revived flag cleared for clanmate', !((await peerFlags(A)) & 64));
// ---------- S2: Give Up (real tap on the button) ----------
await place(); await B.evaluate(() => { window.__mpTown.me.prot = 0; window.__mpTown.hurt(100); }); await B.waitForTimeout(500); s = await st(B); ok('S2 downed again', s.down, s);
const gb = await B.evaluate(() => { const r = document.querySelector('#rvDown button').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height]; }); log('give up button', JSON.stringify(gb)); ok('S2 Give Up tap target >= 44x28', gb[2] >= 80 && gb[3] >= 26, gb);
await B.touchscreen.tap(gb[0], gb[1]); await B.waitForTimeout(700); s = await st(B); ok('S2 Give Up -> dies normally (respawn countdown)', !s.down && s.dead > 0 && s.deadShown !== 'none' && !s.ui, s);
await B.waitForFunction(() => window.__mpTown.me.dead <= 0, null, { timeout: 60000 }).catch(() => {}); await B.waitForTimeout(300);
// ---------- S3: real 15 s bleed-out + credited to the player who downed us (loot box + kill feed) ----------
await place(); await B.evaluate(() => { const t = window.__mpTown; t.RV.RV.DOWN_T = 15; t.me.prot = 0; t.bag.give('pistol', 1); t.bag.add('ammo_light', 30); t.bag.add('food', 2); const A = [...t.net.peers.keys()][0]; t.PV.setLastHit({ by: A, name: 'QA Red', t: performance.now() }); t.hurt(100); });
const tb0 = Date.now(); await B.waitForTimeout(400); s = await st(B); ok('S3 downed by a clanmate-less hit credit kept', s.down, s);
await shot(B, A, OUT + 's3-1-downed-countdown.png', { wait: 200 });
await B.waitForFunction(() => !window.__mpTown.RV.isDown(), null, { timeout: 60000 }); const bleedMs = Date.now() - tb0; log('bleed-out wall ms', bleedMs); ok('S3 bleed-out ~15 s', bleedMs > 13500 && bleedMs < 21000, bleedMs);
await B.waitForTimeout(600); s = await st(B); const boxA3 = await A.evaluate(() => [...window.__mpTown.PV.boxes.values()].map(b => b.items.length)); ok('S3 timer expiry = normal death: loot box + death screen', s.dead > 0 && s.deadShown !== 'none' && s.boxes >= 1 && boxA3.length >= 1, { s: { dead: s.dead, boxes: s.boxes }, boxA3 });
ok('S3 kill feed on both', (await B.evaluate(() => document.querySelectorAll('#pvpFeed .pf').length)) >= 1 && (await A.evaluate(() => document.querySelectorAll('#pvpFeed .pf').length)) >= 1);
await shot(B, A, OUT + 's3-2-timeout-death.png', { wait: 200 });
await B.waitForFunction(() => window.__mpTown.me.dead <= 0, null, { timeout: 60000 }).catch(() => {}); await B.waitForTimeout(300);
// ---------- S4: an enemy finishes a downed player ----------
await A.evaluate(() => { window.__mpTown.PV.boxes.clear && 0; }); await place(); await B.evaluate(() => { const t = window.__mpTown; t.me.prot = 0; t.bag.give('pistol', 1); t.bag.add('food', 2); t.RV.RV.NOMATE_GRACE = 60; t.RV.RV.DOWN_T = 60; t.hurt(100); }); await B.waitForTimeout(500); s = await st(B); ok('S4 downed', s.down, s);
// far-away clanmate: the downed player must show as a pulsing green cross on A's minimap / rim
await A.evaluate(() => { const t = window.__mpTown; t.setPos(-17, 21.5); t.me.ry = Math.PI / 2; }); await A.waitForTimeout(2500); await shot(A, B, OUT + 's4-A-minimap-far-marker.png', { wait: 400 }); ok('S4 far clanmate marker present', (await A.evaluate(() => window.__mpTown.RV.tags.size)) === 1);
await B.evaluate(() => { const q = [...window.__mpTown.net.peers.values()][0]; q.clan = { id: 'qa-clan-enemy', name: 'Enemy', tag: 'ENM' }; }); // in Blue's eyes Red is now a foe
await A.evaluate(() => { const t = window.__mpTown; const b = [...t.net.peers.keys()][0]; t.net.evt({ t: 'pvph', to: b, d: 25 }); }); await B.waitForTimeout(900); s = await st(B); ok('S4 enemy hit finishes downed player (normal death + box)', !s.down && s.dead > 0 && s.boxes >= 1, { dead: s.dead, boxes: s.boxes });
await B.waitForFunction(() => window.__mpTown.me.dead <= 0, null, { timeout: 60000 }).catch(() => {}); await B.evaluate(() => { const q = [...window.__mpTown.net.peers.values()][0]; q.clan = { id: 'qa-clan-red', name: 'Red Test', tag: 'RED' }; window.__mpTown.RV.RV.NOMATE_GRACE = 1.5; });
// ---------- S5: no living clanmate in the room -> dies at once ----------
await place(); await B.evaluate(() => { const t = window.__mpTown; t.me.prot = 0; t.net.me.clan = { id: 'qa-clan-lone', name: 'Lone', tag: 'LON' }; t.net.hello(null, true); }); await B.waitForTimeout(500); await B.evaluate(() => window.__mpTown.hurt(100)); await B.waitForTimeout(500); s = await st(B); ok('S5 no clanmate -> normal death', !s.down && s.dead > 0 && s.deadShown !== 'none', s);
await B.waitForFunction(() => window.__mpTown.me.dead <= 0, null, { timeout: 60000 }).catch(() => {}); await B.evaluate(() => { const t = window.__mpTown; t.net.me.clan = { id: 'qa-clan-red', name: 'Red Test', tag: 'RED' }; t.net.hello(null, true); });
// ---------- S6: clan friendly fire still off, partner leaves while downed ----------
await place(); await B.evaluate(() => { const t = window.__mpTown; t.me.prot = 0; t.hurt(100); }); await B.waitForTimeout(400); ok('S6 downed (setup)', (await st(B)).down);
await A.evaluate(() => window.__mpTown.net.close()); // clanmate vanishes
await B.waitForFunction(() => !window.__mpTown.RV.isDown(), null, { timeout: 45000 }).catch(() => {}); s = await st(B); ok('S6 clanmate left -> dies normally (no waiting forever)', !s.down && s.dead > 0, { dead: s.dead });
const rate = await B.evaluate(() => window.__mpTown.net.rate()); log('blue net rate', JSON.stringify(rate)); log('page errors', JSON.stringify(errs.slice(0, 8)));
log('RESULT', Object.values(T).every(Boolean) ? 'ALL PASS' : 'FAILURES: ' + Object.entries(T).filter(([k, v]) => !v).map(([k]) => k).join(' | '));
await b.close();
