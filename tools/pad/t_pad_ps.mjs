// PAD-1 test: fake PlayStation DualSense (navigator.getGamepads override) -> story play, menus, photo mode (PNG), driving model, town + Prop Hunt.
// Run: PAD_URL=http://127.0.0.1:4714 node tools/pad/t_pad_ps.mjs   (vite dev server)
import { chromium } from 'playwright'; import fs from 'fs';
const BASE = process.env.PAD_URL || 'http://127.0.0.1:4714'; const OUT = process.env.OUT || '/tmp/atq-proof-pad'; fs.mkdirSync(OUT, { recursive: true });
const PADINIT = () => {
  const mk = () => ({ pressed: false, touched: false, value: 0 });
  const pad = { id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, mk), vibrationActuator: { type: 'dual-rumble', playEffect: (t, o) => { (window.__rumbles = window.__rumbles || []).push(o); return Promise.resolve('complete'); } } };
  window.__fakePad = pad; window.__rumbles = []; navigator.getGamepads = () => [pad, null, null, null];
  window.__padSet = (i, v) => { pad.buttons[i].pressed = v > 0; pad.buttons[i].value = +v; }; window.__padAx = (i, v) => { pad.axes[i] = v; };
  window.__padConnect = () => { const e = new Event('gamepadconnected'); e.gamepad = pad; dispatchEvent(e); };
};
const BT = { CROSS: 0, CIRCLE: 1, SQUARE: 2, TRIANGLE: 3, L1: 4, R1: 5, L2: 6, R2: 7, SHARE: 8, OPTIONS: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const R = []; let fails = 0; const ok = (n, pass, x) => { if (!pass) fails++; R.push([n, !!pass, x]); console.log(pass ? 'OK  ' : 'FAIL', n, x === undefined ? '' : JSON.stringify(x)); };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
async function mkctx() { const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true });
  await ctx.addInitScript(PADINIT);
  await ctx.addInitScript(() => { localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', gore: true, voices: false, lang: 'explicit', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, hints: false, playSubs: false })); localStorage.setItem('atq_prologue_seen', '1'); localStorage.setItem('atq.tut.seen', '1'); localStorage.setItem('atq.town.tut', '1'); localStorage.setItem('atq.pad.tip', '1'); localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: Date.now() - 86400000 })); localStorage.setItem('atq3_save', JSON.stringify({ v: 3, maxCh: 24, done: true, done2: true, step: 0, cash: 100, played: true, owned: ['fists', 'pistol', 'rifle'], cur: 'pistol' })); });
  await ctx.route(/supabase\.co/, r => r.abort()); return ctx; }
function wrap(p, name) { p.errs = []; p.on('pageerror', e => { p.errs.push(String(e.message || e).slice(0, 200)); console.log(name, 'ERR', e.message); }); p.on('console', m => { if (m.type() === 'error' && !/supabase|Failed to load resource|ERR_FAILED|net::/i.test(m.text())) { p.errs.push(m.text().slice(0, 200)); console.log(name, 'CE', m.text().slice(0, 200)); } }); return p; }
const mkP = (p) => { const q = (fn, a) => p.evaluate(fn, a);
  const raf = n => p.evaluate(n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); setTimeout(r, 5000); }), n);
  const set = (i, v) => q(([i, v]) => window.__padSet(i, v), [i, v]); const ax = (i, v) => q(([i, v]) => window.__padAx(i, v), [i, v]);
  // Release as soon as the menu focus moves. A long hold on a slow frame repeats the d-pad and skips Photo mode.
  const tap = async (name, after = 150) => { const i = BT[name]; const before = await focus(); const t0 = Date.now(); await set(i, 1); for (let k = 0; k < 8; k++) { await raf(1); const now = await focus(); if (k >= 2 && now && now !== before) break; if (k >= 4) break; if (Date.now() - t0 > 300) break; } await set(i, 0); await raf(2); await p.waitForTimeout(after); };
  const focus = () => q(() => { const f = window.__padNav && window.__padNav.focus; return f ? (f.id ? '#' + f.id : (f.textContent || f.tagName).trim().slice(0, 30)) : null; });
  return { q, raf, set, ax, tap, focus }; };

// ================= 1. story play =================
{ const ctx = await mkctx(); const p = wrap(await ctx.newPage(), 'story'); const P = mkP(p); const { q } = P;
  await p.goto(BASE + '/?step=0&god&noprologue=1', { waitUntil: 'load', timeout: 300000 });
  await p.waitForFunction(() => window.__atq && window.__atq.state === 'play' && window.__atq.game && window.__atq.game.running, null, { timeout: 300000 }); await p.waitForTimeout(800);
  // Chapter 1 still opens on the wake-up lines after ?noprologue=1. Skip them so the pad is driving a player who can walk.
  await q(() => { const g = window.__atq.game; for (let i = 0; i < 40; i++) g.skipLine && g.skipLine(); g.cut = null; g.dlgCur = null; g.dlgQ = []; g.paused = false; g.god = true; });
  await P.raf(20);
  await q(() => window.__padConnect()); await p.waitForTimeout(300);
  await q(() => { const g = window.__atq.game; g.zombies && g.zombies.forEach(z => { z.hp = 0; }); g.god = true; g.godMode = true; window.__edges = []; const ip = g.input.pressed.bind(g.input); g.input.pressed = k => { const v = ip(k); if (v) window.__edges.push(k); return v; }; });
  const touch0 = await q(() => JSON.stringify(['tJump', 'tUse', 'tRun', 'tCrouch', 'tAtk'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return [id, Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; })));
  const pos = () => q(() => { const r = window.__atq.game.player.root.position; return [r.x, r.z]; });
  // Wake-up puts Keem against the bedroom furniture. Step onto the open street so the stick test is not a wall.
  await q(() => { const g = window.__atq.game; g.player.root.position.set(-4, 0, 80); g.cam.yaw = -Math.PI / 2; });
  await P.raf(6);
  const p0 = await pos(); await P.ax(1, -1); await P.raf(24); await P.ax(1, 0); await P.ax(0, 1); await P.raf(24); await P.ax(0, 0); await P.raf(2); const p1 = await pos();
  ok('story: left stick moves the player', Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > .8, { d: Math.hypot(p1[0] - p0[0], p1[1] - p0[1]).toFixed(2) });
  const yaw0 = await q(() => window.__atq.game.cam.yaw); await P.ax(2, .15); await P.raf(12); const yawDz = await q(() => window.__atq.game.cam.yaw); await P.ax(2, 0);
  ok('story: right stick inside the dead-zone does not turn the camera', Math.abs(yawDz - yaw0) < 1e-4, { d: Math.abs(yawDz - yaw0) });
  const yawA = await q(() => window.__atq.game.cam.yaw); await P.ax(2, .45); await P.raf(24); await P.ax(2, 0); const yawB = await q(() => window.__atq.game.cam.yaw); await P.raf(2);
  await P.ax(2, 1); await P.raf(24); await P.ax(2, 0); const yawC = await q(() => window.__atq.game.cam.yaw);
  const dHalf = Math.abs(yawB - yawA), dFull = Math.abs(yawC - yawB);
  ok('story: right stick looks, full push turns faster than a half push (curve)', dHalf > .01 && dFull > dHalf * 1.8, { dHalf: dHalf.toFixed(3), dFull: dFull.toFixed(3) });
  const pit = () => q(() => window.__atq.game.cam.pitch); const pa = await pit(); await P.ax(3, .8); await P.raf(16); await P.ax(3, 0); const pb = await pit();
  await q(() => { window.__atq.game.settings.invertY = true; }); await P.ax(3, .8); await P.raf(16); await P.ax(3, 0); const pc = await pit(); await q(() => { window.__atq.game.settings.invertY = false; });
  ok('story: invert Y flips the vertical look', Math.sign(pb - pa) !== 0 && Math.sign(pc - pb) === -Math.sign(pb - pa), { up: (pb - pa).toFixed(3), inv: (pc - pb).toFixed(3) });
  // buttons
  const E = () => q(() => window.__edges.slice()); await q(() => { window.__edges.length = 0; window.__atq.game.nearUse = () => null; });
  for (const k of ['CROSS', 'CIRCLE', 'SQUARE', 'TRIANGLE', 'R1', 'L1', 'UP', 'DOWN', 'LEFT', 'SHARE']) await P.tap(k, 250);
  await P.set(BT.R2, 1); await P.raf(16); await P.set(BT.R2, 0);
  const e1 = await E(); const cnt = k => e1.filter(x => x === k).length;
  ok('story: Cross jump, Circle crouch, Triangle+d-pad swap, R1 grenade, L1 roll, d-pad heal/use, Share camera, R2 shoot, Square (nothing near) reload', cnt('jump') >= 1 && cnt('crouch') >= 1 && cnt('swap') >= 2 && cnt('gren') >= 1 && cnt('roll') >= 1 && cnt('heal') >= 1 && cnt('use') >= 1 && cnt('view') >= 1 && cnt('atk') >= 1 && cnt('reload') >= 1, e1.reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {}));
  await q(() => { window.__edges.length = 0; window.__atq.game.nearUse = () => ({ label: 'Open door', fn() { } }); }); await P.tap('SQUARE', 250); const e2 = await E(); await q(() => { window.__atq.game.nearUse = () => null; });
  ok('story: Square next to something interacts (use, not reload)', e2.includes('use') && !e2.includes('reload'), e2);
  await P.ax(1, -1); await P.raf(4); await P.tap('L3', 100); await P.raf(6); const run1 = await q(() => window.__atq.game.input.run); await P.ax(1, 0); await P.raf(6); const run2 = await q(() => window.__atq.game.input.run);
  ok('story: L3 latches sprint while moving, drops when the stick is released', run1 === true && run2 === false, { run1, run2 });
  await P.set(BT.L2, 1); await P.raf(8); const aim = await q(() => window.__atq.game.state.aim || window.__atq.game.input.aim); await P.set(BT.L2, 0); ok('story: L2 aims', !!aim, { aim });
  const rum = await q(() => (window.__rumbles || []).length); ok('story: rumble reaches the pad (vibrationActuator.playEffect) when firing / throwing', rum > 0, { n: rum });
  await q(() => { window.__rumbles.length = 0; window.__atq.game.audio.hurt(); }); const rumH = await q(() => (window.__rumbles || []).length);
  ok('story: getting hurt rumbles', rumH >= 1, { n: rumH });
  await q(() => { window.__atq.game.settings.padVib = false; window.__rumbles.length = 0; window.__atq.game.audio.hurt(); }); const rumOff = await q(() => window.__rumbles.length); await q(() => { window.__atq.game.settings.padVib = true; });
  ok('story: rumble off in Settings means no rumble', rumOff === 0, { n: rumOff });
  await q(() => { window.__atq.game.nearUse = () => ({ label: 'Open door', fn() { } }); });
  let pr = ''; for (let i = 0; i < 12 && !/□/.test(pr); i++) { await P.raf(2); pr = await q(() => document.getElementById('prompt').textContent); }
  ok('story: prompt shows the PlayStation Square glyph', /□/.test(pr), pr); await q(() => { window.__atq.game.nearUse = () => null; });
  await p.screenshot({ path: OUT + '/01-story-pad-prompt.png' });
  const touch1 = await q(() => JSON.stringify(['tJump', 'tUse', 'tRun', 'tCrouch', 'tAtk'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return [id, Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; })));
  ok('story: #touch buttons did not move (layout locked)', touch0 === touch1, { touch0 });
  // driving model (shared stepVehicle: story, survival and town cars)
  const drv = await q(async () => { const m = await import('/src/game/pctl.js'); const I = { move: { x: 0, y: 0 }, atk: false }, D = {}, hk = { move: () => false }; const run = (setup, n = 40) => { const T = { v: 0, head: 0, st: 0 }; setup(T); for (let i = 0; i < n; i++) m.stepVehicle(T, I, D, .016, hk); return T; };
    window.__padSet(7, 1); window.__padAx(0, 0); const gas = run(() => { }); window.__padSet(7, 0);
    window.__padSet(6, 1); const brake = run(T => { T.v = 10; }); window.__padSet(6, 0);
    window.__padSet(7, 1); window.__padAx(0, 1); const steer = run(() => { }, 80); window.__padAx(0, -1); const steerL = run(() => { }, 80); window.__padSet(7, 0); window.__padAx(0, 0);
    window.__padAx(1, -1); await new Promise(r => setTimeout(r, 300)); const stickUp = run(() => { }); window.__padAx(1, 0);
    return { gas: gas.v, brake: brake.v, steerR: steer.head, steerL: steerL.head, stickUpOnly: stickUp.v }; });
  ok('driving: R2 gas speeds up, L2 brake slows, left stick steers both ways, stick-up alone is not gas', drv.gas > 1 && drv.brake < 10 - 3 && drv.steerR * drv.steerL < 0 && Math.abs(drv.steerR) > .05 && drv.stickUpOnly < .01, drv);
  // menus + photo mode
  await P.tap('OPTIONS', 600); const stP = await q(() => window.__atq.state); ok('menus: Options pauses', stP === 'paused', { stP });
  await p.screenshot({ path: OUT + '/02-pause-menu-pad-focus.png' });
  let f = await P.focus(); const seen = [f]; for (let i = 0; i < 12 && f !== '#btnPhoto'; i++) { await P.tap('DOWN', 200); f = await P.focus(); seen.push(f); }
  ok('menus: d-pad down walks the pause menu to Photo mode', f === '#btnPhoto', seen);
  await P.tap('CROSS', 900); const stPh = await q(() => ({ s: window.__atq.state, body: document.body.classList.contains('photo'), ph: !!window.__atq.game.photo }));
  ok('menus: Cross opens Photo mode from the pause menu', stPh.s === 'photo' && stPh.body && stPh.ph, stPh); await p.waitForTimeout(700);
  const ph0 = await q(() => { const S = window.__atq.game.photo; return { yaw: S.yaw, pitch: S.pitch, dist: S.dist, f: S.filter.id, x: S.tgt.x, z: S.tgt.z }; });
  await P.ax(2, 1); await P.ax(3, .6); await P.ax(0, 1); await P.set(BT.R2, 1); await P.raf(24); await P.ax(2, 0); await P.ax(3, 0); await P.ax(0, 0); await P.set(BT.R2, 0);
  const ph1 = await q(() => { const S = window.__atq.game.photo; return { yaw: S.yaw, pitch: S.pitch, dist: S.dist, f: S.filter.id, x: S.tgt.x, z: S.tgt.z }; });
  ok('photo: right stick orbits, left stick moves, R2 zooms in', ph1.yaw !== ph0.yaw && ph1.pitch !== ph0.pitch && ph1.dist < ph0.dist && Math.hypot(ph1.x - ph0.x, ph1.z - ph0.z) > .05, { ph0, ph1 });
  await P.tap('R1', 200); await P.tap('R1', 200); const fl = await q(() => window.__atq.game.photo.filter.id); ok('photo: R1 steps the filter', fl !== ph0.f, { fl });
  for (let i = 0; i < 4; i++) { await P.tap('L1', 150); } // back toward noir/warm: walk to a visible filter for the proof
  await q(() => { const b = [...document.querySelectorAll('#photo .phChips button')].find(x => x.dataset.f === 'noir'); b && b.click(); }); await p.waitForTimeout(300);
  await p.screenshot({ path: OUT + '/03-photo-noir-pad.png' });
  await q(() => { const b = [...document.querySelectorAll('#photo .phChips button')].find(x => x.dataset.f === 'vivid'); b && b.click(); }); await P.raf(4);
  await P.tap('SQUARE', 400); const clean = await q(() => document.getElementById('photo').classList.contains('clean')); await p.screenshot({ path: OUT + '/04-photo-hud-hidden.png' }); ok('photo: Square hides the HUD', clean, { clean }); await P.tap('SQUARE', 300);
  const dl = p.waitForEvent('download', { timeout: 60000 }).catch(() => null); await P.tap('CROSS', 800); const d = await dl;
  const lp = await q(() => window.__atqLastPhoto ? { name: window.__atqLastPhoto.name, w: window.__atqLastPhoto.w, h: window.__atqLastPhoto.h, head: window.__atqLastPhoto.url.slice(0, 22), len: window.__atqLastPhoto.url.length } : null);
  ok('photo: Cross takes a PNG', lp && /\.png$/.test(lp.name) && lp.head === 'data:image/png;base64,' && lp.len > 20000, lp);
  if (d) { const path = OUT + '/saved-' + d.suggestedFilename(); await d.saveAs(path); const buf = fs.readFileSync(path); ok('photo: the saved download is a real PNG file', buf.length > 20000 && buf.slice(0, 8).toString('hex') === '89504e470d0a1a0a', { file: path, bytes: buf.length }); }
  else ok('photo: a download was triggered (no share sheet on desktop Chrome)', false, 'no download event');
  const px = await q(async () => { const im = new Image(); im.src = window.__atqLastPhoto.url; await im.decode(); const c = document.createElement('canvas'); c.width = 64; c.height = 32; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 64, 32); const dd = x.getImageData(0, 0, 64, 32).data; const set = new Set(); let sum = 0; for (let i = 0; i < dd.length; i += 4) { set.add((dd[i] >> 4) + ',' + (dd[i + 1] >> 4) + ',' + (dd[i + 2] >> 4)); sum += dd[i] + dd[i + 1] + dd[i + 2]; } return { colors: set.size, avg: Math.round(sum / (64 * 32 * 3)) }; });
  ok('photo: the PNG is not blank', px.colors > 12 && px.avg > 4, px);
  await P.tap('CIRCLE', 800); const back = await q(() => ({ s: window.__atq.state, body: document.body.classList.contains('photo') })); ok('photo: Circle closes photo mode back to the pause menu', back.s === 'paused' && !back.body, back);
  await P.tap('CIRCLE', 900); const st2 = await q(() => window.__atq.state); ok('menus: Circle goes back / resumes from the pause menu', st2 === 'play', { st2 });
  ok('story: no console errors', p.errs.length === 0, p.errs); await ctx.close(); }

// ================= 2. multiplayer town (+ Prop Hunt) =================
for (const mode of ['town', 'prophunt']) {
  process.env.COOP_URL = BASE + '/'; const lib = await import('../coop/lib.mjs?m=' + mode);
  const ctx = await mkctx(); const p = wrap(await lib.page(ctx, mode), mode); const P = mkP(p); const { q } = P;
  await q(async ({ mode }) => { const PR = await import('/src/mp/profile.js'); if (!PR.hasProfile()) PR.saveProfile({ name: 'Ava' }); const pr = PR.getProfile(); const tw = await import('/src/mp/town/town.js'); document.querySelector('#title') && document.querySelector('#title').classList.add('hidden'); tw.enterTown({ look: Object.assign({}, pr.look, { name: 'Ava' }), solo: true, room: mode === 'prophunt' ? 'ph-pad-test' : 'test-pad-1', propHunt: mode === 'prophunt', onExit: () => { } }); }, { mode });
  await p.waitForFunction(() => !!window.__mpTown, null, { timeout: 300000 }); await p.waitForTimeout(3000); await q(() => window.__padConnect()); await p.waitForTimeout(300);
  await q(() => { const I = window.__mpTown && window.__mpTown.inp; window.__edges = []; if (I && !I.__w) { I.__w = 1; const ip = I.pressed.bind(I); I.pressed = k => { const v = ip(k); if (v) window.__edges.push(k); return v; }; } });
  const T = () => q(() => { const m = window.__mpTown; const sh = m.shim && m.shim.state; return { x: m.me.x, z: m.me.z, y: m.S.y || 0, vy: m.S.vy || 0, hp: m.me.hp, crouch: !!(sh && sh.crouch), rot: m.cam.rotation.y, ph: !!(m.PH && m.PH.active && m.PH.active()) }; });
  await P.raf(40);
  const t0 = await T(); await P.ax(1, -1); await P.raf(48); await P.ax(1, 0); await P.raf(4); const t1 = await T();
  ok(mode + ': left stick moves', Math.hypot(t1.x - t0.x, t1.z - t0.z) > .6, { d: Math.hypot(t1.x - t0.x, t1.z - t0.z).toFixed(2), ph: t1.ph, t0, t1 });
  const r0 = await T(); await P.ax(2, 1); await P.raf(16); await P.ax(2, 0); const r1 = await T(); ok(mode + ': right stick looks', Math.abs(r1.rot - r0.rot) > .02 || await q(() => window.__mpTown.inp.lastLook > 0), { r0: r0.rot, r1: r1.rot });
  await q(() => { window.__edges.length = 0; }); await P.set(BT.CROSS, 1); await P.raf(8); await P.set(BT.CROSS, 0); await P.raf(3); await P.tap('CIRCLE', 200); await P.tap('CIRCLE', 200); await P.set(BT.R2, 1); await P.raf(12); await P.set(BT.R2, 0); await P.tap('SQUARE', 200); await P.tap('TRIANGLE', 200);
  const e = await q(() => window.__edges.slice()); ok(mode + ': Cross jump, Circle crouch, R2 shoot, Square, Triangle reach the shared input', ['jump', 'crouch', 'atk', 'swap'].every(k => e.includes(k)) && (e.includes('reload') || e.includes('use')), e.reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {}));
  await p.screenshot({ path: OUT + '/05-' + mode + '-play.png' });
  await P.tap('OPTIONS', 700); const pz = await q(() => { const el = document.querySelector('#mpt .pausep'); return el ? getComputedStyle(el).display : null; }); ok(mode + ': Options opens the pause panel', pz === 'flex', { pz });
  let f = await P.focus(); const seen = [f]; for (let i = 0; i < 14 && !/Photo/.test(f || ''); i++) { await P.tap('DOWN', 200); f = await P.focus(); seen.push(f); } ok(mode + ': d-pad reaches Photo mode', /Photo/.test(f || ''), seen);
  await p.screenshot({ path: OUT + '/06-' + mode + '-pause-photo-focus.png' });
  await P.tap('CROSS', 1000); const ph = await q(() => { const el = document.querySelector('#mpt .pausep'); return { body: document.body.classList.contains('photo'), pause: el ? getComputedStyle(el).display : null }; }); ok(mode + ': Cross opens photo mode in the town', ph.body && ph.pause !== 'flex', ph);
  await P.raf(8); const a0 = await T(); await P.ax(2, 1); await P.ax(3, .4); await P.set(BT.R2, 1); await P.ax(1, -1); await P.raf(24); await P.ax(2, 0); await P.ax(3, 0); await P.ax(1, 0); await P.set(BT.R2, 0);
  const a1 = await T(); ok(mode + ': the player stays still while the photo camera moves', Math.hypot(a1.x - a0.x, a1.z - a0.z) < .05, { d: Math.hypot(a1.x - a0.x, a1.z - a0.z) });
  const hp0 = (await T()).hp; await q(() => window.__mpTown.hurt(30)); const hp1 = (await T()).hp; ok(mode + ': no damage while the photo camera is open', hp1 === hp0, { hp0, hp1 });
  await q(() => { const b = [...document.querySelectorAll('#photo .phChips button')].find(x => x.dataset.f === 'warm'); b && b.click(); }); await p.waitForTimeout(400); await p.screenshot({ path: OUT + '/07-' + mode + '-photo-warm.png' });
  const dl = p.waitForEvent('download', { timeout: 60000 }).catch(() => null); await P.tap('CROSS', 900); const d = await dl;
  const lp = await q(() => window.__atqLastPhoto ? { name: window.__atqLastPhoto.name, w: window.__atqLastPhoto.w, h: window.__atqLastPhoto.h, len: window.__atqLastPhoto.url.length, png: window.__atqLastPhoto.url.startsWith('data:image/png') } : null);
  ok(mode + ': SNAP makes a PNG in the town', lp && lp.png && lp.len > 20000, lp);
  const px = await q(async () => { const im = new Image(); im.src = window.__atqLastPhoto.url; await im.decode(); const c = document.createElement('canvas'); c.width = 64; c.height = 32; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 64, 32); const dd = x.getImageData(0, 0, 64, 32).data; const set = new Set(); let sum = 0; for (let i = 0; i < dd.length; i += 4) { set.add((dd[i] >> 4) + ',' + (dd[i + 1] >> 4) + ',' + (dd[i + 2] >> 4)); sum += dd[i] + dd[i + 1] + dd[i + 2]; } return { colors: set.size, avg: Math.round(sum / (64 * 32 * 3)) }; });
  ok(mode + ': the town PNG is not blank', px.colors > 12 && px.avg > 4, px); if (d) { const path = OUT + '/saved-' + mode + '-' + d.suggestedFilename(); await d.saveAs(path); }
  await P.tap('CIRCLE', 900); const bk = await q(() => ({ body: document.body.classList.contains('photo'), pause: getComputedStyle(document.querySelector('#mpt .pausep')).display })); ok(mode + ': Circle leaves photo mode back to the pause panel', !bk.body && bk.pause === 'flex', bk);
  await P.tap('CIRCLE', 700); const pz2 = await q(() => getComputedStyle(document.querySelector('#mpt .pausep')).display); ok(mode + ': Circle backs out of the pause panel', pz2 !== 'flex', { pz2 });
  const t3 = await T(); await P.ax(1, -1); await P.raf(24); await P.ax(1, 0); const t4 = await T(); ok(mode + ': you can move again after photo mode', Math.hypot(t4.x - t3.x, t4.z - t3.z) > .4, {});
  ok(mode + ': no console errors', p.errs.length === 0, p.errs); await ctx.close(); }
await b.close(); fs.writeFileSync(OUT + '/t_pad_ps.json', JSON.stringify(R, null, 1)); console.log(fails ? 'FAILS: ' + fails : 'ALL OK');
process.exit(fails ? 1 : 0);
