// Proofs: compact pause menu fits every short landscape viewport in story and MP,
// sits above the HUD, and every button is fully on-screen and topmost at its center.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.ATQ_PAUSE_OUT || join(ROOT, 'proofs', 'pause');
const URL = process.env.ATQ_URL || 'http://127.0.0.1:5193/';
mkdirSync(OUT, { recursive: true });

const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];

const VIEWS = [
  { tag: 'iphone852', viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  { tag: 'iphone1024', viewport: { width: 1024, height: 471 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 14'].userAgent },
  { tag: 'pixel7', viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
  { tag: 'ipad', viewport: { width: 1194, height: 834 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPad Pro 11'].userAgent },
];

const CHECK_JS = () => {
  const vw = innerWidth, vh = innerHeight;
  const story = document.getElementById('pause');
  const storyOn = !!(story && !story.classList.contains('hidden') && getComputedStyle(story).display !== 'none');
  const mp = document.querySelector('#mpt .pausep');
  const mpOn = !!(mp && getComputedStyle(mp).display === 'flex');
  const root = storyOn ? story : mp;
  if (!root) return { ok: false, reason: 'no pause root', vw, vh, body: document.body.className };
  const buttons = [...root.querySelectorAll('button')].filter(b => getComputedStyle(b).display !== 'none' && getComputedStyle(b).visibility !== 'hidden');
  const issues = [];
  for (const b of buttons) {
    const r = b.getBoundingClientRect();
    const fully = r.left >= -1 && r.top >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1 && r.width > 8 && r.height > 8;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const top = document.elementFromPoint(cx, cy);
    const isTop = !!(top && (top === b || b.contains(top) || (top.closest && top.closest('button') === b)));
    const hit = top ? ((top.id ? '#' + top.id : '') + (top.className && typeof top.className === 'string' ? '.' + String(top.className).trim().split(/\s+/).join('.') : '') + ' ' + top.tagName).trim() : 'null';
    if (!fully || !isTop) issues.push({ text: (b.textContent || '').replace(/\s+/g, ' ').trim(), fully, isTop, hit, r: { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) } });
  }
  const hud = ['obj', 'wbar', 'mini', 'touch', 'hudr', 'hudr2'].map(id => {
    const e = document.getElementById(id);
    if (!e) return { id, present: false };
    const cs = getComputedStyle(e);
    return { id, present: true, visibility: cs.visibility, pointerEvents: cs.pointerEvents, display: cs.display };
  });
  const labels = buttons.map(b => (b.textContent || '').replace(/\s+/g, ' ').trim());
  const need = storyOn ? ['Resume', 'Quit to title'] : ['Resume', 'Exit to menu'];
  const missing = need.filter(n => !labels.some(l => l === n || l.startsWith(n)));
  return {
    ok: issues.length === 0 && missing.length === 0 && document.body.classList.contains('atq-pause'),
    storyOn, mpOn, vw, vh, n: buttons.length, labels, missing, issues, hud,
    atqPause: document.body.classList.contains('atq-pause'),
    staff: labels.includes('Staff tools'),
  };
};

async function shot(page, name) {
  const path = join(OUT, name + '.jpg');
  await page.screenshot({ path, type: 'jpeg', quality: 72, timeout: 120000 });
  return path;
}

async function skipShell(page) {
  for (let i = 0; i < 40; i++) {
    const done = await page.evaluate(() => {
      document.getElementById('gateSkip')?.click();
      const warn = document.getElementById('btnWarn'); if (warn && !warn.closest('.hidden')) warn.click();
      document.getElementById('studioSkip')?.click();
      const be = document.getElementById('bootErr'); if (be) be.remove();
      for (const b of document.querySelectorAll('button')) {
        const t = (b.textContent || '').trim();
        if (t === 'Skip for now' || t === 'Skip' || t === 'I understand' || t === 'Continue') b.click();
      }
      const g = window.__atq && window.__atq.game;
      const title = document.getElementById('title');
      return !!(g && g.running) || !!(title && !title.classList.contains('hidden') && getComputedStyle(title).display !== 'none');
    }).catch(() => false);
    if (done && i > 2) return;
    await page.waitForTimeout(200);
  }
}

async function bootStory(page) {
  await page.addInitScript(() => {
    try {
      const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {};
      s.qual = 'low';
      localStorage.setItem('atq3.settings', JSON.stringify(s));
      localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
    } catch (e) { /* ignore */ }
  });
  await page.goto(URL.replace(/\/?$/, '/') + '?step=0&god&noprologue=1', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await skipShell(page);
  await page.waitForFunction(() => window.__atq && window.__atq.game && window.__atq.game.running, null, { timeout: 180000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    try { const g = window.__atq.game; g.god = true; g.paused = false; for (let i = 0; i < 30; i++) g.skipLine && g.skipLine(); } catch (e) {}
    const hud = document.getElementById('hud'); if (hud) hud.classList.remove('hidden');
    const touch = document.getElementById('touch'); if (touch) touch.classList.remove('hidden');
  });
  await page.waitForTimeout(200);
  await page.locator('#btnPause').click({ force: true }).catch(async () => {
    await page.evaluate(() => { const b = document.getElementById('btnPause'); if (b) b.click(); });
  });
  await page.waitForFunction(() => {
    const el = document.getElementById('pause');
    return el && !el.classList.contains('hidden');
  }, null, { timeout: 15000 });
  await page.waitForTimeout(200);
}

async function bootTown(page) {
  await page.addInitScript(() => {
    try {
      const s = JSON.parse(localStorage.getItem('atq3.settings') || '{}') || {};
      s.qual = 'low';
      localStorage.setItem('atq3.settings', JSON.stringify(s));
      localStorage.setItem('atq.gate', JSON.stringify({ birthYear: 1990, agreedVersion: 1, birthSetAt: Date.now() }));
      localStorage.setItem('atq.town.tut', '1');
    } catch (e) { /* ignore */ }
    window.__MP_FAKE_AUTH = { email: 'keem@example.com', name: 'Just keem', role: 'admin', id: 'fake-admin' };
  });
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await skipShell(page);
  await page.waitForFunction(() => !!(window.__atq), null, { timeout: 120000 });
  await page.evaluate(async () => {
    document.getElementById('title')?.classList.add('hidden');
    document.getElementById('warning')?.classList.add('hidden');
    window.__MP_FAKE_AUTH = { email: 'keem@example.com', name: 'Just keem', role: 'admin', id: 'fake-admin' };
    const look = { exclusive: 'skin.keem_story', name: 'Just keem', base: 'mp_m1' };
    const tw = await import('/src/mp/town/town.js');
    await tw.enterTown({ look, solo: true, local: true, room: 'proof-pause-' + Date.now(), onExit: () => {} });
  });
  for (let i = 0; i < 80; i++) {
    const ok = await page.evaluate(() => !!(window.__mpTown && window.__mpTown.me && window.__mpTown.me.av));
    if (ok) break;
    await page.waitForTimeout(250);
  }
  await page.waitForFunction(() => !!(window.__mpTown), null, { timeout: 60000 });
  await page.evaluate(() => {
    for (const id of ['title', 'warning', 'loading', 'studio', 'gate', 'gateAge', 'gateAgree', 'gateKids', 'bootErr']) {
      const e = document.getElementById(id); if (e) e.classList.add('hidden');
    }
    const stage = document.getElementById('stage'); if (stage) stage.classList.remove('hidden');
    const hud = document.getElementById('hud'); if (hud) hud.classList.remove('hidden');
    const touch = document.getElementById('touch'); if (touch) touch.classList.remove('hidden');
    const T = window.__mpTown;
    if (T && T.net && T.net.me) T.net.me.role = 'admin';
  });
  await page.waitForFunction(() => {
    const T = window.__mpTown;
    if (T && T.net && T.net.me) T.net.me.role = 'admin';
    if (T && T.openPause) T.openPause();
    const el = document.querySelector('#mpt .pausep');
    return !!(el && (el.style.display === 'flex' || getComputedStyle(el).display === 'flex'));
  }, null, { timeout: 60000 });
  await page.waitForTimeout(500); // refreshAcct is async
}

async function cropPanel(page, name, sel) {
  const box = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: Math.min(innerWidth, r.width + 16), height: Math.min(innerHeight, r.height + 16) };
  }, sel);
  if (!box || box.width < 8 || box.height < 8) return null;
  const path = join(OUT, name + '.jpg');
  await page.screenshot({ path, type: 'jpeg', quality: 80, clip: box, timeout: 120000 });
  return path;
}

const report = { views: [], failures: [] };

async function runView(browser, view, mode) {
  const ctx = await browser.newContext({
    viewport: view.viewport,
    deviceScaleFactor: 1, // 1 for smaller files / readable CSS-pixel screenshots
    isMobile: view.isMobile,
    hasTouch: view.hasTouch,
    userAgent: view.userAgent,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const tag = view.tag + '-' + mode;
  try {
    if (mode === 'story') await bootStory(page);
    else await bootTown(page);
    const check = await page.evaluate(CHECK_JS);
    const full = await shot(page, tag);
    const close = await cropPanel(page, tag + '-close', mode === 'story' ? '#pause .panel' : '#mpt .pausep');
    const row = { tag, view: view.viewport, check, full, close, errors: errors.slice(0, 8) };
    report.views.push(row);
    if (!check.ok) report.failures.push({ tag, issues: check.issues, missing: check.missing, atqPause: check.atqPause, staff: check.staff });
    if (mode === 'mp' && !check.staff) report.failures.push({ tag, reason: 'Staff tools missing on admin pause' });
    console.log(JSON.stringify({ tag, ok: check.ok, n: check.n, labels: check.labels, issues: check.issues, staff: check.staff, missing: check.missing, errors: errors.length }, null, 0));
  } catch (e) {
    report.failures.push({ tag, error: String(e && e.stack || e) });
    console.error('FAIL', tag, e);
    try { await shot(page, tag + '-error'); } catch (err) { /* ignore */ }
  } finally {
    await ctx.close();
  }
}

const browser = await chromium.launch({ executablePath: CHROME, args: ARGS });
try {
  const only = (process.env.ATQ_PAUSE_ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
  for (const view of VIEWS) {
    for (const mode of ['story', 'mp']) {
      const tag = view.tag + '-' + mode;
      if (only.length && !only.includes(tag) && !only.includes(mode) && !only.includes(view.tag)) continue;
      await runView(browser, view, mode);
    }
  }
} finally {
  await browser.close();
}

writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
if (report.failures.length) {
  console.error('FAILURES', JSON.stringify(report.failures, null, 2));
  process.exit(1);
}
console.log('ALL PAUSE CHECKS OK', report.views.length);
