// AQG-143 proof: Board Up Any Doors & Windows. Two clients (host A + guest B) in one PRIVATE test room (BroadcastChannel relayed
// between two local Chromes; Supabase blocked; never the real lobby, nothing written to production).
//   node tools/barricades/proof_143.mjs 844x390 [port]      (phone landscape, touch)
//   node tools/barricades/proof_143.mjs 1280x800 [port]     (desktop, mouse + keyboard)
// Proves: (a) at a house door AND a window the hand / E prompt says "Board up ..." and holding it nails up 4 visible 3D planks
// (b) zombies outside bang the boards and knock planks off over time (4 -> 3 -> 2 -> 1 -> broken), synced to the guest,
// boarded doorway blocks zombies (none get in while planks remain) (c) "Repair barricade" puts the planks back to 4/4,
// plus Tear down + #touch unchanged.
import fs from 'fs'; import { chromium, devices } from 'playwright'; import { ARGS, INIT, enter, unhide } from '../nightboss/lib.mjs';
import { BAR_MAX, PLANK_HP, freshBar, damageBar, nailBar, payPlanks } from '../../src/game/barricadeKit.js';
const VP = process.argv[2] || '844x390', PORT = process.argv[3] || 5843, desk = +VP.split('x')[0] >= 1000;
const DIR = process.env.OUT || '/tmp/atq-barricades-proof/'; fs.mkdirSync(DIR, { recursive: true }); const OUT = DIR + VP + '-';
const log = (...a) => console.log('[' + VP + ']', ...a); let fails = 0; const ok = (n, v, d) => { if (!v) fails++; log(v ? 'OK  ' : 'FAIL', n, d !== undefined ? JSON.stringify(d).slice(0, 400) : ''); };
// ---------- 0. core rules (node, no browser) ----------
{ const s = freshBar(); nailBar(s); const seq = [s.p]; let n = 0; while (s.p > 0 && n++ < 100) { if (damageBar(s, 30)) seq.push(s.p); } ok('core: 4 planks fall one at a time 4->3->2->1->0', JSON.stringify(seq) === '[4,3,2,1,0]', seq);
  const r = freshBar(); r.p = 1; r.h = 20; ok('core: repair tops up to 4 with a full top plank', nailBar(r) === 3 && r.p === BAR_MAX && r.h === PLANK_HP, r);
  const fakeStock = { n: 1, take(k) { const g = Math.min(k, this.n); this.n -= g; return g; }, give() {} }; const bag = { c: { wood: 1, cash: 12 }, count(k) { return this.c[k] || 0; }, remove(k, n) { this.c[k] -= n; } };
  const pay = payPlanks(4, fakeStock, bag); ok('core: planks are paid free stock -> wood (x2) -> $5 each', pay.got === 4 && bag.c.wood === 0 && bag.c.cash === 7, { pay, bag: bag.c }); }
const brs = []; let A = null, B = null;
async function mk(other) { const [W, H] = VP.split('x').map(Number); const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ARGS }); brs.push(br);
  const ctx = await br.newContext(desk ? { viewport: { width: W, height: H }, deviceScaleFactor: 1, serviceWorkers: 'block' } : { viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent, serviceWorkers: 'block' });
  await ctx.route(/supabase\.co/, r => r.abort());
  await ctx.exposeFunction('__relayOut', (n, str) => { const o = other && other(); if (o) o.evaluate(([n, str]) => window.__relayIn && window.__relayIn(n, str), [n, str]).catch(() => {}); });
  await ctx.addInitScript(INIT); await ctx.addInitScript(() => { try { localStorage.setItem('atq.bar.planks', JSON.stringify({ n: 16, t: Date.now() })); } catch (e) { /* */ } }); return ctx.newPage(); }
A = await mk(() => B); B = await mk(() => A);
const errs = []; for (const [n, p] of [['A', A], ['B', B]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/texSubImage2D|Failed to load resource|net::ERR|supabase/i.test(m.text())) errs.push(n + ' console: ' + m.text().slice(0, 200)); if (/barricade/i.test(m.text())) errs.push(n + ' log: ' + m.text().slice(0, 200)); }); }
const boot = async (p) => { await p.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'domcontentloaded', timeout: 180000 }); await p.waitForFunction(() => { const t = document.getElementById('title'); return t && getComputedStyle(t).display !== 'none' && !t.classList.contains('hidden'); }, null, { timeout: 240000 }).catch(() => log('title wait timed out')); await p.waitForTimeout(2000); };
await boot(A); await boot(B); const room = 'test-bar143-' + Date.now().toString(36);
const touchSig = (p) => p.evaluate(() => { const t = document.getElementById('touch'); if (!t) return null; return [...t.querySelectorAll('[id]')].map(e => { const r = e.getBoundingClientRect(); return e.id + ':' + Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.width) + 'x' + Math.round(r.height); }).join('|'); });
await enter(A, 'QA Hammer', room); await A.waitForFunction(() => window.__mpTown && window.__mpTown.BAR && window.__mpTown.Z, null, { timeout: 240000 });
await enter(B, 'QA Nails', room); await B.waitForFunction(() => window.__mpTown && window.__mpTown.BAR && window.__mpTown.Z, null, { timeout: 240000 });
for (let i = 0; i < 60; i++) { const a = await A.evaluate(() => [...window.__mpTown.remotes.values()].some(r => r.av)), b = await B.evaluate(() => [...window.__mpTown.remotes.values()].some(r => r.av)); if (a && b) break; if (i === 59) log('peers never met'); await A.waitForTimeout(1500); }
const host = await A.evaluate(() => !!window.__mpTown.Z.authority); log('A host?', host); const H = host ? A : B, G = host ? B : A;
await H.waitForTimeout(2500); const touch0 = await touchSig(H);
// ---------- pick a house: a front doorway + a window on the same wall ----------
const pick = await H.evaluate(() => { const t = window.__mpTown, S = t.BAR.spots(); const byB = new Map(); for (const s of S) { if (!byB.has(s.bid)) byB.set(s.bid, []); byB.get(s.bid).push(s); } let best = null, bd = 1e9;
  for (const [bid, L] of byB) { const b = L[0].bd; if (b.kind !== 'house') continue; const d = L.find(s => s.kind === 'door'); if (!d) continue; const w = L.find(s => s.kind === 'win' && s.nx * d.nx + s.nz * d.nz > .9 && Math.hypot(s.x - d.x, s.z - d.z) < 5); if (!w) continue; if (t.W.col.hit(d.x + d.nx * 1.1, d.z + d.nz * 1.1, .35) || t.W.col.hit(w.x + w.nx * 1.1, w.z + w.nz * 1.1, .35)) continue; const dd = Math.hypot(d.x - t.me.x, d.z - t.me.z); if (dd < bd) { bd = dd; best = { bid, door: d.key, win: w.key, d: [d.x, d.z, d.nx, d.nz, d.w], w: [w.x, w.z, w.nx, w.nz, w.w] }; } }
  return best; });
log('house', JSON.stringify(pick)); ok('found a Quiet Falls house with a front doorway + window', !!pick, pick); if (!pick) { await Promise.all(brs.map(b => b.close())); process.exit(1); }
const [dx, dz, dnx, dnz] = pick.d, [wx, wz, wnx, wnz] = pick.w;
await H.evaluate(() => { window.__MP_DTCAP = .5; const t = window.__mpTown; t.setDay(.5); t.setWeather && t.setWeather('clear'); t.Z.killNear(t.me.x, t.me.z, 900, 99999); });
const heal = () => H.evaluate(() => { const t = window.__mpTown; t.me.hp = 100; });
const stand = (x, z, yaw, pitch = .2, dist) => H.evaluate(([x, z, yaw, pitch, dist]) => { const t = window.__mpTown; if (t.me.dead > 0) { try { t.respawn(); } catch (e) { /* */ } } if (t.getRest()) t.exitRest(); if (!window.__barSiege) t.Z.killNear(x, z, 40, 99999); t.setPos(x, z); t.me.ry = yaw; t.setCam(yaw, pitch, dist); t.me.hp = 100; }, [x, z, yaw, pitch, dist]);
const prompt = (p) => p.evaluate(() => (document.getElementById('prompt') || {}).textContent || '');
const waitShown = async (p, k, n, ms = 9000) => { for (let t = 0; t < ms; t += 300) { const r = await planks(p, k); if (r.shown === n && r.p === n) return r; await p.waitForTimeout(300); } return planks(p, k); };
const planks = (p, k) => p.evaluate((k) => { const B = window.__mpTown.BAR, m = B.meshOf(k), s = B.state(k); return { p: s ? s.p : 0, h: s ? Math.round(s.h) : 0, shown: m ? m.planks.filter(q => q.visible).length : 0, inScene: !!(m && m.g.parent), col: !!(B.colliderOf(k) && B.colliderOf(k).active) }; }, k);
const shot = async (p, n) => { await unhide(p); await p.evaluate(() => { try { window.__qc && window.__qc.close && window.__qc.close(); } catch (e) { /* */ } }); await p.waitForTimeout(250); await p.screenshot({ path: OUT + n + '.png' }); log('shot', OUT + n + '.png'); };
// ---------- (a) door ----------
const yawIn = (nx, nz) => Math.atan2(-nx, -nz);
const doorSt = await H.evaluate(([k]) => { const t = window.__mpTown, D = t.W.doors.find(q => 'd:' + q.id === k); if (D && D.installed && D.state !== 'open') t.setDoor(D, D.state === 'locked' ? 'break' : 'open'); return D ? [D.installed, D.state] : null; }, [pick.door]); log('door', JSON.stringify(doorSt));
await stand(dx + dnx * 1.05, dz + dnz * 1.05, yawIn(dnx, dnz), .18, 3.2); await H.waitForTimeout(900);
let pr = await prompt(H); ok('(a) door: the hand / E prompt (primary) says "Board up doorway"', /^\S+ Board up doorway/.test(pr), pr); await shot(H, '1-door-prompt');
await H.evaluate(() => window.__mpTown.use()); await H.waitForTimeout(300); const hp1 = await prompt(H); await H.waitForTimeout(1200);
let dP = await waitShown(H, pick.door, 4); ok('(a) door: holding the hand button nails up 4 visible 3D planks + the doorway turns solid', dP.p === 4 && dP.shown === 4 && dP.inScene && dP.col, { dP, holding: hp1 });
await stand(dx + dnx * 1.05, dz + dnz * 1.05, yawIn(dnx, dnz), .1, 3.6); await H.waitForTimeout(500); await shot(H, '2-door-boarded');
// ---------- (a) window ----------
await stand(wx + wnx * 1.0, wz + wnz * 1.0, yawIn(wnx, wnz), .12, 3.2); await H.waitForTimeout(900);
pr = await prompt(H); ok('(a) window: the hand / E prompt (primary) says "Board up window"', /^\S+ Board up window \(4 planks/.test(pr), pr); await shot(H, '3-window-prompt');
await H.evaluate(() => window.__mpTown.use()); await H.waitForTimeout(1500);
let wP = await waitShown(H, pick.win, 4); ok('(a) window: 4 visible 3D planks nailed across it', wP.p === 4 && wP.shown === 4 && wP.inScene, wP);
// wide shot of the boarded door + window from the street
{ const mx = (dx + wx) / 2 + dnx * 4.2, mz = (dz + wz) / 2 + dnz * 4.2; await stand(mx, mz, yawIn(dnx, dnz), .16, 3.4); await H.waitForTimeout(700); await shot(H, '4-door-and-window-boarded'); }
const gD = await waitShown(G, pick.door, 4), gW = await waitShown(G, pick.win, 4); ok('multiplayer: the guest sees the same boarded door + window (4/4 planks, 3D planks shown)', gD.p === 4 && gD.shown === 4 && gW.p === 4 && gW.shown === 4, { gD, gW });
// ---------- (b) zombies outside bang the planks off ----------
const inX = dx - dnx * 2.2, inZ = dz - dnz * 2.2; await stand(inX, inZ, Math.atan2(dnx, dnz), .1, 2.6); await H.waitForTimeout(600);
await H.evaluate(() => { window.__barSiege = 1; });
const sp = await H.evaluate(([dx, dz, dnx, dnz, wx, wz, wnx, wnz]) => { const t = window.__mpTown, Z = t.Z; const out = []; const at = (x, z) => { const q = Z.spawnAt(x, z, { chase: true }); if (q) out.push(q.sid || 1); };
  for (const o of [[-0.35, 1.0], [0.35, 1.1], [0, 1.7]]) at(dx + dnx * o[1] + dnz * o[0], dz + dnz * o[1] - dnx * o[0]); for (const o of [[-0.3, 1.0], [0.3, 1.2]]) at(wx + wnx * o[1] + wnz * o[0], wz + wnz * o[1] - wnx * o[0]); return out.length; }, [dx, dz, dnx, dnz, wx, wz, wnx, wnz]);
ok('spawned zombies right outside the boarded door + window', sp >= 4, sp);
const seqD = [4], seqW = [4]; let gseq = []; let inside = 0, midShot = false;
for (let i = 0; i < 90; i++) { await H.waitForTimeout(500); await heal(); const d = await planks(H, pick.door), w = await planks(H, pick.win); if (d.p !== seqD[seqD.length - 1]) seqD.push(d.p); if (w.p !== seqW[seqW.length - 1]) seqW.push(w.p);
  if (d.p > 0) inside = Math.max(inside, await H.evaluate(([bid]) => { const t = window.__mpTown; const b = t.W.buildings.find(q => q.cfg && q.cfg.id === bid); return t.Z.zombies.filter(z => !z.dead && z.root.position.x > b.rect.x0 + .3 && z.root.position.x < b.rect.x1 - .3 && z.root.position.z > b.rect.z0 + .3 && z.root.position.z < b.rect.z1 - .3).length; }, [pick.bid]));
  if (!midShot && d.p === 2) { midShot = true; const g = await planks(G, pick.door); gseq.push(g.p); await stand(dx + dnx * 3.4 - dnz * 1.6, dz + dnz * 3.4 + dnx * 1.6, yawIn(dnx, dnz) + .35, .14, 3.0); await H.waitForTimeout(250); await shot(H, '5-zombies-banging-damaged'); await stand(inX, inZ, Math.atan2(dnx, dnz), .1, 2.6); }
  if (d.p <= 1 && w.p <= 2) { await H.evaluate(([dx, dz]) => { const t = window.__mpTown; t.Z.killNear(dx, dz, 30, 99999); }, [dx, dz]); break; } }
log('door planks', JSON.stringify(seqD), 'window planks', JSON.stringify(seqW));
ok('(b) zombies knock door planks off one by one (4 -> 3 -> 2 -> 1)', JSON.stringify(seqD.slice(0, 4)) === '[4,3,2,1]', seqD);
ok('(b) the window boards get knocked off too', seqW.length >= 2 && seqW[1] === 3, seqW);
ok('(b) the boarded doorway physically blocks them: no zombie inside while planks remain', inside === 0, inside);
const dmgP = await planks(H, pick.door); ok('(b) visual planks match the damaged count', dmgP.shown === dmgP.p, dmgP);
const debris = await H.evaluate(() => window.__mpTown.BAR.debris()); ok('(b) broken planks fall off into the world (pickable)', debris >= 2, debris);
await G.waitForTimeout(1500); const gd2 = await planks(G, pick.door); ok('multiplayer: guest sees the same damaged plank count', gd2.p === dmgP.p && gd2.shown === dmgP.p, { guest: gd2, host: dmgP });
await H.evaluate(([dx, dz]) => { const t = window.__mpTown; t.Z.killNear(dx, dz, 40, 99999); window.__barSiege = 0; }, [dx, dz]); await H.waitForTimeout(1200);
// ---------- (c) rebuild ----------
await stand(dx - dnx * 1.0, dz - dnz * 1.0, Math.atan2(dnx, dnz), .14, 2.8); await H.waitForTimeout(800);
pr = await prompt(H); ok('(c) inside at the damaged door the hand prompt offers "Repair barricade n/4"', /^\S+ Repair barricade [0-3]\/4/.test(pr), pr); await shot(H, '6-rebuild-prompt');
await H.evaluate(() => window.__mpTown.use()); await H.waitForTimeout(1300); const rP = await waitShown(H, pick.door, 4); ok('(c) repair puts the door back to 4/4 visible planks', rP.p === 4 && rP.shown === 4 && rP.col, rP);
await stand(wx - wnx * 1.0, wz - wnz * 1.0, Math.atan2(wnx, wnz), .14, 2.8); await H.waitForTimeout(700); pr = await prompt(H); ok('(c) the window offers "Repair barricade" too', /Repair barricade/.test(pr), pr); await H.evaluate(() => window.__mpTown.use()); await H.waitForTimeout(1300); const rW = await waitShown(H, pick.win, 4); ok('(c) window repaired to 4/4', rW.p === 4 && rW.shown === 4, rW); if (rW.p !== 4) log('diag', JSON.stringify(await H.evaluate(() => { const t = window.__mpTown; return { dead: t.me.dead, hp: t.me.hp, rest: !!t.getRest(), acts: t.acts(), pos: [t.me.x, t.me.z] }; })));
await stand(dx + dnx * 1.05, dz + dnz * 1.05, yawIn(dnx, dnz), .1, 3.6); await H.waitForTimeout(600); await shot(H, '7-door-rebuilt');
const gr = await waitShown(G, pick.door, 4); ok('multiplayer: guest sees the rebuilt door (4/4)', gr.p === 4 && gr.shown === 4, gr);
// repeat: damage + repair again (keep rebuilding as often as you like)
await H.evaluate(([k]) => { const B = window.__mpTown.BAR; B.setBar(k, 1, 40); }, [pick.door]); await H.waitForTimeout(400); await stand(dx - dnx * 1.0, dz - dnz * 1.0, Math.atan2(dnx, dnz), .14, 2.8); await H.waitForTimeout(500); await H.evaluate(() => window.__mpTown.use()); await H.waitForTimeout(1300); const r2 = await waitShown(H, pick.door, 4); ok('(c) rebuild again after another break (no limit)', r2.p === 4, r2);
// ---------- tear down (players inside can get out) ----------
const altL = await H.evaluate(() => window.__mpTown.acts().filter(a => /Tear down/.test(a))); ok('inside: "Tear down boards" is offered on the ⟳ button', altL.length === 1, altL);
await H.evaluate(() => window.__mpTown.alt()); await H.waitForTimeout(1300); const td = await planks(H, pick.door); ok('tear down clears the doorway (no planks, not solid)', td.p === 0 && !td.col, td);
await G.waitForTimeout(1200); const gt = await planks(G, pick.door); ok('multiplayer: guest sees the doorway open again', gt.p === 0, gt);
// ---------- #touch untouched ----------
const touch1 = await touchSig(H); ok('#touch layout unchanged (same buttons, same rects)', touch0 === touch1, { same: touch0 === touch1 });
log('errors', JSON.stringify(errs.slice(0, 8))); ok('no page / console errors', errs.filter(e => !/log:/.test(e)).length === 0, errs.slice(0, 6));
fs.writeFileSync(OUT + 'results.json', JSON.stringify({ pick, seqD, seqW, errs: errs.slice(0, 10), fails }, null, 1)); log(fails ? fails + ' FAILED' : 'ALL OK'); await Promise.all(brs.map(b => b.close())); process.exit(fails ? 1 : 0);
