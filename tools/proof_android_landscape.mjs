// Playwright: Android (Pixel 7) portrait must show landscape (CSS fallback or lock),
// and iPhone landscape must stay unchanged (no CSS rotate, no rotate prompt).
import { chromium, devices } from 'playwright';
import fs from 'fs';
import path from 'path';

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4176/';
const OUT = process.env.ATQ_PROOF || '/workspace/atq-rotate-proof';
fs.mkdirSync(OUT, { recursive: true });

const fails = [];
const ok = (name, pass, extra) => {
  if (!pass) fails.push({ name, extra });
  console.log(pass ? 'OK  ' : 'FAIL', name, extra != null ? JSON.stringify(extra) : '');
};

const gateScript = () => {
  localStorage.setItem('atq_prologue_seen', '1');
  localStorage.setItem('atq.tut.seen', '1');
  localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: Date.now() - 86400000 }));
};

const b = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});

async function shot(page, name) {
  const file = path.join(OUT, name);
  await page.screenshot({ path: file, fullPage: false });
  console.log('SHOT', file);
  return file;
}

// --- Pixel 7 portrait, past the gate (title) ---
{
  const pixel = devices['Pixel 7'];
  const ctx = await b.newContext({ ...pixel });
  await ctx.addInitScript(gateScript);
  const p = await ctx.newPage();
  const errs = [], notFounds = [];
  p.on('pageerror', e => errs.push(String(e.message || e)));
  p.on('response', r => { if (r.status() === 404) notFounds.push(r.url()); });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForFunction(() => window.__atqBooted || document.body.dataset.dev, { timeout: 60000 });
  await p.waitForFunction(() => { const c = document.getElementById('gl'); return c && c.width > 400; }, { timeout: 90000 }).catch(() => {});
  await p.waitForTimeout(800);
  const info = await p.evaluate(() => {
    const body = document.body;
    const cs = getComputedStyle(body);
    const br = body.getBoundingClientRect();
    const rot = document.getElementById('rotate');
    const rcs = rot ? getComputedStyle(rot) : null;
    return {
      uaHasAndroid: /Android/i.test(navigator.userAgent),
      isIOS: /iP(hone|ad|od)/.test(navigator.userAgent),
      cssLand: document.documentElement.classList.contains('atq-css-land'),
      orientation: window.matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape',
      inner: [window.innerWidth, window.innerHeight],
      bodyTransform: cs.transform,
      bodyW: Math.round(cs.width === 'auto' ? br.width : parseFloat(cs.width) || br.width),
      bodyH: Math.round(parseFloat(cs.height) || br.height),
      bodyRect: { w: Math.round(br.width), h: Math.round(br.height), x: Math.round(br.x), y: Math.round(br.y) },
      rotateDisplay: rcs ? rcs.display : 'missing',
      foot: document.getElementById('foot')?.textContent || '',
      btnLobby: !!document.getElementById('btnLobby'),
      titleVisible: !!(document.getElementById('title') && !document.getElementById('title').classList.contains('hidden')),
    };
  });
  console.log('PIXEL TITLE', JSON.stringify(info, null, 2));
  await shot(p, 'pixel7-portrait-title.png');
  await p.evaluate(() => { const b = document.querySelector('#cine .skip, #skip, button'); if (b && /skip/i.test(b.textContent||'')) b.click(); });
  await p.waitForTimeout(1200);
  await shot(p, 'pixel7-portrait-after-skip.png');
  ok('Pixel 7 UA is Android', info.uaHasAndroid && !info.isIOS);
  ok('Pixel 7 device reports portrait', info.orientation === 'portrait');
  ok('Pixel 7 CSS landscape class on', info.cssLand);
  ok('Pixel 7 innerWidth is landscape (shim)', info.inner[0] > info.inner[1], info.inner);
  ok('Pixel 7 body is rotated', info.bodyTransform && info.bodyTransform !== 'none' && info.bodyTransform.includes('matrix'), info.bodyTransform);
  ok('Pixel 7 rotate overlay hidden', info.rotateDisplay === 'none', info.rotateDisplay);
  ok('Pixel 7 footer v1.9.110', info.foot.includes('v1.9.110'), info.foot);
  ok('Pixel 7 #btnLobby present', info.btnLobby);
  ok('Pixel 7 0 page errors', errs.length === 0, errs);
  ok('Pixel 7 0 404s', notFounds.length === 0, notFounds);
  await ctx.close();
}

// --- Pixel 7 portrait, first open (age gate visible) ---
{
  const pixel = devices['Pixel 7'];
  const ctx = await b.newContext({ ...pixel });
  const p = await ctx.newPage();
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForFunction(() => window.__atqBooted || document.getElementById('gateAge'), { timeout: 60000 });
  await p.waitForTimeout(800);
  const info = await p.evaluate(() => {
    const gate = document.getElementById('gateAge');
    const rot = document.getElementById('rotate');
    return {
      cssLand: document.documentElement.classList.contains('atq-css-land'),
      inner: [window.innerWidth, window.innerHeight],
      bodyTransform: getComputedStyle(document.body).transform,
      rotateDisplay: rot ? getComputedStyle(rot).display : 'missing',
      gateOn: !!(gate && !gate.classList.contains('hidden')),
      gating: document.body.classList.contains('atq-gating'),
    };
  });
  console.log('PIXEL GATE', JSON.stringify(info, null, 2));
  await shot(p, 'pixel7-portrait-firstopen-gate.png');
  ok('Pixel 7 first-open CSS landscape on', info.cssLand);
  ok('Pixel 7 first-open innerWidth landscape', info.inner[0] > info.inner[1], info.inner);
  ok('Pixel 7 first-open rotate overlay hidden (css land)', info.rotateDisplay === 'none', info.rotateDisplay);
  ok('Pixel 7 first-open body rotated', info.bodyTransform && info.bodyTransform !== 'none');
  await ctx.close();
}

// --- iPhone landscape must stay as-is ---
{
  const phone = devices['iPhone 14'];
  const ctx = await b.newContext({
    ...phone,
    viewport: { width: 844, height: 390 },
    screen: { width: 844, height: 390 },
  });
  await ctx.addInitScript(gateScript);
  const p = await ctx.newPage();
  const errs = [], notFounds = [];
  p.on('pageerror', e => errs.push(String(e.message || e)));
  p.on('response', r => { if (r.status() === 404) notFounds.push(r.url()); });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForFunction(() => window.__atqBooted || document.getElementById('foot'), { timeout: 60000 });
  await p.waitForTimeout(1200);
  const info = await p.evaluate(() => {
    const rot = document.getElementById('rotate');
    return {
      ua: navigator.userAgent,
      cssLand: document.documentElement.classList.contains('atq-css-land'),
      orientation: window.matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape',
      inner: [window.innerWidth, window.innerHeight],
      bodyTransform: getComputedStyle(document.body).transform,
      rotateDisplay: rot ? getComputedStyle(rot).display : 'missing',
      foot: document.getElementById('foot')?.textContent || '',
      btnLobby: !!document.getElementById('btnLobby'),
    };
  });
  console.log('IPHONE LANDSCAPE', JSON.stringify(info, null, 2));
  await shot(p, 'iphone-landscape-title.png');
  ok('iPhone UA is iPhone', /iPhone/.test(info.ua));
  ok('iPhone has no CSS landscape class', !info.cssLand);
  ok('iPhone reports landscape', info.orientation === 'landscape');
  ok('iPhone innerWidth unshimmmed landscape', info.inner[0] > info.inner[1], info.inner);
  ok('iPhone body is not CSS-rotated', !info.bodyTransform || info.bodyTransform === 'none', info.bodyTransform);
  ok('iPhone rotate overlay hidden', info.rotateDisplay === 'none', info.rotateDisplay);
  ok('iPhone footer v1.9.110', info.foot.includes('v1.9.110'), info.foot);
  ok('iPhone #btnLobby present', info.btnLobby);
  ok('iPhone 0 page errors', errs.length === 0, errs);
  ok('iPhone 0 404s', notFounds.length === 0, notFounds);
  await ctx.close();
}

await b.close();
if (fails.length) {
  console.error('FAILED', fails);
  process.exit(1);
}
console.log('ALL OK');
