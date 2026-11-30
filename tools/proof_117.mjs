// v1.9.117: no car-hit camera shake/vibration; 0 page errors on long idle (title, Story, Survival, Practice Alone).
import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4176/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-carhit-proof';
fs.mkdirSync(OUT, { recursive: true });
const fails = [];
const ok = (n, p, e) => { if (!p) fails.push({ n, e }); console.log(p ? 'OK  ' : 'FAIL', n, e != null ? JSON.stringify(e).slice(0, 600) : ''); };

const IDLE_MS = +(process.env.ATQ_IDLE_MS || 25000);

async function boot() {
  const b = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
  });
  const ctx = await b.newContext({
    viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: devices['iPhone 14'].userAgent,
  });
  await ctx.addInitScript(() => {
    const at = Date.now() - 86400000;
    localStorage.setItem('atq3.settings', JSON.stringify({ qual: 'low', gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0, hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, showFps: false }));
    localStorage.setItem('atq_prologue_seen', '1');
    localStorage.setItem('atq.tut.seen', '1');
    localStorage.setItem('atq.town.tut', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
  });
  const p = await ctx.newPage();
  const errs = [], nf = [];
  p.on('pageerror', e => errs.push(String((e && e.stack) || e.message || e).slice(0, 500)));
  p.on('response', r => { if (r.status() === 404 && !/\.map$/.test(r.url())) nf.push(r.url()); });
  return { b, ctx, p, errs, nf };
}

async function toTitle(p) {
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  for (let i = 0; i < 50; i++) {
    const titled = await p.evaluate(() => {
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      const t = document.getElementById('title');
      return !!(t && !t.classList.contains('hidden'));
    }).catch(() => false);
    if (titled) return true;
    await p.waitForTimeout(400);
  }
  return false;
}

async function idle(p, ms) { const n = Math.max(1, Math.ceil(ms / 5000)); for (let i = 0; i < n; i++) await p.waitForTimeout(Math.min(5000, ms - i * 5000)); }

// ---------- title idle + leave-during-start race ----------
{
  const { b, p, errs, nf } = await boot();
  try {
    ok('title reached', await toTitle(p));
    const settings = await p.evaluate(() => ({
      vibrateBox: !!document.getElementById('sVibrate'),
      fpsBox: !!document.getElementById('sFps'),
      lobby: !!document.getElementById('btnLobby'),
      foot: (document.getElementById('foot') || {}).textContent || '',
    }));
    ok('Settings has no Vibration toggle', !settings.vibrateBox, settings);
    ok('Show FPS still in Settings', !!settings.fpsBox, settings);
    ok('#btnLobby kept', !!settings.lobby, settings);
    ok('footer is v1.9.117', /v1\.9\.117/.test(settings.foot), settings.foot);
    // wait for quiet preload
    await p.waitForFunction(() => !!(window.__atq && window.__atq.game && window.__atq.game.player), null, { timeout: 180000 }).catch(() => {});
    const race = await p.evaluate(async () => {
      const g = window.__atq.game;
      const startP = g.start(0, { overlay: false });
      try { g.leave(); } catch (e) { return { leaveErr: String(e) }; }
      try { await startP; } catch (e) { return { startErr: String(e) }; }
      return { running: !!g.running, paused: !!g.paused, hasTruck: !!g.truck, gen: g._gen };
    });
    ok('leave during start does not restart the loop', race && race.running === false && !race.leaveErr && !race.startErr, race);
    await idle(p, IDLE_MS);
    await p.screenshot({ path: `${OUT}/117-title-idle.png`, timeout: 60000 }).catch(() => {});
    ok('title long idle 0 page errors', errs.length === 0, errs);
    ok('title long idle 0 404s', nf.length === 0, nf);
  } catch (e) {
    ok('title flow', false, e.message.split('\n')[0]);
  } finally { await b.close(); }
}

// ---------- Story idle ----------
{
  const { b, p, errs, nf } = await boot();
  try {
    ok('story reached title', await toTitle(p));
    await p.waitForFunction(() => !!(window.__atq && window.__atq.game && window.__atq.game.player), null, { timeout: 180000 });
    const started = await p.evaluate(async () => {
      const g = window.__atq && window.__atq.game;
      if (!g) return { ok: false, why: 'no game' };
      await g.start(0, { overlay: false });
      document.getElementById('title')?.classList.add('hidden');
      document.getElementById('stage')?.classList.remove('hidden');
      document.getElementById('hud')?.classList.remove('hidden');
      return { ok: true, running: !!g.running, driving: g.isDriving && g.isDriving(), hasTruck: !!g.truck, step: g.step };
    });
    ok('story started', !!(started && started.ok), started);
    await idle(p, IDLE_MS);
    await p.screenshot({ path: `${OUT}/117-story-idle.png`, timeout: 60000 }).catch(() => {});
    ok('story long idle 0 page errors', errs.length === 0, errs);
    ok('story long idle 0 404s', nf.length === 0, nf);
  } catch (e) {
    ok('story flow', false, e.message.split('\n')[0]);
  } finally { await b.close(); }
}

// ---------- Survival idle ----------
{
  const { b, p, errs, nf } = await boot();
  try {
    ok('survival reached title', await toTitle(p));
    await p.waitForFunction(() => !!(window.__atq && window.__atq.game && window.__atq.game.player), null, { timeout: 180000 });
    const started = await p.evaluate(async () => {
      const g = window.__atq && window.__atq.game;
      if (!g) return { ok: false, why: 'no game' };
      // SURVIVAL_STEP is typically the last story step + 1; use STORY lookup
      const { STORY } = await import('/src/game/story.js');
      const sid = Object.keys(STORY).map(Number).find(i => STORY[i] && STORY[i].survival);
      await g.start(sid, { overlay: false });
      document.getElementById('title')?.classList.add('hidden');
      document.getElementById('stage')?.classList.remove('hidden');
      document.getElementById('hud')?.classList.remove('hidden');
      return { ok: true, running: !!g.running, survival: !!g.survival, step: g.step };
    });
    ok('survival started', !!(started && started.ok && started.survival), started);
    await idle(p, IDLE_MS);
    await p.screenshot({ path: `${OUT}/117-survival-idle.png`, timeout: 60000 }).catch(() => {});
    ok('survival long idle 0 page errors', errs.length === 0, errs);
    ok('survival long idle 0 404s', nf.length === 0, nf);
  } catch (e) {
    ok('survival flow', false, e.message.split('\n')[0]);
  } finally { await b.close(); }
}

// ---------- Practice Alone: idle + car hit with no shake ----------
{
  const { b, p, errs, nf } = await boot();
  try {
    ok('town reached title', await toTitle(p));
    await p.evaluate(async () => {
      document.getElementById('title')?.classList.add('hidden');
      document.getElementById('online')?.classList.add('hidden');
      const chars = await import('/src/mp/chars.js');
      chars.setActiveId(chars.KEEM_ID);
      const tw = await import('/src/mp/town/town.js');
      const look = chars.getPlayLook(chars.KEEM_ID);
      await tw.enterTown({ look: Object.assign({}, look, { name: 'Keem' }), solo: true, onExit: () => {} });
    });
    await p.waitForFunction(() => !!(window.__mpTown && window.__mpTown.cars && window.__mpTown.cars.length), null, { timeout: 180000 });
    await p.waitForTimeout(1500);
    await p.evaluate(() => {
      for (const b of document.querySelectorAll('button')) if ((b.textContent || '').trim() === 'Skip') b.click();
      document.getElementById('online')?.classList.add('hidden');
      // dismiss any leftover tutorial toast
      for (const n of document.querySelectorAll('body *')) {
        const t = (n.textContent || '').trim();
        if (t === 'Tutorial closed. Replay it from Jobs.' && n.children.length === 0) n.remove();
      }
    });
    await idle(p, IDLE_MS);
    ok('town long idle 0 page errors', errs.length === 0, errs);
    ok('town long idle 0 404s', nf.length === 0, nf);

    const hit = await p.evaluate(() => {
      const T = window.__mpTown;
      const car = (T.cars || []).find(c => c.kind === 'sedan') || T.cars[0];
      if (!car || !T.Z) return { ok: false, why: 'no car/Z' };
      const sx = Math.sin(car.ry || 0), cz = Math.cos(car.ry || 0);
      try { if (T.me && T.me.drv && T.exitCar) T.exitCar(); } catch (e) {}
      let zx, zz, z = null;
      if (car.circles) { const c0 = car.circles()[0]; zx = c0[0]; zz = c0[1]; z = T.Z.spawnAt(zx, zz, { chase: false, home: true }); }
      if (!z) { zx = car.x + sx * 2.4; zz = car.z + cz * 2.4; z = T.Z.spawnAt(zx, zz, { chase: false, home: true }); }
      if (z && z.root) z.root.position.set(zx, 0, zz);
      car.v = 12;
      const n = T.Z.runOver(car);
      const H = T.Z.lastHit;
      const shake0 = T.getShake ? T.getShake() : 'missing';
      car.v = 0;
      return { ok: n > 0, n, hit: H, air: !!(z && z.air), vy: z && z.vy, shake: shake0, kind: H && H.kind };
    });
    // sample shake for a short window while the town keeps rendering
    const samples = [];
    for (let i = 0; i < 8; i++) {
      await p.waitForTimeout(50);
      samples.push(await p.evaluate(() => window.__mpTown.getShake ? window.__mpTown.getShake() : -1));
    }
    await p.screenshot({ path: `${OUT}/117-car-hit-noshake.png`, timeout: 120000 }).catch(() => {});
    ok('car hit still knocks / damages', !!(hit && hit.ok && hit.hit), hit);
    ok('car hit does not set camera shake', hit && hit.shake === 0 && samples.every(s => s === 0), { hit, samples });
    ok('town after hit 0 page errors', errs.length === 0, errs);
  } catch (e) {
    ok('town car-hit flow', false, e.message.split('\n')[0]);
  } finally { await b.close(); }
}

console.log('==== 117 DONE', fails.length, 'fails ====');
if (fails.length) { console.log(fails.map(f => f.n).join('\n')); process.exit(1); }
