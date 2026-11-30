// v1.9.136: logo ident plays, can be skipped, fades to splash, then the title menu.
import { chromium } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4198/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-136-proof';
fs.mkdirSync(OUT, { recursive: true });

const fails = [];
const ok = (name, pass, extra) => {
  if (!pass) fails.push({ name, extra });
  console.log(pass ? 'OK  ' : 'FAIL', name, extra != null ? JSON.stringify(extra) : '');
};

const launch = () => chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: [
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--no-sandbox',
    '--autoplay-policy=no-user-gesture-required',
  ],
});

const GATE = () => {
  localStorage.setItem('atq.gate', JSON.stringify({
    birthYear: 1990, agreedVersion: 1, agreedAt: Date.now(),
  }));
  try {
    const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}');
    s.music = 1; s.sfxVol = 1; s.voiceVol = 1; s.qual = 'low';
    localStorage.setItem('atq3.settings', JSON.stringify(s));
  } catch (e) { /* ignore */ }
};

async function shot(page, name) {
  const path = `${OUT}/${name}.png`;
  await page.screenshot({ path, fullPage: true });
  return path;
}

async function waitStudio(page, ms = 15000) {
  await page.waitForFunction(() => {
    const st = document.getElementById('studio');
    return st && !st.classList.contains('hidden');
  }, { timeout: ms });
}

async function waitTitle(page, ms = 20000) {
  await page.waitForFunction(() => {
    const t = document.getElementById('title');
    const st = document.getElementById('studio');
    const studioOff = !st || st.classList.contains('hidden');
    return t && !t.classList.contains('hidden') && studioOff;
  }, { timeout: ms });
}

async function vidInfo(page) {
  return page.evaluate(() => {
    const v = document.getElementById('studioVid');
    const st = document.getElementById('studio');
    const title = document.getElementById('title');
    const keem = document.getElementById('btnSurvKeem');
    return {
      studioOn: !!(st && !st.classList.contains('hidden')),
      fallback: !!(st && st.classList.contains('fallback')),
      playingClass: !!(st && st.classList.contains('playing')),
      paused: v ? v.paused : null,
      muted: v ? v.muted : null,
      t: v ? +v.currentTime.toFixed(2) : null,
      dur: v ? +v.duration.toFixed(2) : null,
      titleOn: !!(title && !title.classList.contains('hidden')),
      foot: document.getElementById('foot')?.textContent || '',
      btnLobby: !!document.getElementById('btnLobby'),
      keem: keem ? (keem.innerText || keem.textContent || '').replace(/\s+/g, ' ').trim() : '',
    };
  });
}

async function runDevice(browser, label, viewport) {
  const errors = [];
  const bad = [];
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  await ctx.addInitScript(GATE);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await waitStudio(page);
  // give the video a moment to start
  await page.waitForFunction(() => {
    const v = document.getElementById('studioVid');
    const st = document.getElementById('studio');
    return (v && !v.paused && v.currentTime > 0.05) || (st && st.classList.contains('fallback'));
  }, { timeout: 10000 }).catch(() => {});

  const early = await vidInfo(page);
  ok(`${label} ident is on screen`, early.studioOn, early);
  ok(`${label} video started (or still-splash fallback)`, (early.t > 0 && !early.paused) || early.fallback, early);
  await shot(page, `${label}-01-start`);

  // wait for the logo hit ~4.1s
  if (!early.fallback) {
    await page.waitForFunction(() => {
      const v = document.getElementById('studioVid');
      return v && v.currentTime >= 4.05;
    }, { timeout: 12000 });
  }
  const hit = await vidInfo(page);
  ok(`${label} reached the logo hit`, hit.fallback || (hit.t >= 4), hit);
  await shot(page, `${label}-02-hit`);

  // wait for the splash crossfade ~8.2s
  if (!hit.fallback) {
    await page.waitForFunction(() => {
      const v = document.getElementById('studioVid');
      return v && v.currentTime >= 8.15;
    }, { timeout: 12000 });
  }
  const splash = await vidInfo(page);
  ok(`${label} reached the splash fade`, splash.fallback || (splash.t >= 8), splash);
  await shot(page, `${label}-03-splash`);

  await waitTitle(page, 12000);
  const menu = await vidInfo(page);
  ok(`${label} landed on the title menu`, menu.titleOn && !menu.studioOn, menu);
  ok(`${label} footer is v1.9.136`, /v1\.9\.136/.test(menu.foot), menu.foot);
  ok(`${label} #btnLobby present`, menu.btnLobby, menu);
  ok(`${label} Play as Keem present`, /Play as Keem/i.test(menu.keem), menu.keem);
  await shot(page, `${label}-04-menu`);

  ok(`${label} 0 page errors`, errors.length === 0, errors);
  ok(`${label} 0 404s`, bad.length === 0, bad);

  await ctx.close();

  // skip path
  const ctx2 = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx2.addInitScript(GATE);
  const page2 = await ctx2.newPage();
  const errors2 = [];
  page2.on('pageerror', e => errors2.push(String(e)));
  await page2.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await waitStudio(page2);
  await page2.waitForTimeout(600);
  await shot(page2, `${label}-05-before-skip`);
  const skip = page2.locator('#studioSkip');
  await skip.click({ force: true });
  await waitTitle(page2, 10000);
  const after = await vidInfo(page2);
  ok(`${label} Skip goes to the title menu`, after.titleOn && !after.studioOn, after);
  ok(`${label} skip path footer v1.9.136`, /v1\.9\.136/.test(after.foot), after.foot);
  await shot(page2, `${label}-06-after-skip`);
  ok(`${label} skip path 0 page errors`, errors2.length === 0, errors2);
  await ctx2.close();
}

const browser = await launch();
try {
  await runDevice(browser, 'iphone', { width: 852, height: 393 });
  await runDevice(browser, 'pixel7', { width: 915, height: 412 });
} finally {
  await browser.close();
}

if (fails.length) {
  console.log('FAILED', fails.length, JSON.stringify(fails, null, 2));
  process.exit(1);
}
console.log('ALL OK', OUT);
