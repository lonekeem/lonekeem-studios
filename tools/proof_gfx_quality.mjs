// Playwright proofs for v1.9.112 graphics quality: Settings has Ultra + Auto hint,
// Low vs Ultra look different, Low is cheaper, no page errors, controls layout untouched.
import { chromium, devices } from 'playwright';
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4178/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-gfx-proof';
fs.mkdirSync(OUT, { recursive: true });

const fails = [];
const ok = (name, pass, extra) => {
  if (!pass) fails.push({ name, extra });
  console.log(pass ? 'OK  ' : 'FAIL', name, extra != null ? JSON.stringify(extra) : '');
};

const gate = (qual) => ({ qual, at: Date.now() - 86400000 });
const installGate = ({ qual, at }) => {
  localStorage.setItem('atq3.settings', JSON.stringify({
    qual, gore: true, voices: false, lang: 'on', music: 0, sfxVol: 0, voiceVol: 0,
    hudv2: false, ctlRev: 3, btnLay: {}, hints: false, vol: 0,
  }));
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: at }));
};

const iphone = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent };
const pixel = { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent };

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});

async function openPage(dev, qual) {
  const ctx = await b.newContext(dev);
  await ctx.addInitScript(installGate, gate(qual));
  const p = await ctx.newPage();
  const errs = [], notFounds = [];
  p.on('pageerror', e => errs.push(String(e.message || e)));
  p.on('response', r => { if (r.status() === 404 && !/\.map$/.test(r.url())) notFounds.push(r.url()); });
  await p.goto(URL, { waitUntil: 'load', timeout: 180000 });
  return { ctx, p, errs, notFounds };
}

async function reachTitle(p) {
  await p.waitForFunction(() => document.body && document.body.dataset.dev, null, { timeout: 60000 });
  for (let i = 0; i < 40; i++) {
    const ready = await p.evaluate(() => {
      const t = document.getElementById('title');
      if (t && !t.classList.contains('hidden')) return 'title';
      try { if (window.skipIntroIfOpen) window.skipIntroIfOpen(); } catch (e) {}
      const skip = document.getElementById('gateSkip');
      if (skip) { skip.click(); return 'clicked-intro'; }
      const cineSkip = document.querySelector('#cine .skip');
      if (cineSkip) { cineSkip.click(); return 'clicked-cine'; }
      return 'wait';
    });
    if (ready === 'title') return;
    const loc = p.locator('#gateSkip');
    if (await loc.count() && await loc.isVisible().catch(() => false)) {
      await loc.click({ force: true, timeout: 2000 }).catch(() => {});
    }
    await p.waitForTimeout(350);
  }
  const skipBtn = p.locator('#gateSkip');
  if (await skipBtn.count()) await skipBtn.click({ force: true, timeout: 3000 }).catch(() => {});
  await p.waitForFunction(() => {
    const t = document.getElementById('title');
    return t && !t.classList.contains('hidden');
  }, null, { timeout: 90000 });
}

async function shotPage(p, file, timeout = 120000) {
  try {
    await p.screenshot({ path: file, timeout });
  } catch (e) {
    console.log('screenshot fallback', file, String(e.message || e).slice(0, 120));
    const b64 = await p.evaluate(() => {
      const c = document.getElementById('gl');
      return c && c.toDataURL ? c.toDataURL('image/png') : null;
    });
    if (!b64) throw e;
    fs.writeFileSync(file, Buffer.from(b64.split(',')[1], 'base64'));
  }
}

async function openSettings(p) {
  await p.evaluate(() => {
    const b = document.getElementById('btnSettings');
    if (b) b.click();
  });
  await p.waitForFunction(() => {
    const s = document.getElementById('settings');
    return s && !s.classList.contains('hidden');
  }, null, { timeout: 15000 });
}

function meanAbsDiff(aPath, bPath) {
  const r = spawnSync('python3', ['/workspace/atq-gfx-quality/tools/mad_png.py', aPath, bPath], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('mad failed: ' + (r.stderr || r.stdout));
  const [mad, w, h] = r.stdout.trim().split(/\s+/).map(Number);
  return { mad, w, h };
}

// ---- Settings UI on iPhone landscape ----
{
  const { ctx, p, errs, notFounds } = await openPage(iphone, 'auto');
  await reachTitle(p);
  const titleInfo = await p.evaluate(() => ({
    ver: (document.getElementById('foot') || {}).textContent || '',
    btnLobby: !!document.getElementById('btnLobby'),
  }));
  ok('footer is v1.9.112', /v1\.9\.112/.test(titleInfo.ver), titleInfo.ver);
  ok('btnLobby present', titleInfo.btnLobby);
  await openSettings(p);
  const setInfo = await p.evaluate(() => {
    const sel = document.getElementById('sQual');
    const hint = document.getElementById('sQualHint');
    const opts = sel ? [...sel.options].map(o => o.value) : [];
    return { opts, value: sel && sel.value, hint: hint && hint.textContent, hintOn: !!(hint && hint.offsetParent !== null && hint.textContent) };
  });
  ok('quality options include ultra', setInfo.opts.includes('ultra') && setInfo.opts.includes('auto') && setInfo.opts.includes('high'), setInfo.opts);
  ok('default select is auto', setInfo.value === 'auto', setInfo.value);
  ok('auto hint is visible and names a preset', setInfo.hintOn && /Auto is (Low|Medium|High|Ultra)/.test(setInfo.hint || ''), setInfo.hint);
  await p.screenshot({ path: path.join(OUT, 'iphone-settings-auto.png'), timeout: 60000 });
  // switch to Ultra in the menu and confirm hint + persistence
  await p.evaluate(() => {
    const sel = document.getElementById('sQual');
    sel.value = 'ultra';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const after = await p.evaluate(() => {
    let s = {};
    try { s = JSON.parse(localStorage.getItem('atq3.settings') || '{}'); } catch (e) {}
    return { stored: s.qual, hint: (document.getElementById('sQualHint') || {}).textContent || '' };
  });
  ok('choosing Ultra persists in settings', after.stored === 'ultra', after);
  ok('ultra hint mentions reload/vegetation or effects', /reload|effects|vegetation|Resolution/i.test(after.hint), after.hint);
  await p.screenshot({ path: path.join(OUT, 'iphone-settings-ultra.png'), timeout: 60000 });
  // cloud-style reload must not overwrite this device's quality (same lock as controls)
  const cloud = await p.evaluate(() => {
    window.__atq.reloadSettings({ qual: 'low', vol: 0.1 });
    let s = {};
    try { s = JSON.parse(localStorage.getItem('atq3.settings') || '{}'); } catch (e) {}
    return { stored: s.qual, select: (document.getElementById('sQual') || {}).value };
  });
  ok('cloud reloadSettings cannot override local qual', cloud.stored === 'ultra', cloud);
  ok('no page errors on settings', errs.length === 0, errs.slice(0, 5));
  ok('no 404s on settings', notFounds.length === 0, notFounds.slice(0, 5));
  await ctx.close();
}

async function playPreset(dev, qual, tag) {
  const { ctx, p, errs, notFounds } = await openPage(dev, qual);
  await p.goto(URL.replace(/\/?$/, '/') + '?step=0&god', { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction(() => window.__atq && window.__atq.game && window.__atq.game.running, null, { timeout: 180000 });
  await p.evaluate(() => {
    const g = window.__atq.game;
    for (let i = 0; i < 100; i++) g.skipLine && g.skipLine();
    g.cut = null; g.paused = false; g.god = true;
    if (g.player && g.player.root) g.player.root.position.set(2, 0, -12);
    g.cam.yaw = 0.55; g.cam.pitch = -0.18; g.cam.dist = 7.2;
    for (let i = 0; i < 45; i++) { try { g.update(1 / 60, 1 / 60); } catch (e) {} }
    g.paused = true;
    document.getElementById('hud')?.classList.add('hidden');
    document.getElementById('touch')?.classList.add('hidden');
    try { if (g.composer) g.composer.render(); else g.renderer.render(g.scene, g.camera); } catch (e) {}
  });
  await p.waitForTimeout(400);
  const info = await p.evaluate(() => {
    const g = window.__atq.game;
    const r = g.renderer;
    const times = [];
    for (let i = 0; i < 12; i++) {
      const t0 = performance.now();
      if (g.composer) g.composer.render(); else r.render(g.scene, g.camera);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const mid = times.slice(2, -2);
    const avg = mid.reduce((s, x) => s + x, 0) / mid.length;
    return {
      q: g.Q && g.Q.name,
      pr: g.pr,
      basePR: g.basePR,
      aa: !!(r && r.capabilities),
      shadows: !!(r && r.shadowMap && r.shadowMap.enabled),
      shadowMap: g.moon && g.moon.shadow && g.moon.shadow.mapSize && g.moon.shadow.mapSize.x,
      fog: g.scene && g.scene.fog && g.scene.fog.density,
      camFar: g.camera && g.camera.far,
      post: !!g.composer,
      aniso: g.Q && g.Q.aniso,
      grass: g.Q && g.Q.grass,
      avgMs: +avg.toFixed(2),
      minMs: +times[0].toFixed(2),
      maxMs: +times[times.length - 1].toFixed(2),
    };
  });
  const world = path.join(OUT, `${tag}-${qual}-world.png`);
  await shotPage(p, world);
  // HUD / controls still classic
  await p.evaluate(() => {
    document.getElementById('hud')?.classList.remove('hidden');
    document.getElementById('touch')?.classList.remove('hidden');
    window.__atq.game.paused = true;
  });
  await p.waitForTimeout(200);
  const hud = path.join(OUT, `${tag}-${qual}-hud.png`);
  await shotPage(p, hud);
  const hudInfo = await p.evaluate(() => {
    const st = id => {
      const e = document.getElementById(id);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), text: (e.textContent || '').trim() };
    };
    return {
      hudv2: document.body.classList.contains('hudv2'),
      tUse: st('tUse'), tRun: st('tRun'), tJump: st('tJump'),
    };
  });
  ok(`${tag} ${qual} resolved preset`, info.q === qual, info);
  ok(`${tag} ${qual} classic HUD (no hudv2)`, hudInfo.hudv2 === false, hudInfo);
  if (hudInfo.tUse) ok(`${tag} ${qual} yellow hand still there`, hudInfo.tUse.text.includes('✋'), hudInfo.tUse);
  ok(`${tag} ${qual} no page errors`, errs.length === 0, errs.slice(0, 5));
  ok(`${tag} ${qual} no 404s`, notFounds.length === 0, notFounds.slice(0, 8));
  fs.writeFileSync(path.join(OUT, `${tag}-${qual}-info.json`), JSON.stringify({ info, hudInfo, errs, notFounds }, null, 2));
  await ctx.close();
  return { info, world, hud };
}

const ipLow = await playPreset(iphone, 'low', 'iphone');
const ipUltra = await playPreset(iphone, 'ultra', 'iphone');
const pxLow = await playPreset(pixel, 'low', 'pixel7');
const pxUltra = await playPreset(pixel, 'ultra', 'pixel7');

ok('iphone Ultra uses a higher pixel ratio than Low', ipUltra.info.pr > ipLow.info.pr, { low: ipLow.info.pr, ultra: ipUltra.info.pr });
ok('iphone Ultra has shadows, Low does not', ipUltra.info.shadows === true && ipLow.info.shadows === false, { low: ipLow.info.shadows, ultra: ipUltra.info.shadows });
ok('iphone Ultra has post, Low does not', ipUltra.info.post === true && ipLow.info.post === false);
ok('iphone Ultra fog is thinner (farther view)', ipUltra.info.fog < ipLow.info.fog, { low: ipLow.info.fog, ultra: ipUltra.info.fog });
ok('iphone Ultra camera is farther', ipUltra.info.camFar > ipLow.info.camFar, { low: ipLow.info.camFar, ultra: ipUltra.info.camFar });
ok('pixel7 Ultra uses a higher pixel ratio than Low', pxUltra.info.pr > pxLow.info.pr, { low: pxLow.info.pr, ultra: pxUltra.info.pr });

const dI = meanAbsDiff(ipLow.world, ipUltra.world);
const dP = meanAbsDiff(pxLow.world, pxUltra.world);
ok('iphone Low vs Ultra screenshots differ visibly', dI.mad > 4, dI);
ok('pixel7 Low vs Ultra screenshots differ visibly', dP.mad > 4, dP);
console.log('FRAME TIMES (software GPU, indicative only)');
console.log('iphone low', ipLow.info);
console.log('iphone ultra', ipUltra.info);
console.log('pixel7 low', pxLow.info);
console.log('pixel7 ultra', pxUltra.info);
ok('iphone Low median frame time is cheaper than Ultra (software GPU, indicative)', ipLow.info.avgMs < ipUltra.info.avgMs * 0.95 || ipLow.info.avgMs + 2 < ipUltra.info.avgMs, { low: ipLow.info.avgMs, ultra: ipUltra.info.avgMs });
ok('pixel7 Low median frame time is cheaper than Ultra (software GPU, indicative)', pxLow.info.avgMs < pxUltra.info.avgMs * 0.95 || pxLow.info.avgMs + 2 < pxUltra.info.avgMs, { low: pxLow.info.avgMs, ultra: pxUltra.info.avgMs });

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({
  ipLow: ipLow.info, ipUltra: ipUltra.info, pxLow: pxLow.info, pxUltra: pxUltra.info, dI, dP, fails,
}, null, 2));

await b.close();
if (fails.length) {
  console.error('FAILED', fails.length, fails);
  process.exit(1);
}
console.log('ALL OK');
