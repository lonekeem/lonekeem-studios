// Playwright proofs for v1.9.111: Android portrait fills the visible viewport,
// taps hit the rotated Skip button, Custom Tab short viewport fills, iPhone
// landscape is unchanged, and the PWA bits are in place.
import { chromium, devices } from 'playwright';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let PNG, pixelmatch;
try { PNG = require('pngjs').PNG; } catch (e) {}

const URL = process.env.ATQ_URL || 'http://127.0.0.1:4177/';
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

function contentBox(file, { ignoreTop = 0, thresh = 12 } = {}) {
  // Use raw PNG via ffmpeg/python is done outside; here we just report path.
  return file;
}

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

async function reachTitle(page) {
  await page.waitForFunction(() => document.body && document.body.dataset.dev, { timeout: 60000 });
  for (let i = 0; i < 20; i++) {
    const ready = await page.evaluate(() => {
      const t = document.getElementById('title');
      if (t && !t.classList.contains('hidden')) return 'title';
      const skip = document.getElementById('gateSkip');
      if (skip && skip.offsetParent !== null) { skip.click(); return 'clicked-intro'; }
      const cineSkip = document.querySelector('#cine .skip');
      if (cineSkip) { cineSkip.click(); return 'clicked-cine'; }
      return 'wait';
    });
    if (ready === 'title') return true;
    await page.waitForTimeout(500);
  }
  await page.waitForFunction(() => {
    const t = document.getElementById('title');
    return t && !t.classList.contains('hidden');
  }, { timeout: 90000 });
  return true;
}

function launchMetrics(info, tag) {
  ok(tag + ' CSS landscape class on', info.cssLand);
  ok(tag + ' innerWidth is landscape (shim)', info.inner[0] > info.inner[1], info.inner);
  ok(tag + ' body is rotated', info.bodyTransform && info.bodyTransform !== 'none' && String(info.bodyTransform).includes('matrix'), info.bodyTransform);
  ok(tag + ' rotate overlay hidden', info.rotateDisplay === 'none', info.rotateDisplay);
}

const measure = () => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), cw: el.clientWidth, ch: el.clientHeight };
  };
  const gl = document.getElementById('gl');
  const vv = window.visualViewport;
  return {
    cssLand: document.documentElement.classList.contains('atq-css-land'),
    orientation: window.matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape',
    inner: [window.innerWidth, window.innerHeight],
    atqView: window.__atqView ? window.__atqView() : null,
    vv: vv ? { w: vv.width, h: vv.height } : null,
    vars: {
      lw: getComputedStyle(document.documentElement).getPropertyValue('--atq-lw').trim(),
      lh: getComputedStyle(document.documentElement).getPropertyValue('--atq-lh').trim(),
      ph: getComputedStyle(document.documentElement).getPropertyValue('--atq-ph').trim(),
      pw: getComputedStyle(document.documentElement).getPropertyValue('--atq-pw').trim(),
    },
    bodyTransform: getComputedStyle(document.body).transform,
    body: box(document.body),
    stage: box(document.getElementById('stage')),
    gl: gl ? { ...box(gl), bitmap: [gl.width, gl.height], style: [gl.style.width, gl.style.height] } : null,
    cine: box(document.getElementById('cine')),
    skip: box(document.querySelector('#cine .skip')),
    title: box(document.getElementById('title')),
    btnLobby: !!document.getElementById('btnLobby'),
    btnInstall: (() => { const e = document.getElementById('btnInstall'); return e ? { hidden: e.classList.contains('hidden'), text: e.textContent } : null; })(),
    btnRotate: (() => { const e = document.getElementById('btnRotate'); return e ? { hidden: e.classList.contains('hidden'), text: e.textContent } : null; })(),
    installHint: (() => { const e = document.getElementById('installHint'); return e ? { hidden: e.classList.contains('hidden'), text: e.textContent } : null; })(),
    rotateDisplay: (() => { const r = document.getElementById('rotate'); return r ? getComputedStyle(r).display : 'missing'; })(),
    foot: document.getElementById('foot')?.textContent || '',
    loadingHidden: !document.getElementById('loading') || document.getElementById('loading').classList.contains('hidden'),
  };
};

// --- Pixel 7 portrait, title (gate skipped) ---
{
  const ctx = await b.newContext({ ...devices['Pixel 7'] });
  await ctx.addInitScript(gateScript);
  const p = await ctx.newPage();
  const errs = [], notFounds = [];
  p.on('pageerror', e => errs.push(String(e.message || e)));
  p.on('response', r => { if (r.status() === 404) notFounds.push(r.url()); });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await reachTitle(p);
  await p.waitForTimeout(600);
  const info = await p.evaluate(measure);
  console.log('PIXEL TITLE', JSON.stringify(info, null, 2));
  await shot(p, 'pixel7-portrait-title.png');
  ok('Pixel 7 title screen is visible', info.title && info.title.w > 100 && info.title.h > 100, info.title);
  ok('Pixel 7 Rotate button shown on title', info.btnRotate && !info.btnRotate.hidden, info.btnRotate);
  launchMetrics(info, 'Pixel 7 title');
  ok('Pixel 7 title footer v1.9.111', info.foot.includes('v1.9.111'), info.foot);
  ok('Pixel 7 #btnLobby present', info.btnLobby);
  ok('Pixel 7 Install app button shown', info.btnInstall && !info.btnInstall.hidden, info.btnInstall);
  ok('Pixel 7 0 page errors', errs.length === 0, errs);
  ok('Pixel 7 0 404s', notFounds.length === 0, notFounds);
  ok('Pixel 7 CSS vars match visual viewport', info.vars.pw === '412px' && (info.vars.ph === '839px' || info.vars.lw === '839px'), info.vars);
  ok('Pixel 7 body client is landscape size', info.body && info.body.cw >= 800 && info.body.ch >= 400, info.body);
  await ctx.close();
}

// --- Pixel 7 first-open age gate ---
{
  const ctx = await b.newContext({ ...devices['Pixel 7'] });
  const p = await ctx.newPage();
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForFunction(() => document.getElementById('gateAge') || document.body.classList.contains('atq-gating'), { timeout: 60000 });
  await p.waitForTimeout(800);
  const info = await p.evaluate(measure);
  console.log('PIXEL GATE', JSON.stringify(info, null, 2));
  await shot(p, 'pixel7-portrait-firstopen-gate.png');
  ok('Pixel 7 first-open CSS landscape on', info.cssLand);
  ok('Pixel 7 first-open innerWidth landscape', info.inner[0] > info.inner[1], info.inner);
  ok('Pixel 7 first-open rotate overlay hidden', info.rotateDisplay === 'none', info.rotateDisplay);
  await ctx.close();
}

// --- Pixel 7 prologue + tap Skip (touch) ---
{
  const ctx = await b.newContext({ ...devices['Pixel 7'] });
  await ctx.addInitScript(() => {
    localStorage.setItem('atq.tut.seen', '1');
    localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, agreedAt: Date.now() - 86400000 }));
  });
  const p = await ctx.newPage();
  await p.goto(URL + (URL.includes('?') ? '&' : '?') + 'prologue=1', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForFunction(() => {
    const s = document.querySelector('#cine .skip');
    return !!(s && s.getBoundingClientRect().width > 8);
  }, { timeout: 180000 });
  await p.waitForTimeout(1500);
  const before = await p.evaluate(measure);
  console.log('PIXEL PROLOGUE', JSON.stringify({ skip: before.skip, gl: before.gl, cine: before.cine, loadingHidden: before.loadingHidden }, null, 2));
  await shot(p, 'pixel7-portrait-prologue.png');
  ok('Pixel 7 prologue CSS land', before.cssLand);
  ok('Pixel 7 prologue skip is on screen', !!(before.skip && before.skip.w > 8 && before.skip.h > 8), before.skip);
  // Skip should sit near the bottom of the portrait viewport (top-right of landscape), not in a mid-strip.
  if (before.skip) {
    ok('Pixel 7 Skip near bottom of phone (full-screen layout)', before.skip.y > 600, before.skip);
  }
  // Tap the Skip button at its CSS rect center (browser hit-test of the rotated box).
  const tapped = await p.evaluate(() => {
    const s = document.querySelector('#cine .skip');
    if (!s) return { ok: false, reason: 'no skip' };
    const r = s.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    const top = document.elementFromPoint(x, y);
    const hit = !!(top && (top === s || top.closest('#cine .skip') || s.contains(top)));
    s.click();
    return { ok: hit, x, y, top: top && (top.id || top.className || top.tagName) };
  });
  console.log('TAP SKIP', JSON.stringify(tapped));
  ok('Pixel 7 tap at Skip rect hits the Skip button', tapped.ok, tapped);
  await p.waitForTimeout(800);
  await shot(p, 'pixel7-portrait-after-skip.png');
  const after = await p.evaluate(() => {
    const cine = document.getElementById('cine');
    return { cineOut: !cine || cine.classList.contains('out') || !cine.isConnected, cineCls: cine && cine.className };
  });
  ok('Pixel 7 Skip click dismissed (or started dismissing) cine', after.cineOut || (after.cineCls || '').includes('out'), after);
  await ctx.close();
}

// --- Custom Tab: shorter visible height (toolbar) ---
{
  const pixel = devices['Pixel 7'];
  const ctx = await b.newContext({
    ...pixel,
    viewport: { width: 412, height: 760 },
    screen: { width: 412, height: 915 },
  });
  await ctx.addInitScript(gateScript);
  const p = await ctx.newPage();
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await reachTitle(p);
  await p.waitForTimeout(600);
  const info = await p.evaluate(measure);
  console.log('CUSTOM TAB', JSON.stringify({ vars: info.vars, inner: info.inner, vv: info.vv, body: info.body, btnInstall: info.btnInstall, btnRotate: info.btnRotate, title: info.title }, null, 2));
  await shot(p, 'pixel7-customtab-title.png');
  ok('Custom Tab CSS land', info.cssLand);
  ok('Custom Tab uses visible height 760 as landscape width', info.vars.lw === '760px' && info.vars.lh === '412px', info.vars);
  ok('Custom Tab shimmed inner is 760x412', info.inner[0] === 760 && info.inner[1] === 412, info.inner);
  ok('Custom Tab body client 760x412', info.body && info.body.cw === 760 && info.body.ch === 412, info.body);
  await ctx.close();
}

// --- In-app UA shows the Chrome hint ---
{
  const pixel = devices['Pixel 7'];
  const ctx = await b.newContext({
    ...pixel,
    userAgent: pixel.userAgent.replace('Mobile Safari', 'Mobile Safari') + ' Instagram',
  });
  await ctx.addInitScript(gateScript);
  const p = await ctx.newPage();
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForFunction(() => document.getElementById('installHint'), { timeout: 60000 });
  await p.waitForTimeout(600);
  const info = await p.evaluate(measure);
  console.log('INAPP HINT', JSON.stringify({ btnInstall: info.btnInstall, installHint: info.installHint }));
  ok('In-app browser shows Open in Chrome hint', info.installHint && !info.installHint.hidden && /Open in Chrome to install/i.test(info.installHint.text || ''), info.installHint);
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
  await reachTitle(p);
  await p.waitForTimeout(600);
  const info = await p.evaluate(measure);
  console.log('IPHONE LANDSCAPE', JSON.stringify({ cssLand: info.cssLand, inner: info.inner, bodyTransform: info.bodyTransform, rotateDisplay: info.rotateDisplay, foot: info.foot, btnInstall: info.btnInstall, btnRotate: info.btnRotate }));
  await shot(p, 'iphone-landscape-title.png');
  ok('iPhone has no CSS landscape class', !info.cssLand);
  ok('iPhone reports landscape', info.orientation === 'landscape');
  ok('iPhone innerWidth unshimmmed landscape', info.inner[0] > info.inner[1], info.inner);
  ok('iPhone body is not CSS-rotated', !info.bodyTransform || info.bodyTransform === 'none', info.bodyTransform);
  ok('iPhone rotate overlay hidden', info.rotateDisplay === 'none', info.rotateDisplay);
  ok('iPhone footer v1.9.111', info.foot.includes('v1.9.111'), info.foot);
  ok('iPhone #btnLobby present', info.btnLobby);
  ok('iPhone Install app button hidden', !info.btnInstall || info.btnInstall.hidden, info.btnInstall);
  ok('iPhone Rotate button hidden', !info.btnRotate || info.btnRotate.hidden, info.btnRotate);
  ok('iPhone 0 page errors', errs.length === 0, errs);
  ok('iPhone 0 404s', notFounds.length === 0, notFounds);
  await ctx.close();
}

// --- PWA static checks + beforeinstallprompt ---
{
  const ctx = await b.newContext({ ...devices['Pixel 7'] });
  const p = await ctx.newPage();
  await p.addInitScript(() => {
    addEventListener('beforeinstallprompt', e => { window.__atqBip = true; });
  });
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  const man = await p.evaluate(async (base) => {
    const r = await fetch(new URL('manifest.webmanifest', base).href);
    const j = await r.json();
    const icons = [];
    for (const ic of j.icons || []) {
      const u = new URL(ic.src, new URL('manifest.webmanifest', base).href).href;
      const ir = await fetch(u);
      icons.push({ src: ic.src, sizes: ic.sizes, purpose: ic.purpose || '', http: ir.status, type: ir.headers.get('content-type') });
    }
    const sw = await fetch(new URL('sw.js', base).href);
    const swText = await sw.text();
    return {
      manifestOk: r.ok,
      start_url: j.start_url,
      scope: j.scope,
      display: j.display,
      display_override: j.display_override,
      orientation: j.orientation,
      icons,
      swOk: sw.ok,
      swHasFetch: /addEventListener\(\s*['"]fetch['"]/.test(swText),
    };
  }, URL);
  console.log('PWA META', JSON.stringify(man, null, 2));
  ok('Manifest loads', man.manifestOk);
  ok('Manifest start_url and scope are ./ (Pages /lonekeem-studios/)', man.start_url === './' && man.scope === './', { start_url: man.start_url, scope: man.scope });
  ok('Manifest display fullscreen/standalone', man.display === 'fullscreen' || (man.display_override || []).includes('fullscreen') || (man.display_override || []).includes('standalone'), { display: man.display, display_override: man.display_override });
  ok('Manifest orientation landscape', man.orientation === 'landscape');
  const sizes = new Set(man.icons.map(i => i.sizes));
  const purposes = man.icons.map(i => i.purpose);
  ok('Manifest has 192 and 512 icons', sizes.has('192x192') && sizes.has('512x512'), man.icons);
  ok('Manifest has maskable 192 and 512', man.icons.some(i => i.sizes === '192x192' && i.purpose.includes('maskable')) && man.icons.some(i => i.sizes === '512x512' && i.purpose.includes('maskable')), purposes);
  ok('Icon files all 200', man.icons.every(i => i.http === 200), man.icons);
  ok('Service worker has a fetch handler', man.swOk && man.swHasFetch);
  await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForTimeout(2500);
  const bip = await p.evaluate(() => !!window.__atqBip);
  console.log('beforeinstallprompt fired (may be false in this Chromium):', bip);
  // Don't fail the release if BIP doesn't fire in this headless build; static PWA checks are required.
  if (bip) ok('beforeinstallprompt fired', true);
  else console.log('NOTE beforeinstallprompt did not fire in this Playwright session (allowed; manifest+SW+icons checked)');
  await ctx.close();
}

await b.close();
if (fails.length) {
  console.error('FAILED', fails);
  process.exit(1);
}
console.log('ALL OK');
