// v1.9.138: ident is 16:9 with plain black side bars (contain), like v1.9.136.
import { chromium } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4200/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-138-proof';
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
    s.music = 1; s.sfxVol = 1; s.voiceVol = 1; s.qual = 'med';
    localStorage.setItem('atq3.settings', JSON.stringify(s));
  } catch (e) { /* ignore */ }
};

async function info(page) {
  return page.evaluate(() => {
    const v = document.getElementById('studioVid');
    const st = document.getElementById('studio');
    const title = document.getElementById('title');
    const keem = document.getElementById('btnSurvKeem');
    const notice = document.getElementById('atqQualNotice');
    const cs = v ? getComputedStyle(v) : null;
    const stcs = st ? getComputedStyle(st) : null;
    const vw = innerWidth, vh = innerHeight;
    // Sample a mid-height column 8px from each edge and the center.
    const y = Math.round(vh / 2);
    const sample = (x, y) => {
      // We can't read video pixels from a canvas here cheaply; return CSS bg.
      return null;
    };
    // Expected 16:9 contain box inside the viewport (height-limited on wide phones).
    const boxW = Math.min(vw, vh * 16 / 9);
    const boxH = Math.min(vh, vw * 9 / 16);
    const barL = Math.max(0, (vw - boxW) / 2);
    return {
      vw, vh,
      studioOn: !!(st && !st.classList.contains('hidden')),
      fallback: !!(st && st.classList.contains('fallback')),
      playingClass: !!(st && st.classList.contains('playing')),
      paused: v ? v.paused : null,
      t: v ? +v.currentTime.toFixed(2) : null,
      dur: v ? +(v.duration || 0).toFixed(2) : null,
      vwVid: v ? v.videoWidth : null,
      vhVid: v ? v.videoHeight : null,
      fit: cs ? cs.objectFit : null,
      vidBg: cs ? cs.backgroundColor : null,
      studioBg: stcs ? stcs.backgroundColor : null,
      expectedBar: +barL.toFixed(1),
      expectedBoxW: +boxW.toFixed(1),
      expectedBoxH: +boxH.toFixed(1),
      noticeOn: !!(notice && getComputedStyle(notice).opacity !== '0' && notice.textContent),
      noticeText: notice && getComputedStyle(notice).opacity !== '0' ? notice.textContent : '',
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
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(GATE);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => {
    const st = document.getElementById('studio');
    return st && !st.classList.contains('hidden');
  }, { timeout: 15000 });
  await page.waitForFunction(() => {
    const v = document.getElementById('studioVid');
    const st = document.getElementById('studio');
    return (v && !v.paused && v.currentTime > 0.05) || (st && st.classList.contains('fallback'));
  }, { timeout: 10000 }).catch(() => {});

  const early = await info(page);
  ok(`${label} ident on screen`, early.studioOn, early);
  ok(`${label} video is 1280x720`, early.fallback || (early.vwVid === 1280 && early.vhVid === 720), early);
  ok(`${label} object-fit is contain`, early.fit === 'contain' || early.fallback, early.fit);
  ok(`${label} studio/video background is black`, /rgb\(\s*0,\s*0,\s*0\s*\)|#000/.test(early.studioBg + early.vidBg) || early.fallback, { studioBg: early.studioBg, vidBg: early.vidBg });
  await page.screenshot({ path: `${OUT}/${label}-01-start.png`, fullPage: true });

  if (!early.fallback) {
    await page.waitForFunction(() => {
      const v = document.getElementById('studioVid');
      return v && v.currentTime >= 4.05;
    }, { timeout: 12000 });
  }
  const hit = await info(page);
  ok(`${label} reached the logo hit`, hit.fallback || (hit.t >= 4), hit);
  ok(`${label} no graphics toast over the ident`, !hit.noticeOn, hit.noticeText);
  const hitPath = `${OUT}/${label}-02-hit.png`;
  await page.screenshot({ path: hitPath, fullPage: true });

  if (!hit.fallback) {
    await page.waitForFunction(() => {
      const v = document.getElementById('studioVid');
      return v && v.currentTime >= 8.15;
    }, { timeout: 12000 });
  }
  const splash = await info(page);
  ok(`${label} reached the splash fade`, splash.fallback || (splash.t >= 8), splash);
  const splashPath = `${OUT}/${label}-03-splash.png`;
  await page.screenshot({ path: splashPath, fullPage: true });

  await page.waitForFunction(() => {
    const t = document.getElementById('title');
    const st = document.getElementById('studio');
    return t && !t.classList.contains('hidden') && (!st || st.classList.contains('hidden'));
  }, { timeout: 12000 });
  const menu = await info(page);
  ok(`${label} landed on the title menu`, menu.titleOn && !menu.studioOn, menu);
  ok(`${label} footer is v1.9.138`, /v1\.9\.138/.test(menu.foot), menu.foot);
  ok(`${label} #btnLobby present`, menu.btnLobby, menu);
  ok(`${label} Play as Keem present`, /Play as Keem/i.test(menu.keem), menu.keem);
  await page.screenshot({ path: `${OUT}/${label}-04-menu.png`, fullPage: true });

  ok(`${label} 0 page errors`, errors.length === 0, errors);
  ok(`${label} 0 404s`, bad.length === 0, bad);
  await ctx.close();
}

const browser = await launch();
try {
  await runDevice(browser, 'wide195', { width: 1024, height: 471 });
  await runDevice(browser, 'pixel7', { width: 915, height: 412 });
} finally {
  await browser.close();
}

if (fails.length) {
  console.log('FAILED', fails.length, JSON.stringify(fails, null, 2));
  process.exit(1);
}
console.log('ALL OK', OUT);
