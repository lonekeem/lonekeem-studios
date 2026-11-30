// v1.9.137: ident fills a wide phone screen; no qual toast over the ident; then title menu.
import { chromium } from 'playwright';
import fs from 'fs';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4199/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-137-proof';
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
  // Legacy ident-era boot flag + Low, to prove we do not toast over the ident
  // and we do not treat ident time as a failed launch.
  localStorage.setItem('atq_boot_pending', JSON.stringify({ qual: 'low', t: Date.now() }));
};

async function info(page) {
  return page.evaluate(() => {
    const v = document.getElementById('studioVid');
    const st = document.getElementById('studio');
    const title = document.getElementById('title');
    const keem = document.getElementById('btnSurvKeem');
    const notice = document.getElementById('atqQualNotice');
    const vr = v ? v.getBoundingClientRect() : null;
    const cs = v ? getComputedStyle(v) : null;
    return {
      vw: innerWidth, vh: innerHeight,
      studioOn: !!(st && !st.classList.contains('hidden')),
      fallback: !!(st && st.classList.contains('fallback')),
      playingClass: !!(st && st.classList.contains('playing')),
      paused: v ? v.paused : null,
      t: v ? +v.currentTime.toFixed(2) : null,
      dur: v ? +(v.duration || 0).toFixed(2) : null,
      fit: cs ? cs.objectFit : null,
      vid: vr ? { x: +vr.x.toFixed(1), y: +vr.y.toFixed(1), w: +vr.width.toFixed(1), h: +vr.height.toFixed(1) } : null,
      fills: !!(vr && Math.abs(vr.x) < 1 && Math.abs(vr.y) < 1 && Math.abs(vr.width - innerWidth) < 2 && Math.abs(vr.height - innerHeight) < 2),
      noticeOn: !!(notice && getComputedStyle(notice).opacity !== '0' && notice.textContent),
      noticeText: notice && getComputedStyle(notice).opacity !== '0' ? notice.textContent : '',
      titleOn: !!(title && !title.classList.contains('hidden')),
      foot: document.getElementById('foot')?.textContent || '',
      btnLobby: !!document.getElementById('btnLobby'),
      keem: keem ? (keem.innerText || keem.textContent || '').replace(/\s+/g, ' ').trim() : '',
      qual: (() => { try { return JSON.parse(localStorage.getItem('atq3.settings') || '{}').qual; } catch (e) { return null; } })(),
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
  ok(`${label} video uses object-fit cover`, early.fit === 'cover' || early.fallback, early.fit);
  ok(`${label} video fills the viewport`, early.fills || early.fallback, early);
  ok(`${label} no graphics toast over the ident`, !early.noticeOn, early.noticeText);
  await page.screenshot({ path: `${OUT}/${label}-01-start.png`, fullPage: true });

  if (!early.fallback) {
    await page.waitForFunction(() => {
      const v = document.getElementById('studioVid');
      return v && v.currentTime >= 4.05;
    }, { timeout: 12000 });
  }
  const hit = await info(page);
  ok(`${label} reached the logo hit`, hit.fallback || (hit.t >= 4), hit);
  ok(`${label} still fills at the logo hit`, hit.fills || hit.fallback, hit);
  ok(`${label} still no toast at the logo hit`, !hit.noticeOn, hit.noticeText);
  await page.screenshot({ path: `${OUT}/${label}-02-hit.png`, fullPage: true });

  if (!hit.fallback) {
    await page.waitForFunction(() => {
      const v = document.getElementById('studioVid');
      return v && v.currentTime >= 8.15;
    }, { timeout: 12000 });
  }
  const splash = await info(page);
  ok(`${label} reached the splash fade`, splash.fallback || (splash.t >= 8), splash);
  ok(`${label} still fills at the splash`, splash.fills || splash.fallback, splash);
  await page.screenshot({ path: `${OUT}/${label}-03-splash.png`, fullPage: true });

  await page.waitForFunction(() => {
    const t = document.getElementById('title');
    const st = document.getElementById('studio');
    return t && !t.classList.contains('hidden') && (!st || st.classList.contains('hidden'));
  }, { timeout: 12000 });
  const menu = await info(page);
  ok(`${label} landed on the title menu`, menu.titleOn && !menu.studioOn, menu);
  ok(`${label} footer is v1.9.137`, /v1\.9\.137/.test(menu.foot), menu.foot);
  ok(`${label} #btnLobby present`, menu.btnLobby, menu);
  ok(`${label} Play as Keem present`, /Play as Keem/i.test(menu.keem), menu.keem);
  // False Low from the ident-era flag should have been restored to Medium (one-time).
  ok(`${label} false Low was restored (not left on Low)`, menu.qual !== 'low', menu.qual);
  await page.screenshot({ path: `${OUT}/${label}-04-menu.png`, fullPage: true });

  ok(`${label} 0 page errors`, errors.length === 0, errors);
  ok(`${label} 0 404s`, bad.length === 0, bad);
  await ctx.close();

  const ctx2 = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx2.addInitScript(GATE);
  const page2 = await ctx2.newPage();
  await page2.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page2.waitForFunction(() => document.getElementById('studio') && !document.getElementById('studio').classList.contains('hidden'), { timeout: 15000 });
  await page2.waitForTimeout(500);
  await page2.locator('#studioSkip').click({ force: true });
  await page2.waitForFunction(() => {
    const t = document.getElementById('title');
    const st = document.getElementById('studio');
    return t && !t.classList.contains('hidden') && (!st || st.classList.contains('hidden'));
  }, { timeout: 10000 });
  const after = await info(page2);
  ok(`${label} Skip goes to the title menu`, after.titleOn && !after.studioOn, after);
  await page2.screenshot({ path: `${OUT}/${label}-05-after-skip.png`, fullPage: true });
  await ctx2.close();
}

const browser = await launch();
try {
  await runDevice(browser, 'iphone', { width: 852, height: 393 });
  await runDevice(browser, 'pixel7', { width: 915, height: 412 });
  await runDevice(browser, 'wide195', { width: 1024, height: 471 });
} finally {
  await browser.close();
}

if (fails.length) {
  console.log('FAILED', fails.length, JSON.stringify(fails, null, 2));
  process.exit(1);
}
console.log('ALL OK', OUT);
