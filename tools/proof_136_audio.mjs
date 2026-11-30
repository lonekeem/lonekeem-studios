// v1.9.136: Pixel 7 audio-category audit (menu, ident, SFX, voice, hide/show resume).
import { chromium } from 'playwright';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4198/';
const fails = [];
const ok = (name, pass, extra) => {
  if (!pass) fails.push({ name, extra });
  console.log(pass ? 'OK  ' : 'FAIL', name, extra != null ? JSON.stringify(extra) : '');
};

const GATE = () => {
  localStorage.setItem('atq.gate', JSON.stringify({
    birthYear: 1990, agreedVersion: 1, agreedAt: Date.now(),
  }));
  try {
    const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}');
    s.music = 1; s.vol = 0.9; s.sfxVol = 1; s.voiceVol = 1; s.voices = true; s.qual = 'low';
    localStorage.setItem('atq3.settings', JSON.stringify(s));
  } catch (e) { /* ignore */ }
};

const snap = (page) => page.evaluate(() => {
  const a = window.__atq && window.__atq.audio;
  const v = document.getElementById('studioVid');
  const s = (a && a.audSnapshot) ? a.audSnapshot() : { ctx: 'no-audio' };
  s.vid = v ? { paused: v.paused, muted: v.muted, vol: v.volume, t: +v.currentTime.toFixed(2) } : null;
  return s;
});

async function setHidden(page, hidden) {
  await page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => hidden ? 'hidden' : 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    if (hidden) {
      window.dispatchEvent(new Event('pagehide'));
      window.dispatchEvent(new Event('blur'));
    } else {
      window.dispatchEvent(new Event('pageshow'));
      window.dispatchEvent(new Event('focus'));
    }
  }, hidden);
}

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: [
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--no-sandbox',
    '--autoplay-policy=no-user-gesture-required',
  ],
});

const ctx = await browser.newContext({
  viewport: { width: 915, height: 412 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
});
await ctx.addInitScript(GATE);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));

try {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => document.getElementById('studio') && !document.getElementById('studio').classList.contains('hidden'), { timeout: 15000 });
  await page.waitForTimeout(400);

  // User gesture: tap Skip (also exercises ident being on screen).
  const beforeTap = await snap(page);
  console.log('before-tap', JSON.stringify(beforeTap));
  await page.locator('#studioSkip').click({ force: true });
  await page.waitForFunction(() => {
    const t = document.getElementById('title');
    const st = document.getElementById('studio');
    return t && !t.classList.contains('hidden') && (!st || st.classList.contains('hidden'));
  }, { timeout: 10000 });

  // Give menu theme a moment to start after unlock + setMood('menu')
  await page.waitForTimeout(800);
  let s = await snap(page);
  console.log('after-skip-menu', JSON.stringify(s));
  ok('AudioContext running after title gesture', s.ctx === 'running', s);
  ok('_bgSuspended is false on title', s.bg === false, s);
  ok('master/music/sfx buses are up', s.master > 0 && s.music > 0 && s.sfx > 0, s);
  const hasTrack = (s.log || []).some(e => e.kind === 'track' && (e.key === 'menu' || e.key === 'sting'));
  ok('menu (or sting) track play was logged', hasTrack, s.log);

  // Play SFX + voice categories explicitly. Family names are jump0/jump1 etc.
  const played = await page.evaluate(async () => {
    const a = window.__atq.audio;
    a.init();
    if (a.ctx && a.ctx.state !== 'running') await a.ctx.resume();
    const loaded = {};
    for (const n of ['jump0', 'jump1', 'cloth0', 'cloth1', 'land0', 'land1']) {
      loaded[n] = !!(await a.load(n));
    }
    const jump = a.play('jump', { vol: 1, flat: true });
    const cloth = a.play('cloth', { vol: 1, flat: true });
    if (a.shout) a.shout('keem_hurt', true);
    if (a.voice) a.voice('keem', 'Hey.');
    return {
      loaded,
      jump: !!(jump && !jump.dummy),
      cloth: !!(cloth && !cloth.dummy),
      snap: a.audSnapshot(),
    };
  });
  console.log('sfx-voice', JSON.stringify(played));
  ok('SFX jump started', played.jump, played);
  ok('SFX cloth started', played.cloth, played);
  const log = played.snap.log || [];
  ok('sfx play logged', log.some(e => e.kind === 'sfx' && /^(jump|cloth)/.test(e.name || '')), log);
  ok('voice or shout play logged', log.some(e => e.kind === 'voice' || e.kind === 'shout'), log);

  // Blur while still visible must NOT suspend (the Android WebView bug)
  await page.evaluate(() => { window.dispatchEvent(new Event('blur')); });
  await page.waitForTimeout(200);
  s = await snap(page);
  console.log('blur-visible', JSON.stringify({ ctx: s.ctx, bg: s.bg, last: (s.log || []).slice(-4) }));
  ok('blur while visible does not set _bgSuspended', s.bg === false, s);
  ok('AudioContext still running after visible blur', s.ctx === 'running', s);

  // A tap after that blur still plays
  const afterBlurPlay = await page.evaluate(async () => {
    const a = window.__atq.audio;
    const src = a.play('land', { vol: 1, flat: true });
    return { ok: !!(src && !src.dummy), snap: a.audSnapshot() };
  });
  ok('SFX still starts after a visible blur', afterBlurPlay.ok, afterBlurPlay.snap);

  // Real hide should suspend; show should resume
  await setHidden(page, true);
  await page.waitForTimeout(250);
  const hidden = await snap(page);
  console.log('hidden', JSON.stringify({ ctx: hidden.ctx, bg: hidden.bg, last: (hidden.log || []).slice(-6) }));
  ok('hide calls suspend (_bgSuspended true)', hidden.bg === true, hidden);
  ok('hide logged a suspend', (hidden.log || []).some(e => e.kind === 'suspend'), hidden.log);

  // While hidden, a play should skip
  const skipped = await page.evaluate(() => {
    const a = window.__atq.audio;
    const src = a.play('jump', { vol: 1, flat: true });
    return { skipped: !src, snap: a.audSnapshot() };
  });
  ok('SFX is skipped while suspended', skipped.skipped, skipped.snap);

  await setHidden(page, false);
  await page.waitForTimeout(400);
  // Simulate a return tap (Android needs resume + unlock)
  await page.mouse.click(200, 200);
  await page.waitForTimeout(200);
  const shown = await snap(page);
  console.log('shown', JSON.stringify({ ctx: shown.ctx, bg: shown.bg, last: (shown.log || []).slice(-8) }));
  ok('return clears _bgSuspended', shown.bg === false, shown);
  ok('return logged a resume', (shown.log || []).some(e => e.kind === 'resume'), shown.log);
  ok('AudioContext running after return', shown.ctx === 'running', shown);

  const afterReturn = await page.evaluate(async () => {
    const a = window.__atq.audio;
    if (a.ctx && a.ctx.state !== 'running') await a.ctx.resume();
    const src = a.play('jump', { vol: 1, flat: true });
    return { ok: !!(src && !src.dummy), snap: a.audSnapshot() };
  });
  console.log('after-return-play', JSON.stringify(afterReturn));
  ok('SFX starts again after hide/show', afterReturn.ok, afterReturn.snap);

  // Ident with sound: tap the video so muted autoplay is unmuted (volume must be 1).
  const ctx2 = await browser.newContext({
    viewport: { width: 915, height: 412 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  });
  await ctx2.addInitScript(GATE);
  const page2 = await ctx2.newPage();
  await page2.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page2.waitForFunction(() => {
    const v = document.getElementById('studioVid');
    return v && !v.paused && v.currentTime > 0.1;
  }, { timeout: 10000 });
  const mutedStart = await page2.evaluate(() => {
    const v = document.getElementById('studioVid');
    return { muted: v.muted, vol: v.volume, t: +v.currentTime.toFixed(2) };
  });
  console.log('ident-muted-start', JSON.stringify(mutedStart));
  // Tap the video itself (not Skip) to unmute
  await page2.locator('#studioVid').click({ force: true });
  await page2.waitForTimeout(300);
  const unmuted = await page2.evaluate(() => {
    const v = document.getElementById('studioVid');
    return { muted: v.muted, vol: v.volume, paused: v.paused, t: +v.currentTime.toFixed(2) };
  });
  console.log('ident-after-tap', JSON.stringify(unmuted));
  ok('ident video is playing after tap', unmuted.paused === false && unmuted.t > 0, unmuted);
  ok('ident unmuted with volume 1 after tap', unmuted.muted === false && unmuted.vol === 1, unmuted);
  await ctx2.close();

  ok('0 page errors', errors.length === 0, errors);
} finally {
  await browser.close();
}

if (fails.length) {
  console.log('FAILED', fails.length, JSON.stringify(fails, null, 2));
  process.exit(1);
}
console.log('AUDIO AUDIT ALL OK');
