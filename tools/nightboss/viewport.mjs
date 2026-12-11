// AQG-116 full single-client proof at one viewport: banner, Night Runners, Armored Brute + HP bar, minimap skull, HUD overlap measurement,
// Night Runner drop, Brute bounty + announcement, body stays, family-farm rules. Private test room only (Supabase blocked, never the real lobby).
// node tools/nightboss/viewport.mjs 852x393 [port] [farm]
import fs from 'fs'; import { mk, boot, enter, unhide } from './lib.mjs';
const VP = process.argv[2] || '852x393', PORT = process.argv[3] || 5471, FARMT = process.argv[4] === 'farm'; const DIR = process.env.OUT || '/workspace/atq-nightboss-proof/'; fs.mkdirSync(DIR, { recursive: true }); const OUT = DIR + VP + '-';
const log = (...a) => console.log('[' + VP + ']', ...a); const brs = []; const A = await mk(VP, null, brs);
const errs = []; A.on('pageerror', e => errs.push('pageerror: ' + e.message)); A.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); });
const R = {}; let fails = 0; const ok = (n, v, d) => { if (!v) fails++; log(v ? 'OK  ' : 'FAIL', n, d !== undefined ? JSON.stringify(d).slice(0, 400) : ''); R[n] = !!v; };
await boot(A, PORT); await enter(A, 'QA Night', 'test-nbv-' + Date.now().toString(36)); await A.waitForFunction(() => window.__mpTown && window.__mpTown.NB, null, { timeout: 240000 });
await A.evaluate(() => { window.__MP_DTCAP = .5; const t = window.__mpTown; t.setDay(.93); t.Z.killNear(0, 0, 900, 9999); t.Z.setTarget && t.Z.setTarget(0); t.bag.give('pistol', 1); t.bag.add('ammo_light', 60); t.equipWeapon('pistol'); t.setPos(-2, 21.5); t.me.ry = Math.PI / 2; t.me.hp = 100; t.me.prot = 9999; t.setCam && t.setCam(Math.PI / 2, .1, 6); });
await A.waitForTimeout(1200);
// rects of everything that is a HUD control, vs the floating Brute bar / banner
const hud = () => A.evaluate(() => { const vis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > .05; };
  const hudSel = ['#touch button', '#touch > *', '#mini', '#obj', '#chatIn', '#btnSay', '#btnDance', '#tAtk', '#stickBase', '#toast.on'];
  const els = new Set(); for (const s of hudSel) document.querySelectorAll(s).forEach(e => { if (vis(e) && !e.closest('#nbBar,#nbBanner')) els.add(e); });
  const r = e => { const b = e.getBoundingClientRect(); return { x0: Math.round(b.left), y0: Math.round(b.top), x1: Math.round(b.right), y1: Math.round(b.bottom), id: e.id || e.className || e.tagName }; };
  const mine = ['#nbBanner.on .nbt', '#nbBanner.on .nbs', '#nbBar'].map(s => document.querySelector(s)).filter(e => e && vis(e)).map(e => ({ ...r(e), mine: e.className || e.id }));
  const hit = []; for (const m of mine) for (const e of els) { const b = r(e); if (e.contains(document.querySelector('#nbBar')) || e.closest('#nbBanner')) continue; const ox = Math.min(m.x1, b.x1) - Math.max(m.x0, b.x0), oy = Math.min(m.y1, b.y1) - Math.max(m.y0, b.y0); if (ox > 1 && oy > 1) hit.push({ mine: m.mine, with: b.id, ox, oy }); }
  return { mine, hit, vw: innerWidth, vh: innerHeight }; });
await A.evaluate(() => window.__mpTown.NB.debug.start({ runners: 3, at: [9, 21.5] }));
await A.waitForTimeout(2200); await unhide(A); let h = await hud(); await A.screenshot({ path: OUT + '1-banner.png' }); ok('banner visible', h.mine.some(m => m.mine === 'nbt'), h.mine); ok('banner overlaps no HUD control', h.hit.length === 0, h.hit); R.hudBanner = h;
const st = () => A.evaluate(() => { const t = window.__mpTown, N = t.NB, b = N.boss(); return { mode: N.state.mode, sid: N.state.sid, rem: N.state.rem, hp: b && b.hp, max: N.state.maxHp, kind: b && b.kind, bpos: b && [+b.root.position.x.toFixed(1), +b.root.position.z.toFixed(1)], runners: N.debug.liveRunners() }; });
let s = null; for (let i = 0; i < 60; i++) { s = await st(); if (s.sid && s.runners >= 3) break; await A.waitForTimeout(1500); } log('state', JSON.stringify(s)); ok('Brute + 3 Night Runners spawned', !!s.sid && s.kind === 'brute' && s.runners >= 3, s); ok('Brute hp 800 (solo)', s.max === 800 && s.hp === 800, s);
// hold everybody still for the pictures (they are hunting: slow them to a crawl, keep them where the camera sees them); we cannot be hurt (me.prot)
await A.evaluate(() => { const t = window.__mpTown, b = t.NB.boss(); window.__nbSpeeds = []; for (const z of t.Z.zombies) if (z.nite && !z.dead) { z.speed = .002; } b.root.position.set(5.2, 0, 21.5); let k = 0; for (const z of t.Z.zombies) if (z.nrunner && !z.dead) { z.root.position.set(2.4 + k * .5, 0, 19.6 + k * 1.9); k++; } t.setPos(-2, 21.5); t.me.ry = Math.PI / 2; t.setCam && t.setCam(Math.PI / 2, .08, 5.2); });
await A.waitForTimeout(5000); await unhide(A); h = await hud(); await A.screenshot({ path: OUT + '2-brute-runners.png' }); ok('boss HP bar visible near the Brute', h.mine.some(m => m.mine === 'nbBar' || m.mine === '' || /nbBar/.test(m.mine)), h.mine); ok('boss bar overlaps no HUD control', h.hit.filter(x => x.mine !== 'nbt' && x.mine !== 'nbs').length === 0, h.hit); R.hudBar = h;
try { await A.locator('#mini').screenshot({ path: OUT + '3-minimap-skull.png' }); } catch (e) { log('mini shot failed', String(e).slice(0, 100)); }
const rr = await A.evaluate(() => { const c = document.getElementById('mini'); return c ? c.getBoundingClientRect().toJSON() : null; }); log('mini rect', JSON.stringify(rr));
// damage the Brute to 45%: bar drains
await A.evaluate(() => { const t = window.__mpTown, b = t.NB.boss(); for (let i = 0; i < 20 && b.hp > 360; i++) t.Z.hurt(b, 34, { x: 1, z: 0 }, { head: false, player: true }); });
await A.waitForTimeout(2500); await unhide(A); await A.screenshot({ path: OUT + '4-bar-hurt.png' });
const bar = await A.evaluate(() => ({ txt: document.querySelector('#nbBar .nbh')?.textContent, sc: document.querySelector('#nbBar .nbf')?.style.transform, hp: window.__mpTown.NB.boss().hp, status: document.querySelector('#obj')?.textContent }));
ok('bar tracks Brute hp', /\/ 800/.test(bar.txt || '') && +bar.sc.replace(/[^0-9.]/g, '') < .6, bar);
// body hits do 55%, head hits full (x2.5 head multiplier is applied by the weapon code)
const arm = await A.evaluate(() => { const t = window.__mpTown, b = t.NB.boss(), h0 = b.hp; t.Z.hurt(b, 100, { x: 1, z: 0 }, { head: false, player: true }); const h1 = b.hp; t.Z.hurt(b, 100, { x: 1, z: 0 }, { head: true, player: true }); return [h0 - h1, h1 - b.hp]; }); ok('armour: body 55 / head 100', Math.abs(arm[0] - 55) < .01 && Math.abs(arm[1] - 100) < .01, arm);
// Night Runner drop: cash $18-45 + ammo for the gun in hand to the player who lands the last hit
const d1 = await A.evaluate(() => { const t = window.__mpTown, z = t.Z.zombies.find(q => q.nrunner && !q.dead); const c0 = t.bag.count('cash'), a0 = t.bag.count('ammo_light'); t.Z.hurt(z, 999, { x: 1, z: 0 }, { head: false, player: true }); return { dc: t.bag.count('cash') - c0, da: t.bag.count('ammo_light') - a0, dead: z.dead }; }); ok('Night Runner drops cash + ammo', d1.dead && d1.dc >= 18 && d1.dc <= 30 && d1.da === 10, d1);
// kill the Brute: bounty $400 (solo) + ammo + medkit + grenade, town-wide banner, body stays
const b0 = await A.evaluate(() => { const t = window.__mpTown; return { c: t.bag.count('cash'), a: t.bag.count('ammo_light'), m: t.bag.count('medkit'), g: t.bag.count('grenade') }; });
await A.evaluate(() => { const t = window.__mpTown, b = t.NB.boss(); t.Z.hurt(b, 99999, { x: 1, z: 0 }, { head: true, player: true }); });
await A.waitForTimeout(2000); await unhide(A); h = await hud(); await A.screenshot({ path: OUT + '5-brute-down.png' });
const b1 = await A.evaluate(() => { const t = window.__mpTown; return { c: t.bag.count('cash'), a: t.bag.count('ammo_light'), m: t.bag.count('medkit'), g: t.bag.count('grenade'), banner: document.querySelector('#nbBanner .nbt')?.textContent + ' | ' + document.querySelector('#nbBanner .nbs')?.textContent, on: document.querySelector('#nbBanner').classList.contains('on'), feed: [...document.querySelectorAll('#pvpFeed .pf')].map(d => d.textContent) }; });
ok('Brute bounty $400 solo', b1.c - b0.c === 400, { dc: b1.c - b0.c }); ok('+30 ammo, +1 medkit, +1 grenade', b1.a - b0.a === 30 && b1.m - b0.m === 1 && b1.g - b0.g === 1, { da: b1.a - b0.a, dm: b1.m - b0.m, dg: b1.g - b0.g });
ok('kill announcement banner', b1.on && /ARMORED BRUTE DOWN/.test(b1.banner), b1.banner); ok('announcement banner overlaps no HUD control', h.hit.length === 0, h.hit);
await A.waitForTimeout(3500); const body = await A.evaluate(() => { const t = window.__mpTown, b = t.Z.zombies.find(z => z.brute); return b ? { dead: b.dead, vis: b.root.visible, t: b.deadT } : null; }); ok('Brute body is still lying there a few seconds later', !!body && body.dead, body);
await unhide(A); await A.screenshot({ path: OUT + '6-body.png' });
if (FARMT) {
  // family farm: night zombies never spawn inside, and give up when everyone is inside
  const f = await A.evaluate(async () => { const t = window.__mpTown, F = t.FARM; if (!F) return null; const r = F.rect || {}; const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2; return { rect: r, cx, cz, inside: F.safeAt(cx, cz) }; }); log('farm', JSON.stringify(f));
  if (f && f.rect) { const res = await A.evaluate(async (f) => { const t = window.__mpTown, Z = t.Z; t.setPos(f.cx, f.cz); await new Promise(r => setTimeout(r, 800)); const sp = []; for (const k of ['nrunner', 'brute', 'nrunner']) { const z = Z.nightSpawn(k, { at: [f.cx + 3, f.cz - 2] }); if (z) { const p = z.root.position; sp.push({ k, x: +p.x.toFixed(1), z: +p.z.toFixed(1), inFarm: t.FARM.safeAt(p.x, p.z), st: z.st }); } } return sp; }, f); log('farm spawns', JSON.stringify(res)); ok('Brute / Runners asked to spawn inside the farm are moved outside', res.length >= 1 && res.every(q => !q.inFarm), res);
    await A.waitForTimeout(9000); const res2 = await A.evaluate((f) => { const t = window.__mpTown; return t.Z.zombies.filter(z => z.nite && !z.dead).map(z => ({ k: z.kind, st: z.st, inFarm: t.FARM.safeAt(z.root.position.x, z.root.position.z) })); }, f); log('farm 9s later', JSON.stringify(res2)); ok('nobody inside the farm and none keep chasing a player who is inside', res2.every(q => !q.inFarm && q.st !== 'chase'), res2); }
}
log('errors', JSON.stringify(errs.slice(0, 6))); fs.writeFileSync(OUT + 'results.json', JSON.stringify({ R, errs: errs.slice(0, 10), fails }, null, 1)); log(fails ? fails + ' FAILED' : 'ALL OK'); await Promise.all(brs.map(b => b.close())); process.exit(fails ? 1 : 0);
