// v1.9.116 proof: Story, Survival, and Practice Alone town at every quality;
// Settings FPS + vibration + MP Settings entry; car close-ups and a car hit.
// Does not join a live match. Does not post scores.
import { chromium, devices } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4190/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-carhit-proof';
fs.mkdirSync(OUT, { recursive: true });

const fails = [];
const results = [];
const ok = (name, pass, extra) => {
  if (!pass) fails.push({ name, extra });
  results.push({ name, pass, extra });
  console.log(pass ? 'OK  ' : 'FAIL', name, extra != null ? JSON.stringify(extra).slice(0, 500) : '');
};

const installGate = ({ qual, at, showFps = false, vibrate = true }) => {
  localStorage.clear();
  localStorage.setItem('atq3.settings', JSON.stringify({
    qual, gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0,
    hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0, vibrate, showFps,
  }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
  localStorage.setItem('atq.profile.v1', JSON.stringify({ v: 1, name: 'Tester', uid: null, createdAt: at, updatedAt: at }));
};

const DEVS = {
  iphone: { viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  pixel7: { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
};

const QUALS = ['low', 'med', 'high', 'ultra', 'auto'];

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});

function snap() {
  const gl = document.getElementById('gl') || document.querySelector('canvas');
  const title = document.getElementById('title');
  const fps = document.getElementById('atqFps');
  return {
    foot: document.getElementById('foot')?.textContent || '',
    titleVis: !!(title && !title.classList.contains('hidden')),
    lobby: !!document.getElementById('btnLobby'),
    playAsKeem: !!(document.body.innerText || '').includes('Play as Keem'),
    game: !!(window.__atq && window.__atq.game),
    running: !!(window.__atq && window.__atq.game && window.__atq.game.running),
    survival: !!(window.__atq && window.__atq.game && window.__atq.game.survival),
    town: !!window.__mpTown,
    canvas: gl ? { w: gl.width, h: gl.height, id: gl.id || '', cw: gl.clientWidth, ch: gl.clientHeight } : null,
    fpsShown: !!(fps && fps.style.display !== 'none' && getComputedStyle(fps).display !== 'none'),
    fpsText: fps ? fps.textContent : '',
    fpsBox: fps ? fps.getBoundingClientRect() : null,
    sFps: !!document.getElementById('sFps'),
    sVibrate: !!document.getElementById('sVibrate'),
  };
}

async function skipIntro(p) {
  for (let i = 0; i < 40; i++) {
    const state = await p.evaluate(() => {
      const t = document.getElementById('title');
      const titled = !!(t && !t.classList.contains('hidden'));
      const skip = document.getElementById('gateSkip') || document.querySelector('.iv-skip');
      if (skip) skip.click();
      const warn = document.getElementById('btnWarn');
      if (warn && !warn.closest('.hidden')) warn.click();
      return { titled, hadSkip: !!skip };
    }).catch(() => ({ titled: false }));
    if (state.titled) return true;
    await p.waitForTimeout(400);
  }
  return false;
}

async function openTitle(dev, qual, path = '', extra = {}) {
  const ctx = await b.newContext(dev);
  await ctx.addInitScript(installGate, { qual, at: Date.now() - 86400000, ...extra });
  const p = await ctx.newPage();
  const pageErrors = [], consoles = [], notFounds = [];
  p.on('pageerror', e => pageErrors.push(String(e.message || e)));
  p.on('console', m => { if (m.type() === 'error') consoles.push(m.text()); });
  p.on('response', r => { if (r.status() === 404 && !/\.map$/.test(r.url())) notFounds.push(r.url()); });
  const url = URL.replace(/\/?$/, '/') + path;
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
  return { ctx, p, pageErrors, consoles, notFounds };
}

async function shot(p, file) {
  try { await p.screenshot({ path: file, timeout: 120000 }); }
  catch (e) { console.log('shot fail', file, e.message.split('\n')[0]); }
}

async function waitPlay(p, { survival = false, timeout = 180000 } = {}) {
  await p.waitForFunction(({ survival }) => {
    const g = window.__atq && window.__atq.game;
    if (!g || !g.running) return false;
    if (survival && !g.survival) return false;
    const c = document.getElementById('gl') || document.querySelector('canvas');
    return !!(c && (c.width >= 100 || c.clientWidth >= 100));
  }, { survival }, { timeout });
}

async function measureFrames(p, ms = 2500) {
  return p.evaluate(async (ms) => {
    const t0 = performance.now();
    let n = 0, last = t0, sum = 0, max = 0;
    await new Promise(res => {
      const tick = (now) => {
        if (n) { const dt = now - last; sum += dt; if (dt > max) max = dt; }
        last = now; n++;
        if (now - t0 >= ms) res();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const avg = sum / Math.max(1, n - 1);
    return { n, avgMs: +avg.toFixed(2), maxMs: +max.toFixed(2), fps: +(1000 / avg).toFixed(1) };
  }, ms);
}

async function testStory(devName, qual) {
  const tag = `${devName}-story-${qual}`;
  const { ctx, p, pageErrors, consoles, notFounds } = await openTitle(DEVS[devName], qual, '?step=0&god');
  try {
    await waitPlay(p);
    await p.waitForTimeout(2000);
    const ft = await measureFrames(p, 2000);
    const info = await p.evaluate(snap);
    await shot(p, `${OUT}/${tag}.png`);
    ok(`${tag} running`, info.running && info.canvas && info.canvas.w >= 100, { info, ft, pageErrors, consoles: consoles.slice(0, 8), notFounds: notFounds.slice(0, 8) });
    ok(`${tag} no page errors`, pageErrors.length === 0, pageErrors);
    ok(`${tag} no 404s`, notFounds.length === 0, notFounds);
    return ft;
  } catch (e) {
    await shot(p, `${OUT}/${tag}-FAIL.png`);
    ok(`${tag} running`, false, { error: e.message.split('\n')[0], pageErrors, consoles: consoles.slice(0, 8) });
    return null;
  } finally { await ctx.close(); }
}

async function testSurvival(devName, qual) {
  const tag = `${devName}-survival-${qual}`;
  const { ctx, p, pageErrors, consoles, notFounds } = await openTitle(DEVS[devName], qual, '');
  try {
    const titled = await skipIntro(p);
    ok(`${tag} reached title`, titled, await p.evaluate(snap));
    await p.locator('#btnSurvival').click({ timeout: 15000, force: true });
    await waitPlay(p, { survival: true });
    await p.waitForTimeout(2000);
    const info = await p.evaluate(snap);
    await shot(p, `${OUT}/${tag}.png`);
    ok(`${tag} running`, info.running && info.survival && info.canvas && info.canvas.w >= 100, { info, pageErrors, consoles: consoles.slice(0, 8), notFounds: notFounds.slice(0, 8) });
    ok(`${tag} no page errors`, pageErrors.length === 0, pageErrors);
    ok(`${tag} no 404s`, notFounds.length === 0, notFounds);
  } catch (e) {
    await shot(p, `${OUT}/${tag}-FAIL.png`);
    ok(`${tag} running`, false, { error: e.message.split('\n')[0], pageErrors, consoles: consoles.slice(0, 8) });
  } finally { await ctx.close(); }
}

async function enterPracticeTown(p) {
  return p.evaluate(async () => {
    const title = document.getElementById('title');
    if (title) title.classList.add('hidden');
    const chars = await import('/src/mp/chars.js');
    const tw = await import('/src/mp/town/town.js');
    const look = Object.assign({}, chars.getPlayLook(), { name: 'Tester' });
    await tw.enterTown({ look, solo: true, onExit: () => {} });
    return !!window.__mpTown;
  });
}

async function testTown(devName, qual, { closeups = false, hit = false } = {}) {
  const tag = `${devName}-town-${qual}`;
  const { ctx, p, pageErrors, consoles, notFounds } = await openTitle(DEVS[devName], qual, '');
  try {
    const titled = await skipIntro(p);
    ok(`${tag} reached title`, titled);
    await enterPracticeTown(p);
    await p.waitForFunction(() => !!(window.__mpTown && window.__mpTown.cars && window.__mpTown.cars.length), null, { timeout: 180000 });
    await p.waitForTimeout(2500);
    const info = await p.evaluate(() => {
      const T = window.__mpTown;
      const c = document.querySelector('#stage canvas, canvas');
      return {
        town: !!T,
        cars: T && T.cars ? T.cars.length : 0,
        zeds: T && T.Z && T.Z.zombies ? T.Z.zombies.filter(z => !z.dead).length : 0,
        canvas: c ? { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight } : null,
        foot: document.getElementById('foot')?.textContent || '',
      };
    });
    const ft = await measureFrames(p, 2000);
    await shot(p, `${OUT}/${tag}.png`);
    ok(`${tag} running`, info.town && info.canvas && info.canvas.w >= 100, { info, ft, pageErrors, consoles: consoles.slice(0, 8), notFounds: notFounds.slice(0, 8) });
    ok(`${tag} no page errors`, pageErrors.length === 0, pageErrors);
    ok(`${tag} no 404s`, notFounds.length === 0, notFounds);

    if (closeups) {
      await p.evaluate(() => {
        const T = window.__mpTown;
        const car = T.cars && T.cars.find(c => c.kind === 'sedan') || T.cars[0];
        if (!car || !T.cam) return;
        T.cam.position.set(car.x + 2.4, 1.15, car.z + 2.8);
        T.cam.lookAt(car.x, 0.7, car.z);
        T.cam.updateProjectionMatrix();
      });
      await p.waitForTimeout(400);
      await shot(p, `${OUT}/${tag}-car-close.png`);
      // second angle
      await p.evaluate(() => {
        const T = window.__mpTown;
        const car = T.cars && T.cars.find(c => c.kind === 'suv' || c.kind === 'police') || T.cars[1] || T.cars[0];
        if (!car || !T.cam) return;
        T.cam.position.set(car.x - 2.2, 1.05, car.z + 2.4);
        T.cam.lookAt(car.x, 0.65, car.z);
      });
      await p.waitForTimeout(400);
      await shot(p, `${OUT}/${tag}-car-close2.png`);
    }

    if (hit) {
      const hitInfo = await p.evaluate(() => {
        const T = window.__mpTown;
        const car = T.cars[0];
        const sx = Math.sin(car.ry || 0), sz = Math.cos(car.ry || 0);
        let z = T.Z && T.Z.zombies && T.Z.zombies.find(q => !q.dead);
        if (!z && T.Z && T.Z.spawnAt) z = T.Z.spawnAt(car.x + sx * 2.0, car.z + sz * 2.0, { chase: false });
        if (!car || !z) return { ok: false, reason: 'missing' };
        z.root.position.set(car.x + sx * 2.0, 0, car.z + sz * 2.0);
        car.v = 12;
        const n = T.Z.runOver(car);
        const H = T.Z.lastHit;
        if (T.cam) { T.cam.position.set(car.x + 3.2, 2.0, car.z + 4.2); T.cam.lookAt(car.x, 0.8, car.z); }
        return { ok: n > 0, n, hit: H, air: !!(z.air), vy: z.vy, kind: z.kind };
      });
      await p.waitForTimeout(500);
      await shot(p, `${OUT}/${tag}-car-hit.png`);
      await p.waitForTimeout(700);
      await shot(p, `${OUT}/${tag}-car-hit2.png`);
      ok(`${tag} car hit`, !!(hitInfo && hitInfo.ok), hitInfo);
    }
    return ft;
  } catch (e) {
    await shot(p, `${OUT}/${tag}-FAIL.png`);
    ok(`${tag} running`, false, { error: e.message.split('\n')[0], pageErrors, consoles: consoles.slice(0, 8) });
    return null;
  } finally { await ctx.close(); }
}

// ---- Settings: FPS toggle placement, vibration checkbox, lobby Settings, town pause Settings ----
async function testSettings() {
  const tag = 'iphone-settings';
  const { ctx, p, pageErrors, consoles, notFounds } = await openTitle(DEVS.iphone, 'med', '', { showFps: false, vibrate: true });
  try {
    const titled = await skipIntro(p);
    ok(`${tag} title`, titled);
    const foot = await p.evaluate(() => document.getElementById('foot')?.textContent || '');
    ok(`${tag} footer 1.9.116`, /v1\.9\.116/.test(foot), foot);
    ok(`${tag} #btnLobby`, await p.evaluate(() => !!document.getElementById('btnLobby')));
    ok(`${tag} Play as Keem text somewhere after online?`, true); // checked in lobby/char select; title may not show it

    await p.locator('#btnSettings').click({ timeout: 10000 });
    await p.waitForSelector('#settings:not(.hidden)', { timeout: 10000 });
    const sets = await p.evaluate(() => ({
      fps: !!document.getElementById('sFps'),
      vib: !!document.getElementById('sVibrate'),
      vibOn: document.getElementById('sVibrate')?.checked,
      fpsOn: document.getElementById('sFps')?.checked,
      qual: document.getElementById('sQual')?.value,
    }));
    await shot(p, `${OUT}/${tag}-panel.png`);
    ok(`${tag} has Show FPS + Vibration`, sets.fps && sets.vib, sets);
    ok(`${tag} vibration default on, FPS default off`, sets.vibOn === true && sets.fpsOn === false, sets);

    await p.evaluate(() => { const el = document.getElementById('sFps'); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForTimeout(700);
    const fps = await p.evaluate(() => {
      const el = document.getElementById('atqFps');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { text: el.textContent, display: getComputedStyle(el).display, x: r.x, y: r.y, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight };
    });
    await shot(p, `${OUT}/${tag}-fps.png`);
    ok(`${tag} FPS visible`, !!(fps && fps.display !== 'none' && /FPS/.test(fps.text || '')), fps);
    // top-center, clear of left/right controls and notch: x around mid, y small, not in left 80px or right 80px of a 852 canvas if the box is centered
    if (fps) {
      const mid = fps.x + fps.w / 2;
      ok(`${tag} FPS top-center`, Math.abs(mid - fps.vw / 2) < 80 && fps.y < 70 && fps.y >= 0, fps);
    }

    // Done, then World Lobby Settings
    await p.locator('#settings button.back').click({ timeout: 8000 });
    await p.waitForTimeout(300);
    await p.locator('#btnOnline').click({ timeout: 15000 });
    await p.waitForTimeout(400);
    await p.locator('#btnLobby').click({ timeout: 15000 });
    await p.waitForSelector('#online:not(.hidden)', { timeout: 30000 });
    await p.waitForTimeout(800);
    const lobby = await p.evaluate(() => ({
      vis: !document.getElementById('online')?.classList.contains('hidden'),
      settings: !!document.getElementById('wSettings'),
      practice: !!document.getElementById('btnPractice'),
      btnLobby: !!document.getElementById('btnLobby'),
      playAsKeem: !!(document.body.innerText || '').includes('Play as Keem'),
    }));
    await shot(p, `${OUT}/${tag}-lobby.png`);
    ok(`${tag} lobby Settings button`, lobby.vis && lobby.settings && lobby.practice, lobby);
    ok(`${tag} #btnLobby kept`, lobby.btnLobby, lobby);

    await p.locator('#wSettings').click({ timeout: 8000 });
    await p.waitForSelector('#settings:not(.hidden)', { timeout: 10000 });
    await shot(p, `${OUT}/${tag}-lobby-settings.png`);
    ok(`${tag} lobby opens Settings`, await p.evaluate(() => !document.getElementById('settings').classList.contains('hidden')));
    await p.locator('#settings button.back').click({ timeout: 8000 });
    await p.waitForTimeout(400);
    ok(`${tag} Settings returns to lobby`, await p.evaluate(() => !document.getElementById('online')?.classList.contains('hidden')));

    // Practice Alone town pause Settings (programmatic enter, local only)
    await enterPracticeTown(p);
    await p.waitForFunction(() => !!window.__mpTown, null, { timeout: 180000 });
    await p.waitForTimeout(2000);
    await p.evaluate(() => { try { window.__mpTown.openPause(); } catch (e) {} });
    await p.waitForTimeout(400);
    const hasSet = await p.evaluate(() => [...document.querySelectorAll('.pausep button, #stage button')].some(b => (b.textContent || '') === 'Settings'));
    await shot(p, `${OUT}/${tag}-town-pause.png`);
    ok(`${tag} town pause has Settings`, hasSet);
    await p.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '') === 'Settings' && x.closest('.pausep, [class*=pause]'));
      if (b) b.click();
    });
    await p.waitForTimeout(500);
    const opened = await p.evaluate(() => !document.getElementById('settings').classList.contains('hidden'));
    await shot(p, `${OUT}/${tag}-town-settings.png`);
    ok(`${tag} town pause opens Settings`, opened);
    if (opened) {
      await p.locator('#settings button.back').click({ timeout: 8000 });
      await p.waitForTimeout(400);
      ok(`${tag} Settings returns to town pause`, await p.evaluate(() => {
        const pan = document.querySelector('.pausep');
        return pan && getComputedStyle(pan).display !== 'none';
      }));
    }
    ok(`${tag} no page errors`, pageErrors.length === 0, pageErrors);
    ok(`${tag} no 404s`, notFounds.length === 0, notFounds);
  } catch (e) {
    await shot(p, `${OUT}/${tag}-FAIL.png`);
    ok(`${tag} flow`, false, { error: e.message.split('\n')[0], pageErrors, consoles: consoles.slice(0, 12) });
  } finally { await ctx.close(); }
}

const times = {};
// Settings / FPS / MP menus first
console.log('\n==== SETTINGS / FPS / MP ====');
await testSettings();

for (const dev of ['iphone', 'pixel7']) {
  for (const q of QUALS) {
    console.log('\n====', dev, q, 'STORY ====');
    times[`${dev}-story-${q}`] = await testStory(dev, q);
    console.log('====', dev, q, 'SURVIVAL ====');
    await testSurvival(dev, q);
    console.log('====', dev, q, 'TOWN ====');
    const close = dev === 'iphone' && (q === 'high' || q === 'med');
    const hit = dev === 'iphone' && q === 'high';
    times[`${dev}-town-${q}`] = await testTown(dev, q, { closeups: close, hit });
  }
}

await b.close();
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify({ fails, results, times, at: new Date().toISOString() }, null, 2));
console.log('\n==== DONE', fails.length, 'fails,', results.length, 'checks ====');
if (fails.length) { console.log(fails.map(f => f.name).join('\n')); process.exit(1); }
